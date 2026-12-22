export interface Credentials {
  username: string;
  user_id: string;
  api_key: string;
}

export interface AuthStatus {
  logged_in: boolean;
  username: string;
  user_id: string;
  api_verified: boolean;
  message: string;
}

export interface AccountProfile {
  username: string;
  user_id: string;
  posts_count: number;
  favorites_count: number;
  account_level: string;
}

export interface R34Post {
  id: number;
  booru?: string;
  hash: string;
  score: number;
  rating: string;
  owner: string;
  tags: string;
  artist_tags?: string;
  copyright_tags?: string;
  character_tags?: string;
  meta_tags?: string;
  file_url: string;
  sample_url: string;
  preview_url: string;
  width: number;
  height: number;
  source: string;
  change: number;
}

export interface TagSuggestion {
  value: string;
  label: string;
  type: string;
}

export interface LocalSettings {
  blacklist: string[];
  selected_model_id: string;
  general_threshold: number;
  character_threshold: number;
  language: string;
  theme_mode: string;
  accent_color: string;
  recent_searches?: string[];
  pinned_tags?: string[];
  gelbooru_user_id?: string;
  gelbooru_api_key?: string;
  danbooru_username?: string;
  danbooru_api_key?: string;
}

export interface Wd14ModelInfo {
  id: string;
  name: string;
  repo: string;
  description: string;
  approx_size_mb: number;
  downloaded: boolean;
}

export interface DownloadProgressEvent {
  model_id: string;
  file: string;
  downloaded_bytes: number;
  total_bytes: number;
  percent: number;
}

export interface PredictedTag {
  name: string;
  confidence: number;
  category: string;
}

export interface TaggerPrediction {
  model_id: string;
  suggested_rating: string;
  rating_scores: PredictedTag[];
  character_tags: PredictedTag[];
  general_tags: PredictedTag[];
  elapsed_ms: number;
}

export interface PostCollection {
  id: string;
  name: string;
  created_at: number;
  posts: R34Post[];
}

export interface CollectionDownloadProgress {
  done: number;
  total: number;
  skipped: number;
  failed: number;
  folder: string;
}

export interface WatermarkSourceInfo {
  path: string;
  is_folder: boolean;
  total_images: number;
  sample_index: number;
  sample_path: string;
  sample_name: string;
  sample_data_url: string;
  sample_width: number;
  sample_height: number;
  default_output_dir: string;
}

export interface WatermarkProgressEvent {
  done: number;
  total: number;
  current_file: string;
  failed: number;
}

export interface WatermarkResult {
  processed: number;
  failed: number;
  output_dir: string;
  elapsed_ms: number;
}

export interface RenamerScanItem {
  path: string;
  file_name: string;
  ext: string;
  thumb_data_url: string;
  character_tags: string[];
  general_tags: string[];
  rating: string;
  error: string | null;
}

export interface RenamerScanProgress {
  done: number;
  total: number;
  current_file: string;
}

export interface RenamerScanResult {
  folder: string;
  items: RenamerScanItem[];
  cancelled: boolean;
  elapsed_ms: number;
}

export interface RenamePair {
  old_path: string;
  new_name: string;
}

export interface RenameAppliedPair {
  old_path: string;
  new_path: string;
}

export interface RenameBatchResult {
  renamed: number;
  skipped: number;
  failed: number;
  errors: string[];
  applied: RenameAppliedPair[];
}
