// =====================================================================
//  scanner.rs — finds audio files and reads the info stored inside them
// =====================================================================
//
// Most audio files carry hidden "metadata": title, artist, album, genre.
// (In MP3s these are called ID3 tags.) The `lofty` crate reads them for
// almost every format. If a file has no title, we use its file name.
// We read title, artist and album, to show in the song list.

use lofty::prelude::*; // brings in the methods we call below (.title(), .artist() ...)
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

/// File types we treat as music. Compared in lowercase.
pub const AUDIO_EXTENSIONS: &[&str] = &["mp3", "flac", "wav", "ogg", "opus", "m4a", "aac", "wma", "aiff", "aif"];

/// The info we pull out of one audio file.
#[derive(Debug, Default)]
pub struct FileInfo {
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration: f64,
}

/// Returns true if the path ends in one of AUDIO_EXTENSIONS.
pub fn is_audio_file(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| AUDIO_EXTENSIONS.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}

/// Walks through a folder AND all its sub-folders, returning every audio file.
pub fn find_audio_files(folder: &Path) -> Vec<PathBuf> {
    WalkDir::new(folder)
        .into_iter()
        .filter_map(|entry| entry.ok()) // skip anything we aren't allowed to read
        .filter(|entry| entry.file_type().is_file())
        .map(|entry| entry.into_path())
        .filter(|path| is_audio_file(path))
        .collect()
}

/// Reads title/artist/album/length from one file.
/// Never fails: if the file can't be read, you get the file name as the
/// title and everything else empty.
pub fn read_file_info(path: &Path) -> FileInfo {
    // The file name without its extension, e.g. "My Song" from "My Song.mp3".
    let file_name = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "Unknown".to_string());

    let mut info = FileInfo { title: file_name, ..Default::default() };

    // `let Ok(x) = ... else { return ... }` means: if reading fails, stop here.
    let Ok(tagged_file) = lofty::read_from_path(path) else {
        return info;
    };

    info.duration = tagged_file.properties().duration().as_secs_f64();

    // A file can contain several tag formats; take the main one, or any.
    let Some(tag) = tagged_file.primary_tag().or_else(|| tagged_file.first_tag()) else {
        return info;
    };

    if let Some(title) = clean(tag.title()) {
        info.title = title;
    }
    info.artist = clean(tag.artist());
    info.album = clean(tag.album());
    info
}

/// Trims spaces and turns empty text into "nothing" (None).
fn clean<S: AsRef<str>>(value: Option<S>) -> Option<String> {
    let text = value?.as_ref().trim().to_string();
    if text.is_empty() { None } else { Some(text) }
}
