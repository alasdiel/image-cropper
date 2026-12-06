use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Serialize;
use std::fs;
use std::path::Path;

#[derive(Debug, Serialize)]
pub struct ImageFilePayload {
    pub name: String,
    pub path: String,
    pub mime: String,
    pub base64: String,
}

fn detect_mime(path: &Path, bytes: &[u8]) -> Option<&'static str> {
    // Check magic bytes first for reliable format detection
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("image/png");
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("image/jpeg");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Some("image/gif");
    }
    if bytes.starts_with(b"BM") {
        return Some("image/bmp");
    }

    // Fallback to file extension
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "gif" => Some("image/gif"),
        "bmp" => Some("image/bmp"),
        "svg" => Some("image/svg+xml"),
        "avif" => Some("image/avif"),
        "ico" => Some("image/x-icon"),
        "tif" | "tiff" => Some("image/tiff"),
        _ => None,
    }
}

#[tauri::command]
fn read_image_from_path(path: String) -> Result<ImageFilePayload, String> {
    let file_path = Path::new(&path);
    if !file_path.is_file() {
        return Err(format!("Image file not found: {path}"));
    }

    let bytes = fs::read(file_path).map_err(|e| format!("Failed to read file: {e}"))?;
    let mime = detect_mime(file_path, &bytes)
        .ok_or_else(|| format!("Unsupported image format: {path}"))?;

    let name = file_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("image")
        .to_string();

    Ok(ImageFilePayload {
        name,
        path,
        mime: mime.to_string(),
        base64: STANDARD.encode(&bytes),
    })
}

#[tauri::command]
fn write_image_to_path(path: String, base64_data: String) -> Result<(), String> {
    let bytes = STANDARD
        .decode(base64_data.trim())
        .map_err(|e| format!("Invalid base64 image data: {e}"))?;

    let target = Path::new(&path);
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create destination directory: {e}"))?;
        }
    }

    fs::write(target, bytes).map_err(|e| format!("Failed to write image file: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            read_image_from_path,
            write_image_to_path
        ])
        .run(tauri::generate_context!())
        .expect("error while running Image Cropper application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn round_trips_png_file_via_commands() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let temp_path = std::env::temp_dir().join(format!("image_cropper_test_{unique}.png"));
        let path_str = temp_path.to_string_lossy().to_string();

        // Minimal valid PNG header + payload bytes
        let sample_png: Vec<u8> = vec![
            0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
        ];
        let encoded = STANDARD.encode(&sample_png);

        write_image_to_path(path_str.clone(), encoded.clone()).expect("write should succeed");
        let payload = read_image_from_path(path_str).expect("read should succeed");

        assert_eq!(payload.mime, "image/png");
        assert_eq!(payload.base64, encoded);

        let _ = fs::remove_file(temp_path);
    }

    #[test]
    fn rejects_nonexistent_file() {
        let result = read_image_from_path("/nonexistent/path/does_not_exist.png".to_string());
        assert!(result.is_err());
    }
}
