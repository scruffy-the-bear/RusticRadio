// =====================================================================
//  skins.ts — the list of themes ("skins") the app can wear
// =====================================================================
//
// A SKIN is more than a set of colors. It can change the layout, fonts,
// buttons, sliders, icons, background and animations of the whole app.
//
// Each skin has its own folder next to this file. Inside you'll find:
//
//   <name>.css      All the styling. Every rule sits inside
//                       #app[data-skin="<name>"] { ... }
//                   so it only does anything while that skin is switched on.
//                   ("#app" is the <html> element, see src/app.html. Because
//                   an #id is "stronger" than a .class in CSS, a skin's rules
//                   always beat the normal styles inside the components.)
//   Scene.svelte    Extra things the skin adds around the pages: scenery in
//                   the background, banners, badges ...
//   Splash.svelte   (Y2K only) an intro that plays before you get to the app.
//
// The "default" skin adds nothing. It's the plain app, and the only one that
// uses your color presets (Light / Dark / Custom).
//
// ---- How a skin finds things to style ----
// The pages mark their building blocks with a few shared class names:
//
//   ui-panel    any box that holds content     ui-menu    pop-up menus
//   ui-row      one row of a list              ui-chip    little tag labels
//   ui-switch   on/off switches                ui-pill    preset buttons
//   ui-screen   boxes that draw sound waves    ui-segments  joined-up buttons
//   sound-card  one sound effect               ui-orb     round ▶ buttons
//   flat        a <button> that's only an icon or text. Skins leave these
//               without a button shape:  button:not(.flat) { ... }
//
// shared.css has a few rules that apply to every skin except Default.
//
// ---- Adding a new skin ----
//   1. Make a folder with a css file and a Scene.svelte.
//   2. Add it to SkinId and to SKINS below.
//   3. Draw its little preview in src/routes/settings/SkinPreview.svelte.

import type { Component } from "svelte";
import type { ThemeColors } from "../colorTokens";

import "./shared.css";
import "./geocities/geocities.css";
import "./y2k/y2k.css";
import "./aero/aero.css";
import GeocitiesScene from "./geocities/Scene.svelte";
import Y2kScene from "./y2k/Scene.svelte";
import Y2kSplash from "./y2k/Splash.svelte";
import AeroScene from "./aero/Scene.svelte";

export type SkinId = "default" | "geocities" | "y2k" | "aero";

/** What every Scene.svelte gets told. */
export interface SceneProps {
  motion: boolean; // false = the user switched moving decorations off
  launches: number; // how many times the app has been opened (for the 90s hit counter)
}

/** What a Splash.svelte gets told. */
export interface SplashProps {
  onfinish: () => void; // call this when the intro is over
}

export interface Skin {
  id: SkinId;
  name: string; // what the user sees
  years: string;
  description: string;
  /** The skin's own colors, or null to use the Light / Dark / Custom presets. */
  colors: ThemeColors | null;
  Scene: Component<SceneProps> | null;
  Splash: Component<SplashProps> | null;
}

export const DEFAULT_SKIN: Skin = {
  id: "default",
  name: "Default",
  years: "Today",
  description: "Clean and simple. Choose light, dark or your own colors.",
  colors: null,
  Scene: null,
  Splash: null,
};

export const SKINS: Skin[] = [
  DEFAULT_SKIN,
  {
    id: "geocities",
    name: "Early Web",
    years: "1990–1999",
    description: "Somebody's first homepage: loud tiles, tables and blinking GIFs.",
    colors: {
      background: "#ffffff",
      surface: "#ffffcc",
      surfaceHover: "#ccffff",
      border: "#808080",
      text: "#000000",
      textMuted: "#333399",
      accent: "#cc0066",
      accentHover: "#ff0080",
      onAccent: "#ffff66",
    },
    Scene: GeocitiesScene,
    Splash: null,
  },
  {
    id: "y2k",
    name: "Y2K",
    years: "2000–2004",
    description: "Chrome, neon and a Flash intro. Welcome to the future.",
    colors: {
      background: "#040a14",
      surface: "#0b1728",
      surfaceHover: "#12304a",
      border: "#2a5a80",
      text: "#dcf4ff",
      textMuted: "#86aecb",
      accent: "#b6ff1f",
      accentHover: "#d4ff73",
      onAccent: "#0c1800",
    },
    Scene: Y2kScene,
    Splash: Y2kSplash,
  },
  {
    id: "aero",
    name: "Frutiger Aero",
    years: "2005–2009",
    description: "Glass, gloss, blue skies and fresh green grass.",
    colors: {
      background: "#f6fcff",
      surface: "rgb(255 255 255 / 0.66)",
      surfaceHover: "rgb(190 230 255 / 0.62)",
      border: "rgb(96 160 206 / 0.55)",
      text: "#0b2a44",
      textMuted: "#3a5f7d",
      accent: "#0a74cc",
      accentHover: "#1e93ee",
      onAccent: "#ffffff",
    },
    Scene: AeroScene,
    Splash: null,
  },
];

/** Finds a skin by id. Falls back to Default if the id is unknown. */
export function skinById(id: string): Skin {
  return SKINS.find((s) => s.id === id) ?? DEFAULT_SKIN;
}
