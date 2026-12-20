<!--
  ChromeBlob.svelte — a canvas showing the liquid chrome from liquidChrome.ts.
  Used small in the header (Scene.svelte) and big in the intro (Splash.svelte).
-->
<script lang="ts">
  import { animate } from "../animate";
  import { liquidChrome } from "./liquidChrome";

  let { motion, width, height }: { motion: boolean; width: number; height: number } = $props();

  let canvas: HTMLCanvasElement;

  $effect(() => {
    const draw = liquidChrome(canvas);
    if (draw) return animate(30, motion, draw); // animate() gives back its own "stop" function
  });
</script>

<!-- Drawn at 1.5x its size on screen, so the edges stay sharp -->
<canvas bind:this={canvas} width={width * 1.5} height={height * 1.5} style:width="{width}px" style:height="{height}px"></canvas>

<style>
  canvas {
    display: block;
  }
</style>
