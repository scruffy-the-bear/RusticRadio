<!--
  Sound Effects page — your SFX library, with tags, and drag-and-drop
  straight into other apps like DaVinci Resolve.

  It works like the Music page (same tag panel, same right-click menus),
  but the sounds are shown as a grid of cards, and they're stored in their
  own library, separate from your music.

  This file only arranges the pieces:
    $lib/sfx/sfxLibrary.svelte.ts  this page's library + drag state (start reading here!)
                                   (in src/lib because the SFX Editor uses it too)
    SoundGrid.svelte      the grid of sounds

  Shared with the Music page, in src/lib/library/:
    audioLibrary.svelte.ts  all the state + logic
    libraryDrag.svelte.ts   dragging onto tags, in from Explorer, out to other apps
    dragOut.ts              the "out to other apps" part
    FoldersMenu / TagPanel / SelectionBar / DragOverlays .svelte

  Layout:
    ┌────────────────────────────────────────────────────┐
    │ Sound Effects     [search]  [Folders] [Add folder] │
    ├───────────┬────────────────────────────────────────┤
    │ TagPanel  │ SelectionBar                           │
    │           │ SoundGrid  ▢ ▢ ▢ ▢                     │
    │           │            ▢ ▢ ▢ ▢                     │
    └───────────┴────────────────────────────────────────┘
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { sfxLibrary as lib, sfxDrag } from "$lib/sfx/sfxLibrary.svelte";
  import FoldersMenu from "$lib/library/FoldersMenu.svelte";
  import TagPanel from "$lib/library/TagPanel.svelte";
  import SelectionBar from "$lib/library/SelectionBar.svelte";
  import DragOverlays from "$lib/library/DragOverlays.svelte";
  import SoundGrid from "./SoundGrid.svelte";

  onMount(() => {
    // Load the library the first time this page opens.
    if (!lib.loaded) lib.refresh();

    // Listen for files dragged in from File Explorer while this page is open.
    const stopListening = sfxDrag.listenForFileDrops();
    // Whatever onMount returns runs when the page closes: stop listening then.
    return () => {
      stopListening.then((stop) => stop());
    };
  });
</script>

<div class="sfx-page">
  <header class="top">
    <div>
      <h1 class="page-title">Sound Effects</h1>
      <p class="count">
        {lib.visibleTracks.length} of {lib.count(lib.tracks.length)}
        {#if lib.busy}· <span class="busy">{lib.busy}</span>{/if}
        {#if lib.message && !lib.busy}· {lib.message}{/if}
      </p>
    </div>

    <div class="actions">
      <!-- bind:value keeps the text box and lib.search in sync both ways -->
      <input type="text" class="search" placeholder="Search sounds, tags…" bind:value={lib.search} />
      <FoldersMenu {lib} />
      <button class="primary" onclick={() => lib.pickAndAddFolder()} disabled={!!lib.busy}>+ Add folder</button>
    </div>
  </header>

  {#if lib.loaded && lib.folders.length === 0 && lib.tracks.length === 0}
    <!-- First run: nothing added yet -->
    <div class="empty" class:drop-here={sfxDrag.draggingFiles}>
      <h2>No sound effects yet</h2>
      <p>
        Add a folder of sound effects, or drag sound files and folders straight onto this window. They're kept
        separate from your music. Later, drag any sound from here right into your video editor. Your files are never
        moved or changed.
      </p>
      <button class="primary" onclick={() => lib.pickAndAddFolder()}>+ Add a sound effects folder</button>
    </div>
  {:else}
    <div class="body">
      <TagPanel {lib} drag={sfxDrag} />
      <div class="main">
        <SelectionBar {lib} />
        <SoundGrid />
      </div>
    </div>
  {/if}
</div>

<!-- The banner / mouse label shown while dragging. -->
<DragOverlays {lib} drag={sfxDrag} />

<style>
  /* Fill the whole page area, and let only the inner lists scroll. */
  .sfx-page {
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: 16px;
  }

  .top {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
  }
  .count {
    margin: 0;
    color: var(--color-text-muted);
    font-size: 0.9rem;
  }
  .busy {
    color: var(--color-accent);
  }
  .actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .search {
    width: 260px;
  }

  .body {
    flex: 1;
    min-height: 0; /* lets children scroll instead of growing the page */
    display: grid;
    grid-template-columns: 230px 1fr;
    gap: 16px;
  }
  .main {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    min-width: 0;
  }

  .empty {
    margin: 60px auto;
    max-width: 480px;
    padding: 24px;
    text-align: center;
    border: 2px dashed transparent;
    border-radius: var(--radius);
  }
  .empty.drop-here {
    border-color: var(--color-accent);
  }
  .empty h2 {
    margin-bottom: 6px;
  }
  .empty p {
    color: var(--color-text-muted);
    margin-bottom: 20px;
  }
</style>
