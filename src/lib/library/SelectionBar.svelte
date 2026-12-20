<!--
  SelectionBar.svelte — the strip above the list of files.

  Shows how many files are selected and which tags they have.
  Click × on a tag to remove it from ALL selected files.

  (Adding tags happens by dragging onto a tag in the left panel,
  or with right-click → Add tag.)

  Shared by the Music and Sound Effects pages.
-->
<script lang="ts">
  import type { AudioLibrary } from "./audioLibrary.svelte";

  let { lib }: { lib: AudioLibrary } = $props();

  const noun = $derived(lib.config.noun);
  // The Sound Effects page can also drag files out into other apps.
  const outHint = $derived(lib.config.canDragOut ? ", or out of the window into another app" : "");
</script>

<div class="bar ui-panel selection-bar" class:idle={lib.selectedIds.size === 0}>
  <div class="row">
    {#if lib.selectedIds.size === 0}
      <span class="hint">Click {noun}s to select them · drag them onto a tag on the left to tag them{outHint}</span>
    {:else}
      <strong>{lib.selectedIds.size} selected</strong>
      <span class="hint">· drag onto a tag to tag them{outHint}</span>
    {/if}
    <span class="spacer"></span>
    <button class="link flat" onclick={() => lib.selectAllVisible()}>Select all ({lib.visibleTracks.length})</button>
    <!-- visibility (not #if) so the buttons next to it never jump around. -->
    <button
      class="link flat"
      style:visibility={lib.selectedIds.size ? "visible" : "hidden"}
      onclick={() => lib.removeSelection()}
      title="Remove from the app (files stay on your computer). Shortcut: Delete key"
    >
      Remove from app
    </button>
    <button class="link flat" style:visibility={lib.selectedIds.size ? "visible" : "hidden"} onclick={() => lib.clearSelection()}>
      Clear
    </button>
  </div>

  <!-- Fixed height, scrolls sideways when there are many tags.
       That way the list below never moves while you're clicking. -->
  <div class="tags">
    {#each lib.selectionTags as { tag, count } (tag.id)}
      <span class="chip ui-chip" title="{count} of {lib.selectedIds.size} selected {noun}s have this tag">
        <span class="cat">{lib.categoriesById.get(tag.categoryId)?.name}:</span>
        {tag.name}
        <!-- Show "2/5" when only some of the selection has this tag -->
        {#if count < lib.selectedIds.size}<span class="partial">{count}/{lib.selectedIds.size}</span>{/if}
        <button class="x flat" onclick={() => lib.untagSelection(tag.id)} aria-label="Remove {tag.name} from selected {noun}s">×</button>
      </span>
    {:else}
      <span class="hint">{lib.selectedIds.size ? `No tags on these ${noun}s yet.` : ""}</span>
    {/each}
  </div>
</div>

<style>
  .bar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px;
    background: var(--color-surface);
    border: 1px solid var(--color-accent);
    border-radius: var(--radius);
  }
  /* Quieter look when nothing is selected. */
  .bar.idle {
    border-color: var(--color-border);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .spacer {
    flex: 1;
  }
  .hint {
    color: var(--color-text-muted);
    font-size: 0.85rem;
  }
  .link {
    background: none;
    border: none;
    padding: 2px 4px;
    color: var(--color-text-muted);
    text-decoration: underline;
  }
  .link:hover {
    color: var(--color-text);
  }

  .tags {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 34px; /* room for one row of chips + a thin scrollbar under them */
    padding-bottom: 4px;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: thin;
  }
  .chip {
    flex-shrink: 0; /* don't squash chips; scroll instead */
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 4px 2px 10px;
    font-size: 0.85rem;
    background: var(--color-surface-hover);
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }
  .cat,
  .partial {
    color: var(--color-text-muted);
  }
  .partial {
    font-size: 0.75rem;
  }
  .x {
    width: 20px;
    height: 20px;
    padding: 0;
    line-height: 1;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-muted);
  }
  .x:hover {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }
</style>
