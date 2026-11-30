<!--
  Radio page — live internet radio, with song detection and a song history.

  This file only arranges the pieces. Each piece is its own file here:
    radio.svelte.ts        all the state + logic (start reading here!)
    NowPlayingCard.svelte  the station on air, its song, Play/Stop/Save
    StationList.svelte     Saved stations (or search results)
    SongHistory.svelte     songs heard on the radio

  Layout:
    ┌──────────────────────────────────────────────┐
    │ Radio                                         │
    │ [ search or paste a link……… ] [Paste] [Search]│
    │ ┌ Now playing card ─────────────────────────┐ │
    │ └───────────────────────────────────────────┘ │
    │ Saved stations           │ Song history       │
    └──────────────────────────────────────────────┘

  Ported (and expanded) from the owner's Python app in reference-radio/.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { radio, looksLikeLink } from "./radio.svelte";
  import NowPlayingCard from "./NowPlayingCard.svelte";
  import StationList from "./StationList.svelte";
  import SongHistory from "./SongHistory.svelte";

  onMount(() => {
    radio.load();
  });

  // The button says what will happen: "Play" for a link, "Search" for words.
  const isLink = $derived(looksLikeLink(radio.query));
</script>

<div class="radio-page">
  <h1 class="page-title">Radio</h1>
  <p class="subtitle">Search for any iHeartRadio station by name, city or genre, or paste a station link.</p>

  <!-- A <form> so pressing Enter in the box submits it -->
  <form
    class="find"
    onsubmit={(e) => {
      e.preventDefault(); // stop the browser from reloading the page
      radio.submit();
    }}
  >
    <input
      type="text"
      bind:value={radio.query}
      placeholder="e.g.  country,  Oklahoma City,  KISS FM,  or  https://www.iheart.com/live/…"
      aria-label="Search stations or paste a link"
    />
    <button type="button" onclick={() => radio.paste()}>Paste</button>
    <button type="submit" class="primary go" disabled={!radio.query.trim() || !!radio.busy}>
      {isLink ? "Play" : "Search"}
    </button>
  </form>

  <!-- One line for status/errors. Always takes up space, so nothing below jumps. -->
  <p class="status" class:busy={!!radio.busy}>{radio.busy ?? radio.message ?? ""}&nbsp;</p>

  <NowPlayingCard />

  <div class="columns">
    <StationList />
    <SongHistory />
  </div>
</div>

<style>
  .radio-page {
    max-width: 1300px;
  }
  .subtitle {
    margin: 0 0 18px;
    color: var(--color-text-muted);
  }

  .find {
    display: flex;
    gap: 8px;
  }
  .find input {
    flex: 1;
    padding: 9px 12px;
  }
  .go {
    min-width: 92px; /* "Play" and "Search" take the same space */
  }
  .go:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .status {
    margin: 6px 0 10px;
    min-height: 1.5em;
    font-size: 0.88rem;
    color: var(--color-text-muted);
  }
  .status.busy {
    color: var(--color-accent);
  }

  .columns {
    display: grid;
    grid-template-columns: 3fr 2fr;
    gap: 24px;
    margin-top: 24px;
  }
</style>
