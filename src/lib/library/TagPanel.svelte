<!--
  TagPanel.svelte — the categories and tags on the left.

    click a tag            → filter the list by it
    click a category name  → fold it away / open it
    right-click            → options for whatever you clicked:
                               blank space → New category
                               a category  → Add tag, Rename, Delete ...
                               a tag       → Rename, Delete, filters ...
    drop files on a tag      → they get that tag

  ♥ Favorites always sits at the top, then the built-in "Music" / "SFXs"
  category with its "All" tag (every file has it). Neither can be renamed
  or deleted.

  Shared by the Music and Sound Effects pages: each passes in its own
  library (`lib`) and drag state (`drag`).
-->
<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import { plural, type AudioLibrary } from "./audioLibrary.svelte";
  import type { LibraryDrag } from "./libraryDrag.svelte";
  import { showContextMenu } from "$lib/contextMenu/contextMenu.svelte";
  import InlineInput from "$lib/components/InlineInput.svelte";
  import type { Category, Tag } from "./api";

  // Props: the things the page hands to this component.
  let { lib, drag }: { lib: AudioLibrary; drag: LibraryDrag } = $props();

  // Which categories are folded shut. Big ones (like artist) can get long.
  const collapsed = new SvelteSet<number>();

  // Which name box (if any) is open. Only one at a time.
  type Editing =
    | { kind: "new-category" }
    | { kind: "rename-category"; id: number }
    | { kind: "new-tag"; categoryId: number }
    | { kind: "rename-tag"; id: number }
    | null;
  let editing = $state<Editing>(null);

  const favoriteCount = $derived(lib.favoriteTagId !== null ? (lib.tagCounts.get(lib.favoriteTagId) ?? 0) : 0);
  const dropping = $derived(drag.draggingTracks || drag.draggingFiles);

  function toggleCategory(id: number) {
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
  }

  function startNewTag(category: Category) {
    collapsed.delete(category.id); // open the category so you can see the new box
    editing = { kind: "new-tag", categoryId: category.id };
  }

  // ---------------- Right-click menus ----------------

  /** Right-clicks inside a name box keep the normal Cut/Copy/Paste menu. */
  function inTextBox(e: MouseEvent): boolean {
    return !!(e.target as HTMLElement).closest("input");
  }

  /** Blank space in the panel. */
  function openPanelMenu(e: MouseEvent) {
    if (inTextBox(e)) return;
    showContextMenu(e, [
      { label: "New category…", action: () => (editing = { kind: "new-category" }) },
      { separator: true },
      { label: "Expand all", action: () => collapsed.clear() },
      { label: "Collapse all", action: () => lib.tagGroups.forEach((g) => collapsed.add(g.category.id)) },
    ]);
  }

  function openFavoritesMenu(e: MouseEvent) {
    const favId = lib.favoriteTagId!;
    showContextMenu(e, [
      { label: lib.activeTagIds.has(favId) ? "Remove this filter" : "Add as filter", action: () => lib.toggleFilter(favId) },
      { label: "Show only favorites", action: () => lib.filterOnly(favId) },
      { label: `Select all ${plural(favoriteCount, "favorite")}`, disabled: !favoriteCount, action: () => lib.selectAllWithTag(favId) },
      { separator: true },
      { label: "New category…", action: () => (editing = { kind: "new-category" }) },
    ]);
  }

  function openCategoryMenu(e: MouseEvent, category: Category, tags: Tag[]) {
    if (inTextBox(e)) return;
    const emptyCount = tags.filter((t) => !lib.tagCounts.get(t.id)).length;
    const locked = category.builtin; // the built-in "Music" / "SFXs" category
    showContextMenu(e, [
      { label: "Add tag…", disabled: locked, action: () => startNewTag(category) },
      { label: "Rename…", disabled: locked, action: () => (editing = { kind: "rename-category", id: category.id }) },
      { separator: true },
      { label: collapsed.has(category.id) ? "Expand" : "Collapse", action: () => toggleCategory(category.id) },
      {
        label: emptyCount ? `Delete ${plural(emptyCount, "empty tag")}` : "Delete empty tags",
        disabled: !emptyCount,
        action: () => lib.deleteEmptyTags(category),
      },
      { separator: true },
      { label: "New category…", action: () => (editing = { kind: "new-category" }) },
      {
        label: locked ? "Built-in, can't be deleted" : "Delete category…",
        danger: true,
        disabled: locked,
        action: () => lib.deleteCategory(category),
      },
    ]);
  }

  function openTagMenu(e: MouseEvent, tag: Tag) {
    const active = lib.activeTagIds.has(tag.id);
    const count = lib.tagCounts.get(tag.id) ?? 0;
    const selected = lib.selectedIds.size;
    showContextMenu(e, [
      { label: active ? "Remove this filter" : "Add as filter", action: () => lib.toggleFilter(tag.id) },
      { label: "Show only this tag", action: () => lib.filterOnly(tag.id) },
      { label: `Select all ${lib.count(count)}`, disabled: !count, action: () => lib.selectAllWithTag(tag.id) },
      {
        label: selected ? `Tag the ${lib.count(selected, "selected")}` : `Tag selected ${lib.config.noun}s`,
        disabled: !selected || tag.builtin, // everything already has "All"
        action: () => lib.tagTracks([...lib.selectedIds], tag.id),
      },
      { separator: true },
      { label: "Rename…", disabled: tag.builtin, action: () => (editing = { kind: "rename-tag", id: tag.id }) },
      {
        label: tag.builtin ? `Every ${lib.config.noun} has this tag` : "Delete tag…",
        danger: true,
        disabled: tag.builtin,
        action: () => lib.deleteTag(tag),
      },
    ]);
  }
</script>

<aside class="panel ui-panel tag-panel" class:dropping oncontextmenu={openPanelMenu}>
  <!-- Top strip: "Clear filters", or the new-category name box. -->
  <div class="top">
    {#if editing?.kind === "new-category"}
      <InlineInput
        placeholder="New category name"
        onsubmit={(name) => {
          editing = null;
          lib.createCategory(name);
        }}
        oncancel={() => (editing = null)}
      />
    {:else}
      <!-- Always there, just invisible when there's nothing to clear. If it
           popped in and out instead, the whole list would jump under your mouse. -->
      <button
        class="clear flat"
        style:visibility={lib.activeTagIds.size > 0 || lib.search ? "visible" : "hidden"}
        onclick={() => lib.clearFilters()}
      >
        Clear filters
      </button>
    {/if}
  </div>

  <!-- ♥ Favorites: one row that works like a tag (filter + drop target). -->
  {#if lib.favoriteTagId !== null}
    <button
      class="favorites flat"
      data-tag-id={lib.favoriteTagId}
      class:active={lib.activeTagIds.has(lib.favoriteTagId)}
      class:drop-target={drag.hoverTagId === lib.favoriteTagId}
      onclick={() => lib.toggleFilter(lib.favoriteTagId!)}
      oncontextmenu={openFavoritesMenu}
    >
      <span class="heart">♥</span>
      <span class="name">Favorites</span>
      <span class="n">{favoriteCount}</span>
    </button>
  {/if}

  {#each lib.tagGroups as { category, tags } (category.id)}
    <!-- Right-clicking empty space inside a group opens that category's menu. -->
    <div class="group" role="group" oncontextmenu={(e) => openCategoryMenu(e, category, tags)}>
      {#if editing?.kind === "rename-category" && editing.id === category.id}
        <InlineInput
          value={category.name}
          onsubmit={(name) => {
            editing = null;
            lib.renameCategory(category, name);
          }}
          oncancel={() => (editing = null)}
        />
      {:else}
        <button class="category flat" onclick={() => toggleCategory(category.id)}>
          <!-- ▸ when folded, ▾ when open -->
          <span class="arrow">{collapsed.has(category.id) ? "▸" : "▾"}</span>
          {category.name}
          <span class="n">{tags.length}</span>
        </button>
      {/if}

      {#each tags as tag (tag.id)}
        <!-- Folded categories still show their ACTIVE filters (and drop targets
             while dragging), so nothing important is ever hidden. -->
        {#if !collapsed.has(category.id) || lib.activeTagIds.has(tag.id)}
          {#if editing?.kind === "rename-tag" && editing.id === tag.id}
            <div class="indent">
              <InlineInput
                value={tag.name}
                onsubmit={(name) => {
                  editing = null;
                  lib.renameTag(tag, name);
                }}
                oncancel={() => (editing = null)}
              />
            </div>
          {:else}
            <button
              class="tag flat"
              data-tag-id={tag.id}
              class:active={lib.activeTagIds.has(tag.id)}
              class:drop-target={drag.hoverTagId === tag.id}
              onclick={() => lib.toggleFilter(tag.id)}
              oncontextmenu={(e) => openTagMenu(e, tag)}
            >
              <span class="name">{tag.name}</span>
              <span class="n">{lib.tagCounts.get(tag.id) ?? 0}</span>
            </button>
          {/if}
        {/if}
      {/each}

      {#if editing?.kind === "new-tag" && editing.categoryId === category.id}
        <div class="indent">
          <InlineInput
            placeholder="New tag name"
            onsubmit={(name) => {
              editing = null;
              lib.createTag(category.id, name);
            }}
            oncancel={() => (editing = null)}
          />
        </div>
      {:else if tags.length === 0 && !collapsed.has(category.id) && !category.builtin}
        <p class="hint indent">Right-click to add a tag</p>
      {/if}
    </div>
  {/each}

  {#if lib.tagGroups.length === 0 && editing?.kind !== "new-category"}
    <p class="hint">Right-click here to create a category, like "genre" or "mood".</p>
  {/if}
</aside>

<style>
  .panel {
    overflow-y: auto;
    padding: 4px 8px 40px; /* extra space at the bottom = room to right-click */
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    transition: border-color 0.15s;
  }
  /* While dragging, outline the panel to show "drop here". */
  .panel.dropping {
    border-color: var(--color-accent);
  }

  .top {
    min-height: 30px;
    display: flex;
    align-items: center;
    padding: 2px 0;
  }

  /* Reset our shared button look: these are list items, not boxy buttons. */
  .panel button {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    text-align: left;
    border: none;
    background: transparent;
    padding: 4px 8px;
    border-radius: 6px;
  }

  .clear {
    color: var(--color-accent);
    font-size: 0.85rem;
  }

  /* ---- Favorites ---- */
  .panel .favorites {
    font-weight: 600;
    margin-bottom: 6px;
    border-left: 3px solid transparent;
  }
  .panel .favorites:hover {
    background: var(--color-surface-hover);
  }
  .heart {
    color: var(--color-accent);
  }

  /* ---- Categories ---- */
  .group + .group {
    margin-top: 8px;
  }
  .category {
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }
  .arrow {
    width: 10px;
  }

  /* ---- Tags ---- */
  .panel .tag {
    font-size: 0.9rem;
    padding-left: 22px;
    border-left: 3px solid transparent;
  }
  .panel .tag:hover {
    background: var(--color-surface-hover);
  }
  .panel .tag.active,
  .panel .favorites.active {
    background: var(--color-surface-hover);
    border-left-color: var(--color-accent);
    color: var(--color-text);
    font-weight: 600;
  }
  /* The tag under the mouse while dragging. (!important: this must stay
     obvious in every theme, whatever a theme does to the tags.) */
  .drop-target {
    background: var(--color-accent) !important;
    color: var(--color-on-accent) !important;
  }
  .drop-target .n,
  .drop-target .heart {
    color: var(--color-on-accent);
  }

  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n {
    margin-left: auto;
    font-size: 0.75rem;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .indent {
    padding-left: 22px;
  }
  .hint {
    margin: 2px 0;
    color: var(--color-text-muted);
    font-size: 0.8rem;
    font-style: italic;
  }
  .hint:not(.indent) {
    padding: 8px;
  }
</style>
