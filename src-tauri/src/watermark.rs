#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod imp {
    use crate::models::{
        WatermarkProgressEvent, WatermarkRequest, WatermarkResult, WatermarkSourceInfo,
    };
    use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
    use image::codecs::jpeg::JpegEncoder;
    use image::{imageops::FilterType, DynamicImage, GenericImageView, ImageFormat, RgbaImage};
    use std::fs::{self, File};
    use std::io::{BufWriter, Cursor};
    use std::path::{Path, PathBuf};
    use std::time::Instant;
    use tauri::{AppHandle, Emitter};

    const SUPPORTED_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp"];

    fn is_supported_image(path: &Path) -> bool {
        path.is_file()
            && path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| SUPPORTED_EXTS.contains(&e.to_ascii_lowercase().as_str()))
                .unwrap_or(false)
    }

    fn collect_images(source: &Path, is_folder: bool) -> Result<Vec<PathBuf>, String> {
        if is_folder {
            if !source.is_dir() {
                return Err("Le dossier sélectionné n'existe pas.".into());
            }
            let mut files: Vec<PathBuf> = fs::read_dir(source)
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
            Ok(files)
        } else {
            if !is_supported_image(source) {
                return Err(
                    "Fichier non supporté. Formats acceptés : PNG, JPG, JPEG, WebP.".into(),
                );
            }
            Ok(vec![source.to_path_buf()])
        }
    }

    fn default_output_for(source: &Path, is_folder: bool) -> PathBuf {
        if is_folder {
            source.join("watermarked")
        } else {
            source
                .parent()
                .unwrap_or_else(|| Path::new("."))
                .join("watermarked")
        }
    }

    fn make_preview_data_url(img: &DynamicImage) -> Result<String, String> {
        let max_dim = 1280u32;
        let preview = if img.width() > max_dim || img.height() > max_dim {
            img.resize(max_dim, max_dim, FilterType::Triangle)
        } else {
            img.clone()
        };
        let mut buf = Cursor::new(Vec::new());
        preview
            .write_to(&mut buf, ImageFormat::Png)
            .map_err(|e| format!("Encodage aperçu PNG: {e}"))?;
        let b64 = BASE64.encode(buf.into_inner());
        Ok(format!("data:image/png;base64,{b64}"))
    }

    pub fn pick_image_file() -> Option<String> {
        rfd::FileDialog::new()
            .add_filter("Images", &["png", "jpg", "jpeg", "webp"])
            .pick_file()
            .map(|p| p.to_string_lossy().to_string())
    }

    pub fn pick_folder() -> Option<String> {
        rfd::FileDialog::new()
            .pick_folder()
            .map(|p| p.to_string_lossy().to_string())
    }

    pub fn inspect_source(
        path_str: &str,
        is_folder: bool,
        index: usize,
    ) -> Result<WatermarkSourceInfo, String> {
        let source = PathBuf::from(path_str.trim());
        let files = collect_images(&source, is_folder)?;
        let safe_idx = index.min(files.len().saturating_sub(1));
        let sample_path = &files[safe_idx];
        let sample_img =
            image::open(sample_path).map_err(|e| format!("Impossible d'ouvrir l'image: {e}"))?;
        let (w, h) = sample_img.dimensions();
        let sample_data_url = make_preview_data_url(&sample_img)?;
        let sample_name = sample_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("image")
            .to_string();
        let default_output_dir = default_output_for(&source, is_folder)
            .to_string_lossy()
            .to_string();

        Ok(WatermarkSourceInfo {
            path: source.to_string_lossy().to_string(),
            is_folder,
            total_images: files.len(),
            sample_index: safe_idx,
            sample_path: sample_path.to_string_lossy().to_string(),
            sample_name,
            sample_data_url,
            sample_width: w,
            sample_height: h,
            default_output_dir,
        })
    }

    fn decode_overlay_png(b64_raw: &str) -> Result<DynamicImage, String> {
        let clean = b64_raw
            .split_once(',')
            .map(|(_, data)| data)
            .unwrap_or(b64_raw)
            .trim();
        let bytes = BASE64
            .decode(clean)
            .map_err(|e| format!("Watermark base64 invalide: {e}"))?;
        image::load_from_memory(&bytes)
            .map_err(|e| format!("Impossible de décoder le watermark PNG: {e}"))
    }

    fn compute_position(
        img_w: u32,
        img_h: u32,
        wm_w: u32,
        wm_h: u32,
        margin: u32,
        position: &str,
    ) -> (u32, u32) {
        let max_x = img_w.saturating_sub(wm_w);
        let max_y = img_h.saturating_sub(wm_h);
        let m_x = margin.min(max_x);
        let m_y = margin.min(max_y);

        let x = match position {
            "top-left" | "middle-left" | "bottom-left" => m_x,
            "top-center" | "center" | "bottom-center" => max_x / 2,
            _ => max_x.saturating_sub(m_x),
        };
        let y = match position {
            "top-left" | "top-center" | "top-right" => m_y,
            "middle-left" | "center" | "middle-right" => max_y / 2,
            _ => max_y.saturating_sub(m_y),
        };
        (x, y)
    }

    fn alpha_composite(base: &mut RgbaImage, overlay: &RgbaImage, ox: u32, oy: u32, opacity: f32) {
        let (bw, bh) = base.dimensions();
        let (ow, oh) = overlay.dimensions();
        let op = opacity.clamp(0.0, 1.0);

        for y in 0..oh {
            let ty = oy + y;
            if ty >= bh {
                break;
            }
            for x in 0..ow {
                let tx = ox + x;
                if tx >= bw {
                    break;
                }
                let src = overlay.get_pixel(x, y).0;
                let sa = (src[3] as f32 / 255.0) * op;
                if sa <= 0.0001 {
                    continue;
                }
                let dst_px = base.get_pixel_mut(tx, ty);
                let dst = dst_px.0;
                let da = dst[3] as f32 / 255.0;
                let out_a = sa + da * (1.0 - sa);

                if out_a <= 0.0001 {
                    dst_px.0 = [0, 0, 0, 0];
                } else {
                    let inv = 1.0 - sa;
                    let r = ((src[0] as f32 * sa + dst[0] as f32 * da * inv) / out_a)
                        .round()
                        .clamp(0.0, 255.0) as u8;
                    let g = ((src[1] as f32 * sa + dst[1] as f32 * da * inv) / out_a)
                        .round()
                        .clamp(0.0, 255.0) as u8;
                    let b = ((src[2] as f32 * sa + dst[2] as f32 * da * inv) / out_a)
                        .round()
                        .clamp(0.0, 255.0) as u8;
                    let a = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
                    dst_px.0 = [r, g, b, a];
                }
            }
        }
    }

    fn save_output_image(rgba: RgbaImage, original_path: &Path, out_path: &Path) -> Result<(), String> {
        let ext = original_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("png")
            .to_ascii_lowercase();

        match ext.as_str() {
            "jpg" | "jpeg" => {
                let rgb = DynamicImage::ImageRgba8(rgba).to_rgb8();
                let file = File::create(out_path)
                    .map_err(|e| format!("Création fichier {}: {e}", out_path.display()))?;
                let mut writer = BufWriter::new(file);
                let mut enc = JpegEncoder::new_with_quality(&mut writer, 95);
                enc.encode_image(&rgb)
                    .map_err(|e| format!("Encodage JPEG: {e}"))?;
            }
            "webp" => {
                DynamicImage::ImageRgba8(rgba)
                    .save_with_format(out_path, ImageFormat::WebP)
                    .map_err(|e| format!("Encodage WebP: {e}"))?;
            }
            _ => {
                rgba.save_with_format(out_path, ImageFormat::Png)
                    .map_err(|e| format!("Encodage PNG: {e}"))?;
            }
        }
        Ok(())
    }

    pub fn apply_batch(app: &AppHandle, req: WatermarkRequest) -> Result<WatermarkResult, String> {
        let start = Instant::now();
        let source = PathBuf::from(req.source_path.trim());
        let files = collect_images(&source, req.is_folder)?;
        let overlay_src = decode_overlay_png(&req.overlay_png_base64)?;
        let (ov_orig_w, ov_orig_h) = overlay_src.dimensions();
        if ov_orig_w == 0 || ov_orig_h == 0 {
            return Err("Le watermark est vide.".into());
        }

        let out_dir = if req.output_dir.trim().is_empty() {
            default_output_for(&source, req.is_folder)
        } else {
            PathBuf::from(req.output_dir.trim())
        };
        fs::create_dir_all(&out_dir)
            .map_err(|e| format!("Création du dossier de sortie impossible: {e}"))?;

        let opacity = req.opacity.clamp(0.05, 1.0);
        let scale_ratio = (req.scale_percent.clamp(5.0, 85.0)) / 100.0;
        let margin_ratio = (req.margin_percent.clamp(0.0, 20.0)) / 100.0;
        let total = files.len();
        let mut processed = 0usize;
        let mut failed = 0usize;

        for (idx, file_path) in files.iter().enumerate() {
            let fname = file_path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("image.png")
                .to_string();

            let res = (|| -> Result<(), String> {
                let mut base = image::open(file_path)
                    .map_err(|e| format!("Ouverture {fname}: {e}"))?
                    .to_rgba8();
                let (bw, bh) = base.dimensions();
                if bw == 0 || bh == 0 {
                    return Err("Image vide".into());
                }

                // Target width = scale_ratio * image_width, capped so height <= 80% of image_height
                let mut target_w = ((bw as f32) * scale_ratio).round().max(8.0);
                let aspect = (ov_orig_h as f32) / (ov_orig_w as f32);
                let mut target_h = (target_w * aspect).round().max(4.0);
                let max_h = (bh as f32) * 0.80;
                if target_h > max_h {
                    target_h = max_h.max(4.0);
                    target_w = (target_h / aspect).round().max(8.0);
                }

                let resized_overlay = overlay_src
                    .resize_exact(target_w as u32, target_h as u32, FilterType::Lanczos3)
                    .to_rgba8();

                let margin_px = ((bw.min(bh) as f32) * margin_ratio).round() as u32;
                let (ox, oy) = compute_position(
                    bw,
                    bh,
                    resized_overlay.width(),
                    resized_overlay.height(),
                    margin_px,
                    &req.position,
                );

                alpha_composite(&mut base, &resized_overlay, ox, oy, opacity);

                let out_path = out_dir.join(&fname);
                save_output_image(base, file_path, &out_path)
            })();

            if res.is_ok() {
                processed += 1;
            } else {
                failed += 1;
            }

            let _ = app.emit(
                "watermark-progress",
                WatermarkProgressEvent {
                    done: idx + 1,
                    total,
                    current_file: fname,
                    failed,
                },
            );
        }

        Ok(WatermarkResult {
            processed,
            failed,
            output_dir: out_dir.to_string_lossy().to_string(),
            elapsed_ms: start.elapsed().as_millis(),
        })
    }
}

#[cfg(any(target_os = "android", target_os = "ios"))]
mod imp {
    use crate::models::{WatermarkRequest, WatermarkResult, WatermarkSourceInfo};
    use tauri::AppHandle;

    pub fn pick_image_file() -> Option<String> {
        None
    }

    pub fn pick_folder() -> Option<String> {
        None
    }

    pub fn inspect_source(
        _path: &str,
        _is_folder: bool,
        _index: usize,
    ) -> Result<WatermarkSourceInfo, String> {
        Err("Watermark Generator is only available on Desktop.".into())
    }

    pub fn apply_batch(_app: &AppHandle, _req: WatermarkRequest) -> Result<WatermarkResult, String> {
        Err("Watermark Generator is only available on Desktop.".into())
    }
}

pub use imp::{apply_batch, inspect_source, pick_folder, pick_image_file};
