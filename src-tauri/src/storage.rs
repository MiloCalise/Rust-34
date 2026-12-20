use crate::models::{Credentials, LocalSettings, PostCollection};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use keyring::Entry;
use std::fs;
use std::path::{Path, PathBuf};

#[cfg(not(any(target_os = "android", target_os = "ios")))]
const KEYRING_SERVICE: &str = "com.r34desktop.app";
#[cfg(not(any(target_os = "android", target_os = "ios")))]
const KEYRING_USER: &str = "default_account";

pub fn settings_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("settings.json")
}

fn fallback_creds_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("credentials.local.json")
}

pub fn save_credentials(app_data_dir: &Path, creds: &Credentials) -> Result<(), String> {
    fs::create_dir_all(app_data_dir).map_err(|e| format!("Création dossier config: {e}"))?;
    let serialized =
        serde_json::to_string(creds).map_err(|e| format!("Sérialisation credentials: {e}"))?;

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, KEYRING_USER) {
        if entry.set_password(&serialized).is_ok() {
            let _ = fs::remove_file(fallback_creds_path(app_data_dir));
            return Ok(());
        }
    }

    // Fallback to local sandboxed file if OS credential store is unavailable (or on mobile)
    let path = fallback_creds_path(app_data_dir);
    fs::write(&path, serialized).map_err(|e| format!("Sauvegarde credentials: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

pub fn load_credentials(app_data_dir: &Path) -> Option<Credentials> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, KEYRING_USER) {
        if let Ok(secret) = entry.get_password() {
            if let Ok(creds) = serde_json::from_str::<Credentials>(&secret) {
                return Some(creds);
            }
        }
    }

    if let Ok(raw) = fs::read_to_string(fallback_creds_path(app_data_dir)) {
        if let Ok(creds) = serde_json::from_str::<Credentials>(&raw) {
            return Some(creds);
        }
    }

    None
}

pub fn clear_credentials(app_data_dir: &Path) -> Result<(), String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, KEYRING_USER) {
        let _ = entry.delete_credential();
    }
    let path = fallback_creds_path(app_data_dir);
    if path.exists() {
        let _ = fs::remove_file(path);
    }
    Ok(())
}

pub fn load_settings(app_data_dir: &Path) -> LocalSettings {
    let path = settings_path(app_data_dir);
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(settings) = serde_json::from_str::<LocalSettings>(&raw) {
            return settings;
        }
    }
    LocalSettings::default()
}

pub fn save_settings(app_data_dir: &Path, settings: &LocalSettings) -> Result<(), String> {
    fs::create_dir_all(app_data_dir).map_err(|e| format!("Création dossier config: {e}"))?;
    let data = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Sérialisation settings: {e}"))?;
    fs::write(settings_path(app_data_dir), data)
        .map_err(|e| format!("Sauvegarde settings: {e}"))
}

fn collections_path(app_data_dir: &Path, user_id: &str) -> PathBuf {
    let safe_uid: String = user_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    let suffix = if safe_uid.is_empty() {
        "default".to_string()
    } else {
        safe_uid
    };
    app_data_dir.join(format!("collections_{suffix}.json"))
}

pub fn load_collections(app_data_dir: &Path, user_id: &str) -> Vec<PostCollection> {
    let path = collections_path(app_data_dir, user_id);
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(cols) = serde_json::from_str::<Vec<PostCollection>>(&raw) {
            return cols;
        }
    }
    Vec::new()
}

pub fn save_collections(
    app_data_dir: &Path,
    user_id: &str,
    collections: &[PostCollection],
) -> Result<(), String> {
    fs::create_dir_all(app_data_dir).map_err(|e| format!("Création dossier config: {e}"))?;
    let data = serde_json::to_string_pretty(collections)
        .map_err(|e| format!("Sérialisation collections: {e}"))?;
    fs::write(collections_path(app_data_dir, user_id), data)
        .map_err(|e| format!("Sauvegarde collections: {e}"))
}
