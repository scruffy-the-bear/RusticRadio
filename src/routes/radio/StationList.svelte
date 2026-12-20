<!--
  StationList.svelte — the left column: Saved stations, or search results
  while you're searching.

  Click a row to play it. Right-click for more. Drawing only; the
  actions are in radio.svelte.ts.
-->
<script lang="ts">
  import { radio } from "./radio.svelte";
  import { showContextMenu } from "$lib/contextMenu/contextMenu.svelte";
  import type { SavedStation, SearchResult } from "$lib/radio/api";

  function savedMenu(e: MouseEvent, station: SavedStation) {
    showContextMenu(e, [
      { label: "Play", action: () => radio.playSaved(station) },
      { label: "Copy link", action: () => navigator.clipboard.writeText(station.sourceUrl) },
      { separator: true },
      { label: "Remove from saved", danger: true, action: () => radio.remove(station) },
    ]);
  }

  function resultMenu(e: MouseEvent, result: SearchResult) {
    const saved = radio.isSaved(result.stationId);
    showContextMenu(e, [
      { label: "Play", action: () => radio.playResult(result) },
      { label: saved ? "Already saved" : "Save station", disabled: saved, action: () => radio.saveResult(result) },
    ]);
  }

  /** Is this station the one on air? (iHeart stations are identified as "id:<number>".) */
  const isPlaying = (stationId: number, identity?: string) =>
    radio.playingIdentity !== null && radio.playingIdentity === (identity ?? `id:${stationId}`);
</script>

<section class="column">
  <header>
    {#if radio.results}
      <h2>Results for “{radio.resultsFor}” <span class="count">{radio.results.length}</span></h2>
      <button class="link flat" onclick={() => radio.clearSearch()}>← Back to saved stations</button>
    {:else}
      <h2>Saved stations <span class="count">{radio.stations.length || ""}</span></h2>
    {/if}
  </header>

  <div class="list">
    {#if radio.results}
      {#each radio.results as result (result.stationId)}
        {@const playing = isPlaying(result.stationId)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div class="row ui-row station-row" class:playing role="button" tabindex="0" onclick={() => radio.playResult(result)} oncontextmenu={(e) => resultMenu(e, result)}>
          <div class="logo">{#if result.logoUrl}<img src={result.logoUrl} alt="" loading="lazy" />{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v11H4zM7 9l10-5M8 13.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM13 13h4M13 16h4" /></svg>{/if}</div>
          <div class="text">
            <div class="name">{result.name}</div>
            <div class="muted">{[result.description, result.genre].filter(Boolean).join(" · ")}</div>
          </div>
          {#if radio.isSaved(result.stationId)}
            <span class="hint">★ Saved</span>
          {:else}
            <button
              class="small"
              onclick={(e) => {
                e.stopPropagation(); // don't also play it
                radio.saveResult(result);
              }}>☆ Save</button
            >
          {/if}
          <span class="state">{playing ? "● Playing" : "Play"}</span>
        </div>
      {:else}
        <p class="empty">No stations found. Try other words, like a city or a genre.</p>
      {/each}
    {:else}
      {#each radio.stations as station (station.id)}
        {@const playing = isPlaying(station.stationId, station.identity)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div class="row ui-row station-row" class:playing role="button" tabindex="0" onclick={() => radio.playSaved(station)} oncontextmenu={(e) => savedMenu(e, station)}>
          <div class="logo">{#if station.logoUrl}<img src={station.logoUrl} alt="" loading="lazy" />{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v11H4zM7 9l10-5M8 13.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM13 13h4M13 16h4" /></svg>{/if}</div>
          <div class="text">
            <div class="name">{station.name}</div>
            <div class="muted">{station.description || station.sourceUrl}</div>
          </div>
          <span class="state">{playing ? "● Playing" : "Play"}</span>
          <button
            class="remove flat"
            title="Remove from saved stations"
            aria-label="Remove {station.name}"
            onclick={(e) => {
              e.stopPropagation();
              radio.remove(station);
            }}>✕</button
          >
        </div>
      {:else}
        <div class="empty">
          <strong>No saved stations yet</strong>
          <p>Search for a station above (try “country” or your city), play it, then press <em>Save station</em>.</p>
        </div>
      {/each}
    {/if}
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
    gap: 12px;
    min-height: 36px;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
  }
  .count {
    margin-left: 4px;
    font-size: 0.85rem;
    font-weight: 400;
    color: var(--color-text-muted);
  }
  button.link {
    padding: 2px 0;
    background: none;
    border: none;
    color: var(--color-accent);
  }
  button.link:hover {
    text-decoration: underline;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-left: 3px solid var(--color-border);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .row:hover {
    background: var(--color-surface-hover);
  }
  .row.playing {
    border-left-color: var(--color-accent);
    background: var(--color-surface-hover);
  }
  .logo {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border-radius: 6px;
    overflow: hidden;
    background: var(--color-surface-hover);
  }
  .logo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  /* The radio icon shown when a station has no logo */
  .logo svg {
    width: 100%;
    height: 100%;
    padding: 10px;
    fill: none;
    stroke: var(--color-text-muted);
    stroke-width: 1.5;
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  .name,
  .muted {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name {
    font-weight: 600;
  }
  .muted {
    font-size: 0.85rem;
    color: var(--color-text-muted);
  }
  .state {
    width: 76px;
    text-align: right;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--color-text-muted);
  }
  .row.playing .state {
    color: var(--color-accent);
  }
  .hint {
    font-size: 0.82rem;
    color: var(--color-text-muted);
  }
  button.small {
    padding: 3px 10px;
    font-size: 0.82rem;
  }
  /* The ✕ only shows on hover, but always keeps its space. */
  button.remove {
    width: 30px;
    height: 30px;
    padding: 0;
    background: transparent;
    border-color: transparent;
    color: var(--color-text-muted);
    visibility: hidden;
  }
  .row:hover button.remove {
    visibility: visible;
  }
  button.remove:hover {
    color: var(--color-accent);
    border-color: var(--color-accent);
  }

  .empty {
    padding: 24px;
    background: var(--color-surface);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius);
    color: var(--color-text-muted);
  }
  .empty p {
    margin: 6px 0 0;
  }
  .empty strong {
    color: var(--color-text);
  }
</style>
