#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod imp {
    use crate::models::{
        RenameAppliedPair, RenameBatchResult, RenamePair, RenamerScanItem, RenamerScanProgress,
        RenamerScanResult,
    };
    use crate::tagger::Wd14Tagger;
    use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
    use image::codecs::jpeg::JpegEncoder;
    use image::DynamicImage;
    use std::fs;
    use std::io::Cursor;
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Instant;
    use tauri::{AppHandle, Emitter};

    const SUPPORTED_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp"];
    static CANCEL_FLAG: AtomicBool = AtomicBool::new(false);

    pub fn cancel_scan() {
        CANCEL_FLAG.store(true, Ordering::SeqCst);
    }

    fn is_supported_image(path: &Path) -> bool {
        path.is_file()
            && path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| SUPPORTED_EXTS.contains(&e.to_ascii_lowercase().as_str()))
                .unwrap_or(false)
    }

    fn make_thumb_data_url(img: &DynamicImage) -> String {
        let thumb = img.thumbnail(96, 96);
        let rgb = thumb.to_rgb8();
        let mut buf = Cursor::new(Vec::new());
        let mut enc = JpegEncoder::new_with_quality(&mut buf, 78);
        if enc.encode_image(&rgb).is_ok() {
            format!("data:image/jpeg;base64,{}", BASE64.encode(buf.into_inner()))
        } else {
            String::new()
        }
    }

    /// Sanitize a filename (not a path) for Windows / macOS / Linux safety.
    fn sanitize_filename(raw: &str) -> String {
        let trimmed = raw.trim();
        let mut out = String::with_capacity(trimmed.len());
        for ch in trimmed.chars() {
            if matches!(
                ch,
                '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' | '\0'..='\x1f'
            ) {
                out.push('_');
            } else {
                out.push(ch);
            }
        }
        // Trim trailing spaces and dots (disallowed on Windows)
        let cleaned = out.trim().trim_end_matches(['.', ' ']).to_string();
        // Enforce safe max filename length (~180 chars)
        if cleaned.chars().count() > 180 {
            cleaned.chars().take(180).collect()
        } else {
            cleaned
        }
    }

    pub fn scan_folder(
        app: &AppHandle,
        tagger: &Wd14Tagger,
        folder: &str,
        model_id: &str,
        general_threshold: f32,
        character_threshold: f32,
    ) -> Result<RenamerScanResult, String> {
        CANCEL_FLAG.store(false, Ordering::SeqCst);
        let start = Instant::now();
        let dir = PathBuf::from(folder.trim());
        if !dir.is_dir() {
            return Err("Le dossier sélectionné n'existe pas.".into());
        }

        let mut files: Vec<PathBuf> = fs::read_dir(&dir)
            .map_err(|e| format!("Lecture dossier impossible: {e}"))?
            .filter_map(|e| e.ok().map(|entry| entry.path()))
            .filter(|p| is_supported_image(p))
            .collect();
        files.sort();

        if files.is_empty() {
            return Err(
                "Aucune image supportée (.png, .jpg, .jpeg, .webp) dans ce dossier.".into(),
            );
        }

        let total = files.len();
        let mut items = Vec::with_capacity(total);
        let mut cancelled = false;

        for (idx, path) in files.iter().enumerate() {
            if CANCEL_FLAG.load(Ordering::SeqCst) {
                cancelled = true;
                break;
            }

            let file_name = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("image")
                .to_string();
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("jpg")
                .to_ascii_lowercase();

            let _ = app.emit(
                "renamer-scan-progress",
                RenamerScanProgress {
                    done: idx,
                    total,
                    current_file: file_name.clone(),
                },
            );

            match image::open(path) {
                Ok(img) => {
                    let thumb_data_url = make_thumb_data_url(&img);
                    match tagger.predict_from_image(
                        model_id,
                        &img,
                        general_threshold,
                        character_threshold,
                    ) {
                        Ok(pred) => {
                            let rating = match pred
                                .rating_scores
                                .first()
                                .map(|r| r.name.as_str())
                            {
                                Some("general") => "safe".to_string(),
                                Some("sensitive") | Some("questionable") => {
                                    "questionable".to_string()
                                }
                                _ => "explicit".to_string(),
                            };
                            let character_tags: Vec<String> = pred
                                .character_tags
                                .into_iter()
                                .take(5)
                                .map(|t| t.name)
                                .collect();
                            let general_tags: Vec<String> = pred
                                .general_tags
                                .into_iter()
                                .take(30)
                                .map(|t| t.name)
                                .collect();

                            items.push(RenamerScanItem {
                                path: path.to_string_lossy().to_string(),
                                file_name,
                                ext,
                                thumb_data_url,
                                character_tags,
                                general_tags,
                                rating,
                                error: None,
                            });
                        }
                        Err(e) => {
                            // If model is missing, abort immediately with clear error
                            if e.contains("pas encore téléchargé") {
                                return Err(e);
                            }
                            items.push(RenamerScanItem {
                                path: path.to_string_lossy().to_string(),
                                file_name,
                                ext,
                                thumb_data_url,
                                character_tags: vec![],
                                general_tags: vec![],
                                rating: String::new(),
                                error: Some(e),
                            });
                        }
                    }
                }
                Err(e) => {
                    items.push(RenamerScanItem {
                        path: path.to_string_lossy().to_string(),
                        file_name,
                        ext,
                        thumb_data_url: String::new(),
                        character_tags: vec![],
                        general_tags: vec![],
                        rating: String::new(),
                        error: Some(format!("Lecture image impossible: {e}")),
                    });
                }
            }

            let _ = app.emit(
                "renamer-scan-progress",
                RenamerScanProgress {
                    done: idx + 1,
                    total,
                    current_file: String::new(),
                },
            );
        }

        Ok(RenamerScanResult {
            folder: dir.to_string_lossy().to_string(),
            items,
            cancelled,
            elapsed_ms: start.elapsed().as_millis(),
        })
    }

    fn unique_target_path(parent: &Path, desired_name: &str) -> PathBuf {
        let candidate = parent.join(desired_name);
        if !candidate.exists() {
            return candidate;
        }
        let p = Path::new(desired_name);
        let stem = p
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("image");
        let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
        for i in 1..10_000usize {
            let alt = if ext.is_empty() {
                format!("{stem}_{i}")
            } else {
                format!("{stem}_{i}.{ext}")
            };
            let alt_path = parent.join(&alt);
            if !alt_path.exists() {
                return alt_path;
            }
        }
        candidate
    }

    /// 2-phase safe batch rename:
    /// Phase 1: move each changed file to a unique temporary name in its parent directory.
    /// Phase 2: move each temp file to its sanitized final name (auto-deduplicating if target exists).
    pub fn apply_rename_batch(pairs: Vec<RenamePair>) -> Result<RenameBatchResult, String> {
        let pid = std::process::id();
        let mut staged: Vec<(PathBuf, PathBuf, String)> = Vec::new();
        let mut skipped = 0usize;
        let mut failed = 0usize;
        let mut errors: Vec<String> = Vec::new();

        for (idx, pair) in pairs.into_iter().enumerate() {
            let old_path = PathBuf::from(pair.old_path.trim());
            if !old_path.is_file() {
                failed += 1;
                errors.push(format!("Fichier introuvable: {}", old_path.display()));
                continue;
            }
            let Some(parent) = old_path.parent() else {
                failed += 1;
                errors.push(format!("Dossier parent introuvable: {}", old_path.display()));
                continue;
            };
            let clean_name = sanitize_filename(&pair.new_name);
            if clean_name.is_empty() {
                skipped += 1;
                continue;
            }
            let orig_name = old_path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("");
            if orig_name == clean_name {
                skipped += 1;
                continue;
            }

            let tmp_name = format!(".__r34_ren_{pid}_{idx}.tmp");
            let tmp_path = parent.join(tmp_name);
            match fs::rename(&old_path, &tmp_path) {
                Ok(()) => staged.push((old_path, tmp_path, clean_name)),
                Err(e) => {
                    failed += 1;
                    errors.push(format!("Renommage {} échoué: {e}", orig_name));
                }
            }
        }

        let mut applied: Vec<RenameAppliedPair> = Vec::with_capacity(staged.len());
        let mut renamed = 0usize;

        for (old_path, tmp_path, clean_name) in staged {
            let parent = old_path.parent().unwrap_or_else(|| Path::new("."));
            let final_path = unique_target_path(parent, &clean_name);
            match fs::rename(&tmp_path, &final_path) {
                Ok(()) => {
                    renamed += 1;
                    applied.push(RenameAppliedPair {
                        old_path: old_path.to_string_lossy().to_string(),
                        new_path: final_path.to_string_lossy().to_string(),
                    });
                }
                Err(e) => {
                    // Best-effort rollback of this file
                    let _ = fs::rename(&tmp_path, &old_path);
                    failed += 1;
                    errors.push(format!("Finalisation {} échouée: {e}", clean_name));
                }
            }
        }

        Ok(RenameBatchResult {
            renamed,
            skipped,
            failed,
            errors,
            applied,
        })
    }
}

#[cfg(any(target_os = "android", target_os = "ios"))]
mod imp {
    use crate::models::{RenameBatchResult, RenamePair, RenamerScanResult};
    use crate::tagger::Wd14Tagger;
    use tauri::AppHandle;

    pub fn cancel_scan() {}

    pub fn scan_folder(
        _app: &AppHandle,
        _tagger: &Wd14Tagger,
        _folder: &str,
        _model_id: &str,
        _general_threshold: f32,
        _character_threshold: f32,
    ) -> Result<RenamerScanResult, String> {
        Err("AI Batch Renamer is available on desktop only.".into())
    }

    pub fn apply_rename_batch(_pairs: Vec<RenamePair>) -> Result<RenameBatchResult, String> {
        Err("AI Batch Renamer is available on desktop only.".into())
    }
}

pub use imp::{apply_rename_batch, cancel_scan, scan_folder};
