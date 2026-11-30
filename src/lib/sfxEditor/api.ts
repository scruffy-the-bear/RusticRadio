// =====================================================================
//  api.ts — the bridge from Svelte to the SFX Editor's Rust commands
// =====================================================================
//
// See src-tauri/src/sfx_editor/commands.rs. Both commands move whole audio
// files as raw bytes instead of JSON, which is much faster for big files.

import { invoke } from "@tauri-apps/api/core";

/** Reads an audio file from disk. Comes back as raw bytes (an ArrayBuffer). */
export const readFile = (path: string) => invoke<ArrayBuffer>("editor_read_file", { path });

/**
 * Saves WAV bytes to `path`. `original` is the file being edited: Rust
 * refuses to overwrite it. The paths go in "headers", which can only hold
 * plain English characters, so encodeURIComponent turns "é" into "%C3%A9".
 */
export const saveWav = (path: string, bytes: Uint8Array<ArrayBuffer>, original: string | null) =>
  invoke<void>("editor_save_wav", bytes, {
    headers: {
      path: encodeURIComponent(path),
      ...(original ? { original: encodeURIComponent(original) } : {}),
    },
  });
