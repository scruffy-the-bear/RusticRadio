<!--
  TrackList.svelte — the list of songs.

    ♥ (first column)                  → favorite / un-favorite
    click / Ctrl+click / Shift+click  → select (see clickTrack in library.svelte.ts)
    double-click                      → play
    drag onto a tag on the left       → tag the song(s)
    right-click                       → menu
    Ctrl+A                            → select everything shown
    Esc                               → clear selection
    Delete                            → remove selected songs from the app (asks first)
-->
<script lang="ts">
  import { library, dragDrop } from "./library.svelte";
  import { player, formatTime } from "$lib/player/player.svelte";
  import { openTrackMenu } from "$lib/library/trackMenu";
  import type { Track } from "$lib/library/api";

  /** Tags for the Tags column: skips the built-in ones (Favorite: the ♥ shows it; All: every song has it). */
  function extraTags(tagIds: number[]) {
    return tagIds.map((id) => library.tagsById.get(id)).filter((tag) => tag && !tag.builtin);
  }

  /** The right-click menu: the shared one, plus searching for this artist/album. */
  function openMenu(e: MouseEvent, track: Track) {
    openTrackMenu(e, library, track, {
      extra: [
        {
          label: track.artist ? `Search for “${track.artist}”` : "Search for this artist",
          disabled: !track.artist,
          action: () => library.searchFor(track.artist!),
        },
        {
          label: track.album ? `Search for “${track.album}”` : "Search for this album",
          disabled: !track.album,
          action: () => library.searchFor(track.album!),
        },
      ],
    });
  }

  function onKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault(); // stop the browser from selecting all the page's text
      library.selectAllVisible();
    } else if (e.key === "Escape") {
      library.clearSelection();
    } else if (e.key === "Delete") {
      library.removeSelection(); // asks "are you sure?" first; files stay on disk
    }
  }
</script>

<!-- tabindex="0" lets this box receive keyboard focus, so Ctrl+A works here. -->
<div class="list ui-panel track-list" tabindex="0" role="grid" aria-label="Songs" onkeydown={onKeydown}>
  <div class="row head" role="row">
    <span class="heart-col" title="Favorite">♥</span><span>Title</span><span>Artist</span><span>Album</span><span>Tags</span><span class="time">Time</span>
  </div>

  <!-- The (track.id) part is a "key": it helps Svelte reuse rows efficiently when the list changes. -->
  {#each library.visibleTracks as track (track.id)}
    {@const favorite = library.isFavorite(track)}
    <div
      class="row ui-row"
      role="row"
      tabindex="-1"
      aria-selected={library.selectedIds.has(track.id)}
      class:selected={library.selectedIds.has(track.id)}
      class:playing={player.current?.id === library.playerId(track)}
      onpointerdown={(e) => dragDrop.start(e, track.id)}
      onclick={(e) => library.clickTrack(track.id, e)}
      ondblclick={() => library.play(track.id)}
      oncontextmenu={(e) => openMenu(e, track)}
      onkeydown={(e) => e.key === "Enter" && library.play(track.id)}
      title={track.path}
    >
      <!-- The heart. stopPropagation stops the row from also reacting
           (selecting, starting a drag, or playing on double-click). -->
      <button
        class="heart flat"
        class:on={favorite}
        aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={favorite}
        onpointerdown={(e) => e.stopPropagation()}
        onclick={(e) => {
          e.stopPropagation();
          library.toggleFavorite(track);
        }}
        ondblclick={(e) => e.stopPropagation()}
      >
        {favorite ? "♥" : "♡"}
      </button>
      <span class="title">{track.title}</span>
      <span class="muted">{track.artist ?? "—"}</span>
      <span class="muted">{track.album ?? "—"}</span>
      <span class="tags">
        {#each extraTags(track.tagIds) as tag}
          <span class="tag ui-chip">{tag?.name}</span>
        {/each}
      </span>
      <span class="time muted">{formatTime(track.duration)}</span>
    </div>
  {:else}
    <p class="none">
      {library.tracks.length ? "No songs match. Try clearing the filters." : "No songs yet. Add a folder, or drag music files here."}
    </p>
  {/each}
</div>

<style>
  .list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    outline: none;
    user-select: none; /* Shift+click and dragging shouldn't highlight text */
  }

  /* Each row is a 6-column grid; the header row uses the same columns. */
  .row {
    display: grid;
    grid-template-columns: 28px 2fr 1.3fr 1.3fr 1.4fr 56px;
    gap: 12px;
    align-items: center;
    padding: 0 14px 0 8px;
    height: 36px;
    border-bottom: 1px solid var(--color-border);
    font-size: 0.9rem;
    cursor: default;

    /* Performance trick: the browser skips drawing rows that are scrolled
       out of view. Keeps big libraries smooth. */
    content-visibility: auto;
    contain-intrinsic-size: auto 36px;
  }
  .row > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .head {
    position: sticky; /* stays at the top while scrolling */
    top: 0;
    z-index: 1;
    background: var(--color-surface);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--color-text-muted);
    content-visibility: visible;
  }
  .heart-col {
    text-align: center;
  }

  .row:not(.head):hover {
    background: var(--color-surface-hover);
  }
  .row.selected {
    background: var(--color-surface-hover);
    box-shadow: inset 3px 0 0 var(--color-accent); /* accent stripe on the left */
  }
  .row.playing .title {
    color: var(--color-accent);
    font-weight: 600;
  }

  /* ---- The heart button ---- */
  .heart {
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    background: transparent;
    font-size: 1.05rem;
    line-height: 1;
    color: var(--color-text-muted);
    opacity: 0.45; /* empty hearts stay subtle... */
    transition: opacity 0.15s, transform 0.1s;
  }
  .row:hover .heart {
    opacity: 1; /* ...and show fully when you hover the row */
  }
  .heart:hover {
    transform: scale(1.2);
    color: var(--color-accent);
  }
  .heart.on {
    color: var(--color-accent);
    opacity: 1;
  }

  .muted {
    color: var(--color-text-muted);
  }
  .time {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .tags {
    display: flex;
    gap: 4px;
  }
  .tag {
    padding: 0 7px;
    font-size: 0.75rem;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    color: var(--color-text-muted);
  }

  .none {
    padding: 20px;
    color: var(--color-text-muted);
    text-align: center;
  }
</style>
