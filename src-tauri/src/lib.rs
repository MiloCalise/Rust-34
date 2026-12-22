mod models;
mod r34_client;
mod renamer;
mod storage;
mod tagger;
mod watermark;

use models::{
    AccountProfile, AuthStatus, CollectionDownloadProgress, Credentials, LocalSettings,
    PostCollection, R34Post, RenameBatchResult, RenamePair, RenamerScanResult, TagSuggestion,
    TaggerPrediction, UpdateInfo, ViewerPayload, WatermarkRequest, WatermarkResult,
    WatermarkSourceInfo, Wd14ModelInfo,
};
use r34_client::R34Client;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tagger::Wd14Tagger;
#[cfg(not(mobile))]
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
#[cfg(mobile)]
use tauri::{AppHandle, Emitter, Manager, State};

struct AppState {
    app_data_dir: PathBuf,
    download_dir: PathBuf,
    client: R34Client,
    tagger: Arc<Wd14Tagger>,
    creds: RwLock<Option<Credentials>>,
    viewer_state: RwLock<ViewerPayload>,
}

impl AppState {
    fn require_creds(&self) -> Result<Credentials, String> {
        self.creds
            .read()
            .map_err(|_| "Verrou auth corrompu".to_string())?
            .clone()
            .ok_or_else(|| "Connexion obligatoire requise.".to_string())
    }
}

// Customize these URLs before publishing your release:
const BUG_REPORT_URL: &str = "https://github.com/MiloCalise/Rust-34/issues";
const DONATE_URL: &str = "https://paypal.me/milotavares";
const RELEASES_API_URL: &str = "https://api.github.com/repos/MiloCalise/Rust-34/releases/latest";
const RELEASES_PAGE_PREFIX: &str = "https://github.com/MiloCalise/Rust-34/releases";

fn parse_semver(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches(['v', 'V']);
    let mut parts = clean.split('.');
    let major = parts
        .next()
        .and_then(|s| s.split('-').next())
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(0);
    let minor = parts
        .next()
        .and_then(|s| s.split('-').next())
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(0);
    let patch = parts
        .next()
        .and_then(|s| s.split('-').next())
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(0);
    (major, minor, patch)
}

fn open_url_in_browser(app: &AppHandle, url: &str) -> Result<(), String> {
    let allowed = url.starts_with("https://rule34.xxx/")
        || url.starts_with("https://danbooru.donmai.us/")
        || url.starts_with("https://safebooru.org/")
        || url.starts_with("https://gelbooru.com/")
        || url == BUG_REPORT_URL
        || url == DONATE_URL
        || url.starts_with(RELEASES_PAGE_PREFIX);
    if !allowed {
        return Err("URL externe non autorisée.".into());
    }
    #[cfg(any(target_os = "ios", target_os = "android"))]
    {
        use tauri_plugin_opener::OpenerExt;
        app.opener()
            .open_url(url, None::<&str>)
            .map_err(|e| format!("Ouverture du navigateur: {e}"))?;
        return Ok(());
    }
    #[cfg(not(any(target_os = "ios", target_os = "android")))]
    {
        let _ = app;
        #[cfg(target_os = "windows")]
        {
            std::process::Command::new("rundll32.exe")
                .args(["url.dll,FileProtocolHandler", url])
                .spawn()
                .map_err(|e| format!("Ouverture du navigateur: {e}"))?;
        }
        #[cfg(target_os = "macos")]
        {
            std::process::Command::new("open")
                .arg(url)
                .spawn()
                .map_err(|e| format!("Ouverture du navigateur: {e}"))?;
        }
        #[cfg(target_os = "linux")]
        {
            std::process::Command::new("xdg-open")
                .arg(url)
                .spawn()
                .map_err(|e| format!("Ouverture du navigateur: {e}"))?;
        }
        Ok(())
    }
}

fn open_folder_in_explorer(path: &std::path::Path) -> Result<(), String> {
    let _ = std::fs::create_dir_all(path);
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(path)
            .spawn()
            .map_err(|e| format!("Ouverture du dossier: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("Ouverture du dossier: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("Ouverture du dossier: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
async fn get_auth_status(state: State<'_, AppState>) -> Result<AuthStatus, String> {
    let saved = state
        .creds
        .read()
        .map_err(|_| "Verrou auth corrompu".to_string())?
        .clone();

    let Some(creds) = saved else {
        return Ok(AuthStatus {
            logged_in: false,
            username: String::new(),
            user_id: String::new(),
            api_verified: false,
            message: "Connecte-toi avec tes clés API rule34.xxx pour continuer.".into(),
        });
    };

    match state.client.verify_credentials(&creds).await {
        Ok(status) => Ok(status),
        Err(err) => Ok(AuthStatus {
            logged_in: false,
            username: creds.username,
            user_id: creds.user_id,
            api_verified: false,
            message: err,
        }),
    }
}

#[tauri::command]
async fn save_and_verify_credentials(
    state: State<'_, AppState>,
    creds: Credentials,
) -> Result<AuthStatus, String> {
    let status = state.client.verify_credentials(&creds).await?;
    storage::save_credentials(&state.app_data_dir, &creds)?;
    if let Ok(mut guard) = state.creds.write() {
        *guard = Some(creds);
    }
    Ok(status)
}

#[tauri::command]
async fn open_rule34_account_page(app: AppHandle) -> Result<(), String> {
    open_url_in_browser(&app, "https://rule34.xxx/index.php?page=account&s=options")
}

#[tauri::command]
async fn open_rule34_upload_page(app: AppHandle) -> Result<(), String> {
    open_url_in_browser(&app, "https://rule34.xxx/index.php?page=post&s=add")
}

#[tauri::command]
async fn open_post_in_browser(app: AppHandle, post_id: u64) -> Result<(), String> {
    open_url_in_browser(
        &app,
        &format!("https://rule34.xxx/index.php?page=post&s=view&id={post_id}"),
    )
}

#[tauri::command]
async fn open_bug_report_page(app: AppHandle) -> Result<(), String> {
    open_url_in_browser(&app, BUG_REPORT_URL)
}

#[tauri::command]
async fn open_donate_page(app: AppHandle) -> Result<(), String> {
    open_url_in_browser(&app, DONATE_URL)
}

#[tauri::command]
async fn open_downloads_folder(state: State<'_, AppState>) -> Result<(), String> {
    open_folder_in_explorer(&state.download_dir)
}

#[tauri::command]
async fn open_data_folder(state: State<'_, AppState>) -> Result<(), String> {
    open_folder_in_explorer(&state.app_data_dir)
}

#[tauri::command]
async fn get_app_paths(
    state: State<'_, AppState>,
) -> Result<(String, String, String, String), String> {
    Ok((
        state.download_dir.to_string_lossy().to_string(),
        state.app_data_dir.to_string_lossy().to_string(),
        format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH),
        env!("CARGO_PKG_VERSION").to_string(),
    ))
}

#[tauri::command]
async fn check_for_updates() -> Result<UpdateInfo, String> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .user_agent(format!("Rust-34/{current}"))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let resp = http
        .get(RELEASES_API_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Unable to reach GitHub: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub API HTTP {}", resp.status()));
    }

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Invalid GitHub response: {e}"))?;

    let tag = json
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or(&current);
    let latest = tag.trim().trim_start_matches(['v', 'V']).to_string();
    let release_url = json
        .get("html_url")
        .and_then(|v| v.as_str())
        .filter(|u| u.starts_with(RELEASES_PAGE_PREFIX))
        .unwrap_or(RELEASES_PAGE_PREFIX)
        .to_string();
    let release_name = json
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or(tag)
        .to_string();
    let release_notes = json
        .get("body")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    let update_available = parse_semver(&latest) > parse_semver(&current);

    Ok(UpdateInfo {
        current_version: current,
        latest_version: latest,
        update_available,
        release_url,
        release_name,
        release_notes,
    })
}

#[tauri::command]
async fn open_release_url(app: AppHandle, url: String) -> Result<(), String> {
    open_url_in_browser(&app, &url)
}

#[tauri::command]
async fn open_viewer_window(
    app: AppHandle,
    state: State<'_, AppState>,
    posts: Vec<R34Post>,
    index: usize,
    query: String,
    media_filter: String,
    page: u32,
    limit: u32,
    collection_mode: Option<bool>,
    start_auto: Option<bool>,
) -> Result<(), String> {
    let payload = ViewerPayload {
        posts,
        index,
        query,
        media_filter,
        page,
        limit,
        collection_mode: collection_mode.unwrap_or(false),
        start_auto: start_auto.unwrap_or(false),
    };
    let title = payload
        .posts
        .get(payload.index)
        .map(|p| format!("Post #{} — Rust 34", p.id))
        .unwrap_or_else(|| "Rust 34 — Viewer".to_string());

    if let Ok(mut guard) = state.viewer_state.write() {
        *guard = payload.clone();
    }

    #[cfg(mobile)]
    {
        let _ = (&app, &title);
        return Err("mobile-inline-viewer".into());
    }

    #[cfg(not(mobile))]
    {
        if let Some(win) = app.get_webview_window("viewer") {
            let _ = win.set_title(&title);
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
            let _ = win.emit("viewer-update", payload);
            return Ok(());
        }

        WebviewWindowBuilder::new(&app, "viewer", WebviewUrl::App("index.html?mode=viewer".into()))
            .title(&title)
            .inner_size(1060.0, 820.0)
            .min_inner_size(640.0, 500.0)
            .resizable(true)
            .background_color(tauri::window::Color(13, 15, 20, 255))
            .build()
            .map_err(|e| format!("Ouverture fenêtre lecteur: {e}"))?;

        Ok(())
    }
}

#[tauri::command]
async fn get_viewer_state(state: State<'_, AppState>) -> Result<ViewerPayload, String> {
    state
        .viewer_state
        .read()
        .map(|g| g.clone())
        .map_err(|_| "Verrou lecteur corrompu".to_string())
}

#[tauri::command]
async fn set_viewer_title(app: AppHandle, title: String) -> Result<(), String> {
    #[cfg(not(mobile))]
    if let Some(win) = app.get_webview_window("viewer") {
        let _ = win.set_title(&title);
    }
    #[cfg(mobile)]
    let _ = (&app, &title);
    Ok(())
}

#[tauri::command]
async fn viewer_search_tag(app: AppHandle, tag: String) -> Result<(), String> {
    #[cfg(not(mobile))]
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.unminimize();
        let _ = main_win.set_focus();
        let _ = main_win.emit("main-search-tag", tag);
    }
    #[cfg(mobile)]
    let _ = app.emit("main-search-tag", tag);
    Ok(())
}

#[tauri::command]
async fn logout(state: State<'_, AppState>) -> Result<(), String> {
    storage::clear_credentials(&state.app_data_dir)?;
    if let Ok(mut guard) = state.creds.write() {
        *guard = None;
    }
    Ok(())
}

#[tauri::command]
async fn get_account_profile(state: State<'_, AppState>) -> Result<AccountProfile, String> {
    let creds = state.require_creds()?;
    state.client.fetch_account_profile(&creds).await
}

#[tauri::command]
async fn get_my_posts(
    state: State<'_, AppState>,
    page: u32,
    limit: u32,
) -> Result<Vec<R34Post>, String> {
    let creds = state.require_creds()?;
    if creds.username.trim().is_empty() {
        return Err(
            "Renseigne ton nom d'utilisateur rule34.xxx à la connexion pour lister tes posts."
                .into(),
        );
    }
    state
        .client
        .fetch_posts_by_tags(&creds, &format!("user:{}", creds.username.trim()), page, limit)
        .await
}

#[tauri::command]
async fn get_my_favorites(
    state: State<'_, AppState>,
    page: u32,
    limit: u32,
) -> Result<Vec<R34Post>, String> {
    let creds = state.require_creds()?;
    state
        .client
        .fetch_posts_by_tags(&creds, &format!("fav:{}", creds.user_id.trim()), page, limit)
        .await
}

#[tauri::command]
async fn search_posts(
    state: State<'_, AppState>,
    tags: String,
    page: u32,
    limit: u32,
    source: Option<String>,
) -> Result<Vec<R34Post>, String> {
    let creds = state.require_creds()?;
    let settings = storage::load_settings(&state.app_data_dir);
    let src = source.unwrap_or_else(|| "rule34".to_string());
    state
        .client
        .fetch_posts_by_source(&src, &creds, &settings, &tags, page, limit)
        .await
}

#[tauri::command]
async fn count_posts(
    state: State<'_, AppState>,
    tags: String,
    source: Option<String>,
) -> Result<u32, String> {
    let creds = state.require_creds()?;
    let settings = storage::load_settings(&state.app_data_dir);
    let src = source.unwrap_or_else(|| "rule34".to_string());
    state
        .client
        .count_posts_by_source(&src, &creds, &settings, &tags)
        .await
}

#[tauri::command]
async fn get_random_post(
    state: State<'_, AppState>,
    tags: String,
    total_count: u32,
    media_filter: String,
    exclude_ids: Vec<u64>,
    source: Option<String>,
) -> Result<R34Post, String> {
    let creds = state.require_creds()?;
    let settings = storage::load_settings(&state.app_data_dir);
    let src = source.unwrap_or_else(|| "rule34".to_string());
    state
        .client
        .fetch_random_post_by_source(
            &src,
            &creds,
            &settings,
            &tags,
            total_count,
            &media_filter,
            &settings.blacklist,
            &exclude_ids,
        )
        .await
}

#[tauri::command]
async fn download_post_media(
    state: State<'_, AppState>,
    file_url: String,
    post_id: u64,
    booru: Option<String>,
) -> Result<String, String> {
    let src = booru.unwrap_or_else(|| "rule34".to_string());
    state
        .client
        .download_media_to_dir(&file_url, post_id, &src, &state.download_dir)
        .await
}

#[tauri::command]
async fn download_collection_media(
    app: AppHandle,
    state: State<'_, AppState>,
    collection_name: String,
    posts: Vec<R34Post>,
) -> Result<CollectionDownloadProgress, String> {
    use futures_util::stream::{self, StreamExt};
    use std::sync::atomic::{AtomicUsize, Ordering};

    let safe_name: String = collection_name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == ' ' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect::<String>()
        .trim()
        .to_string();
    let folder_name = if safe_name.is_empty() {
        "Collection".to_string()
    } else {
        safe_name
    };
    let target_dir = state.download_dir.join(&folder_name);
    let _ = std::fs::create_dir_all(&target_dir);

    let total = posts.len();
    let done = Arc::new(AtomicUsize::new(0));
    let skipped = Arc::new(AtomicUsize::new(0));
    let failed = Arc::new(AtomicUsize::new(0));
    let folder_str = target_dir.to_string_lossy().to_string();

    let client = state.client.clone();
    stream::iter(posts.into_iter())
        .map(|p| {
            let client = client.clone();
            let dir = target_dir.clone();
            let app = app.clone();
            let done = Arc::clone(&done);
            let skipped = Arc::clone(&skipped);
            let failed = Arc::clone(&failed);
            let folder_str = folder_str.clone();
            async move {
                let url = if !p.file_url.is_empty() {
                    p.file_url
                } else {
                    p.sample_url
                };
                match client.download_media_if_missing(&url, p.id, &p.booru, &dir).await {
                    Ok(true) => {}
                    Ok(false) => {
                        skipped.fetch_add(1, Ordering::Relaxed);
                    }
                    Err(_) => {
                        failed.fetch_add(1, Ordering::Relaxed);
                    }
                }
                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                let _ = app.emit(
                    "collection-download-progress",
                    CollectionDownloadProgress {
                        done: d,
                        total,
                        skipped: skipped.load(Ordering::Relaxed),
                        failed: failed.load(Ordering::Relaxed),
                        folder: folder_str,
                    },
                );
            }
        })
        .buffer_unordered(3)
        .collect::<Vec<()>>()
        .await;

    Ok(CollectionDownloadProgress {
        done: done.load(Ordering::Relaxed),
        total,
        skipped: skipped.load(Ordering::Relaxed),
        failed: failed.load(Ordering::Relaxed),
        folder: folder_str,
    })
}

#[tauri::command]
async fn autocomplete_tags(
    state: State<'_, AppState>,
    query: String,
    source: Option<String>,
) -> Result<Vec<TagSuggestion>, String> {
    let src = source.unwrap_or_else(|| "rule34".to_string());
    state.client.autocomplete_tags_by_source(&src, &query).await
}

#[tauri::command]
async fn get_settings(state: State<'_, AppState>) -> Result<LocalSettings, String> {
    Ok(storage::load_settings(&state.app_data_dir))
}

#[tauri::command]
async fn save_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: LocalSettings,
) -> Result<(), String> {
    storage::save_settings(&state.app_data_dir, &settings)?;
    let _ = app.emit("settings-updated", &settings);
    Ok(())
}

#[tauri::command]
async fn get_collections(state: State<'_, AppState>) -> Result<Vec<PostCollection>, String> {
    let creds = state.require_creds()?;
    Ok(storage::load_collections(&state.app_data_dir, &creds.user_id))
}

#[tauri::command]
async fn create_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
) -> Result<Vec<PostCollection>, String> {
    let creds = state.require_creds()?;
    let trimmed = name.trim().to_string();
    if trimmed.is_empty() {
        return Err("Collection name cannot be empty.".into());
    }
    let mut cols = storage::load_collections(&state.app_data_dir, &creds.user_id);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    cols.insert(
        0,
        PostCollection {
            id: format!("col_{now}"),
            name: trimmed,
            created_at: now / 1000,
            posts: Vec::new(),
        },
    );
    storage::save_collections(&state.app_data_dir, &creds.user_id, &cols)?;
    let _ = app.emit("collections-updated", &cols);
    Ok(cols)
}

#[tauri::command]
async fn rename_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    collection_id: String,
    name: String,
) -> Result<Vec<PostCollection>, String> {
    let creds = state.require_creds()?;
    let trimmed = name.trim().to_string();
    if trimmed.is_empty() {
        return Err("Collection name cannot be empty.".into());
    }
    let mut cols = storage::load_collections(&state.app_data_dir, &creds.user_id);
    if let Some(col) = cols.iter_mut().find(|c| c.id == collection_id) {
        col.name = trimmed;
    }
    storage::save_collections(&state.app_data_dir, &creds.user_id, &cols)?;
    let _ = app.emit("collections-updated", &cols);
    Ok(cols)
}

#[tauri::command]
async fn delete_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    collection_id: String,
) -> Result<Vec<PostCollection>, String> {
    let creds = state.require_creds()?;
    let mut cols = storage::load_collections(&state.app_data_dir, &creds.user_id);
    cols.retain(|c| c.id != collection_id);
    storage::save_collections(&state.app_data_dir, &creds.user_id, &cols)?;
    let _ = app.emit("collections-updated", &cols);
    Ok(cols)
}

#[tauri::command]
async fn toggle_post_in_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    collection_id: String,
    post: R34Post,
) -> Result<Vec<PostCollection>, String> {
    let creds = state.require_creds()?;
    let mut cols = storage::load_collections(&state.app_data_dir, &creds.user_id);
    if let Some(col) = cols.iter_mut().find(|c| c.id == collection_id) {
        if let Some(pos) = col
            .posts
            .iter()
            .position(|p| p.id == post.id && p.booru == post.booru)
        {
            col.posts.remove(pos);
        } else {
            col.posts.insert(0, post);
        }
    }
    storage::save_collections(&state.app_data_dir, &creds.user_id, &cols)?;
    let _ = app.emit("collections-updated", &cols);
    Ok(cols)
}

#[tauri::command]
async fn import_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    post_ids: Vec<u64>,
) -> Result<Vec<PostCollection>, String> {
    let creds = state.require_creds()?;
    let trimmed = name.trim().to_string();
    let final_name = if trimmed.is_empty() {
        "Imported Collection".to_string()
    } else {
        trimmed
    };
    let posts = state.client.fetch_posts_by_ids(&creds, &post_ids).await?;
    let mut cols = storage::load_collections(&state.app_data_dir, &creds.user_id);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    cols.insert(
        0,
        PostCollection {
            id: format!("col_{now}"),
            name: final_name,
            created_at: now / 1000,
            posts,
        },
    );
    storage::save_collections(&state.app_data_dir, &creds.user_id, &cols)?;
    let _ = app.emit("collections-updated", &cols);
    Ok(cols)
}

#[tauri::command]
async fn list_wd14_models(state: State<'_, AppState>) -> Result<Vec<Wd14ModelInfo>, String> {
    Ok(state.tagger.list_models())
}

#[tauri::command]
async fn download_wd14_model(
    app: AppHandle,
    state: State<'_, AppState>,
    model_id: String,
) -> Result<(), String> {
    state.tagger.download_model(&app, &model_id).await
}

#[tauri::command]
async fn run_wd14_tagger(
    state: State<'_, AppState>,
    model_id: String,
    image_base64: String,
    general_threshold: f32,
    character_threshold: f32,
) -> Result<TaggerPrediction, String> {
    let tagger = Arc::clone(&state.tagger);
    tokio::task::spawn_blocking(move || {
        tagger.predict_from_base64(
            &model_id,
            &image_base64,
            general_threshold,
            character_threshold,
        )
    })
    .await
    .map_err(|e| format!("Erreur thread inférence WD14: {e}"))?
}

#[tauri::command]
async fn pick_watermark_file() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(watermark::pick_image_file)
        .await
        .map_err(|e| format!("Erreur sélection fichier: {e}"))
}

#[tauri::command]
async fn pick_watermark_folder() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(watermark::pick_folder)
        .await
        .map_err(|e| format!("Erreur sélection dossier: {e}"))
}

#[tauri::command]
async fn inspect_watermark_source(
    path: String,
    is_folder: bool,
    index: Option<usize>,
) -> Result<WatermarkSourceInfo, String> {
    let idx = index.unwrap_or(0);
    tokio::task::spawn_blocking(move || watermark::inspect_source(&path, is_folder, idx))
        .await
        .map_err(|e| format!("Erreur inspection source: {e}"))?
}

#[tauri::command]
async fn apply_watermark_batch(
    app: AppHandle,
    req: WatermarkRequest,
) -> Result<WatermarkResult, String> {
    tokio::task::spawn_blocking(move || watermark::apply_batch(&app, req))
        .await
        .map_err(|e| format!("Erreur traitement watermark: {e}"))?
}

#[tauri::command]
fn open_custom_folder(path: String) -> Result<(), String> {
    let p = PathBuf::from(path.trim());
    if p.as_os_str().is_empty() {
        return Err("Chemin de dossier vide.".into());
    }
    open_folder_in_explorer(&p)
}

#[tauri::command]
async fn scan_folder_wd14(
    app: AppHandle,
    state: State<'_, AppState>,
    folder: String,
    model_id: String,
    general_threshold: f32,
    character_threshold: f32,
) -> Result<RenamerScanResult, String> {
    let tagger = state.tagger.clone();
    tokio::task::spawn_blocking(move || {
        renamer::scan_folder(
            &app,
            &tagger,
            &folder,
            &model_id,
            general_threshold,
            character_threshold,
        )
    })
    .await
    .map_err(|e| format!("Erreur thread scan WD14: {e}"))?
}

#[tauri::command]
fn cancel_renamer_scan() {
    renamer::cancel_scan();
}

#[tauri::command]
async fn apply_rename_batch(pairs: Vec<RenamePair>) -> Result<RenameBatchResult, String> {
    tokio::task::spawn_blocking(move || renamer::apply_rename_batch(pairs))
        .await
        .map_err(|e| format!("Erreur thread renommage: {e}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from(".r34-desktop-data"));
            #[cfg(target_os = "ios")]
            let download_dir = app
                .path()
                .document_dir()
                .map(|d| d.join("Rust-34"))
                .unwrap_or_else(|_| app_data_dir.join("downloads"));
            #[cfg(not(target_os = "ios"))]
            let download_dir = app
                .path()
                .download_dir()
                .map(|d| d.join("Rust-34"))
                .unwrap_or_else(|_| app_data_dir.join("downloads"));
            let client = R34Client::new().expect("Impossible d'initialiser le client HTTP");
            let tagger = Arc::new(Wd14Tagger::new(&app_data_dir));
            let saved_creds = storage::load_credentials(&app_data_dir);

            app.manage(AppState {
                app_data_dir,
                download_dir,
                client,
                tagger,
                creds: RwLock::new(saved_creds),
                viewer_state: RwLock::new(ViewerPayload::default()),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_auth_status,
            save_and_verify_credentials,
            open_rule34_account_page,
            open_rule34_upload_page,
            open_post_in_browser,
            open_bug_report_page,
            open_donate_page,
            open_downloads_folder,
            open_data_folder,
            get_app_paths,
            check_for_updates,
            open_release_url,
            open_viewer_window,
            get_viewer_state,
            set_viewer_title,
            viewer_search_tag,
            logout,
            get_account_profile,
            get_my_posts,
            get_my_favorites,
            search_posts,
            count_posts,
            get_random_post,
            download_post_media,
            download_collection_media,
            autocomplete_tags,
            get_settings,
            save_settings,
            get_collections,
            create_collection,
            rename_collection,
            delete_collection,
            toggle_post_in_collection,
            import_collection,
            list_wd14_models,
            download_wd14_model,
            run_wd14_tagger,
            pick_watermark_file,
            pick_watermark_folder,
            inspect_watermark_source,
            apply_watermark_batch,
            open_custom_folder,
            scan_folder_wd14,
            cancel_renamer_scan,
            apply_rename_batch,
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de R34 Desktop");
}
