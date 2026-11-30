// =====================================================================
//  sfx/ — everything the Sound Effects page needs from Rust
// =====================================================================
//
// A sound-effects library works exactly like the music library: folders,
// files, categories and tags. So instead of writing all that again, the
// SFX page REUSES the music code (music/library.rs, music/scanner.rs) and
// just points it at a different database file, sfx.db (see database.rs).
// That keeps sound effects completely separate from your music.
//
//   commands.rs  the functions the Svelte side can call (sfx_...)
//
// Dragging sounds OUT of the window into another app (a video editor)
// is done by the `tauri-plugin-drag` plugin, switched on in lib.rs.
// The Svelte side starts it, see src/lib/library/dragOut.ts.

pub mod commands;

#[cfg(test)]
mod tests;
