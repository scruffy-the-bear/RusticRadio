// =====================================================================
//  nowplaying.rs — figures out which song the radio is playing
// =====================================================================
//
// Most internet radio streams can carry little text messages mixed in with
// the audio ("ICY metadata", named after the old Shoutcast "icecast" servers).
// If we ask for them with the header `Icy-MetaData: 1`, the server:
//   * answers with a header `icy-metaint: 16000`, meaning
//   * "every 16000 bytes of audio, I'll slip in one message".
// Each message is: 1 byte saying its length (x16), then text like
//     StreamTitle='Tracy Byrd - I'm From The Country';
// iHeartRadio packs more in:
//     StreamTitle='title="I'm From The Country",artist="TRACY BYRD",url="... amgArtworkURL="https://..." ...';
//
// The audio you hear comes from the player in the page. This file opens a
// SECOND, quiet connection to the same stream, throws the audio away, and
// only reads the messages. (A radio stream is small, about 1 MB a minute,
// so the extra connection is cheap.)
//
// It runs on its own background thread. When the song changes it:
//   1. saves the song to the history table (see library.rs), and
//   2. sends a "radio-now-playing" event that the Radio page listens for.

use super::library;
use super::models::SongInfo;
use crate::database::Db;
use std::io::Read;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

/// The name of the event the page listens for.
pub const NOW_PLAYING_EVENT: &str = "radio-now-playing";

/// The most audio bytes we accept between two song messages (1 MB).
/// See read_messages for why there's a limit.
const MAX_METADATA_INTERVAL: usize = 1024 * 1024;

/// Remembers the running watcher so it can be stopped.
/// Holds its "please stop" flag: an AtomicBool is a true/false value that
/// two threads can safely share, wrapped in Arc so both can own it.
#[derive(Default)]
pub struct Watcher(pub Mutex<Option<Arc<AtomicBool>>>);

impl Watcher {
    /// Stops whatever watcher is running (if any) and starts a new one.
    pub fn start(&self, app: AppHandle, stream_url: String, station_name: String) {
        self.stop();
        let stop = Arc::new(AtomicBool::new(false));
        if let Ok(mut slot) = self.0.lock() {
            *slot = Some(stop.clone());
        }
        // std::thread::spawn runs the closure at the same time as the rest of the app.
        std::thread::spawn(move || watch(app, stream_url, station_name, stop));
    }

    /// Asks the running watcher to finish. It notices within a moment.
    pub fn stop(&self) {
        if let Ok(mut slot) = self.0.lock() {
            if let Some(flag) = slot.take() {
                flag.store(true, Ordering::Relaxed);
            }
        }
    }
}

/// The background thread's job. Reconnects a few times if the connection drops.
fn watch(app: AppHandle, stream_url: String, station_name: String, stop: Arc<AtomicBool>) {
    let mut last_song = String::new();
    for _attempt in 0..5 {
        if stop.load(Ordering::Relaxed) {
            return;
        }
        match read_messages(&stream_url, &stop, |raw| {
            let Some(song) = parse_stream_title(raw) else { return };
            // Same song as last time? Nothing new to report.
            let key = format!("{}|{}", song.0, song.1.clone().unwrap_or_default());
            if key == last_song {
                return;
            }
            last_song = key;
            report_song(&app, song, &station_name);
        }) {
            // The stream doesn't send song info at all: nothing more we can do.
            Ok(false) => return,
            // Connection ended or failed: wait a bit, then try again.
            _ => std::thread::sleep(Duration::from_secs(3)),
        }
    }
}

/// Saves the song to history and tells the page.
fn report_song(app: &AppHandle, (title, artist, artwork_url): (String, Option<String>, Option<String>), station: &str) {
    let played_at = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    let mut song = SongInfo { id: 0, title, artist, artwork_url, station_name: station.to_string(), played_at };
    if let Some(db) = app.try_state::<Db>() {
        if let Ok(conn) = db.0.lock() {
            match library::add_history(&conn, &song) {
                Ok(id) => song.id = id,
                Err(e) => eprintln!("Couldn't save song history: {e}"),
            }
        }
    }
    let _ = app.emit(NOW_PLAYING_EVENT, song);
}

/// Connects and calls `on_message` with each metadata text until told to stop.
/// Returns Ok(false) if the stream has no song info, Ok(true) when it ends normally.
pub(crate) fn read_messages(url: &str, stop: &AtomicBool, mut on_message: impl FnMut(&str)) -> Result<bool, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_recv_response(Some(Duration::from_secs(10)))
        .build()
        .into();
    let response = agent
        .get(url)
        .header("User-Agent", "Mozilla/5.0 RusticRadio")
        .header("Icy-MetaData", "1")
        .call()
        .map_err(|e| e.to_string())?;

    // How many audio bytes come between messages.
    let Some(interval) = response
        .headers()
        .get("icy-metaint")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.trim().parse::<usize>().ok())
        .filter(|n| *n > 0)
        // Safety limit: real stations use about 8–64 KB. A broken (or
        // mischievous) server could claim billions, and we'd try to grab
        // that much memory below. Treat silly numbers as "no song info".
        .filter(|n| *n <= MAX_METADATA_INTERVAL)
    else {
        return Ok(false);
    };

    let mut reader = response.into_body().into_reader();
    let mut audio = vec![0u8; interval];
    let mut length_byte = [0u8; 1];
    while !stop.load(Ordering::Relaxed) {
        // Skip the audio, read the length byte, then read the message.
        reader.read_exact(&mut audio).map_err(|e| e.to_string())?;
        reader.read_exact(&mut length_byte).map_err(|e| e.to_string())?;
        let length = length_byte[0] as usize * 16;
        if length == 0 {
            continue; // "no new message this time"
        }
        let mut message = vec![0u8; length];
        reader.read_exact(&mut message).map_err(|e| e.to_string())?;
        // Messages are padded with zero bytes at the end; drop them.
        let text = String::from_utf8_lossy(&message).trim_end_matches('\0').to_string();
        on_message(&text);
    }
    Ok(true)
}

/// Reads a metadata message and returns (title, artist, artwork link).
/// Returns None if there's no song in it (e.g. during an ad break).
pub fn parse_stream_title(raw: &str) -> Option<(String, Option<String>, Option<String>)> {
    // Take the part between  StreamTitle='  and the next  ';
    let start = raw.find("StreamTitle='")? + "StreamTitle='".len();
    let rest = &raw[start..];
    let inner = rest.find("';").map(|end| &rest[..end]).unwrap_or(rest.trim_end_matches('\''));

    let clean = |s: &str| Some(s.trim().to_string()).filter(|s| !s.is_empty());

    // iHeart adds a link to the album cover in either of its styles.
    let artwork = quoted_value(inner, "amgArtworkURL").and_then(|a| clean(&a));

    // iHeart style 1:  title="Song",artist="ARTIST",url="..."
    if quoted_value(inner, "title").is_some() {
        let title = clean(&quoted_value(inner, "title")?)?;
        let artist = quoted_value(inner, "artist").and_then(|a| clean(&a));
        return Some((title, artist.map(|a| tidy_caps(&a)), artwork));
    }

    // iHeart style 2:  Artist - text="Song" song_spot="M" ...
    if let Some(title) = quoted_value(inner, "text") {
        let title = clean(&title)?;
        let artist = inner.split_once(" - text=").and_then(|(artist, _)| clean(artist));
        return Some((title, artist.map(|a| tidy_caps(&a)), artwork));
    }

    // The common style: "Artist - Title"
    let inner = inner.trim();
    if inner.is_empty() {
        return None;
    }
    match inner.split_once(" - ") {
        Some((artist, title)) if !title.trim().is_empty() => {
            Some((title.trim().to_string(), clean(artist), None))
        }
        _ => Some((inner.to_string(), None, None)),
    }
}

/// Finds key="value" in the text and returns value.
fn quoted_value(text: &str, key: &str) -> Option<String> {
    let marker = format!("{key}=\"");
    // Make sure we match `title=` itself, not the end of a longer name like `subtitle=`.
    let mut search_from = 0;
    while let Some(pos) = text[search_from..].find(&marker) {
        let at = search_from + pos;
        let before = text[..at].chars().last();
        if before.is_none_or(|c| !c.is_ascii_alphanumeric()) {
            let start = at + marker.len();
            let end = text[start..].find('"')? + start;
            return Some(text[start..end].to_string());
        }
        search_from = at + marker.len();
    }
    None
}

/// iHeart sends artists in ALL CAPS ("TRACY BYRD"). Make that "Tracy Byrd".
/// Names already in mixed case are left alone.
fn tidy_caps(name: &str) -> String {
    if name.chars().any(|c| c.is_lowercase()) {
        return name.to_string();
    }
    name.split(' ')
        .map(|word| {
            // Leave stylized names like "AC/DC" or "P!NK" exactly as they are.
            if word.chars().any(|c| !c.is_alphabetic() && c != '\'') {
                return word.to_string();
            }
            let mut chars = word.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}
