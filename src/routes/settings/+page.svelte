<!--
  Settings page.

  The page itself only lays things out. Each section is its own component
  file in this same folder, so each one stays short and easy to read:
    * ThemeSection.svelte   – the theme cards, colors + the color editor
    * SkinPreview.svelte    – the tiny picture on each theme card
    * StartupSection.svelte – "run when my PC starts"

  (SvelteKit only treats files starting with "+" as pages, so other
  .svelte files in a route folder are just regular components.)
-->
<script lang="ts">
  import ThemeSection from "./ThemeSection.svelte";
  import StartupSection from "./StartupSection.svelte";
</script>

<h1 class="page-title">Settings</h1>
<p class="page-subtitle">Make Rustic Radio yours.</p>

<div class="sections">
  <StartupSection />
  <ThemeSection />
</div>

<style>
  .sections {
    display: flex;
    flex-direction: column;
    gap: 20px;
    max-width: 760px;
  }
</style>
