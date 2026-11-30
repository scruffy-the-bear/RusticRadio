// =====================================================================
//  models.rs — the shapes of data that travel between Rust and Svelte
// =====================================================================
//
// When a command returns one of these, Tauri turns it into JSON for the
// Svelte side. `#[derive(Serialize)]` adds the code that does that.
//
// `rename_all = "camelCase"` turns Rust's snake_case names into the
// camelCase that JavaScript uses: `tag_ids` becomes `tagIds`.
// The matching TypeScript types live in src/lib/music/api.ts.
// If you change a struct here, change it there too!

use serde::Serialize;

/// A music folder you've added to the library.
#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: i64,
    pub path: String,
}

/// One audio file.
#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub id: i64,
    pub folder_id: Option<i64>, // None = a "loose" file dragged in from outside your folders
    pub path: String,
    pub title: String,
    pub artist: Option<String>, // Option = "might not have one"
    pub album: Option<String>,
    pub duration: f64, // seconds
    pub tag_ids: Vec<i64>, // ids of every tag on this track
}

/// A group of tags, like "genre" or "mood".
#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: i64,
    pub name: String,
    pub builtin: bool, // true for Favorites: can't be renamed or deleted
}

/// One tag, like "Metal" inside the "genre" category.
#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: i64,
    pub category_id: i64,
    pub name: String,
    pub builtin: bool, // true for the hidden "Favorite" tag
}

/// Everything the Music page shows, sent in one go.
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    pub tracks: Vec<Track>,
    pub categories: Vec<Category>,
    pub tags: Vec<Tag>,
    /// How many files you've removed from the app (they can be brought back).
    pub removed_count: usize,
    /// The hidden "Favorite" tag (a file is a favorite if it has it).
    pub favorite_tag_id: i64,
    /// The built-in "All" tag that every file has.
    pub all_tag_id: i64,
}

/// What happened during a scan, so the page can say "Added 120 songs".
#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScanReport {
    pub added: usize,
    pub removed: usize,
}

/// What happened when files were dragged in.
#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub added: usize,  // songs that were new to the library
    pub tagged: usize, // songs that got the tag they were dropped on
}
