// =====================================================================
//  commands.rs — the Rust functions the SFX Editor page can call
// =====================================================================
//
// Both of these move a whole audio file between Rust and Svelte. Sending
// it as JSON would turn every byte into text ("[82,73,70,70,...]"), which
// is slow for big files, so they use Tauri's RAW mode instead:
//   * editor_read_file returns a `Response`: Svelte receives an ArrayBuffer
//   * editor_save_wav receives a `Request`: its body is the WAV bytes, and
//     the file paths travel in "headers" (little labels on the request)
//
// The Svelte side calls these through src/lib/sfxEditor/api.ts.
// Remember: a new command must ALSO be added to the list in lib.rs.

use super::files;
use std::path::PathBuf;
use tauri::ipc::{InvokeBody, Request, Response};

/// Reads an audio file so the editor can decode and play it.
#[tauri::command]
pub async fn editor_read_file(path: String) -> Result<Response, String> {
    let bytes = files::read_audio(&PathBuf::from(path))?;
    Ok(Response::new(bytes))
}

/// Saves the edited sound. Headers: "path" (where to save) and
/// "original" (the file being edited), both %-encoded.
#[tauri::command]
pub async fn editor_save_wav(request: Request<'_>) -> Result<(), String> {
    // Read one header and decode it back into a normal path.
    let header = |name: &str| -> Result<Option<PathBuf>, String> {
        match request.headers().get(name) {
            None => Ok(None),
            Some(value) => {
                let text = value.to_str().map_err(|_| "Bad file path")?;
                Ok(Some(PathBuf::from(files::percent_decode(text)?)))
            }
        }
    };
    let path = header("path")?.ok_or("No file name was given.")?;
    let original = header("original")?;

    // `let ... else` = "if the body isn't raw bytes, stop with an error".
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("The edited sound didn't arrive.".into());
    };
    files::save_wav(&path, bytes, original.as_deref())
}
