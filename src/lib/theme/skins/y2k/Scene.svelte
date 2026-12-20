<!--
  Scene.svelte (Y2K) — everything floating around behind the pages:

    * big metallic swooshes
    * a spinning wireframe globe          (globe.ts)
    * a blob of liquid chrome in the header (liquidChrome.ts)
    * tiny technical-looking text that means nothing at all

  Colors and positions are in y2k.css. It's all decoration, so it's hidden
  from screen readers (aria-hidden).
-->
<script lang="ts">
  import type { SceneProps } from "../skins";
  import { animate } from "../animate";
  import { drawGlobe } from "./globe";
  import ChromeBlob from "./ChromeBlob.svelte";

  let { motion }: SceneProps = $props();

  let globe: HTMLCanvasElement;
  const GLOBE_SIZE = 720;

  $effect(() => {
    const ctx = globe.getContext("2d")!;
    return animate(24, motion, (time) => drawGlobe(ctx, GLOBE_SIZE, time));
  });
</script>

<div class="y2-scene" aria-hidden="true">
  <canvas class="y2-globe" bind:this={globe} width={GLOBE_SIZE} height={GLOBE_SIZE}></canvas>

  <!-- The swooshes. Each is two curves that meet in a point, filled with metal. -->
  <svg class="y2-swoosh" viewBox="0 0 1200 780" preserveAspectRatio="none">
    <defs>
      <linearGradient id="y2-metal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#eaf6ff" />
        <stop offset="0.35" stop-color="#6f8ba3" />
        <stop offset="0.5" stop-color="#1a2b3c" />
        <stop offset="0.75" stop-color="#5d7d97" />
        <stop offset="1" stop-color="#c9e4f7" />
      </linearGradient>
      <linearGradient id="y2-neon" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#b6ff1f" stop-opacity="0" />
        <stop offset="0.5" stop-color="#b6ff1f" />
        <stop offset="1" stop-color="#25e6ff" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path d="M-40 700 C 260 760, 620 560, 1240 120 C 660 500, 300 660, -40 640 Z" fill="url(#y2-metal)" opacity="0.34" />
    <path d="M-40 560 C 300 700, 760 620, 1240 330 C 780 560, 340 620, -40 530 Z" fill="url(#y2-metal)" opacity="0.2" />
    <path d="M-40 706 C 260 766, 620 566, 1240 126" fill="none" stroke="url(#y2-neon)" stroke-width="3" />
    <path d="M-40 520 C 340 610, 780 550, 1240 322" fill="none" stroke="url(#y2-neon)" stroke-width="1.5" opacity="0.7" />
  </svg>
</div>

<div class="y2-readout" aria-hidden="true">{"[+] RR-2000 v2.0\nSYS.READY // ONLINE\n44.1 KHZ // STEREO"}</div>

<div class="y2-blob" aria-hidden="true">
  <ChromeBlob {motion} width={230} height={130} />
</div>
