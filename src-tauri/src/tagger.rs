#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod imp {
use crate::models::{DownloadProgressEvent, PredictedTag, TaggerPrediction, Wd14ModelInfo};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use futures_util::StreamExt;
use image::{imageops::FilterType, DynamicImage, GenericImageView, Rgba, RgbaImage};
use ndarray::Array4;
use ort::session::Session;
use ort::value::Tensor;
use reqwest::Client;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

const INPUT_SIZE: u32 = 448;

struct ModelSpec {
    id: &'static str,
    name: &'static str,
    repo: &'static str,
    description: &'static str,
    approx_size_mb: u32,
}

const CATALOG: &[ModelSpec] = &[
    ModelSpec {
        id: "wd-swinv2-tagger-v3",
        name: "WD SwinV2 Tagger v3",
        repo: "SmilingWolf/wd-swinv2-tagger-v3",
        description: "Meilleur équilibre précision / vitesse (recommandé)",
        approx_size_mb: 446,
    },
    ModelSpec {
        id: "wd-convnext-tagger-v3",
        name: "WD ConvNeXt Tagger v3",
        repo: "SmilingWolf/wd-convnext-tagger-v3",
        description: "Plus rapide sur CPU, très fiable sur les tags généraux",
        approx_size_mb: 377,
    },
    ModelSpec {
        id: "wd-eva02-large-tagger-v3",
        name: "WD EVA02 Large Tagger v3",
        repo: "SmilingWolf/wd-eva02-large-tagger-v3",
        description: "Précision maximale (modèle lourd, plus lent sur CPU)",
        approx_size_mb: 1260,
    },
];

#[derive(Clone)]
struct CsvTag {
    name: String,
    category: u8,
}

struct LoadedModel {
    model_id: String,
    session: Session,
    tags: Vec<CsvTag>,
}

pub struct Wd14Tagger {
    models_root: PathBuf,
    loaded: Mutex<Option<LoadedModel>>,
}

impl Wd14Tagger {
    pub fn new(app_data_dir: &Path) -> Self {
        Self {
            models_root: app_data_dir.join("models"),
            loaded: Mutex::new(None),
        }
    }

    fn model_dir(&self, model_id: &str) -> PathBuf {
        self.models_root.join(model_id)
    }

    fn is_downloaded(&self, model_id: &str) -> bool {
        let dir = self.model_dir(model_id);
        dir.join("model.onnx").exists() && dir.join("selected_tags.csv").exists()
    }

    pub fn list_models(&self) -> Vec<Wd14ModelInfo> {
        CATALOG
            .iter()
            .map(|spec| Wd14ModelInfo {
                id: spec.id.to_string(),
                name: spec.name.to_string(),
                repo: spec.repo.to_string(),
                description: spec.description.to_string(),
                approx_size_mb: spec.approx_size_mb,
                downloaded: self.is_downloaded(spec.id),
            })
            .collect()
    }

    pub async fn download_model(&self, app: &AppHandle, model_id: &str) -> Result<(), String> {
        let spec = CATALOG
            .iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| format!("Modèle inconnu: {model_id}"))?;

        let dir = self.model_dir(model_id);
        fs::create_dir_all(&dir).map_err(|e| format!("Création dossier modèle: {e}"))?;

        let client = Client::builder()
            .connect_timeout(std::time::Duration::from_secs(20))
            .build()
            .map_err(|e| format!("Init client téléchargement: {e}"))?;
        for filename in ["selected_tags.csv", "model.onnx"] {
            let url = format!(
                "https://huggingface.co/{}/resolve/main/{}",
                spec.repo, filename
            );
            let target = dir.join(filename);
            let tmp = dir.join(format!("{filename}.part"));

            let resp = client
                .get(&url)
                .send()
                .await
                .map_err(|e| format!("Téléchargement {filename}: {e}"))?;

            if !resp.status().is_success() {
                return Err(format!(
                    "Échec téléchargement {filename} (HTTP {})",
                    resp.status()
                ));
            }

            let total_bytes = resp.content_length().unwrap_or(0);
            let mut file = File::create(&tmp).map_err(|e| format!("Création {filename}: {e}"))?;
            let mut stream = resp.bytes_stream();
            let mut downloaded_bytes: u64 = 0;
            let mut last_emit = Instant::now();

            while let Some(chunk) = stream.next().await {
                let bytes = chunk.map_err(|e| format!("Flux {filename}: {e}"))?;
                file.write_all(&bytes)
                    .map_err(|e| format!("Écriture {filename}: {e}"))?;
                downloaded_bytes += bytes.len() as u64;

                if last_emit.elapsed().as_millis() >= 150 || downloaded_bytes == total_bytes {
                    let percent = if total_bytes > 0 {
                        (downloaded_bytes as f32 / total_bytes as f32) * 100.0
                    } else {
                        0.0
                    };
                    let _ = app.emit(
                        "tagger-download-progress",
                        DownloadProgressEvent {
                            model_id: model_id.to_string(),
                            file: filename.to_string(),
                            downloaded_bytes,
                            total_bytes,
                            percent,
                        },
                    );
                    last_emit = Instant::now();
                }
            }

            file.flush().map_err(|e| format!("Flush {filename}: {e}"))?;
            drop(file);
            fs::rename(&tmp, &target).map_err(|e| format!("Finalisation {filename}: {e}"))?;
        }

        // Clear cached session so the newly downloaded model is loaded cleanly
        if let Ok(mut guard) = self.loaded.lock() {
            if guard.as_ref().map(|m| m.model_id.as_str()) == Some(model_id) {
                *guard = None;
            }
        }

        Ok(())
    }

    pub fn predict_from_base64(
        &self,
        model_id: &str,
        image_base64: &str,
        general_threshold: f32,
        character_threshold: f32,
    ) -> Result<TaggerPrediction, String> {
        let clean_b64 = image_base64
            .split_once(",")
            .map(|(_, b)| b)
            .unwrap_or(image_base64);
        let raw_bytes = BASE64
            .decode(clean_b64.trim())
            .map_err(|e| format!("Décodage image base64: {e}"))?;
        let img = image::load_from_memory(&raw_bytes)
            .map_err(|e| format!("Décodage image (PNG/JPG/WebP/GIF): {e}"))?;
        self.predict_from_image(model_id, &img, general_threshold, character_threshold)
    }

    pub fn predict_from_image(
        &self,
        model_id: &str,
        img: &DynamicImage,
        general_threshold: f32,
        character_threshold: f32,
    ) -> Result<TaggerPrediction, String> {
        let start = Instant::now();

        if !self.is_downloaded(model_id) {
            return Err(format!(
                "Le modèle {model_id} n'est pas encore téléchargé. Clique sur « Télécharger » d'abord."
            ));
        }

        let input_array = preprocess_wd14_image(img);

        let mut guard = self
            .loaded
            .lock()
            .map_err(|_| "Verrou interne tagger corrompu".to_string())?;

        let needs_load = guard
            .as_ref()
            .map(|m| m.model_id.as_str() != model_id)
            .unwrap_or(true);

        if needs_load {
            let dir = self.model_dir(model_id);
            let tags = load_selected_tags(&dir.join("selected_tags.csv"))?;
            let env = ort::init()
                .with_name("r34-desktop")
                .build()
                .map_err(|e| format!("Init environnement ONNX Runtime: {e}"))?;
            let threads = std::thread::available_parallelism()
                .map(|n| n.get().clamp(2, 8))
                .unwrap_or(4);
            let session = Session::builder(&env)
                .map_err(|e| format!("Init ONNX Runtime: {e}"))?
                .with_intra_threads(threads)
                .map_err(|e| format!("Config threads ONNX: {e}"))?
                .commit_from_file(dir.join("model.onnx"))
                .map_err(|e| format!("Chargement model.onnx: {e}"))?;

            *guard = Some(LoadedModel {
                model_id: model_id.to_string(),
                session,
                tags,
            });
        }

        let loaded = guard.as_mut().unwrap();
        let input_tensor = Tensor::from_array(input_array)
            .map_err(|e| format!("Création tenseur ONNX: {e}"))?;

        let outputs = loaded
            .session
            .run(ort::inputs![input_tensor])
            .map_err(|e| format!("Inférence ONNX: {e}"))?;

        let (_shape, probs) = outputs[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| format!("Extraction probabilités ONNX: {e}"))?;

        let mut rating_scores = Vec::new();
        let mut character_tags = Vec::new();
        let mut general_tags = Vec::new();

        for (tag, &prob) in loaded.tags.iter().zip(probs.iter()) {
            match tag.category {
                9 => {
                    rating_scores.push(PredictedTag {
                        name: tag.name.clone(),
                        confidence: prob,
                        category: "rating".to_string(),
                    });
                }
                4 if prob >= character_threshold => {
                    character_tags.push(PredictedTag {
                        name: tag.name.clone(),
                        confidence: prob,
                        category: "character".to_string(),
                    });
                }
                0 if prob >= general_threshold => {
                    general_tags.push(PredictedTag {
                        name: tag.name.clone(),
                        confidence: prob,
                        category: "general".to_string(),
                    });
                }
                _ => {}
            }
        }

        rating_scores.sort_by(|a, b| b.confidence.total_cmp(&a.confidence));
        character_tags.sort_by(|a, b| b.confidence.total_cmp(&a.confidence));
        general_tags.sort_by(|a, b| b.confidence.total_cmp(&a.confidence));

        let suggested_rating = match rating_scores.first().map(|r| r.name.as_str()) {
            Some("general") | Some("sensitive") | Some("questionable") => "q".to_string(),
            _ => "e".to_string(),
        };

        Ok(TaggerPrediction {
            model_id: model_id.to_string(),
            suggested_rating,
            rating_scores,
            character_tags,
            general_tags,
            elapsed_ms: start.elapsed().as_millis(),
        })
    }
}

fn load_selected_tags(csv_path: &Path) -> Result<Vec<CsvTag>, String> {
    let mut rdr = csv::Reader::from_path(csv_path)
        .map_err(|e| format!("Ouverture selected_tags.csv: {e}"))?;
    let mut tags = Vec::new();
    for result in rdr.records() {
        let rec = result.map_err(|e| format!("Lecture ligne CSV: {e}"))?;
        let name = rec.get(1).unwrap_or("").trim().to_string();
        let category: u8 = rec.get(2).unwrap_or("0").trim().parse().unwrap_or(0);
        tags.push(CsvTag { name, category });
    }
    Ok(tags)
}

/// Official WD14 preprocessing:
/// 1) Alpha-composite on white background
/// 2) Pad to square with white pixels
/// 3) Resize to 448x448
/// 4) Convert RGB -> BGR float32 in [0.0, 255.0], layout NHWC [1, 448, 448, 3]
fn preprocess_wd14_image(img: &DynamicImage) -> Array4<f32> {
    let (w, h) = img.dimensions();
    let max_dim = w.max(h);

    let mut square = RgbaImage::from_pixel(max_dim, max_dim, Rgba([255, 255, 255, 255]));
    let offset_x = (max_dim - w) / 2;
    let offset_y = (max_dim - h) / 2;

    let rgba = img.to_rgba8();
    for (x, y, px) in rgba.enumerate_pixels() {
        let alpha = px[3] as f32 / 255.0;
        let inv = 1.0 - alpha;
        let r = (px[0] as f32 * alpha + 255.0 * inv).round() as u8;
        let g = (px[1] as f32 * alpha + 255.0 * inv).round() as u8;
        let b = (px[2] as f32 * alpha + 255.0 * inv).round() as u8;
        square.put_pixel(x + offset_x, y + offset_y, Rgba([r, g, b, 255]));
    }

    let resized = image::imageops::resize(&square, INPUT_SIZE, INPUT_SIZE, FilterType::CatmullRom);
    let mut tensor = Array4::<f32>::zeros((1, INPUT_SIZE as usize, INPUT_SIZE as usize, 3));

    for (x, y, px) in resized.enumerate_pixels() {
        // BGR order in [0..255]
        tensor[[0, y as usize, x as usize, 0]] = px[2] as f32;
        tensor[[0, y as usize, x as usize, 1]] = px[1] as f32;
        tensor[[0, y as usize, x as usize, 2]] = px[0] as f32;
    }

    tensor
}
}

#[cfg(any(target_os = "android", target_os = "ios"))]
mod imp {
    use crate::models::{TaggerPrediction, Wd14ModelInfo};
    use std::path::Path;
    use tauri::AppHandle;

    pub struct Wd14Tagger;

    impl Wd14Tagger {
        pub fn new(_app_data_dir: &Path) -> Self {
            Self
        }

        pub fn list_models(&self) -> Vec<Wd14ModelInfo> {
            Vec::new()
        }

        pub async fn download_model(
            &self,
            _app: &AppHandle,
            _model_id: &str,
        ) -> Result<(), String> {
            Err("Local WD14 AI models are available on desktop (Windows / macOS / Linux) only.".into())
        }

        pub fn predict_from_base64(
            &self,
            _model_id: &str,
            _image_base64: &str,
            _general_threshold: f32,
            _character_threshold: f32,
        ) -> Result<TaggerPrediction, String> {
            Err("Local WD14 AI tagging is available on desktop (Windows / macOS / Linux) only.".into())
        }
    }
}

pub use imp::Wd14Tagger;
