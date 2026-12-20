<!--
  SkinPreview.svelte — a tiny drawing of what a theme looks like, shown on its
  card in Settings.

  It's a miniature app: a menu, a page with a title and some lines, and a
  player at the bottom, styled differently for each theme. The colors are
  written out here on purpose (instead of var(--color-…)), because each little
  picture has to look like ITS theme, not the one that's switched on.
  Only Default uses your current Light / Dark / Custom colors.

  (The parts are called mini-page and so on, because the themes' stylesheets
  already use .page for the real one.)
-->
<script lang="ts">
  import { theme } from "$lib/theme/themeManager.svelte";
  import type { SkinId } from "$lib/theme/skins/skins";
  import boombox from "$lib/theme/skins/geocities/gifs/still/boombox.gif";
  import notes from "$lib/theme/skins/geocities/gifs/tile-music.gif";

  let { skin }: { skin: SkinId } = $props();

  // The Default theme's picture shows the colors you picked for it.
  const colors = $derived(theme.activePreset.colors);
</script>

<span
  class="pic {skin}"
  aria-hidden="true"
  style:--bg={colors.background}
  style:--panel={colors.surface}
  style:--line={colors.border}
  style:--ink={colors.textMuted}
  style:--accent={colors.accent}
  style:--notes="url({notes})"
>
  {#if skin === "geocities"}<img src={boombox} alt="" />{/if}
  <span class="mini-menu"><i></i><i></i><i></i></span>
  <span class="mini-page"><b></b><i></i><i></i><i></i></span>
  <span class="mini-player"><em></em></span>
</span>

<style>
  .pic {
    position: relative;
    display: block;
    width: 100%;
    height: 104px;
    overflow: hidden;
  }
  .mini-menu,
  .mini-page,
  .mini-player {
    position: absolute;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  i,
  b,
  em {
    display: block;
  }

  /* ---- Default: simple shapes in your colors ---- */
  .default {
    background: var(--bg);
  }
  .default .mini-menu {
    inset: 0 auto 18px 0;
    width: 30%;
    padding: 12px 8px;
    background: var(--panel);
    border-right: 1px solid var(--line);
  }
  .default .mini-page {
    inset: 10px 10px 26px calc(30% + 10px);
  }
  .default .mini-player {
    inset: auto 0 0;
    height: 18px;
    align-items: center;
    justify-content: center;
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
  .default i {
    height: 4px;
    border-radius: 2px;
    background: var(--ink);
    opacity: 0.55;
  }
  .default b {
    width: 45%;
    height: 8px;
    margin-bottom: 4px;
    border-radius: 2px;
    background: var(--ink);
  }
  .default em {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--accent);
  }

  /* ---- Early Web: stars, a loud tile, tables and grey buttons ---- */
  .geocities {
    background:
      radial-gradient(circle at 12% 20%, #fff 0.8px, transparent 1.2px) 0 0 / 34px 26px,
      radial-gradient(circle at 70% 60%, #ff9 0.8px, transparent 1.2px) 0 0 / 47px 31px,
      #000022;
  }
  .geocities img {
    position: absolute;
    top: 1px;
    left: calc(50% - 16px);
    width: 32px;
    image-rendering: pixelated;
  }
  .geocities .mini-menu {
    inset: 32px auto 20px 5px;
    width: 27%;
    gap: 0;
  }
  .geocities .mini-menu i {
    height: 11px;
    border: 2px outset #f2f2f2;
    background: #c0c0c0;
  }
  .geocities .mini-page {
    inset: 28px 5px 20px calc(27% + 10px);
    padding: 5px 7px;
    gap: 0;
    border: 3px outset #ddd;
    background: var(--notes) 0 0 / 36px;
  }
  .geocities .mini-page b {
    width: 60%;
    height: 9px;
    margin-bottom: 4px;
    background: linear-gradient(90deg, #f00, #f90, #ff0, #0c0, #0cf, #33f, #c0c);
  }
  .geocities .mini-page i {
    height: 9px;
    border: 1px inset #999;
    background: #ffffcc;
  }
  .geocities .mini-player {
    inset: auto 0 0;
    height: 16px;
    align-items: center;
    justify-content: center;
    border: 2px outset #fff;
    background: #c0c0c0;
  }
  .geocities em {
    width: 22px;
    height: 10px;
    border: 2px outset #f2f2f2;
    background: #cc0066;
  }

  /* ---- Y2K: a chrome bar on top, neon pods and a wireframe planet ---- */
  .y2k {
    background: radial-gradient(ellipse at 75% 60%, #0f4676, transparent 62%), linear-gradient(#02060d, #071527);
  }
  .y2k::after {
    content: "";
    position: absolute;
    right: -14px;
    bottom: 4px;
    width: 78px;
    height: 78px;
    border: 1px solid #25e6ff;
    border-radius: 50%;
    background:
      radial-gradient(ellipse 48% 100% at center, transparent 97%, #25e6ff 98%, transparent 100%),
      radial-gradient(ellipse 18% 100% at center, transparent 95%, #25e6ff 97%, transparent 100%),
      repeating-linear-gradient(transparent 0 14px, #25e6ff 14px 15px);
    opacity: 0.6;
    transform: rotate(-22deg);
  }
  .y2k .mini-menu {
    inset: 0 0 auto;
    z-index: 1;
    flex-direction: row;
    height: 20px;
    padding: 5px 8px 7px 32%;
    border-bottom: 3px solid #b9cad8;
    background: linear-gradient(105deg, #fff, #8a9bab 14%, #e6eff6 25%, #b6ff1f 25.5%, #b6ff1f 27%, #0b1c2e 27.5%);
    box-shadow: 0 1px 6px #25e6ff;
  }
  .y2k .mini-menu i {
    flex: 1;
    border-radius: 2px 6px 2px 6px;
    background: linear-gradient(#41657f, #0b1b2b);
  }
  .y2k .mini-menu i:first-child {
    background: #b6ff1f;
  }
  .y2k .mini-page {
    inset: 29px 10px 24px;
    z-index: 1;
    width: 64%;
    padding: 8px;
    border: 1px solid #2f8fc4;
    border-radius: 2px 12px 2px 12px;
    background: rgb(10 30 50 / 0.85);
  }
  .y2k .mini-page b {
    width: 55%;
    height: 7px;
    background: linear-gradient(#fff, #8a9bab 48%, #43525f 52%, #f4f9fd);
  }
  .y2k .mini-page i {
    height: 3px;
    background: linear-gradient(90deg, #25e6ff, transparent);
  }
  .y2k .mini-player {
    inset: auto 0 0;
    z-index: 1;
    height: 16px;
    align-items: center;
    background: linear-gradient(#93a6b8, #2a3846 49%, #121b25 51%, #5d7183);
  }
  .y2k em {
    width: 20px;
    height: 20px;
    margin-top: -6px;
    border: 2px solid #c5d3de;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 25%, #fff, #b6ff1f 45%, #3b5c00);
  }

  /* ---- Frutiger Aero: sky, grass and glass ---- */
  .aero {
    background:
      radial-gradient(circle at 88% 6%, #fff 0, rgb(255 255 255 / 0.7) 12%, transparent 38%),
      radial-gradient(ellipse 22% 9% at 60% 12%, #fff 60%, transparent),
      radial-gradient(ellipse 90% 52% at 22% 112%, #84d62c 0 60%, #4fa80f 98%, transparent 99%),
      radial-gradient(ellipse 90% 40% at 85% 112%, #5fbf1a 0 60%, #2f8a08 98%, transparent 99%),
      linear-gradient(#1877d4, #7fd4fb 58%, #e8fbff 75%);
  }
  .aero .mini-menu,
  .aero .mini-page {
    border: 1px solid #fff;
    border-radius: 6px;
    background: linear-gradient(115deg, rgb(255 255 255 / 0.75) 30%, rgb(255 255 255 / 0.45) 31%);
    box-shadow: 0 0 0 1px rgb(38 108 160 / 0.4), 0 3px 8px rgb(0 45 85 / 0.35);
  }
  .aero .mini-menu {
    inset: 7px auto auto 7px;
    width: 26%;
    padding: 6px;
  }
  .aero .mini-menu i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: radial-gradient(ellipse 70% 45% at 50% 24%, #fff, transparent), #1a9be8;
  }
  .aero .mini-menu i:nth-child(2) {
    background: radial-gradient(ellipse 70% 45% at 50% 24%, #fff, transparent), #ff9a1a;
  }
  .aero .mini-menu i:nth-child(3) {
    background: radial-gradient(ellipse 70% 45% at 50% 24%, #fff, transparent), #55b81a;
  }
  .aero .mini-page {
    inset: 7px 7px 25px calc(26% + 14px);
    padding: 7px 9px;
  }
  .aero .mini-page b {
    width: 50%;
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(#a5dcfb, #3fa3e6 47%, #0b6cbf 53%, #35b4f0);
  }
  .aero .mini-page i {
    height: 7px;
    border-radius: 3px;
    background: linear-gradient(#fff, #d9effc);
  }
  .aero .mini-player {
    inset: auto 7px 5px;
    height: 14px;
    align-items: center;
    border-radius: 7px;
    background: linear-gradient(rgb(255 255 255 / 0.55), rgb(40 95 145 / 0.85) 48%, rgb(5 35 75 / 0.9) 52%, #1d6fae);
  }
  .aero em {
    width: 19px;
    height: 19px;
    margin-top: -3px;
    border: 1px solid #e3f2fb;
    border-radius: 50%;
    background: radial-gradient(ellipse 70% 45% at 50% 24%, #fff, transparent), radial-gradient(circle at 50% 108%, #c2fbff, #22a6f2 45%, #05498f);
  }
</style>
