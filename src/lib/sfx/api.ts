// =====================================================================
//  api.ts — the bridge from Svelte to the Rust sound-effects commands
// =====================================================================
//
// Same functions as the Music page, but they talk to the `sfx_` commands
// (src-tauri/src/sfx/commands.rs), which use the separate sfx.db file.
// All the types and functions are defined once in src/lib/library/api.ts.

import { makeLibraryApi } from "$lib/library/api";

export const sfxApi = makeLibraryApi("sfx");
