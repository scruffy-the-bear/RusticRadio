// =====================================================================
//  files.rs — reading audio files in, saving edited WAV files out
// =====================================================================
//
// Kept separate from commands.rs so tests can call these directly.
//
// Safety rules for saving (the editor must never damage your sounds):
//   * only .wav files can be written
//   * the file you're editing can never be overwritten by its own edit
// (When you pick an existing file in the Save window, Windows itself asks
// "Do you want to replace it?" first.)

use crate::music::scanner;
use lofty::prelude::*; // brings in .properties() for reading a sound's length
use std::path::Path;

/// The biggest file the editor will open (500 MB).
const MAX_FILE_BYTES: u64 = 500 * 1024 * 1024;

/// The longest sound the editor will open (10 minutes).
/// Why a limit? The editor "unpacks" the sound into plain samples to work
/// on it, and that takes far more memory than the file on disk: a one-hour
/// MP3 of ~60 MB unpacks to well over 1 GB (and twice that if reversed).
/// On an older PC that could make everything crawl. Sound effects are
/// short, so 10 minutes is plenty.
pub const MAX_SECONDS: f64 = 10.0 * 60.0;

/// Reads a whole audio file into memory.
pub fn read_audio(path: &Path) -> Result<Vec<u8>, String> {
    if !scanner::is_audio_file(path) {
        return Err("That doesn't look like an audio file.".into());
    }
    let size = std::fs::metadata(path).map_err(|e| format!("Couldn't open the file: {e}"))?.len();
    if size > MAX_FILE_BYTES {
        return Err("That file is too big for the editor (the limit is 500 MB).".into());
    }
    // Ask the file how long it is before loading it. (If it can't tell us,
    // carry on: the size check above still protects us.)
    if let Ok(tagged) = lofty::read_from_path(path) {
        if tagged.properties().duration().as_secs_f64() > MAX_SECONDS {
            return Err("That sound is too long for the editor (the limit is 10 minutes).".into());
        }
    }
    std::fs::read(path).map_err(|e| format!("Couldn't open the file: {e}"))
}

/// Writes the edited sound to `path`.
/// `original` is the file being edited, which must never be overwritten.
pub fn save_wav(path: &Path, bytes: &[u8], original: Option<&Path>) -> Result<(), String> {
    let is_wav = path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("wav"));
    if !is_wav {
        return Err("Edited sounds can only be saved as .wav files.".into());
    }
    if let Some(original) = original {
        if same_file(path, original) {
            return Err("To keep your original safe, save the edit under a different name.".into());
        }
    }
    // A real WAV file starts with the letters "RIFF". Refuse anything else,
    // so a bug on the Svelte side can't write junk into a .wav file.
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" {
        return Err("The edited sound wasn't a valid WAV file.".into());
    }
    std::fs::write(path, bytes).map_err(|e| format!("Couldn't save the file: {e}"))
}

/// Do two paths point at the same file? Compares the full, real paths, so
/// "C:\SFX\a.wav" and "c:/sfx/../SFX/A.WAV" count as the same on Windows.
fn same_file(a: &Path, b: &Path) -> bool {
    match (real_path(a), real_path(b)) {
        (Some(a), Some(b)) => a == b,
        // `a` doesn't exist yet (a brand-new file): it can't be the original.
        _ => false,
    }
}

/// The full real path, lowercased on Windows (where case doesn't matter).
fn real_path(path: &Path) -> Option<String> {
    let full = std::fs::canonicalize(path).ok()?;
    let text = full.to_string_lossy().to_string();
    Some(if cfg!(windows) { text.to_lowercase() } else { text })
}

/// Undoes the "%20"-style encoding the Svelte side uses to send a file path
/// in a request header (headers may only contain plain English letters,
/// so "C:\Sons\Été.wav" travels as "C%3A%5CSons%5C%C3%89t%C3%A9.wav").
pub fn percent_decode(text: &str) -> Result<String, String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            // The next two characters are a number written in hexadecimal (00 … FF).
            let hex = text.get(i + 1..i + 3).ok_or("Bad file path")?;
            out.push(u8::from_str_radix(hex, 16).map_err(|_| "Bad file path")?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "Bad file path".to_string())
}
