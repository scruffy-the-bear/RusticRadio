// =====================================================================
//  builtInPresets.ts — the Dark and Light themes that ship with the app
// =====================================================================
//
// They're color presets for the Default skin (the other skins have their own
// colors, see skins/skins.ts).
//
// These work exactly like presets you make yourself. The only difference
// is `builtIn: true`, which stops them from being edited or deleted.
// (Making a new custom preset while Dark or Light is active starts you
// off with a copy of its colors.)

import type { ThemePreset } from "./colorTokens";

// Cinematic dark: near-black backgrounds, layered charcoal grays, deep red accent.
export const DARK_PRESET: ThemePreset = {
  id: "dark",
  name: "Dark",
  builtIn: true,
  colors: {
    background: "#0b0b0c",
    surface: "#141416",
    surfaceHover: "#1f1f22",
    border: "#2b2b30",
    text: "#ececee",
    textMuted: "#8b8b93",
    accent: "#c8102e",
    accentHover: "#e0263f",
    onAccent: "#ffffff",
  },
};

// Warm earthy light: parchment and tan backgrounds, brown text, saddle-brown accent.
export const LIGHT_PRESET: ThemePreset = {
  id: "light",
  name: "Light",
  builtIn: true,
  colors: {
    background: "#f4ebdc",
    surface: "#e9dbc3",
    surfaceHover: "#dfccae",
    border: "#c9ad85",
    text: "#3a2a1b",
    textMuted: "#7b644b",
    accent: "#8b5a2b",
    accentHover: "#a46b36",
    onAccent: "#fdf6ec",
  },
};

export const BUILT_IN_PRESETS: ThemePreset[] = [DARK_PRESET, LIGHT_PRESET];
