<!--
  EditorWaveform.svelte — a picture of the sound, before and after the effects.

    faint grey   the original sound
    accent color the finished sound, with every effect applied
    thin line    the playhead, while previewing

  Both share one time scale (seconds, left to right), so you can SEE what an
  effect does: reverb and echo make the sound longer, "Chipmunk" makes it
  shorter, distortion makes it fatter.

  The "after" sound is worked out by sfxEditor.svelte.ts a moment after you
  stop moving a slider; this file only draws.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { sfxEditor as editor } from "$lib/sfxEditor/sfxEditor.svelte";
  import { peaks } from "$lib/sfxEditor/render";

  let canvas: HTMLCanvasElement;
  let width = $state(0); // the canvas's size on screen, kept up to date below
  let height = $state(0);

  onMount(() => {
    // Re-measure whenever the window is resized.
    const observer = new ResizeObserver(() => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  });

  // The loudness columns, worked out again only when a sound or the size
  // changes (not on every playhead move, which happens 60 times a second).
  const before = $derived(editor.original && width ? peaks(editor.original, Math.round(width)) : null);
  const after = $derived(editor.edited && width ? peaks(editor.edited, Math.round(width)) : null);

  // $effect re-runs whenever anything it reads changes: the sounds, the size,
  // or the playhead position. Then it redraws.
  $effect(() => {
    draw(before, after, editor.position, editor.playing, width, height);
  });

  function draw(before: Float32Array | null, after: Float32Array | null, position: number, playing: boolean, w: number, h: number) {
    if (!canvas || !w || !h) return;
    const ratio = window.devicePixelRatio || 1; // sharp on high-DPI screens
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, w, h);

    // Themes can pick their own colors for this box with --wave-color / --wave-muted.
    const styles = getComputedStyle(canvas);
    const read = (name: string) => styles.getPropertyValue(name).trim();
    const accent = read("--wave-color") || read("--color-accent");
    const muted = read("--wave-muted") || read("--color-text-muted");

    const originalSeconds = editor.original?.duration ?? 0;
    const editedSeconds = editor.edited?.duration ?? 0;
    const total = Math.max(originalSeconds, editedSeconds) || 1; // the whole width = this many seconds
    const middle = h / 2;

    /** Draws one sound as mirrored bars, squeezed into its share of the width. */
    const bars = (columns: Float32Array, seconds: number, color: string, alpha: number) => {
      const span = (seconds / total) * w; // how many pixels wide this sound is
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      for (let x = 0; x < span; x++) {
        const v = columns[Math.floor((x / span) * columns.length)] ?? 0;
        const bar = Math.max(1, v * (h / 2 - 6));
        ctx.fillRect(x, middle - bar, 1, bar * 2);
      }
      ctx.globalAlpha = 1;
    };

    // The center line.
    ctx.fillStyle = muted;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, middle, w, 1);
    ctx.globalAlpha = 1;

    if (before) bars(before, originalSeconds, muted, after ? 0.35 : 0.8);
    if (after) bars(after, editedSeconds, accent, 0.9);

    // The playhead.
    if (playing) {
      const x = (position / total) * w;
      ctx.fillStyle = accent;
      ctx.fillRect(Math.round(x), 0, 2, h);
    }
  }
</script>

<canvas bind:this={canvas}></canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
