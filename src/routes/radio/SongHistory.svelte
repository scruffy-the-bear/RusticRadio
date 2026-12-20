<!--
  SongHistory.svelte — the right column: every song the radio has played
  while you were listening, newest at the top.

  Right-click a song to copy its name, look it up on YouTube, or remove it.
  Drawing only; the actions are in radio.svelte.ts.
-->
<script lang="ts">
  import { openUrl } from "@tauri-apps/plugin-opener";
  import { radio, formatPlayedAt } from "./radio.svelte";
  import { showContextMenu } from "$lib/contextMenu/contextMenu.svelte";
  import type { SongInfo } from "$lib/radio/api";

  /** "Artist - Title", the way people usually write a song. */
  const songName = (song: SongInfo) => (song.artist ? `${song.artist} - ${song.title}` : song.title);

  function songMenu(e: MouseEvent, song: SongInfo) {
    showContextMenu(e, [
      { label: "Copy song name", action: () => navigator.clipboard.writeText(songName(song)) },
      {
        label: "Look up on YouTube",
        // encodeURIComponent makes the song name safe to put in a web address
        action: () => openUrl(`https://www.youtube.com/results?search_query=${encodeURIComponent(songName(song))}`),
      },
      { separator: true },
      { label: "Remove from history", danger: true, action: () => radio.removeSong(song) },
    ]);
  }
</script>

<section class="column">
  <header>
    <h2>Song history</h2>
    <!-- visibility (not {#if}) so the heading never shifts -->
    <button class="link flat" style:visibility={radio.history.length ? "visible" : "hidden"} onclick={() => radio.clearHistory()}>
      Clear
    </button>
  </header>

  <div class="list ui-panel">
    {#each radio.history as song (song.id)}
      <div class="row ui-row" role="listitem" oncontextmenu={(e) => songMenu(e, song)} title="Right-click for options">
        <div class="art">{#if song.artworkUrl}<img src={song.artworkUrl} alt="" loading="lazy" />{/if}</div>
        <div class="text">
          <div class="title">{song.title}</div>
          <div class="muted">{song.artist ?? "Unknown artist"} · {song.stationName}</div>
        </div>
        <span class="time">{formatPlayedAt(song.playedAt)}</span>
      </div>
    {:else}
      <div class="empty">
        <strong>No songs yet</strong>
        <p>Songs you hear on the radio show up here, so you can find them again later.</p>
      </div>
    {/each}
  </div>
</section>

<style>
  .column {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    min-height: 36px;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
  }
  button.link {
    padding: 2px 0;
    background: none;
    border: none;
    color: var(--color-text-muted);
  }
  button.link:hover {
    color: var(--color-accent);
  }

  .list {
    display: flex;
    flex-direction: column;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border-bottom: 1px solid var(--color-border);
  }
  .row:last-child {
    border-bottom: none;
  }
  .row:hover {
    background: var(--color-surface-hover);
  }
  .art {
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    border-radius: 4px;
    overflow: hidden;
    background: var(--color-surface-hover);
  }
  .art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  .title,
  .muted {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .title {
    font-weight: 600;
  }
  .muted {
    font-size: 0.82rem;
    color: var(--color-text-muted);
  }
  .time {
    flex-shrink: 0;
    font-size: 0.78rem;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .empty {
    padding: 24px;
    color: var(--color-text-muted);
  }
  .empty p {
    margin: 6px 0 0;
  }
  .empty strong {
    color: var(--color-text);
  }
</style>
