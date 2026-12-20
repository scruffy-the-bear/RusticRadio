<!--
  FoldersMenu.svelte — a "Folders" button that opens a small dropdown
  listing the library's folders, with Rescan and Remove buttons.
  Shared by the Music and Sound Effects pages.
-->
<script lang="ts">
  import type { AudioLibrary } from "./audioLibrary.svelte";
  import { showContextMenu } from "$lib/contextMenu/contextMenu.svelte";
  import { revealItemInDir } from "@tauri-apps/plugin-opener";
  import type { Folder } from "./api";

  let { lib }: { lib: AudioLibrary } = $props();

  let open = $state(false);

  /** Right-click menu for one folder in the list. */
  function openFolderMenu(e: MouseEvent, folder: Folder) {
    showContextMenu(e, [
      { label: "Show in File Explorer", action: () => revealItemInDir(folder.path) },
      { label: "Copy folder path", action: () => navigator.clipboard.writeText(folder.path) },
      { label: "Rescan all folders", disabled: !!lib.busy, action: () => lib.rescan() },
      { separator: true },
      { label: "Remove from library", danger: true, hint: "files stay", action: () => lib.removeFolder(folder) },
    ]);
  }
</script>

<!-- The wrapper is position: relative so the dropdown can sit right under the button. -->
<div class="wrapper">
  <button onclick={() => (open = !open)} aria-expanded={open}>
    Folders ({lib.folders.length})
  </button>

  {#if open}
    <!-- An invisible full-screen layer: clicking anywhere outside closes the menu. -->
    <div class="backdrop" onclick={() => (open = false)} role="presentation"></div>

    <div class="menu ui-menu">
      {#each lib.folders as folder (folder.id)}
        <div class="folder" role="listitem" oncontextmenu={(e) => openFolderMenu(e, folder)}>
          <span class="path" title={folder.path}>{folder.path}</span>
          <button class="remove" onclick={() => lib.removeFolder(folder)} title="Remove from library (files stay on disk)">
            Remove
          </button>
        </div>
      {:else}
        <!-- {:else} inside {#each} shows when the list is empty -->
        <p class="muted">No folders yet.</p>
      {/each}

      {#if lib.removedCount > 0}
        <!-- Files you removed with right-click → Remove from app. -->
        <div class="removed">
          <span class="muted">{lib.count(lib.removedCount, "removed")} hidden from the app</span>
          <button onclick={() => lib.restoreRemoved()} disabled={!!lib.busy}>Bring back</button>
        </div>
      {/if}

      <div class="footer">
        <span class="muted">Removing never deletes files.</span>
        <button onclick={() => lib.rescan()} disabled={!!lib.busy || !lib.folders.length}>Rescan all</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .wrapper {
    position: relative;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 10;
  }
  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    z-index: 11; /* above the backdrop */
    width: 420px;
    padding: 8px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.35);
  }
  .folder {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 6px;
  }
  .folder:hover {
    background: var(--color-surface-hover);
  }
  .path {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.9rem;
  }
  .remove {
    padding: 3px 10px;
    font-size: 0.8rem;
  }
  .removed {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    padding: 8px 8px 2px;
    border-top: 1px solid var(--color-border);
  }
  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    padding: 8px 8px 2px;
    border-top: 1px solid var(--color-border);
  }
  .muted {
    color: var(--color-text-muted);
    font-size: 0.8rem;
    margin: 4px 8px;
  }
</style>
