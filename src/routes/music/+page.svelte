<!--
  Music page — browse, tag and play the music on your computer.

  This file only arranges the pieces:
    library.svelte.ts    this page's library + drag state (start reading here!)
    TrackList.svelte     the list of songs

  These are shared with the Sound Effects page, in src/lib/library/:
    audioLibrary.svelte.ts  all the state + logic
    libraryDrag.svelte.ts   dragging songs/files onto tags
    FoldersMenu.svelte      the "Folders" dropdown (add/remove/rescan)
    TagPanel.svelte         Favorites, categories and tags on the left
    SelectionBar.svelte     what's selected, and its tags
    DragOverlays.svelte     the hints shown while dragging

  Layout:
    ┌───────────────────────────────────────────────┐
    │ Music          [search]  [Folders] [Add folder]│
    ├───────────┬───────────────────────────────────┤
    │ TagPanel  │ SelectionBar                       │
    │           │ TrackList                          │
    └───────────┴───────────────────────────────────┘
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { library, dragDrop } from "./library.svelte";
  import FoldersMenu from "$lib/library/FoldersMenu.svelte";
  import TagPanel from "$lib/library/TagPanel.svelte";
  import SelectionBar from "$lib/library/SelectionBar.svelte";
  import DragOverlays from "$lib/library/DragOverlays.svelte";
  import TrackList from "./TrackList.svelte";

  onMount(() => {
    // Load the library the first time this page opens.
    if (!library.loaded) library.refresh();

    // Listen for files dragged in from File Explorer while this page is open.
    const stopListening = dragDrop.listenForFileDrops();
    // Whatever onMount returns runs when the page closes: stop listening then.
    return () => {
      stopListening.then((stop) => stop());
    };
  });
</script>

<div class="music-page">
  <header class="top">
    <div>
      <h1 class="page-title">Music</h1>
      <p class="count">
        {library.visibleTracks.length} of {library.tracks.length} songs
        {#if library.busy}· <span class="busy">{library.busy}</span>{/if}
        {#if library.message && !library.busy}· {library.message}{/if}
      </p>
    </div>

    <div class="actions">
      <!-- bind:value keeps the text box and library.search in sync both ways -->
      <input type="text" class="search" placeholder="Search songs, artists, tags…" bind:value={library.search} />
      <FoldersMenu lib={library} />
      <button class="primary" onclick={() => library.pickAndAddFolder()} disabled={!!library.busy}>
        + Add folder
      </button>
    </div>
  </header>

  {#if library.loaded && library.folders.length === 0 && library.tracks.length === 0}
    <!-- First run: nothing added yet -->
    <div class="empty" class:drop-here={dragDrop.draggingFiles}>
      <h2>Your library is empty</h2>
      <p>Add a folder with music in it, or drag music files and folders straight onto this window.
        Then make your own categories and tags (right-click the panel on the left). Your files are never moved or changed.</p>
      <button class="primary" onclick={() => library.pickAndAddFolder()}>+ Add a music folder</button>
    </div>
  {:else}
    <div class="body">
      <TagPanel lib={library} drag={dragDrop} />
      <div class="main">
        <SelectionBar lib={library} />
        <TrackList />
      </div>
    </div>
  {/if}
</div>

<!-- The banner / mouse label shown while dragging. -->
<DragOverlays lib={library} drag={dragDrop} />

<style>
  /* Fill the whole page area, and let only the inner lists scroll. */
  .music-page {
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
