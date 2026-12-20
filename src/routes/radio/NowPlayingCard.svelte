<!--
  NowPlayingCard.svelte — the big card showing the station (and song) on air,
  with Play/Pause, Stop and Save buttons.

  Drawing only; the actions are in radio.svelte.ts.
-->
<script lang="ts">
  import { radio } from "./radio.svelte";
  import { player } from "$lib/player/player.svelte";

  /** A short line about what the player is doing. */
  const status = $derived.by(() => {
    if (!radio.onAir) return radio.current ? "Stopped" : "";
    if (player.error) return player.error;
    if (player.buffering) return "Connecting…";
    return player.playing ? "Live" : "Paused";
  });
  const live = $derived(radio.onAir && player.playing && !player.buffering && !player.error);
</script>

<section class="card ui-panel onair-card">
  {#if radio.current}
    <div class="logo">
      {#if radio.current.logoUrl}
        <img src={radio.current.logoUrl} alt="" />
      {:else}
        <!-- No logo: a simple radio icon instead -->
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v11H4zM7 9l10-5M8 13.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM13 13h4M13 16h4" /></svg>
      {/if}
    </div>

    <div class="info">
      <div class="label">
        <span class="badge" class:live><span class="dot"></span>{status}</span>
      </div>
      <h2 class="name">{radio.current.name}</h2>
      <p class="description">{radio.current.description}</p>

      <div class="buttons">
        <button class="primary" onclick={() => radio.togglePlay()} disabled={!!radio.busy}>
          {radio.onAir && player.playing ? "Pause" : "Play"}
        </button>
        <button onclick={() => radio.stop()} disabled={!radio.onAir}>Stop</button>
        <button onclick={() => radio.toggleSaveCurrent()} disabled={!!radio.busy} title={radio.currentIsSaved ? "Click to remove from saved stations" : ""}>
          {radio.currentIsSaved ? "★ Saved" : "☆ Save station"}
        </button>
      </div>
    </div>

    <!-- The song, if the station tells us. Space is always kept, so nothing jumps. -->
    <div class="song" class:hidden={!(radio.onAir && radio.song)}>
      {#if radio.song}
        {#if radio.song.artworkUrl}
          <img class="art" src={radio.song.artworkUrl} alt="" />
        {/if}
        <div class="song-text">
          <div class="label">Now playing</div>
          <div class="song-title">{radio.song.title}</div>
          <div class="song-artist">{radio.song.artist ?? ""}</div>
        </div>
      {/if}
    </div>
  {:else}
    <div class="empty">
      <h2 class="name">Nothing playing yet</h2>
      <p class="description">Search for a station above, or pick one of your saved stations below.</p>
    </div>
  {/if}
</section>

<style>
  .card {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 20px;
    min-height: 156px; /* same height with or without a station, so the lists below don't move */
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }

  .logo {
    display: grid;
    place-items: center;
    width: 112px;
    height: 112px;
    flex-shrink: 0;
    border-radius: var(--radius);
    background: var(--color-surface-hover);
    overflow: hidden;
  }
  .logo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .logo svg {
    width: 48px;
    height: 48px;
    fill: none;
    stroke: var(--color-text-muted);
    stroke-width: 1.5;
  }

  .info {
    flex: 1;
    min-width: 0;
  }
  .label {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 1.2em;
  }
  .badge .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: currentColor;
  }
  .badge.live {
    color: var(--color-accent);
  }
  .badge.live .dot {
    animation: pulse 1.3s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.3;
    }
  }

  .name {
    margin: 2px 0 0;
    font-size: 1.4rem;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .description {
    margin: 0 0 12px;
    color: var(--color-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .buttons {
    display: flex;
    gap: 8px;
  }
  .buttons button:first-child {
    min-width: 84px; /* "Play" and "Pause" take the same space */
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .song {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 300px;
    flex-shrink: 0;
    padding-left: 20px;
    border-left: 1px solid var(--color-border);
  }
  .song.hidden {
    visibility: hidden; /* keeps its space */
  }
  .art {
    width: 72px;
    height: 72px;
    flex-shrink: 0;
    border-radius: 6px;
    object-fit: cover;
  }
  .song-text {
    min-width: 0;
  }
  .song-title,
  .song-artist {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .song-title {
    font-weight: 600;
    font-size: 1.05rem;
  }
  .song-artist {
    color: var(--color-text-muted);
  }

  /* Narrow window: hide the song panel (it's still shown in the player bar). */
  @media (max-width: 1050px) {
    .song {
      display: none;
    }
  }
</style>
