<!--
  DragOverlays.svelte — the little hints shown while something is being dragged.

    * files from File Explorer over the window → a banner at the top
    * tracks being dragged inside the window   → a label that follows the mouse

  Shared by the Music and Sound Effects pages.
-->
<script lang="ts">
  import type { AudioLibrary } from "./audioLibrary.svelte";
  import type { LibraryDrag } from "./libraryDrag.svelte";

  let { lib, drag }: { lib: AudioLibrary; drag: LibraryDrag } = $props();

  const hoverTag = $derived(drag.hoverTagId !== null ? lib.tagsById.get(drag.hoverTagId) : undefined);
  // Dropping on "All" does nothing (everything has it), so it's not announced.
  const hoverName = $derived(
    !hoverTag || hoverTag.id === lib.allTagId ? null : hoverTag.id === lib.favoriteTagId ? "Favorites" : hoverTag.name,
  );
</script>

{#if drag.draggingFiles}
  <div class="file-banner">
    {#if hoverName}
      Drop to add and tag as <strong>{hoverName}</strong>
    {:else}
      Drop on a tag to tag them, or anywhere to just add them to your library
    {/if}
  </div>
{/if}

{#if drag.draggingTracks}
  <div class="drag-label ui-menu" style:left="{drag.x + 14}px" style:top="{drag.y + 14}px">
    ♫ {lib.count(drag.trackCount)}
    {#if hoverName}&nbsp;→ <strong>{hoverName}</strong>
    {:else if lib.config.canDragOut}<span class="out">&nbsp;· drag out of the window for other apps</span>{/if}
  </div>
{/if}

<style>
  .file-banner {
    position: fixed;
    top: 16px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 900;
    padding: 10px 18px;
    background: var(--color-accent);
    color: var(--color-on-accent);
    border-radius: 999px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
    pointer-events: none; /* never block the drop underneath */
  }

  .drag-label {
    position: fixed;
    z-index: 900;
    padding: 5px 12px;
    font-size: 0.85rem;
    background: var(--color-surface);
    border: 1px solid var(--color-accent);
    border-radius: 999px;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.35);
    pointer-events: none; /* so the tag under the mouse can still be found */
    white-space: nowrap;
  }
  .out {
    color: var(--color-text-muted);
  }
</style>
