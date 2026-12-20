use crate::models::{AccountProfile, AuthStatus, Credentials, R34Post, TagSuggestion};
use futures_util::StreamExt;
use reqwest::Client;
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use std::time::Duration;

const API_BASE: &str = "https://api.rule34.xxx";
const APP_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Clone)]
pub struct R34Client {
    http: Client,
}

impl R34Client {
    pub fn new() -> Result<Self, String> {
        let http = Client::builder()
            .user_agent(APP_UA)
            .connect_timeout(Duration::from_secs(15))
            .pool_max_idle_per_host(6)
            .build()
            .map_err(|e| format!("Init HTTP client: {e}"))?;

        Ok(Self { http })
    }

    /// Verifies mandatory API credentials (`user_id` + `api_key`).
    pub async fn verify_credentials(&self, creds: &Credentials) -> Result<AuthStatus, String> {
        if creds.user_id.trim().is_empty() || creds.api_key.trim().is_empty() {
            return Err(
                "user_id et api_key sont obligatoires pour accéder à l'API rule34.xxx.".into(),
            );
        }

        let url = format!(
            "{API_BASE}/index.php?page=dapi&s=post&q=index&json=1&limit=1&user_id={}&api_key={}",
            urlencoding::encode(creds.user_id.trim()),
            urlencoding::encode(creds.api_key.trim())
        );

        let resp = self
            .http
            .get(&url)
            .timeout(Duration::from_secs(20))
            .send()
            .await
            .map_err(|e| format!("Erreur réseau vers api.rule34.xxx: {e}"))?;

        let status = resp.status();
        let body = resp
            .text()
            .await
            .map_err(|e| format!("Lecture réponse API: {e}"))?;

        if !status.is_success() {
            return Err(format!(
                "L'API a répondu HTTP {status}. Vérifie user_id / api_key."
            ));
        }

        let trimmed = body.trim();
        if trimmed.contains("Missing authentication")
            || trimmed.contains("Invalid API")
            || trimmed.contains("Access Denied")
            || (!trimmed.starts_with('[') && !trimmed.is_empty())
        {
            return Err(format!(
                "Authentification API refusée par rule34.xxx: {}",
                trimmed.chars().take(180).collect::<String>()
            ));
        }

        Ok(AuthStatus {
            logged_in: true,
            username: creds.username.trim().to_string(),
            user_id: creds.user_id.trim().to_string(),
            api_verified: true,
            message: "API rule34.xxx vérifiée et connectée.".to_string(),
        })
    }

    async fn fetch_single_page(
        &self,
        creds: &Credentials,
        tags: &str,
        pid: u32,
        limit: u32,
    ) -> Result<Vec<R34Post>, String> {
        let url = format!(
            "{API_BASE}/index.php?page=dapi&s=post&q=index&json=1&limit={}&pid={}&tags={}&user_id={}&api_key={}",
            limit.clamp(1, 100),
            pid,
            urlencoding::encode(tags.trim()),
            urlencoding::encode(creds.user_id.trim()),
            urlencoding::encode(creds.api_key.trim())
        );

        let resp = self
            .http
            .get(&url)
            .timeout(Duration::from_secs(20))
            .send()
            .await
            .map_err(|e| format!("Erreur requête posts: {e}"))?;

        let body = resp
            .text()
            .await
            .map_err(|e| format!("Lecture posts: {e}"))?;

        let trimmed = body.trim();
        if trimmed.is_empty() {
            return Ok(vec![]);
        }

        serde_json::from_str::<Vec<R34Post>>(trimmed)
            .map_err(|e| format!("Parsing JSON posts: {e}"))
    }

    pub async fn fetch_posts_by_ids(
        &self,
        creds: &Credentials,
        ids: &[u64],
    ) -> Result<Vec<R34Post>, String> {
        use futures_util::stream::{self, StreamExt};
        use std::collections::{HashMap, HashSet};

        let mut seen = HashSet::new();
        let unique_ids: Vec<u64> = ids
            .iter()
            .copied()
            .filter(|id| *id > 0 && seen.insert(*id))
            .take(500)
            .collect();

        if unique_ids.is_empty() {
            return Ok(Vec::new());
        }

        let uid_enc = urlencoding::encode(creds.user_id.trim()).into_owned();
        let key_enc = urlencoding::encode(creds.api_key.trim()).into_owned();

        let fetched: Vec<Option<R34Post>> = stream::iter(unique_ids.iter().copied())
            .map(|id| {
                let http = self.http.clone();
                let url = format!(
                    "{API_BASE}/index.php?page=dapi&s=post&q=index&json=1&id={id}&user_id={uid_enc}&api_key={key_enc}"
                );
                async move {
                    let resp = http
                        .get(&url)
                        .timeout(Duration::from_secs(15))
                        .send()
                        .await
                        .ok()?;
                    let body = resp.text().await.ok()?;
                    let trimmed = body.trim();
                    if trimmed.is_empty() {
                        return None;
                    }
                    let list = serde_json::from_str::<Vec<R34Post>>(trimmed).ok()?;
                    list.into_iter().next()
                }
            })
            .buffer_unordered(8)
            .collect()
            .await;

        let mut by_id: HashMap<u64, R34Post> = HashMap::new();
        for post in fetched.into_iter().flatten() {
            by_id.insert(post.id, post);
        }

        let mut ordered = Vec::with_capacity(by_id.len());
        for id in unique_ids {
            if let Some(post) = by_id.remove(&id) {
                ordered.push(post);
            }
        }
        Ok(ordered)
    }

    pub async fn fetch_posts_by_tags(
        &self,
        creds: &Credentials,
        tags: &str,
        pid: u32,
        limit: u32,
    ) -> Result<Vec<R34Post>, String> {
        if creds.user_id.trim().is_empty() || creds.api_key.trim().is_empty() {
            return Err("Authentification API manquante.".into());
        }

        let target = limit.clamp(1, 200);
        if target <= 100 {
            return self.fetch_single_page(creds, tags, pid, target).await;
        }

        // Split >100 page sizes (e.g. 120 -> 2x60, 200 -> 2x100) into 2 concurrent API calls
        let half = (target + 1) / 2;
        let (first, second) = tokio::join!(
            self.fetch_single_page(creds, tags, pid * 2, half),
            self.fetch_single_page(creds, tags, pid * 2 + 1, half)
        );
        let mut combined = first?;
        if let Ok(mut part2) = second {
            combined.append(&mut part2);
        }
        combined.truncate(target as usize);
        Ok(combined)
    }

    /// Queries the lightweight XML endpoint (`limit=0`) to get the exact total post count for a search query.
    pub async fn count_posts_by_tags(
        &self,
        creds: &Credentials,
        tags: &str,
    ) -> Result<u32, String> {
        if creds.user_id.trim().is_empty() || creds.api_key.trim().is_empty() {
            return Err("Authentification API manquante.".into());
        }

        let url = format!(
            "{API_BASE}/index.php?page=dapi&s=post&q=index&limit=0&tags={}&user_id={}&api_key={}",
            urlencoding::encode(tags.trim()),
            urlencoding::encode(creds.user_id.trim()),
            urlencoding::encode(creds.api_key.trim())
        );

        let resp = self
            .http
            .get(&url)
            .timeout(Duration::from_secs(20))
            .send()
            .await
            .map_err(|e| format!("Erreur comptage posts: {e}"))?;

        let body = resp.text().await.unwrap_or_default();
        if let Some(after) = body.split("count=\"").nth(1) {
            if let Some(num_str) = after.split('"').next() {
                if let Ok(count) = num_str.parse::<u32>() {
                    return Ok(count);
                }
            }
        }

        Ok(0)
    }

    /// Fetches a random post across the full catalog (up to 200,000 results via random page sampling).
    pub async fn fetch_random_post(
        &self,
        creds: &Credentials,
        tags: &str,
        total_count: u32,
        media_filter: &str,
        blacklist: &[String],
        exclude_ids: &[u64],
    ) -> Result<R34Post, String> {
        let total = if total_count > 0 {
            total_count
        } else {
            self.count_posts_by_tags(creds, tags).await?
        };

        if total == 0 {
            return Err("Aucun post trouvé pour cette recherche.".into());
        }

        // Gelbooru/Rule34 dapi caps pid at 2000; using limit=100 spans up to 200,000 posts.
        let page_size: u32 = 100;
        let max_pages = ((total + page_size - 1) / page_size).clamp(1, 2000);

        let blocked: Vec<String> = blacklist.iter().map(|s| s.to_lowercase()).collect();

        let mut seed = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos() as u64)
            .unwrap_or(0x9e37_79b9_7f4a_7c15);
        let next_rand = |s: &mut u64| -> u64 {
            *s ^= *s << 13;
            *s ^= *s >> 7;
            *s ^= *s << 17;
            *s
        };

        let is_valid_post = |p: &R34Post| -> bool {
            if exclude_ids.contains(&p.id) {
                return false;
            }
            if !blocked.is_empty() {
                let lower_tags = p.tags.to_lowercase();
                if lower_tags
                    .split_whitespace()
                    .any(|t| blocked.iter().any(|b| b == t))
                {
                    return false;
                }
            }
            let url = p.file_url.to_lowercase();
            match media_filter {
                "video" => url.ends_with(".mp4") || url.ends_with(".webm"),
                "gif" => url.ends_with(".gif"),
                "image" => {
                    !url.ends_with(".mp4") && !url.ends_with(".webm") && !url.ends_with(".gif")
                }
                _ => true,
            }
        };

        // Fast path for global random (no tags): O(1) direct primary-key ID lookup across the
        // entire ~17M catalog instead of slow deep-OFFSET 100-post page queries!
        if tags.trim().is_empty() && media_filter == "all" {
            let max_id = (total as u64).max(16_000_000);
            let probe_ids: Vec<u64> = (0..2)
                .map(|_| (next_rand(&mut seed) % max_id) + 1)
                .collect();
            if let Ok(posts) = self.fetch_posts_by_ids(creds, &probe_ids).await {
                if let Some(found) = posts.into_iter().find(|p| is_valid_post(p)) {
                    return Ok(found);
                }
            }
        }

        for _ in 0..5 {
            let pid = (next_rand(&mut seed) % max_pages as u64) as u32;
            let batch = self.fetch_single_page(creds, tags, pid, page_size).await?;
            if batch.is_empty() {
                continue;
            }

            let candidates: Vec<R34Post> = batch
                .into_iter()
                .filter(|p| is_valid_post(p))
                .collect();

            if !candidates.is_empty() {
                let idx = (next_rand(&mut seed) as usize) % candidates.len();
                return Ok(candidates[idx].clone());
            }
        }

        Err("Impossible de tirer un nouveau post aléatoire (filtres ou blacklist trop restrictifs).".into())
    }

    pub async fn fetch_account_profile(&self, creds: &Credentials) -> Result<AccountProfile, String> {
        let username = creds.username.trim().to_string();
        let fav_query = format!("fav:{}", creds.user_id.trim());

        let (posts_count, favorites_count) = if !username.is_empty() {
            let user_query = format!("user:{username}");
            let (p, f) = tokio::join!(
                self.count_posts_by_tags(creds, &user_query),
                self.count_posts_by_tags(creds, &fav_query)
            );
            (p.unwrap_or(0) as usize, f.unwrap_or(0) as usize)
        } else {
            (
                0,
                self.count_posts_by_tags(creds, &fav_query)
                    .await
                    .unwrap_or(0) as usize,
            )
        };

        Ok(AccountProfile {
            username: if username.is_empty() {
                format!("User #{}", creds.user_id.trim())
            } else {
                username
            },
            user_id: creds.user_id.trim().to_string(),
            posts_count,
            favorites_count,
            account_level: "API Connectée".to_string(),
        })
    }

    pub async fn autocomplete_tags(&self, query: &str) -> Result<Vec<TagSuggestion>, String> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(vec![]);
        }

        let url = format!(
            "{API_BASE}/autocomplete.php?q={}",
            urlencoding::encode(trimmed)
        );

        let resp = self
            .http
            .get(&url)
            .timeout(Duration::from_secs(12))
            .send()
            .await
            .map_err(|e| format!("Erreur autocomplétion: {e}"))?;

        let body = resp.text().await.unwrap_or_default();
        if body.trim().is_empty() {
            return Ok(vec![]);
        }

        serde_json::from_str::<Vec<TagSuggestion>>(&body)
            .map_err(|e| format!("Parsing autocomplétion: {e}"))
    }

    pub async fn download_media_to_dir(
        &self,
        file_url: &str,
        post_id: u64,
        target_dir: &Path,
    ) -> Result<String, String> {
        let parsed = reqwest::Url::parse(file_url)
            .map_err(|_| "URL média invalide.".to_string())?;
        let host = parsed.host_str().unwrap_or("");
        if parsed.scheme() != "https"
            || !(host == "rule34.xxx" || host.ends_with(".rule34.xxx"))
        {
            return Err("Téléchargement refusé : domaine média non autorisé.".into());
        }

        fs::create_dir_all(target_dir)
            .map_err(|e| format!("Création dossier téléchargements: {e}"))?;

        let ext = file_url
            .split('?')
            .next()
            .unwrap_or(file_url)
            .rsplit('.')
            .next()
            .filter(|e| e.len() <= 5 && e.chars().all(|c| c.is_ascii_alphanumeric()))
            .unwrap_or("bin");

        let dest = target_dir.join(format!("r34_{post_id}.{ext}"));

        let resp = self
            .http
            .get(file_url)
            .send()
            .await
            .map_err(|e| format!("Erreur téléchargement média: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!("Téléchargement refusé (HTTP {})", resp.status()));
        }

        let mut file =
            File::create(&dest).map_err(|e| format!("Création fichier local: {e}"))?;
        let mut stream = resp.bytes_stream();
        while let Some(chunk) = stream.next().await {
            let bytes = chunk.map_err(|e| format!("Lecture flux média: {e}"))?;
            file.write_all(&bytes)
                .map_err(|e| format!("Écriture fichier local: {e}"))?;
        }
        file.flush().map_err(|e| format!("Flush fichier: {e}"))?;

        Ok(dest.to_string_lossy().to_string())
    }

    /// Downloads a media file only if it does not already exist on disk.
    /// Returns Ok(true) if downloaded, Ok(false) if skipped (already exists).
    pub async fn download_media_if_missing(
        &self,
        file_url: &str,
        post_id: u64,
        target_dir: &Path,
    ) -> Result<bool, String> {
        let ext = file_url
            .split('?')
            .next()
            .unwrap_or(file_url)
            .rsplit('.')
            .next()
            .filter(|e| e.len() <= 5 && e.chars().all(|c| c.is_ascii_alphanumeric()))
            .unwrap_or("bin");
        let dest = target_dir.join(format!("r34_{post_id}.{ext}"));
        if dest.exists() && fs::metadata(&dest).map(|m| m.len() > 0).unwrap_or(false) {
            return Ok(false);
        }
        self.download_media_to_dir(file_url, post_id, target_dir)
            .await?;
        Ok(true)
    }
}
