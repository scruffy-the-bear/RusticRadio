<!--
  Waveform.svelte — a live picture of the sound, just for looks.

  Two layers, redrawn about 60 times a second on a <canvas> (a drawing surface):
    * faint bars at the back: how loud each pitch is, bass on the left
    * a glowing line in front: the actual shape of the sound wave

  The numbers come from the AnalyserNode at the end of the effects chain
  (src/lib/equalizer/audioEngine.ts), so you see the sound AFTER the EQ.
  Try switching to "Distortion (8-bit)" and watch the wave turn blocky.

  Themes can change how it's drawn by setting CSS variables on the box around it:
    --wave-color   the line's color (normally the accent color)
    --wave-glow    how far the line glows, in pixels (normally 16)
    --wave-bars    the bars' style:
                     plain = faint bars behind the line (normal)
                     led   = little green / yellow / red lights
                     gloss = shiny glass bars with a reflection below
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
    let look = readLook();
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
      if (++tick % 30 === 0) look = readLook(); // pick up theme changes now and then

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

    /** Back layer: the bars, spread so bass and treble get fair space (a "log" scale). */
    function drawBars(width: number, height: number) {
      const count = look.bars === "plain" ? 64 : 40;
      const gap = width / count;
      ctx.fillStyle = look.color;
      ctx.globalAlpha = look.bars === "plain" ? 0.18 : 1;
      for (let b = 0; b < count; b++) {
        const index = Math.floor(Math.pow(spectrum.length, b / count)); // bins grow wider to the right
        const level = (spectrum[Math.min(index, spectrum.length - 1)] ?? 0) / 255;
        const x = b * gap + gap * 0.15;
        if (look.bars === "led") drawLeds(x, gap * 0.7, level, height);
        else if (look.bars === "gloss") drawGlass(x, gap * 0.7, level, height);
        else ctx.fillRect(x, height - level * height * 0.9, gap * 0.7, level * height * 0.9);
      }
      ctx.globalAlpha = 1;
    }

    /** One bar made of small lights: green, then yellow, then red at the top. */
    function drawLeds(x: number, barWidth: number, level: number, height: number) {
      const lights = 18;
      const size = height / lights;
      for (let i = 0; i < lights; i++) {
        const on = i < Math.round(level * lights);
        ctx.globalAlpha = on ? 0.75 : 0.1;
        ctx.fillStyle = i > 14 ? "#ff2a2a" : i > 10 ? "#ffe600" : "#19e03c";
        ctx.fillRect(x, height - (i + 1) * size + size * 0.2, barWidth, size * 0.65);
      }
    }

    /** One shiny bar standing on a glass floor, with its reflection underneath. */
    function drawGlass(x: number, barWidth: number, level: number, height: number) {
      const floor = height * 0.74;
      const h = Math.max(2, level * floor * 0.95);
      const shade = ctx.createLinearGradient(x, 0, x + barWidth, 0); // left to right, like a glass tube
      shade.addColorStop(0, "#1b8fe0");
      shade.addColorStop(0.25, "#c9f1ff");
      shade.addColorStop(0.55, "#3fb8f5");
      shade.addColorStop(1, "#0a5fae");
      ctx.fillStyle = shade;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, floor - h, barWidth, h);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, floor - h, barWidth, Math.min(h, 2 * (window.devicePixelRatio || 1)));
      ctx.fillStyle = shade;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(x, floor + 2, barWidth, h * 0.3);
    }

    /** Front layer: the wave, drawn twice (wide + blurry for glow, then thin and bright). */
    function drawWave(width: number, height: number) {
      const mid = height * (look.bars === "gloss" ? 0.4 : 0.5);
      const points = Math.min(wave.length, 1024);
      ctx.beginPath();
      for (let i = 0; i < points; i++) {
        const x = (i / (points - 1)) * width;
        const y = mid - wave[i] * mid * 0.9;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = look.color;
      ctx.lineJoin = "round";
      ctx.shadowColor = look.color;
      ctx.shadowBlur = look.glow * (window.devicePixelRatio || 1);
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

  /** Canvas can't use var(--color-…) directly, so read the theme's actual values. */
  function readLook() {
    const style = getComputedStyle(canvas);
    const read = (name: string) => style.getPropertyValue(name).trim();
    return {
      color: read("--wave-color") || read("--color-accent") || "red",
      glow: Number(read("--wave-glow") || 16),
      bars: read("--wave-bars") || "plain",
    };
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
