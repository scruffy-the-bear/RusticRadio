// =====================================================================
//  resolver.rs — turns a pasted link into something the player can play
// =====================================================================
//
// What you paste is usually an iHeartRadio page, like
//     https://www.iheart.com/live/1019-the-twister-1913
// That's a web page, not audio. To get the audio we:
//   1. pull the station number (1913) off the end of the link,
//   2. ask iHeart's public API about that station,
//   3. pick the best stream address out of its answer.
//
// Anything else that looks like a web address (e.g. a direct
// http://.../stream.mp3 link) is played as-is. Playlist files
// (.pls / .m3u) are opened to find the real stream inside.
//
// Ported from reference-radio/iHeartPython/iheart_player.py.
//
// The network part is passed in as a function (`fetch`), so the tests can
// hand in fake web pages and never touch the internet.

use super::models::{identity_of, ResolvedStation, SearchResult};
use serde_json::Value;
use std::time::Duration;

/// Some servers refuse requests that don't look like they come from a browser.
const USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";

/// iHeart's station lookup. `{id}` is replaced with the station number.
const API_STATION: &str = "https://api.iheart.com/api/v2/content/liveStations/{id}";

/// iHeart's search, limited to live stations. `{q}` is replaced with the search words.
const API_SEARCH: &str = "https://api.iheart.com/api/v3/search/all?keywords={q}&maxRows=30&bundle=false&station=true&artist=false&track=false&playlist=false&podcast=false";

/// Which stream types to prefer, best first. "shoutcast" is a plain audio
/// stream the player handles well; "secure_" means https.
const STREAM_PREFERENCE: [&str; 9] = [
    "secure_shoutcast_stream",
    "shoutcast_stream",
    "secure_hls_stream",
    "hls_stream",
    "secure_pls_stream",
    "pls_stream",
    "stw_stream",
    "secure_rtmp_stream",
    "rtmp_stream",
];

/// Downloads a web address as text, over the real internet.
pub fn fetch_text(url: &str) -> Result<String, String> {
    // An "agent" is a reusable HTTP client. We give up after 15 seconds.
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .build()
        .into();
    let mut response = agent.get(url).header("User-Agent", USER_AGENT).call().map_err(|e| match e {
        // The server answered, but with an error code (404 = not found, etc.)
        ureq::Error::StatusCode(code) => format!("The station server answered with an error (HTTP {code})."),
        _ => "Couldn't reach the internet. Check your connection and try again.".to_string(),
    })?;
    response
        .body_mut()
        .read_to_string()
        .map_err(|_| "The station sent back something unreadable.".to_string())
}

/// Finds the iHeart station number in what was pasted.
///   "1913"                                           → Some(1913)
///   "https://www.iheart.com/live/1019-the-twister-1913" → Some(1913)
///   anything else                                    → None
pub fn parse_live_station_id(text: &str) -> Option<i64> {
    let raw = text.trim();
    // Just a number?
    if !raw.is_empty() && raw.chars().all(|c| c.is_ascii_digit()) {
        return raw.parse().ok();
    }

    // Find "iheart.com/live/" and take the part after it, up to the next / ? or #
    let lower = raw.to_lowercase();
    let marker = "iheart.com/live/";
    let start = lower.find(marker)? + marker.len();
    let segment: &str = lower[start..].split(['/', '?', '#']).next()?;

    // The station number is the digits at the very end: "1019-the-twister-1913" → "1913"
    let digits: String = segment.chars().rev().take_while(|c| c.is_ascii_digit()).collect();
    let digits: String = digits.chars().rev().collect(); // we collected backwards, so flip
    digits.parse().ok()
}

/// Picks the best stream from iHeart's list of `{ "kind": "url" }` pairs.
/// Returns (url, kind), or None if the station has no streams at all.
pub fn pick_stream(streams: &serde_json::Map<String, Value>) -> Option<(String, String)> {
    // A usable entry is a non-empty text value.
    let usable = |kind: &str| {
        streams.get(kind).and_then(Value::as_str).map(str::trim).filter(|url| !url.is_empty())
    };
    // First try our favorite kinds, in order...
    for kind in STREAM_PREFERENCE {
        if let Some(url) = usable(kind) {
            return Some((url.to_string(), kind.to_string()));
        }
    }
    // ...then settle for anything at all.
    streams.keys().find_map(|kind| usable(kind).map(|url| (url.to_string(), kind.clone())))
}

/// Reads the first stream address out of a playlist file.
///   .pls files have lines like  File1=http://...
///   .m3u files are just addresses, one per line (lines starting with # are notes)
pub fn first_playlist_entry(body: &str) -> Option<String> {
    for line in body.lines() {
        let line = line.trim();
        if line.to_lowercase().starts_with("file") {
            if let Some((_, url)) = line.split_once('=') {
                return Some(url.trim().to_string());
            }
        }
        if line.starts_with("http://") || line.starts_with("https://") {
            return Some(line.to_string());
        }
    }
    None
}

/// Is this address a playlist file rather than audio?
fn is_playlist(url: &str, kind: &str) -> bool {
    // Ignore anything after "?" (e.g. "list.pls?token=abc").
    let path = url.split('?').next().unwrap_or(url).to_lowercase();
    kind.contains("pls") || path.ends_with(".pls") || path.ends_with(".m3u")
}

/// If `url` is a playlist, opens it and returns the real stream inside.
fn unwrap_playlist(url: String, kind: &str, fetch: &impl Fn(&str) -> Result<String, String>) -> Result<String, String> {
    if !is_playlist(&url, kind) {
        return Ok(url);
    }
    let body = fetch(&url)?;
    first_playlist_entry(&body).ok_or_else(|| "Couldn't find a stream inside the station's playlist.".to_string())
}

/// The main job: pasted text in, playable station out.
pub fn resolve_station(text: &str, fetch: impl Fn(&str) -> Result<String, String>) -> Result<ResolvedStation, String> {
    let raw = text.trim();
    if raw.is_empty() {
        return Err("Paste a station link first.".into());
    }

    let Some(station_id) = parse_live_station_id(raw) else {
        // Not an iHeart link. Is it some other web address we can try directly?
        return resolve_direct(raw, &fetch);
    };

    // Ask iHeart about the station.
    let body = fetch(&API_STATION.replace("{id}", &station_id.to_string()))?;
    let payload: Value =
        serde_json::from_str(&body).map_err(|_| "iHeartRadio sent back something unexpected.".to_string())?;
    // The answer looks like { "hits": [ { "id": 1913, "name": ..., "streams": {...} } ] }
    let hit = payload
        .get("hits")
        .and_then(Value::as_array)
        .and_then(|hits| hits.first())
        .ok_or_else(|| format!("Couldn't find a live station with number {station_id}."))?;

    let empty = serde_json::Map::new();
    let streams = hit.get("streams").and_then(Value::as_object).unwrap_or(&empty);
    let (stream_url, kind) = pick_stream(streams).ok_or("This station has nothing to play right now.")?;
    let stream_url = unwrap_playlist(stream_url, &kind, &fetch)?;

    // Save a tidy link for this station so it can be looked up again later.
    let source_url = if raw.to_lowercase().contains("iheart.com") {
        raw.to_string()
    } else {
        format!("https://www.iheart.com/live/{station_id}")
    };
    let station_id = hit.get("id").and_then(Value::as_i64).unwrap_or(station_id);
    let text_field = |key: &str| hit.get(key).and_then(Value::as_str).unwrap_or("").trim().to_string();
    let name = Some(text_field("name")).filter(|n| !n.is_empty()).unwrap_or(format!("Station {station_id}"));

    Ok(ResolvedStation {
        identity: identity_of(station_id, &source_url),
        station_id,
        name,
        description: text_field("description"),
        logo_url: Some(text_field("logo")).filter(|l| !l.is_empty()),
        stream_url,
        stream_kind: kind,
        source_url,
    })
}

/// A non-iHeart link, played as-is (after opening it if it's a playlist).
fn resolve_direct(raw: &str, fetch: &impl Fn(&str) -> Result<String, String>) -> Result<ResolvedStation, String> {
    // Add https:// if it was left off ("example.com/stream" → "https://example.com/stream").
    let url = if raw.contains("://") { raw.to_string() } else { format!("https://{raw}") };
    let after_scheme = url.split_once("://").map(|(_, rest)| rest).unwrap_or("");
    let host = after_scheme.split(['/', '?', '#']).next().unwrap_or("");

    let looks_like_web_address = (url.starts_with("http://") || url.starts_with("https://"))
        && host.contains('.')
        && !raw.contains(char::is_whitespace);
    if !looks_like_web_address {
        return Err(
            "That doesn't look like a station link. Try one like https://www.iheart.com/live/1019-the-twister-1913"
                .into(),
        );
    }

    let stream_url = unwrap_playlist(url.clone(), "direct", fetch)?;
    Ok(ResolvedStation {
        identity: identity_of(0, &url),
        station_id: 0,
        name: host.to_string(),
        description: "Direct stream link".into(),
        logo_url: None,
        stream_url,
        stream_kind: "direct".into(),
        source_url: url,
    })
}

/// Searches iHeartRadio's live stations by name, city, genre ...
pub fn search_stations(query: &str, fetch: impl Fn(&str) -> Result<String, String>) -> Result<Vec<SearchResult>, String> {
    let query = query.trim();
    if query.is_empty() {
        return Ok(Vec::new());
    }
    let body = fetch(&API_SEARCH.replace("{q}", &percent_encode(query)))?;
    let payload: Value =
        serde_json::from_str(&body).map_err(|_| "iHeartRadio sent back something unexpected.".to_string())?;
    Ok(parse_search_results(&payload))
}

/// Pulls the station list out of a search answer:
/// { "results": { "stations": [ { "id": 8625, "name": ..., "imageUrl": ... } ] } }
pub fn parse_search_results(payload: &Value) -> Vec<SearchResult> {
    let Some(stations) = payload.pointer("/results/stations").and_then(Value::as_array) else {
        return Vec::new();
    };
    stations
        .iter()
        .filter_map(|hit| {
            let text = |key: &str| hit.get(key).and_then(Value::as_str).unwrap_or("").trim().to_string();
            Some(SearchResult {
                station_id: hit.get("id").and_then(Value::as_i64)?, // skip entries without a number
                name: text("name"),
                description: text("description"),
                logo_url: Some(text("imageUrl")).filter(|l| !l.is_empty()),
                genre: text("genre"),
            })
        })
        .collect()
}

/// Makes text safe to put inside a web address: "rock & roll" → "rock%20%26%20roll".
/// Letters, digits and a few symbols stay; everything else becomes %XX codes.
fn percent_encode(text: &str) -> String {
    text.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}
