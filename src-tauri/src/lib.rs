mod models;
mod r34_client;
mod storage;
mod tagger;

use models::{
    AccountProfile, AuthStatus, Credentials, LocalSettings, R34Post, TagSuggestion,
    TaggerPrediction, ViewerPayload, Wd14ModelInfo,
};
use r34_client::R34Client;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tagger::Wd14Tagger;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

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

fn open_url_in_browser(url: &str) -> Result<(), String> {
    let allowed = url.starts_with("https://rule34.xxx/")
        || url == BUG_REPORT_URL
        || url == DONATE_URL;
    if !allowed {
        return Err("URL externe non autorisée.".into());
    }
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
async fn open_rule34_account_page() -> Result<(), String> {
    open_url_in_browser("https://rule34.xxx/index.php?page=account&s=options")
}

#[tauri::command]
async fn open_rule34_upload_page() -> Result<(), String> {
    open_url_in_browser("https://rule34.xxx/index.php?page=post&s=add")
}

#[tauri::command]
async fn open_post_in_browser(post_id: u64) -> Result<(), String> {
    open_url_in_browser(&format!(
        "https://rule34.xxx/index.php?page=post&s=view&id={post_id}"
    ))
}

#[tauri::command]
async fn open_bug_report_page() -> Result<(), String> {
    open_url_in_browser(BUG_REPORT_URL)
}

#[tauri::command]
async fn open_donate_page() -> Result<(), String> {
    open_url_in_browser(DONATE_URL)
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
async fn get_app_paths(state: State<'_, AppState>) -> Result<(String, String, String), String> {
    Ok((
        state.download_dir.to_string_lossy().to_string(),
        state.app_data_dir.to_string_lossy().to_string(),
        format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH),
    ))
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
) -> Result<(), String> {
    let payload = ViewerPayload {
        posts,
        index,
        query,
        media_filter,
        page,
        limit,
    };
    let title = payload
        .posts
        .get(payload.index)
        .map(|p| format!("Post #{} — Rust 34", p.id))
        .unwrap_or_else(|| "Rust 34 — Viewer".to_string());

    if let Ok(mut guard) = state.viewer_state.write() {
        *guard = payload.clone();
    }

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
    if let Some(win) = app.get_webview_window("viewer") {
        let _ = win.set_title(&title);
    }
    Ok(())
}

#[tauri::command]
async fn viewer_search_tag(app: AppHandle, tag: String) -> Result<(), String> {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.unminimize();
        let _ = main_win.set_focus();
        let _ = main_win.emit("main-search-tag", tag);
    }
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
) -> Result<Vec<R34Post>, String> {
    let creds = state.require_creds()?;
    state
        .client
        .fetch_posts_by_tags(&creds, &tags, page, limit)
        .await
}

#[tauri::command]
async fn count_posts(state: State<'_, AppState>, tags: String) -> Result<u32, String> {
    let creds = state.require_creds()?;
    state.client.count_posts_by_tags(&creds, &tags).await
}

#[tauri::command]
async fn get_random_post(
    state: State<'_, AppState>,
    tags: String,
    total_count: u32,
    media_filter: String,
    exclude_ids: Vec<u64>,
) -> Result<R34Post, String> {
    let creds = state.require_creds()?;
    let settings = storage::load_settings(&state.app_data_dir);
    state
        .client
        .fetch_random_post(
            &creds,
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
) -> Result<String, String> {
    state
        .client
        .download_media_to_dir(&file_url, post_id, &state.download_dir)
        .await
}

#[tauri::command]
async fn autocomplete_tags(
    state: State<'_, AppState>,
    query: String,
) -> Result<Vec<TagSuggestion>, String> {
    state.client.autocomplete_tags(&query).await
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from(".r34-desktop-data"));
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
            autocomplete_tags,
            get_settings,
            save_settings,
            list_wd14_models,
            download_wd14_model,
            run_wd14_tagger,
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de R34 Desktop");
}
