// =====================================================================
//  applyTheme.ts — paints a set of colors onto the app
// =====================================================================
//
// Every style in the app uses CSS variables like `var(--color-accent)`.
// This function sets those variables on the page's root <html> element.
// The browser then instantly redraws everything that uses them,
// so the whole app changes color at once.

import { COLOR_TOKENS, type ThemeColors } from "./colorTokens";

export function applyColorsToPage(colors: ThemeColors): void {
  const root = document.documentElement; // the <html> element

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
