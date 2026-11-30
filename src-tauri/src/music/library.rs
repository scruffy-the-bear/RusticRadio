// =====================================================================
//  library.rs — reading and changing the music library in the database
// =====================================================================
//
// Every function here takes a database connection and does one job.
// They don't know about Tauri or the window at all. That makes them easy
// to test (see tests.rs) and easy to reuse later for the SFX library.
//
// SQL crash course for reading this file:
//   SELECT ... FROM table WHERE ...   → read rows
//   INSERT INTO table (...) VALUES     → add a row
//   UPDATE table SET ... WHERE ...     → change rows
//   DELETE FROM table WHERE ...        → remove rows
//   ?1, ?2 ...                         → placeholders, filled in safely by
//                                        `params![...]` (never paste text
//                                        straight into SQL!)

use super::models::{Category, Folder, ImportReport, Library, ScanReport, Tag, Track};
use super::scanner;
use crate::database::{ALL_TAG, FAVORITES_CATEGORY, FAVORITE_TAG};
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::{HashMap, HashSet};
use std::fmt;
use std::path::Path;

// ---------------------------------------------------------------------
//  Errors
// ---------------------------------------------------------------------
//
// Things can go wrong in two different ways:
//   * the database itself fails (disk full, file locked ...)
//   * you ask for something that isn't allowed ("rename Favorites")
// This enum ("one of several kinds") holds either.

#[derive(Debug)]
pub enum LibraryError {
    Database(rusqlite::Error),
    NotAllowed(String),
}

// Display = how the error reads as text. This is what the page shows.
impl fmt::Display for LibraryError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            LibraryError::Database(e) => write!(f, "Database error: {e}"),
            LibraryError::NotAllowed(message) => write!(f, "{message}"),
        }
    }
}

// Marks it as a proper Rust error type (needed so `?` works in lib.rs's setup).
impl std::error::Error for LibraryError {}

// This lets the `?` operator turn a database error into a LibraryError automatically.
impl From<rusqlite::Error> for LibraryError {
    fn from(e: rusqlite::Error) -> Self {
        LibraryError::Database(e)
    }
}

/// Shorthand: every function below returns either a value or a LibraryError.
pub type Result<T> = std::result::Result<T, LibraryError>;

fn not_allowed<T>(message: impl Into<String>) -> Result<T> {
    Err(LibraryError::NotAllowed(message.into()))
}

/// Trims a name the user typed, and rejects it if nothing is left.
fn clean_name(name: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty() {
        return not_allowed("The name can't be empty.");
    }
    Ok(name.to_string())
}

// ---------------------------------------------------------------------
//  Folders & scanning
// ---------------------------------------------------------------------

/// Every folder in the library.
pub fn list_folders(conn: &Connection) -> Result<Vec<Folder>> {
    let mut stmt = conn.prepare("SELECT id, path FROM folders ORDER BY path")?;
    // query_map runs the SELECT and turns each row into a Folder.
    let rows = stmt.query_map([], |row| Ok(Folder { id: row.get(0)?, path: row.get(1)? }))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

/// Adds a folder (if it's new) and scans it for music.
/// Adding a folder on purpose also brings back any files in it you'd removed.
pub fn add_folder(conn: &mut Connection, path: &str) -> Result<ScanReport> {
    forget_removed_inside(conn, Path::new(path))?;
    // OR IGNORE: if the folder is already there, don't add it twice.
    conn.execute("INSERT OR IGNORE INTO folders (path) VALUES (?1)", params![path])?;
    let folder_id: i64 =
        conn.query_row("SELECT id FROM folders WHERE path = ?1", params![path], |row| row.get(0))?;
    scan_folder(conn, folder_id, path)
}

/// Removes a folder from the library. Its tracks are removed automatically
/// (ON DELETE CASCADE in database.rs). Your actual files are NOT touched.
pub fn remove_folder(conn: &Connection, folder_id: i64) -> Result<()> {
    conn.execute("DELETE FROM folders WHERE id = ?1", params![folder_id])?;
    Ok(())
}

/// Scans every folder again: picks up new files, forgets deleted ones.
/// Also forgets loose files that no longer exist.
pub fn rescan_all(conn: &mut Connection) -> Result<ScanReport> {
    let mut total = ScanReport::default();
    for folder in list_folders(conn)? {
        let report = scan_folder(conn, folder.id, &folder.path)?;
        total.added += report.added;
        total.removed += report.removed;
    }

    for (id, path) in loose_tracks(conn)? {
        if !Path::new(&path).exists() {
            conn.execute("DELETE FROM tracks WHERE id = ?1", params![id])?;
            total.removed += 1;
        }
    }
    Ok(total)
}

/// Compares what's on disk with what's in the database, and fixes the difference.
/// Tracks already in the library keep their tags.
pub fn scan_folder(conn: &mut Connection, folder_id: i64, folder_path: &str) -> Result<ScanReport> {
    // A transaction groups many changes into one. It's MUCH faster for
    // thousands of inserts, and if anything fails, none of it is saved.
    let tx = conn.transaction()?;
    let mut report = ScanReport::default();

    // 1. Which files does the database know about: in this folder, and anywhere?
    let in_this_folder: HashSet<String> = {
        let mut stmt = tx.prepare("SELECT path FROM tracks WHERE folder_id = ?1")?;
        let rows = stmt.query_map(params![folder_id], |row| row.get(0))?;
        rows.collect::<rusqlite::Result<_>>()?
    };
    let in_library: HashSet<String> = {
        let mut stmt = tx.prepare("SELECT path FROM tracks")?;
        let rows = stmt.query_map([], |row| row.get(0))?;
        rows.collect::<rusqlite::Result<_>>()?
    };

    // 2. Which audio files are actually on disk right now?
    //    (Leaving out the ones you removed from the app.)
    let removed = removed_paths(&tx)?;
    let on_disk: Vec<_> = scanner::find_audio_files(Path::new(folder_path))
        .into_iter()
        .filter(|p| !removed.contains(&p.to_string_lossy().to_string()))
        .collect();
    let on_disk_set: HashSet<String> = on_disk.iter().map(|p| p.to_string_lossy().to_string()).collect();

    // 3. Add files that are on disk but not in the library yet.
    for file in &on_disk {
        let path = file.to_string_lossy().to_string();
        if in_library.contains(&path) {
            // Already known. If it was a loose file, it now belongs to this folder.
            tx.execute(
                "UPDATE tracks SET folder_id = ?1 WHERE path = ?2 AND folder_id IS NULL",
                params![folder_id, path],
            )?;
            continue;
        }
        insert_track(&tx, Some(folder_id), file)?;
        report.added += 1;
    }

    // 4. Remove database entries whose files are gone from disk.
    for path in in_this_folder.difference(&on_disk_set) {
        tx.execute("DELETE FROM tracks WHERE path = ?1", params![path])?;
        report.removed += 1;
    }

    tx.commit()?; // save everything at once
    Ok(report)
}

/// Reads one file's info and adds it as a track, with the built-in "All"
/// tag. Returns the new track's id.
///
/// (Older versions also made artist/album/genre tags from the file's
/// metadata. That got messy fast with files from all over the internet,
/// so now YOU decide every tag. The title, artist and album are still read,
/// for showing in the list.)
fn insert_track(conn: &Connection, folder_id: Option<i64>, file: &Path) -> Result<i64> {
    let info = scanner::read_file_info(file);
    conn.execute(
        "INSERT INTO tracks (folder_id, path, title, artist, album, duration)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![folder_id, file.to_string_lossy(), info.title, info.artist, info.album, info.duration],
    )?;
    let track_id = conn.last_insert_rowid(); // the id SQLite just gave the new row
    tag_one(conn, track_id, all_tag_id(conn)?)?;
    Ok(track_id)
}

/// (id, path) of every loose track (one not inside a library folder).
pub fn loose_tracks(conn: &Connection) -> Result<Vec<(i64, String)>> {
    let mut stmt = conn.prepare("SELECT id, path FROM tracks WHERE folder_id IS NULL")?;
    let rows = stmt.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

// ---------------------------------------------------------------------
//  Dragging files in from File Explorer
// ---------------------------------------------------------------------

/// Adds dropped files/folders to the library (if they aren't already) and,
/// if they were dropped on a tag, gives them that tag.
///
///   * a folder that's NOT inside your library → becomes a new library folder
///   * a folder that IS inside a library folder → its new files are picked up
///   * a single audio file → added (as a loose file if it's outside your folders)
pub fn import_paths(conn: &mut Connection, paths: &[String], tag_id: Option<i64>) -> Result<ImportReport> {
    let mut report = ImportReport::default();
    let mut track_ids: Vec<i64> = Vec::new();

    for path_text in paths {
        let path = Path::new(path_text);
        // You dragged these in on purpose, so un-remove them if you'd removed them.
        forget_removed_inside(conn, path)?;
        // Is this inside one of the library folders?
        let folders = list_folders(conn)?;
        let containing_folder = folders.iter().find(|f| path.starts_with(&f.path)).map(|f| f.id);

        if path.is_dir() {
            if containing_folder.is_none() {
                report.added += add_folder(conn, path_text)?.added;
            } else {
                for file in scanner::find_audio_files(path) {
                    let (_, is_new) = get_or_insert_track(conn, containing_folder, &file)?;
                    report.added += is_new as usize; // true counts as 1, false as 0
                }
            }
            track_ids.extend(track_ids_inside(conn, path)?);
        } else if scanner::is_audio_file(path) {
            let (id, is_new) = get_or_insert_track(conn, containing_folder, path)?;
            report.added += is_new as usize;
            track_ids.push(id);
        }
        // Anything else (images, documents ...) is quietly skipped.
    }

    if let Some(tag_id) = tag_id {
        tag_tracks(conn, &track_ids, tag_id)?;
        report.tagged = track_ids.len();
    }
    Ok(report)
}

/// Finds a track by its file path, adding it if needed. Returns (id, was it new?).
fn get_or_insert_track(conn: &Connection, folder_id: Option<i64>, file: &Path) -> Result<(i64, bool)> {
    let existing: Option<i64> = conn
        .query_row("SELECT id FROM tracks WHERE path = ?1", params![file.to_string_lossy()], |row| row.get(0))
        .optional()?; // .optional() turns "no row found" into None instead of an error
    match existing {
        Some(id) => Ok((id, false)),
        None => Ok((insert_track(conn, folder_id, file)?, true)),
    }
}

/// Ids of every track whose file is inside `dir` (or its sub-folders).
fn track_ids_inside(conn: &Connection, dir: &Path) -> Result<Vec<i64>> {
    let mut stmt = conn.prepare("SELECT id, path FROM tracks")?;
    let rows = stmt.query_map([], |row| Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?)))?;
    let mut ids = Vec::new();
    for row in rows {
        let (id, path) = row?;
        if Path::new(&path).starts_with(dir) {
            ids.push(id);
        }
    }
    Ok(ids)
}

// ---------------------------------------------------------------------
//  Removing files from the app (never from your computer)
// ---------------------------------------------------------------------

/// Removes tracks from the library, with their tags. The files themselves
/// are NEVER touched. Tracks inside a library folder are also written down
/// in `removed_files`, so the next rescan doesn't add them straight back.
/// Returns how many were removed.
pub fn remove_tracks(conn: &mut Connection, track_ids: &[i64]) -> Result<usize> {
    let tx = conn.transaction()?;
    let mut removed = 0;
    for &id in track_ids {
        let row: Option<(String, Option<i64>)> = tx
            .query_row("SELECT path, folder_id FROM tracks WHERE id = ?1", params![id], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?;
        let Some((path, folder_id)) = row else { continue }; // already gone
        if folder_id.is_some() {
            tx.execute("INSERT OR IGNORE INTO removed_files (path) VALUES (?1)", params![path])?;
        }
        // Its tags go too (ON DELETE CASCADE on track_tags).
        tx.execute("DELETE FROM tracks WHERE id = ?1", params![id])?;
        removed += 1;
    }
    tx.commit()?;
    Ok(removed)
}

/// Brings back every file you removed from the app, by forgetting the
/// list and rescanning. (Their old tags are gone; metadata tags come back.)
pub fn restore_removed(conn: &mut Connection) -> Result<ScanReport> {
    conn.execute("DELETE FROM removed_files", [])?;
    rescan_all(conn)
}

/// Every path in `removed_files`.
fn removed_paths(conn: &Connection) -> Result<HashSet<String>> {
    let mut stmt = conn.prepare("SELECT path FROM removed_files")?;
    let rows = stmt.query_map([], |row| row.get(0))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

/// Un-removes `path` and anything inside it (when you add it again on purpose).
fn forget_removed_inside(conn: &Connection, path: &Path) -> Result<()> {
    for removed in removed_paths(conn)? {
        if Path::new(&removed).starts_with(path) {
            conn.execute("DELETE FROM removed_files WHERE path = ?1", params![removed])?;
        }
    }
    Ok(())
}

// ---------------------------------------------------------------------
//  Reading the library
// ---------------------------------------------------------------------

/// All tracks (each with its tag ids), categories and tags.
pub fn get_library(conn: &Connection) -> Result<Library> {
    // First, build a lookup: track id → list of its tag ids.
    let mut tags_by_track: HashMap<i64, Vec<i64>> = HashMap::new();
    {
        let mut stmt = conn.prepare("SELECT track_id, tag_id FROM track_tags")?;
        let rows = stmt.query_map([], |row| Ok((row.get::<_, i64>(0)?, row.get::<_, i64>(1)?)))?;
        for row in rows {
            let (track_id, tag_id) = row?;
            tags_by_track.entry(track_id).or_default().push(tag_id);
        }
    }

    // Then load the tracks, sorted artist → album → title.
    let tracks = {
        let mut stmt = conn.prepare(
            "SELECT id, folder_id, path, title, artist, album, duration FROM tracks
             ORDER BY artist IS NULL, artist COLLATE NOCASE, album COLLATE NOCASE, title COLLATE NOCASE",
        )?;
        let rows = stmt.query_map([], |row| {
            let id: i64 = row.get(0)?;
            Ok(Track {
                id,
                folder_id: row.get(1)?,
                path: row.get(2)?,
                title: row.get(3)?,
                artist: row.get(4)?,
                album: row.get(5)?,
                duration: row.get(6)?,
                tag_ids: tags_by_track.remove(&id).unwrap_or_default(),
            })
        })?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };

    let categories = {
        let mut stmt = conn.prepare("SELECT id, name, builtin FROM categories ORDER BY builtin DESC, name")?;
        let rows = stmt.query_map([], |row| Ok(Category { id: row.get(0)?, name: row.get(1)?, builtin: row.get(2)? }))?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };

    let tags = {
        let mut stmt = conn.prepare("SELECT id, category_id, name, builtin FROM tags ORDER BY name")?;
        let rows = stmt.query_map([], |row| {
            Ok(Tag { id: row.get(0)?, category_id: row.get(1)?, name: row.get(2)?, builtin: row.get(3)? })
        })?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };

    let removed_count: i64 = conn.query_row("SELECT COUNT(*) FROM removed_files", [], |row| row.get(0))?;

    Ok(Library {
        tracks,
        categories,
        tags,
        removed_count: removed_count as usize,
        favorite_tag_id: favorite_tag_id(conn)?,
        all_tag_id: all_tag_id(conn)?,
    })
}

// ---------------------------------------------------------------------
//  Putting tags on songs
// ---------------------------------------------------------------------

/// Gives every track in `track_ids` the tag `tag_id`.
pub fn tag_tracks(conn: &mut Connection, track_ids: &[i64], tag_id: i64) -> Result<()> {
    let tx = conn.transaction()?;
    for &track_id in track_ids {
        tag_one(&tx, track_id, tag_id)?;
    }
    tx.commit()?;
    Ok(())
}

/// Takes the tag `tag_id` off every track in `track_ids`.
/// (Except "All": every file keeps that one, always.)
pub fn untag_tracks(conn: &mut Connection, track_ids: &[i64], tag_id: i64) -> Result<()> {
    if tag_id == all_tag_id(conn)? {
        return not_allowed("Every file keeps the \"All\" tag.");
    }
    let tx = conn.transaction()?;
    for &track_id in track_ids {
        tx.execute("DELETE FROM track_tags WHERE track_id = ?1 AND tag_id = ?2", params![track_id, tag_id])?;
    }
    tx.commit()?;
    Ok(())
}

/// The id of the hidden "Favorite" tag.
pub fn favorite_tag_id(conn: &Connection) -> Result<i64> {
    Ok(conn.query_row(
        "SELECT tags.id FROM tags JOIN categories ON categories.id = tags.category_id
         WHERE categories.name = ?1 AND tags.name = ?2",
        params![FAVORITES_CATEGORY, FAVORITE_TAG],
        |row| row.get(0),
    )?)
}

/// The id of the built-in "All" tag: the built-in tag in the built-in
/// category that ISN'T Favorites ("Music" or "SFXs", depending on the file).
pub fn all_tag_id(conn: &Connection) -> Result<i64> {
    Ok(conn.query_row(
        "SELECT tags.id FROM tags JOIN categories ON categories.id = tags.category_id
         WHERE categories.builtin = 1 AND tags.builtin = 1
           AND categories.name <> ?1 AND tags.name = ?2",
        params![FAVORITES_CATEGORY, ALL_TAG],
        |row| row.get(0),
    )?)
}

/// Connects one track to one tag (does nothing if it already has it).
fn tag_one(conn: &Connection, track_id: i64, tag_id: i64) -> Result<()> {
    conn.execute("INSERT OR IGNORE INTO track_tags (track_id, tag_id) VALUES (?1, ?2)", params![track_id, tag_id])?;
    Ok(())
}

// ---------------------------------------------------------------------
//  Categories: create, rename, delete
// ---------------------------------------------------------------------

pub fn create_category(conn: &Connection, name: &str) -> Result<Category> {
    let name = clean_name(name)?;
    if category_id_by_name(conn, &name)?.is_some() {
        return not_allowed(format!("There's already a category called \"{name}\"."));
    }
    conn.execute("INSERT INTO categories (name) VALUES (?1)", params![name])?;
    Ok(Category { id: conn.last_insert_rowid(), name, builtin: false })
}

pub fn rename_category(conn: &Connection, category_id: i64, new_name: &str) -> Result<()> {
    if category_is_builtin(conn, category_id)? {
        return not_allowed("Built-in categories can't be renamed.");
    }
    let name = clean_name(new_name)?;
    // Another category (not this one) already using the name?
    if let Some(other) = category_id_by_name(conn, &name)? {
        if other != category_id {
            return not_allowed(format!("There's already a category called \"{name}\"."));
        }
    }
    conn.execute("UPDATE categories SET name = ?1 WHERE id = ?2", params![name, category_id])?;
    Ok(())
}

/// Deletes a category and all its tags. Songs themselves are untouched.
pub fn delete_category(conn: &Connection, category_id: i64) -> Result<()> {
    if category_is_builtin(conn, category_id)? {
        return not_allowed("Built-in categories can't be deleted.");
    }
    // Its tags (and their links to songs) are removed by ON DELETE CASCADE.
    conn.execute("DELETE FROM categories WHERE id = ?1", params![category_id])?;
    Ok(())
}

fn category_is_builtin(conn: &Connection, category_id: i64) -> Result<bool> {
    Ok(conn.query_row("SELECT builtin FROM categories WHERE id = ?1", params![category_id], |row| row.get(0))?)
}

fn category_id_by_name(conn: &Connection, name: &str) -> Result<Option<i64>> {
    // `name` was declared COLLATE NOCASE, so this match ignores upper/lowercase.
    Ok(conn
        .query_row("SELECT id FROM categories WHERE name = ?1", params![name], |row| row.get(0))
        .optional()?)
}

// ---------------------------------------------------------------------
//  Tags: create, rename, delete
// ---------------------------------------------------------------------

pub fn create_tag(conn: &Connection, category_id: i64, name: &str) -> Result<Tag> {
    if category_is_builtin(conn, category_id)? {
        return not_allowed("Built-in categories can't have extra tags. Make your own category for that.");
    }
    let name = clean_name(name)?;
    if tag_id_by_name(conn, category_id, &name)?.is_some() {
        return not_allowed(format!("That category already has a tag called \"{name}\"."));
    }
    conn.execute("INSERT INTO tags (category_id, name) VALUES (?1, ?2)", params![category_id, name])?;
    Ok(Tag { id: conn.last_insert_rowid(), category_id, name, builtin: false })
}

/// Renames a tag. If another tag in the same category already has that
/// name, the two are MERGED: songs from this tag move to the other one.
/// (Handy for fixing duplicates like "Hip Hop" and "Hip-Hop".)
/// Returns the id of the tag that remains.
pub fn rename_tag(conn: &mut Connection, tag_id: i64, new_name: &str) -> Result<i64> {
    if tag_is_builtin(conn, tag_id)? {
        return not_allowed("Built-in tags can't be renamed.");
    }
    let name = clean_name(new_name)?;
    let category_id: i64 = conn.query_row("SELECT category_id FROM tags WHERE id = ?1", params![tag_id], |row| row.get(0))?;

    let tx = conn.transaction()?;
    let existing = tag_id_by_name(&tx, category_id, &name)?.filter(|&other| other != tag_id);
    let remaining = match existing {
        Some(other) => {
            // Merge: give every song that has this tag the other tag, then delete this one.
            tx.execute(
                "INSERT OR IGNORE INTO track_tags (track_id, tag_id)
                 SELECT track_id, ?1 FROM track_tags WHERE tag_id = ?2",
                params![other, tag_id],
            )?;
            tx.execute("DELETE FROM tags WHERE id = ?1", params![tag_id])?;
            other
        }
        None => {
            tx.execute("UPDATE tags SET name = ?1 WHERE id = ?2", params![name, tag_id])?;
            tag_id
        }
    };
    tx.commit()?;
    Ok(remaining)
}

/// Deletes a tag (and removes it from every song that had it).
pub fn delete_tag(conn: &Connection, tag_id: i64) -> Result<()> {
    if tag_is_builtin(conn, tag_id)? {
        return not_allowed("Built-in tags can't be deleted.");
    }
    conn.execute("DELETE FROM tags WHERE id = ?1", params![tag_id])?;
    Ok(())
}

/// Deletes every tag in a category that no song has. Returns how many were deleted.
pub fn delete_empty_tags(conn: &Connection, category_id: i64) -> Result<usize> {
    Ok(conn.execute(
        "DELETE FROM tags WHERE category_id = ?1 AND builtin = 0
           AND id NOT IN (SELECT tag_id FROM track_tags)",
        params![category_id],
    )?)
}

fn tag_is_builtin(conn: &Connection, tag_id: i64) -> Result<bool> {
    Ok(conn.query_row("SELECT builtin FROM tags WHERE id = ?1", params![tag_id], |row| row.get(0))?)
}

fn tag_id_by_name(conn: &Connection, category_id: i64, name: &str) -> Result<Option<i64>> {
    Ok(conn
        .query_row("SELECT id FROM tags WHERE category_id = ?1 AND name = ?2", params![category_id, name], |row| {
            row.get(0)
        })
        .optional()?)
}
