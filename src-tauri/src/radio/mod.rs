// =====================================================================
//  radio/ — everything the Radio page needs from Rust
// =====================================================================
//
// Same layout as the music/ folder:
//
//   models.rs    the shapes of data we send to Svelte (stations)
//   resolver.rs  turns a pasted link (like iheart.com/live/...) into a
//                stream address the player can actually play
//   library.rs     saved stations + song history, stored in the database
//   nowplaying.rs  reads song names out of the stream ("song detection")
//   commands.rs    the functions the Svelte side can call
//
// Ported from the owner's earlier Python app (reference-radio/iHeartPython).

pub mod commands;
pub mod library;
pub mod models;
pub mod nowplaying;
pub mod resolver;

#[cfg(test)]
mod tests;
