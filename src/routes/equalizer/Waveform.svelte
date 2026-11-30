<!--
  Waveform.svelte — a live picture of the sound, just for looks.

  Two layers, redrawn about 60 times a second on a <canvas> (a drawing surface):
    * faint bars at the back: how loud each pitch is, bass on the left
    * a glowing line in front: the actual shape of the sound wave

  The numbers come from the AnalyserNode at the end of the effects chain
  (src/lib/equalizer/audioEngine.ts), so you see the sound AFTER the EQ.
  Try switching to "Distortion (8-bit)" and watch the wave turn blocky.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { player } from "$lib/player/player.svelte";

  let canvas: HTMLCanvasElement;

  onMount(() => {
    const ctx = canvas.getContext("2d")!;
    let frame = 0; // the id of the next scheduled drawing, so we can cancel it
    let wave = new Float32Array(2048);
    let spectrum = new Uint8Array(1024);
    let colors = readColors();
    let tick = 0;

    // Keep the drawing sharp: match the canvas's pixels to its size on screen.
    // devicePixelRatio is 2 on "retina"/high-DPI screens.
    const fit = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
    };
    fit();
    const observer = new ResizeObserver(fit); // re-fit whenever the window is resized
    observer.observe(canvas);

    function draw() {
      frame = requestAnimationFrame(draw); // ask to be called again next frame
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      if (++tick % 30 === 0) colors = readColors(); // pick up theme changes now and then

      const analyser = player.engine?.analyser;
      const live = !!analyser && player.playing && player.effectsActive;
      if (live) {
        if (wave.length !== analyser.fftSize) wave = new Float32Array(analyser.fftSize);
        if (spectrum.length !== analyser.frequencyBinCount) spectrum = new Uint8Array(analyser.frequencyBinCount);
        analyser.getFloatTimeDomainData(wave);
        analyser.getByteFrequencyData(spectrum);
      } else {
        // Nothing playing: a calm, slowly breathing line.
        const t = performance.now() / 1000;
        for (let i = 0; i < wave.length; i++) wave[i] = Math.sin(i / 90 + t * 1.5) * 0.02;
        spectrum.fill(0);
      }

      drawBars(width, height);
      drawWave(width, height);
    }

    /** Back layer: 64 bars, spread so bass and treble get fair space (a "log" scale). */
    function drawBars(width: number, height: number) {
      const count = 64;
      const gap = width / count;
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = 0.18;
      for (let b = 0; b < count; b++) {
        const index = Math.floor(Math.pow(spectrum.length, b / count)); // bins grow wider to the right
        const level = (spectrum[Math.min(index, spectrum.length - 1)] ?? 0) / 255;
        const h = level * height * 0.9;
        ctx.fillRect(b * gap + gap * 0.15, height - h, gap * 0.7, h);
      }
      ctx.globalAlpha = 1;
    }

    /** Front layer: the wave, drawn twice (wide + blurry for glow, then thin and bright). */
    function drawWave(width: number, height: number) {
      const mid = height / 2;
      const points = Math.min(wave.length, 1024);
      ctx.beginPath();
      for (let i = 0; i < points; i++) {
        const x = (i / (points - 1)) * width;
        const y = mid - wave[i] * mid * 0.9;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = colors.accent;
      ctx.lineJoin = "round";
      ctx.shadowColor = colors.accent;
      ctx.shadowBlur = 16 * (window.devicePixelRatio || 1);
      ctx.lineWidth = 2.5 * (window.devicePixelRatio || 1);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    draw();
    // Cleanup when the page closes: stop drawing and stop watching the size.
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  });

  /** Canvas can't use var(--color-…) directly, so read the theme's actual color. */
  function readColors() {
    const style = getComputedStyle(document.documentElement);
    return { accent: style.getPropertyValue("--color-accent").trim() || "red" };
  }
</script>

<canvas bind:this={canvas} aria-label="Sound wave picture"></canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
