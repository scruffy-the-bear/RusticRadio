<!--
  SoundGrid.svelte — your sound effects, shown as a grid of cards.

    ▶ (top left)                      → preview the sound (click again to stop)
    ♥ (top right)                     → favorite / un-favorite
    click / Ctrl+click / Shift+click  → select (see clickTrack in audioLibrary.svelte.ts)
    double-click, Enter or Space      → preview
    drag onto a tag on the left       → tag the sound(s)
    drag out of the window            → drop the file(s) into another app, like DaVinci Resolve
    right-click                       → menu (including "Edit in SFX Editor")
    Ctrl+A                            → select everything shown
    Esc                               → clear selection
    Delete                            → remove selected sounds from the app (asks first)
-->
<script lang="ts">
  import { sfxLibrary as lib, sfxDrag } from "$lib/sfx/sfxLibrary.svelte";
  import { player, formatTime } from "$lib/player/player.svelte";
  import { openTrackMenu } from "$lib/library/trackMenu";
  import { goto } from "$app/navigation";
  import { sfxEditor, isEditable } from "$lib/sfxEditor/sfxEditor.svelte";
  import type { Tag, Track } from "$lib/library/api";

  /** Is this sound the one playing right now? */
  function isPlaying(track: Track): boolean {
    return player.playing && player.current?.id === lib.playerId(track);
  }

  /** The ▶ button: start the preview, or stop it if it's already playing. */
  function togglePreview(track: Track) {
    if (isPlaying(track)) player.stop();
    else lib.play(track.id);
  }

  /** Sound effects are often under a second, so "0:00" isn't useful. Show "0.8s" instead. */
  function length(seconds: number): string {
    if (seconds > 0 && seconds < 60) return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s`;
    return formatTime(seconds);
  }

  /** Tags shown on a card (Favorite is skipped: the ♥ shows it), sorted A→Z. */
  function cardTags(tagIds: number[]) {
    return tagIds
      .map((id) => lib.tagsById.get(id))
      // `tag is Tag` tells TypeScript the empty (undefined) ones are filtered out.
      .filter((tag): tag is Tag => tag !== undefined && !tag.builtin)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** How many tag chips fit on a card (two rows). The rest become "+3". */
  const MAX_CHIPS = 6;

  /** Right-click menu: the shared one, with "Edit in SFX Editor" at the top. */
  function openMenu(e: MouseEvent, track: Track) {
    const many = lib.selectedIds.size > 1 && lib.selectedIds.has(track.id);
    openTrackMenu(e, lib, track, {
      top: [
        {
          label: "Edit in SFX Editor",
          // The editor works on one sound at a time, and only formats the browser can decode.
          disabled: many || !isEditable(track.path),
          hint: many ? "one at a time" : !isEditable(track.path) ? "file type not supported" : undefined,
          action: () => {
            sfxEditor.open(track.path); // starts loading…
            goto("/sfx-editor"); // …while we switch pages
          },
        },
      ],
    });
  }

  function onKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault(); // stop the browser from selecting all the page's text
      lib.selectAllVisible();
    } else if (e.key === "Escape") {
      lib.clearSelection();
    } else if (e.key === "Delete") {
      lib.removeSelection(); // asks "are you sure?" first; files stay on disk
    } else if (e.key === " " && lib.selectedTracks.length) {
      // (Enter is handled by the focused card itself, below.)
      e.preventDefault(); // Space would otherwise scroll the grid
      togglePreview(lib.selectedTracks[0]);
    }
  }
</script>

<!-- tabindex="0" lets this box receive keyboard focus, so Ctrl+A and Space work here. -->
<div class="grid ui-panel sound-grid" tabindex="0" role="listbox" aria-multiselectable="true" aria-label="Sound effects" onkeydown={onKeydown}>
  <!-- The (track.id) part is a "key": it helps Svelte reuse cards efficiently when the list changes. -->
  {#each lib.visibleTracks as track (track.id)}
    {@const favorite = lib.isFavorite(track)}
    {@const playing = isPlaying(track)}
    {@const tags = cardTags(track.tagIds)}
    <div
      class="card sound-card"
      role="option"
      tabindex="-1"
      aria-selected={lib.selectedIds.has(track.id)}
      class:selected={lib.selectedIds.has(track.id)}
      class:playing={player.current?.id === lib.playerId(track)}
      onpointerdown={(e) => sfxDrag.start(e, track.id)}
      onclick={(e) => lib.clickTrack(track.id, e)}
      ondblclick={() => lib.play(track.id)}
      oncontextmenu={(e) => openMenu(e, track)}
      onkeydown={(e) => e.key === "Enter" && togglePreview(track)}
      title={track.path}
    >
      <div class="top">
        <!-- stopPropagation stops the card from also reacting
             (selecting, starting a drag, or playing on double-click). -->
        <button
          class="play ui-orb flat"
          class:on={playing}
          aria-label={playing ? "Stop" : "Preview"}
          onpointerdown={(e) => e.stopPropagation()}
          onclick={(e) => {
            e.stopPropagation();
            togglePreview(track);
          }}
          ondblclick={(e) => e.stopPropagation()}
        >
          {playing ? "■" : "▶"}
        </button>
        <span class="length">{length(track.duration)}</span>
        <button
          class="heart flat"
          class:on={favorite}
          aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
          aria-pressed={favorite}
          onpointerdown={(e) => e.stopPropagation()}
          onclick={(e) => {
            e.stopPropagation();
            lib.toggleFavorite(track);
          }}
          ondblclick={(e) => e.stopPropagation()}
        >
          {favorite ? "♥" : "♡"}
        </button>
      </div>

      <span class="title">{track.title}</span>

      <!-- Up to two rows of tags. Fixed height, so every card is the same size.
           Hover to see all of them with their categories. -->
      <span class="tags" title={tags.map((t) => lib.tagLabel(t)).join("\n")}>
        {#each tags.slice(0, MAX_CHIPS) as tag (tag.id)}
          <span class="tag ui-chip">{tag.name}</span>
        {/each}
        {#if tags.length > MAX_CHIPS}<span class="tag more ui-chip">+{tags.length - MAX_CHIPS}</span>{/if}
      </span>
    </div>
  {:else}
    <p class="none">
      {lib.tracks.length ? "No sounds match. Try clearing the filters." : "No sounds yet. Add a folder, or drag sound files here."}
    </p>
  {/each}
</div>

<style>
  .grid {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 10px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    outline: none;
    user-select: none; /* Shift+click and dragging shouldn't highlight text */

    /* The grid itself: as many 170px+ columns as fit, stretched to fill the row. */
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    grid-auto-rows: 142px;
    gap: 10px;
    align-content: start;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding: 8px 10px 10px;
    background: var(--color-background);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    cursor: default;
    transition: border-color 0.15s;

    /* Performance trick: the browser skips drawing cards that are scrolled
       out of view. Keeps big libraries smooth. */
    content-visibility: auto;
    contain-intrinsic-size: auto 142px;
  }
  .card:hover {
    background: var(--color-surface-hover);
  }
  .card.selected {
    background: var(--color-surface-hover);
    border-color: var(--color-accent);
    box-shadow: inset 0 0 0 1px var(--color-accent); /* a thicker accent outline */
  }
  .card.playing .title {
    color: var(--color-accent);
    font-weight: 600;
  }

  .top {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .length {
    flex: 1;
    font-size: 0.78rem;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  /* ---- The ▶ button ---- */
  .play {
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: 50%;
    font-size: 0.75rem;
    line-height: 1;
  }
  .play:hover,
  .play.on {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-on-accent);
  }

  /* ---- The heart button ---- */
  .heart {
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    background: transparent;
    font-size: 1.05rem;
    line-height: 1;
    color: var(--color-text-muted);
    opacity: 0.45; /* empty hearts stay subtle... */
    transition: opacity 0.15s, transform 0.1s;
  }
  .card:hover .heart {
    opacity: 1; /* ...and show fully when you hover the card */
  }
  .heart:hover {
    transform: scale(1.2);
    color: var(--color-accent);
  }
  .heart.on {
    color: var(--color-accent);
    opacity: 1;
  }

  /* Up to two lines of title, then "…" */
  .title {
    font-size: 0.9rem;
    line-height: 1.25;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow-wrap: anywhere; /* long names_without_spaces still wrap */
  }

  .tags {
    display: flex;
    flex-wrap: wrap; /* a second row when there are many tags */
    align-content: flex-end;
    gap: 4px;
    margin-top: auto; /* sit at the bottom of the card */
    height: 40px; /* exactly two rows of chips */
    overflow: hidden;
  }
  .tag {
    flex-shrink: 0;
    padding: 0 7px;
    font-size: 0.72rem;
    line-height: 16px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    color: var(--color-text-muted);
    white-space: nowrap;
  }

  .tag.more {
    border-style: dashed;
  }

  .none {
    grid-column: 1 / -1; /* span the whole row */
    padding: 20px;
    color: var(--color-text-muted);
    text-align: center;
  }
</style>
