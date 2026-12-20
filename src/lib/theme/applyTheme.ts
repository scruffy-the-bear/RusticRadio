// =====================================================================
//  applyTheme.ts — paints a theme onto the app
// =====================================================================
//
// Two things happen here:
//
//  1. COLORS. Every style in the app uses CSS variables like
//     `var(--color-accent)`. We set those variables on the page's root
//     <html> element, and the browser instantly redraws everything.
//
//  2. THE SKIN. We write its name on <html>, like  data-skin="aero".
//     All the rules in that skin's stylesheet only work while that's there,
//     so changing this one word swaps the whole look of the app.

import { COLOR_TOKENS, type ThemeColors } from "./colorTokens";
import type { SkinId } from "./skins/skins";

export function applyThemeToPage(skin: SkinId, colors: ThemeColors, motion: boolean): void {
  const root = document.documentElement; // the <html> element

  root.dataset.skin = skin; // becomes the attribute data-skin="..."
  root.dataset.motion = motion ? "on" : "off"; // skins stop their animations when this is "off"

  for (const token of COLOR_TOKENS) {
    // e.g. sets  --color-accent: #c8102e
    root.style.setProperty(`--color-${token.cssName}`, colors[token.key]);
  }

  // Tells built-in controls (scrollbars, color pickers) whether to draw
  // themselves light or dark, based on how bright the background is.
  root.style.colorScheme = isDarkColor(colors.background) ? "dark" : "light";
}

/** Rough check: is this hex color (like "#0b0b0c") dark? */
function isDarkColor(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  // Human eyes see green as brightest and blue as darkest, hence the weights.
  const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
  return brightness < 128;
}
