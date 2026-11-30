// =====================================================================
//  music/ — everything the Music page needs from Rust
// =====================================================================
//
// In Rust, a folder becomes a "module" when it has a mod.rs file like
// this one. mod.rs lists the files inside the folder:
//
//   models.rs    the shapes of data we send to Svelte (Track, Tag, ...)
//   scanner.rs   finds audio files on disk and reads their info (title, artist ...)
//   library.rs   reads and changes the library in the database
//   commands.rs  the functions the Svelte side can call
//
// `pub mod` = "this file is part of the module, and other code may use it".

pub mod commands;
pub mod library;
pub mod models;
pub mod scanner;

#[cfg(test)]
mod tests;
