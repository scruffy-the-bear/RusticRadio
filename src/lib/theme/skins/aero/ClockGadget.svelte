<!--
  ClockGadget.svelte — a glossy desktop clock, like the Windows Vista gadget.
  It shows the real time. (It's hidden when the window is too short for it,
  see .aero-clock in aero.css.)
-->
<script lang="ts">
  let { motion }: { motion: boolean } = $props();

  let now = $state(new Date());

  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 1000);
    return () => clearInterval(timer); // stop ticking when the theme changes
  });

  // Each hand as an angle in degrees (a full circle is 360).
  const seconds = $derived(now.getSeconds() * 6);
  const minutes = $derived(now.getMinutes() * 6 + now.getSeconds() / 10);
  const hours = $derived((now.getHours() % 12) * 30 + now.getMinutes() / 2);
</script>

<svg viewBox="0 0 120 120">
  <defs>
    <linearGradient id="clock-rim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" />
      <stop offset="0.48" stop-color="#b7c9d6" />
      <stop offset="0.52" stop-color="#7f99ab" />
      <stop offset="1" stop-color="#e9f4fb" />
    </linearGradient>
    <radialGradient id="clock-face" cx="0.5" cy="0.95" r="1">
      <stop offset="0" stop-color="#d6ffff" />
      <stop offset="0.4" stop-color="#3cb7f2" />
      <stop offset="1" stop-color="#063f86" />
    </radialGradient>
    <linearGradient id="clock-shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.85" />
      <stop offset="1" stop-color="#ffffff" stop-opacity="0.08" />
    </linearGradient>
  </defs>
  <circle cx="60" cy="60" r="56" fill="url(#clock-rim)" stroke="#4d6b80" stroke-width="1" />
  <circle cx="60" cy="60" r="48" fill="url(#clock-face)" stroke="#08396a" stroke-width="1.5" />

  <!-- The 12 marks around the edge; every third one is bigger -->
  {#each { length: 12 } as _, i}
    <rect x={i % 3 ? 59 : 58} y="16" width={i % 3 ? 2 : 4} height={i % 3 ? 5 : 8} rx="1" fill="#ffffff" transform="rotate({i * 30} 60 60)" />
  {/each}

  <g stroke="#ffffff" stroke-linecap="round">
    <path d="M60 64V36" stroke-width="5" transform="rotate({hours} 60 60)" />
    <path d="M60 66V24" stroke-width="3.2" transform="rotate({minutes} 60 60)" />
    {#if motion}<path d="M60 70V20" stroke="#c6ff4a" stroke-width="1.4" transform="rotate({seconds} 60 60)" />{/if}
  </g>
  <circle cx="60" cy="60" r="3.6" fill="#ffffff" stroke="#08396a" />

  <!-- The shine across the top half -->
  <path d="M60 14C34 14 14 34 14 59c14 8 28 5 46 1s32-6 46-2C106 34 86 14 60 14z" fill="url(#clock-shine)" />
</svg>
