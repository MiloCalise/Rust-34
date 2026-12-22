use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Credentials {
    pub username: String,
    pub user_id: String,
    pub api_key: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthStatus {
    pub logged_in: bool,
    pub username: String,
    pub user_id: String,
    pub api_verified: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountProfile {
    pub username: String,
    pub user_id: String,
    pub posts_count: usize,
    pub favorites_count: usize,
    pub account_level: String,
}

fn default_booru() -> String {
    "rule34".to_string()
}

fn de_null_i64<'de, D>(deserializer: D) -> Result<i64, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(Option::<i64>::deserialize(deserializer)?.unwrap_or(0))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct R34Post {
    pub id: u64,
    #[serde(default = "default_booru")]
    pub booru: String,
    #[serde(default)]
    pub hash: String,
    #[serde(default, deserialize_with = "de_null_i64")]
    pub score: i64,
    #[serde(default)]
    pub rating: String,
    #[serde(default)]
    pub owner: String,
    #[serde(default)]
    pub tags: String,
    #[serde(default)]
    pub artist_tags: String,
    #[serde(default)]
    pub copyright_tags: String,
    #[serde(default)]
    pub character_tags: String,
    #[serde(default)]
    pub meta_tags: String,
    #[serde(default)]
    pub file_url: String,
    #[serde(default)]
    pub sample_url: String,
    #[serde(default)]
    pub preview_url: String,
    #[serde(default)]
    pub width: u32,
    #[serde(default)]
    pub height: u32,
    #[serde(default)]
    pub source: String,
    #[serde(default, deserialize_with = "de_null_i64")]
    pub change: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagSuggestion {
    pub value: String,
    pub label: String,
    #[serde(default, rename = "type")]
    pub tag_type: String,
}

fn default_language() -> String {
    "en".to_string()
}

fn default_theme_mode() -> String {
    "system".to_string()
}

fn default_accent_color() -> String {
    "purple".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalSettings {
    pub blacklist: Vec<String>,
    pub selected_model_id: String,
    pub general_threshold: f32,
    pub character_threshold: f32,
    #[serde(default = "default_language")]
    pub language: String,
    #[serde(default = "default_theme_mode")]
    pub theme_mode: String,
    #[serde(default = "default_accent_color")]
    pub accent_color: String,
    #[serde(default)]
    pub recent_searches: Vec<String>,
    #[serde(default)]
    pub pinned_tags: Vec<String>,
    #[serde(default)]
    pub gelbooru_user_id: String,
    #[serde(default)]
    pub gelbooru_api_key: String,
    #[serde(default)]
    pub danbooru_username: String,
    #[serde(default)]
    pub danbooru_api_key: String,
}

impl Default for LocalSettings {
    fn default() -> Self {
        Self {
            blacklist: vec![],
            selected_model_id: "wd-swinv2-tagger-v3".to_string(),
            general_threshold: 0.35,
            character_threshold: 0.85,
            language: default_language(),
            theme_mode: default_theme_mode(),
            accent_color: default_accent_color(),
            recent_searches: vec![],
            pinned_tags: vec![],
            gelbooru_user_id: String::new(),
            gelbooru_api_key: String::new(),
            danbooru_username: String::new(),
            danbooru_api_key: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Wd14ModelInfo {
    pub id: String,
    pub name: String,
    pub repo: String,
    pub description: String,
    pub approx_size_mb: u32,
    pub downloaded: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadProgressEvent {
    pub model_id: String,
    pub file: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictedTag {
    pub name: String,
    pub confidence: f32,
    /// "general" | "character" | "rating"
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaggerPrediction {
    pub model_id: String,
    pub suggested_rating: String,
    pub rating_scores: Vec<PredictedTag>,
    pub character_tags: Vec<PredictedTag>,
    pub general_tags: Vec<PredictedTag>,
    pub elapsed_ms: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ViewerPayload {
    pub posts: Vec<R34Post>,
    pub index: usize,
    #[serde(default)]
    pub query: String,
    #[serde(default)]
    pub media_filter: String,
    #[serde(default)]
    pub page: u32,
    #[serde(default)]
    pub limit: u32,
    #[serde(default)]
    pub collection_mode: bool,
    #[serde(default)]
    pub start_auto: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostCollection {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub created_at: u64,
    #[serde(default)]
    pub posts: Vec<R34Post>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollectionDownloadProgress {
    pub done: usize,
    pub total: usize,
    pub skipped: usize,
    pub failed: usize,
    pub folder: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub release_name: String,
    pub release_notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatermarkSourceInfo {
    pub path: String,
    pub is_folder: bool,
    pub total_images: usize,
    pub sample_index: usize,
    pub sample_path: String,
    pub sample_name: String,
    pub sample_data_url: String,
    pub sample_width: u32,
    pub sample_height: u32,
    pub default_output_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatermarkRequest {
    pub source_path: String,
    pub is_folder: bool,
    pub output_dir: String,
    pub overlay_png_base64: String,
    pub opacity: f32,
    pub scale_percent: f32,
    pub position: String,
    pub margin_percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatermarkProgressEvent {
    pub done: usize,
    pub total: usize,
    pub current_file: String,
    pub failed: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatermarkResult {
    pub processed: usize,
    pub failed: usize,
    pub output_dir: String,
    pub elapsed_ms: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenamerScanItem {
    pub path: String,
    pub file_name: String,
    pub ext: String,
    pub thumb_data_url: String,
    pub character_tags: Vec<String>,
    pub general_tags: Vec<String>,
    pub rating: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenamerScanProgress {
    pub done: usize,
    pub total: usize,
    pub current_file: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenamerScanResult {
    pub folder: String,
    pub items: Vec<RenamerScanItem>,
    pub cancelled: bool,
    pub elapsed_ms: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenamePair {
    pub old_path: String,
    pub new_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenameAppliedPair {
    pub old_path: String,
    pub new_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenameBatchResult {
    pub renamed: usize,
    pub skipped: usize,
    pub failed: usize,
    pub errors: Vec<String>,
    pub applied: Vec<RenameAppliedPair>,
}
