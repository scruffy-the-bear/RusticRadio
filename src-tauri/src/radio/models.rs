// =====================================================================
//  models.rs — the shapes of radio data sent between Rust and Svelte
// =====================================================================
//
// Mirrored as TypeScript interfaces in src/lib/radio/api.ts.
// `rename_all = "camelCase"` turns `station_id` into `stationId` for Svelte.

use serde::{Deserialize, Serialize};

/// A station that's been looked up and is ready to play right now.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedStation {
    /// iHeartRadio's number for the station, or 0 for a plain stream link.
    pub station_id: i64,
    pub name: String,
    pub description: String,
    /// The station's logo picture (a web address), if it has one.
    pub logo_url: Option<String>,
    /// The actual audio address the player opens.
    pub stream_url: String,
    /// What kind of stream it was, e.g. "secure_shoutcast_stream". Just for info.
    pub stream_kind: String,
    /// The link to save, so we can look the station up again later.
    /// (Stream addresses can change; the iHeart page link doesn't.)
    pub source_url: String,
    /// A key that's the same every time for the same station. See `identity_of`.
    pub identity: String,
}

/// A station in the "Saved stations" list.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SavedStation {
    pub id: i64, // the database row number
    pub station_id: i64,
    pub name: String,
    pub description: String,
    pub logo_url: Option<String>,
    pub source_url: String,
    pub identity: String,
}

/// One result from searching iHeartRadio by name.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub station_id: i64,
    pub name: String,
    pub description: String,
    pub logo_url: Option<String>,
    pub genre: String,
}

/// A song the radio said it was playing. Used both for the live
/// "now playing" message and for rows in the song history.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SongInfo {
    pub id: i64, // database row number (0 until it's been saved)
    pub title: String,
    pub artist: Option<String>,
    pub artwork_url: Option<String>,
    pub station_name: String,
    /// When it was heard, in seconds since 1 Jan 1970 (the usual computer clock format).
    pub played_at: i64,
}

/// The identity key for a station, used to spot duplicates:
/// iHeart stations by their number ("id:1913"), anything else by its link.
pub fn identity_of(station_id: i64, source_url: &str) -> String {
    if station_id != 0 { format!("id:{station_id}") } else { format!("url:{source_url}") }
}
