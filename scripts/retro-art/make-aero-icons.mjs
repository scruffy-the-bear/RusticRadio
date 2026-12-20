// =====================================================================
//  make-aero-icons.mjs — the glossy round icons of the Frutiger Aero theme
// =====================================================================
//
// Run it from the project folder after changing something here:
//
//     node scripts/retro-art/make-aero-icons.mjs
//
// Every icon is the same glass ball in another color, with a white picture
// inside. What makes it look like glass:
//   1. it's brightest at the BOTTOM, as if light shines through it
//   2. a white shine covers the top half, with a clear edge
//   3. a thin bright ring just inside the edge
//   4. a soft shadow underneath

import fs from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../../src/lib/theme/skins/aero/icons/", import.meta.url));

/** colors = [glow at the bottom, main color, dark edge] */
function ball(name, [glow, main, edge], picture) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="body" cx="0.5" cy="0.92" r="0.95">
      <stop offset="0" stop-color="${glow}"/><stop offset="0.42" stop-color="${main}"/><stop offset="1" stop-color="${edge}"/>
    </radialGradient>
    <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.96"/><stop offset="1" stop-color="#fff" stop-opacity="0.12"/>
    </linearGradient>
    <radialGradient id="shadow"><stop offset="0.3" stop-color="#00213d" stop-opacity="0.5"/><stop offset="1" stop-color="#00213d" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="32" cy="59" rx="25" ry="4.500" fill="url(#shadow)"/>
  <circle cx="32" cy="31" r="28" fill="url(#body)" stroke="${edge}" stroke-width="1.200"/>
  <circle cx="32" cy="31" r="26.600" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="1.200"/>
  <g transform="translate(0 1.500)" fill="${edge}" stroke="${edge}" opacity="0.65">${picture}</g>
  <g fill="#fff" stroke="#fff">${picture}</g>
  <path d="M32 5.200c-13.500 0-24 9.600-24.600 22.300C14.500 32.600 22.500 30.500 32 28.800s17.500-2.400 24.600-1.300C56 14.800 45.500 5.200 32 5.200z" fill="url(#shine)"/>
</svg>
`;
  fs.writeFileSync(`${OUT}${name}.svg`, svg);
  console.log(`${name}.svg`, svg.length, "bytes");
}

const line = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';

ball("music", ["#a8f0ff", "#1a9be8", "#074a94"],
  '<path stroke="none" d="M25 18.500l19-4.500v24.500a6 4.800 -15 1 1-4-4.500V22.200l-11 2.600V42.500a6 4.800 -15 1 1-4-4.500z"/>');
ball("radio", ["#fff3a0", "#ff9a1a", "#b34700"],
  `<g ${line} stroke-width="3.200"><path d="M32 30v20M25.500 50h13"/><path d="M24.500 22.500a10.500 10.500 0 0 0 0 15M39.500 22.500a10.500 10.500 0 0 1 0 15M18.500 17.500a18 18 0 0 0 0 25M45.500 17.500a18 18 0 0 1 0 25"/></g><circle cx="32" cy="30" r="4.200" stroke="none"/>`);
ball("equalizer", ["#e6ff8a", "#55b81a", "#1f6b00"],
  '<g stroke="none"><rect x="17" y="30" width="6.500" height="15" rx="2"/><rect x="25.200" y="19" width="6.500" height="26" rx="2"/><rect x="33.400" y="25" width="6.500" height="20" rx="2"/><rect x="41.600" y="34" width="6.500" height="11" rx="2"/></g>');
ball("sfx", ["#ffc4f4", "#c238c9", "#640b78"],
  `<path stroke="none" d="M15 26h7.500L33 17v29l-10.500-9H15z"/><path ${line} stroke-width="3.400" d="M38.500 25a9 9 0 0 1 0 13M43.500 19.500a17 17 0 0 1 0 24"/>`);
ball("sfx-editor", ["#b4ffe9", "#10b3a3", "#00605f"],
  `<path ${line} stroke-width="3.400" d="M13.500 33h5l3.500-10 5 20 4.500-15 2.500 5"/><path stroke="none" d="M35.500 45.500l1.600-6.600 12-12 5 5-12 12zM50.600 25.400l1.900-1.900a1.800 1.800 0 0 1 2.500 0l2.500 2.500a1.800 1.800 0 0 1 0 2.500l-1.900 1.900z"/>`);
ball("settings", ["#f2fbff", "#7d9db5", "#2d475c"],
  (() => {
    const teeth = Array.from({ length: 8 }, (_, i) => `<rect x="28.500" y="14.500" width="7" height="9" rx="1.800" transform="rotate(${i * 45} 32 32)"/>`).join("");
    return `<g stroke="none">${teeth}<path fill-rule="evenodd" d="M32 20.500a11.500 11.500 0 1 0 0 23 11.500 11.500 0 0 0 0-23zm0 6.500a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/></g>`;
  })());
// The app's logo: an old radio dial
ball("logo", ["#d9ff8f", "#2bb35a", "#005a6e"],
  `<path ${line} stroke-width="2.800" d="M17 24.500h30v20H17zM22 24.500l19-9"/><circle cx="26" cy="34.500" r="5" stroke="none"/><path ${line} stroke-width="2.600" d="M36.500 31h6M36.500 37.500h6"/>`);
