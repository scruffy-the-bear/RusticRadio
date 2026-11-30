// =====================================================================
//  sfx_editor/ — what the SFX Editor page needs from Rust
// =====================================================================
//
// Almost all of the editing happens on the Svelte side, with the browser's
// built-in sound studio (Web Audio). Rust only does the two things a web
// page isn't allowed to do: read an audio file from disk, and save the
// finished, edited WAV file back to disk.
//
//   files.rs     the pure file logic (testable, no Tauri)
//   commands.rs  the functions the Svelte side can call (editor_...)

pub mod commands;
pub mod files;

#[cfg(test)]
mod tests;
