// =====================================================================
//  colorTokens.ts — the list of color "slots" every theme has to fill
// =====================================================================
//
// A "token" is one named color the app uses, like "accent" or "text".
// Every preset (Dark, Light, or one of yours) is just a value for each token.
//
// Want a new kind of color in the app? Add one entry here. Then:
//   * TypeScript will flag every preset that is now missing it,
//   * the Settings page will automatically show a color picker for it,
//   * you can use it in any style as var(--color-<css name>).

export const COLOR_TOKENS = [
  { key: "background", cssName: "background", label: "Background", hint: "Behind everything" },
  { key: "surface", cssName: "surface", label: "Surface", hint: "Sidebar, cards and panels" },
  { key: "surfaceHover", cssName: "surface-hover", label: "Surface hover", hint: "Hovered or selected items" },
  { key: "border", cssName: "border", label: "Border", hint: "Lines between things" },
  { key: "text", cssName: "text", label: "Text", hint: "Main text" },
  { key: "textMuted", cssName: "text-muted", label: "Muted text", hint: "Labels and less important text" },
  { key: "accent", cssName: "accent", label: "Accent", hint: "Buttons, highlights, active page" },
  { key: "accentHover", cssName: "accent-hover", label: "Accent hover", hint: "Accent when hovered" },
  { key: "onAccent", cssName: "on-accent", label: "Text on accent", hint: "Text drawn on top of the accent" },
] as const;
// `as const` tells TypeScript "these exact values will never change",
// which lets it build the precise types below.

/** One of the token keys: "background" | "surface" | ... */
export type ColorKey = (typeof COLOR_TOKENS)[number]["key"];

/** A full set of colors: one hex string (like "#c8102e") per token. */
export type ThemeColors = Record<ColorKey, string>;

/** A saved, named theme. */
export interface ThemePreset {
  id: string; // unique id, never shown to the user
  name: string; // what the user sees, e.g. "Midnight Blue"
  builtIn: boolean; // true for Light/Dark, which can't be edited or deleted
  colors: ThemeColors;
}
