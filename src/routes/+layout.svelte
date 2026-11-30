<!--
  +layout.svelte — the "frame" around every page.

  SvelteKit rule: a file called +layout.svelte wraps every page in its folder
  and all folders below it. Because this one sits at the top of `routes/`,
  it wraps the WHOLE app. So it's where things that are always on screen go:
  the sidebar, and the code that applies your theme colors.

  The current page gets drawn where `{@render children()}` is.
-->
<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import Sidebar from "$lib/components/Sidebar.svelte";
  import PlayerBar from "$lib/components/PlayerBar.svelte";
  import ContextMenu from "$lib/components/ContextMenu.svelte";
  import { dev } from "$app/environment"; // true when running `npm run tauri dev`
  import { theme } from "$lib/theme/themeManager.svelte";
  import { equalizer } from "$lib/equalizer/equalizer.svelte";
  import { applyColorsToPage } from "$lib/theme/applyTheme";

  // `children` is the current page, passed in by SvelteKit.
  let { children } = $props();

  // onMount runs once, when the app first appears.
  // Load the saved theme presets from disk.
  onMount(() => {
    theme.load();
    // Load the saved Equalizer, so it applies to music before you visit that page.
    equalizer.load();
  });

  // Switch off the Windows right-click menu (Refresh / Save as / Print...)
  // everywhere, EXCEPT in text boxes, where you still want Cut / Copy / Paste.
  // Things with their own menu call showContextMenu() and stop the event
  // before it gets here.
  // While developing, Shift+right-click still shows the normal menu so you
  // can reach "Inspect" for debugging.
  function blockDefaultMenu(e: MouseEvent) {
    const target = e.target as HTMLElement;
    const isTextBox = target.closest("input, textarea, [contenteditable]");
    if (isTextBox || (dev && e.shiftKey)) return;
    e.preventDefault();
  }

  // $effect re-runs automatically whenever anything it reads changes.
  // It reads `theme.activePreset.colors`, so any theme switch or color edit
  // instantly repaints the whole app.
  $effect(() => {
    applyColorsToPage(theme.activePreset.colors);
  });
</script>

<div class="app">
  <Sidebar />
  <main class="page">
    {@render children()}
  </main>
  <PlayerBar />
</div>

<!-- The right-click menu, drawn on top of everything when open. -->
<ContextMenu />
<svelte:window oncontextmenu={blockDefaultMenu} />

<style>
  /* Grid layout:
       ┌─────────┬──────────────┐
       │ sidebar │ page         │
       ├─────────┴──────────────┤
       │ player bar (full width)│
       └────────────────────────┘ */
  .app {
    display: grid;
    grid-template-columns: var(--sidebar-width) 1fr;
    grid-template-rows: 1fr auto;
    height: 100vh;
  }
  .app :global(.player-bar) {
    grid-column: 1 / -1; /* stretch across both columns */
  }

  .page {
    overflow-y: auto; /* only the page area scrolls */
    padding: 32px 40px;
    background: var(--color-background);
  }
</style>
