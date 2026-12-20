<!--
  Scene.svelte (Frutiger Aero) — the world behind the glass:

    * the living landscape                    (landscape.ts)
    * shiny soap bubbles floating up past it
    * a clock gadget, like on Windows Vista   (ClockGadget.svelte)
    * a few drops of water on the glass

  Colors and positions are in aero.css. It's all decoration, so it's hidden
  from screen readers (aria-hidden).
-->
<script lang="ts">
  import type { SceneProps } from "../skins";
  import { animate } from "../animate";
  import { landscape } from "./landscape";
  import ClockGadget from "./ClockGadget.svelte";

  let { motion }: SceneProps = $props();

  let canvas: HTMLCanvasElement;

  $effect(() => {
    const draw = landscape(canvas);
    if (!draw) return; // no graphics card help: aero.css has a simple sky-and-grass behind this

    let seconds = 0;
    // Keep the picture the same shape as the window. In a big window it's
    // painted a bit smaller and stretched: you can hardly tell behind all that
    // glass, and it's much less work for a computer without a fast graphics card.
    const fit = () => {
      const scale = Math.min(1, 1280 / canvas.clientWidth);
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      draw(seconds); // resizing wipes a canvas, so paint it again right away
    };
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);

    // 20 pictures a second is plenty for slow clouds (and kind to laptops).
    const stop = animate(20, motion, (now) => {
      seconds = now;
      draw(seconds);
    });
    // Cleanup when the theme changes: stop drawing and stop watching the size.
    return () => {
      stop();
      observer.disconnect();
    };
  });

  // Bubbles: [left %, size in pixels, seconds to float up, seconds head start]
  const bubbles = [
    [3, 34, 24, 2], [9, 16, 17, 9], [14, 54, 31, 20], [19, 22, 21, 14], [31, 40, 28, 5], [42, 18, 19, 12], [51, 62, 35, 26],
    [60, 26, 23, 3], [68, 44, 30, 17], [77, 20, 18, 8], [84, 58, 33, 11], [91, 30, 22, 19], [96, 46, 27, 1],
  ];

  // Water drops: [x, y, width, height]
  const drops = [[150, 92, 13, 15], [128, 104, 8, 9], [165, 66, 9, 10], [112, 88, 5, 6], [174, 100, 18, 20], [146, 72, 5, 5], [98, 106, 10, 11], [178, 46, 6, 7], [84, 98, 4, 5], [160, 34, 4, 4]];
</script>

<div class="aero-world" aria-hidden="true">
  <canvas bind:this={canvas}></canvas>
  {#each bubbles as [left, size, duration, start] (left)}
    <span class="aero-bubble" style:left="{left}%" style:--size="{size}px" style:--time="{duration}s" style:--start="-{start}s"></span>
  {/each}
</div>

<!-- The sheet of glass behind the page (why it's separate: see aero.css) -->
<div class="aero-pane" aria-hidden="true"></div>

<div class="aero-clock" aria-hidden="true"><ClockGadget {motion} /></div>

<svg class="aero-drops" viewBox="0 0 200 120" aria-hidden="true">
  <defs>
    <!-- Light comes from above, so a drop is dark at the top and glows at the bottom -->
    <linearGradient id="aero-drop" x1="0.3" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="#0a3d66" stop-opacity="0.5" />
      <stop offset="0.45" stop-color="#bfe9ff" stop-opacity="0.14" />
      <stop offset="1" stop-color="#ffffff" stop-opacity="0.85" />
    </linearGradient>
  </defs>
  {#each drops as [x, y, w, h] (x)}
    <ellipse cx={x + 1} cy={y + h * 0.12} rx={w / 2} ry={h / 2} fill="#002a4a" opacity="0.28" />
    <ellipse cx={x} cy={y} rx={w / 2} ry={h / 2} fill="url(#aero-drop)" stroke="#ffffff" stroke-opacity="0.45" stroke-width="0.6" />
    <ellipse cx={x - w * 0.15} cy={y - h * 0.22} rx={w * 0.15} ry={h * 0.11} fill="#ffffff" />
  {/each}
</svg>
