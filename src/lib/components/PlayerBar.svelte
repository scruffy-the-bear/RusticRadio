<!--
  PlayerBar.svelte — the playback controls along the bottom of the window.

  It doesn't play anything itself. It shows what the shared `player`
  (src/lib/player/player.svelte.ts) is doing and sends it your clicks.

  For live radio (item.live) there's nothing to seek or skip, so the seek
  bar becomes a "LIVE" sign and Previous/Next turn into a Stop button.

  `--fill` on the sliders = how far along they are, as a percentage. The
  themes in src/lib/theme/skins/ use it to color the part that's filled in.

  Shuffle and Loop sit on either side of the buttons. They only show for
  music (item.playlist); otherwise they're invisible but still take up
  their space, so the Play button never shifts.
-->
<script lang="ts">
  import { player, formatTime } from "$lib/player/player.svelte";

  const live = $derived(!!player.current?.live);
</script>

<footer class="player-bar">
  <!-- Left: what's playing -->
  <div class="now-playing">
    {#if player.current?.artworkUrl}
      <!-- alt="" = decorative picture; screen readers skip it -->
      <img class="art" src={player.current.artworkUrl} alt="" />
    {/if}
    <div class="text">
      {#if player.current}
        <div class="title">{player.current.title}</div>
        <div class="subtitle">{player.error ?? player.current.subtitle ?? ""}</div>
      {:else}
        <div class="subtitle">Nothing playing</div>
      {/if}
    </div>
    <!-- The ♥ for music: favorite the song you're hearing without hunting for it in the list -->
    {#if player.current?.favorite}
      {@const fav = player.current.favorite}
      {@const on = fav.isOn()}
      <button
        class="heart flat"
        class:on
        onclick={() => fav.toggle()}
        aria-label={on ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={on}
        title={on ? "Remove from favorites" : "Add to favorites"}
      >
        {on ? "♥" : "♡"}
      </button>
    {/if}
  </div>

  <!-- Middle: buttons + seek bar -->
  <div class="center">
    <div class="buttons">
      <button
        class="icon toggle flat"
        class:on={player.shuffle}
        class:hidden={!player.playlistMode}
        onclick={() => player.toggleShuffle()}
        aria-label="Shuffle"
        aria-pressed={player.shuffle}
        title={player.shuffle ? "Shuffle is on" : "Shuffle"}
      >
        <svg class="line" viewBox="0 0 24 24"><path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8c1.1 1.6 2.3 2.6 4.3 2.6H21M3 17h3.5c2 0 3.2-1 4.3-2.6M13.2 9.6c1.1-1.6 2.3-2.6 4.3-2.6H21M18 4l3 3-3 3M18 14l3 3-3 3" /></svg>
      </button>
      {#if live}
        <!-- Same width as the Previous button, so the Play button doesn't move -->
        <button class="icon skip flat" onclick={() => player.stop()} aria-label="Stop" title="Stop">
          <svg viewBox="0 0 24 24"><path d="M6 6h12v12H6z" /></svg>
        </button>
      {:else}
      <button class="icon skip flat" onclick={() => player.previous()} disabled={!player.current} aria-label="Previous">
        <!-- Small inline SVG icons: no image files needed, and they take the text color. -->
        <svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z" /></svg>
      </button>
      {/if}
      <button class="icon play flat" onclick={() => player.toggle()} disabled={!player.current} aria-label={player.playing ? "Pause" : "Play"}>
        {#if player.playing}
          <svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
        {:else}
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
        {/if}
      </button>
      <button class="icon skip flat" onclick={() => player.next()} disabled={!player.current || live} aria-label="Next">
        <svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z" /></svg>
      </button>
      <button
        class="icon toggle flat"
        class:on={player.loop !== "off"}
        class:hidden={!player.playlistMode}
        onclick={() => player.cycleLoop()}
        aria-label="Loop"
        title={player.loop === "off" ? "Loop: off" : player.loop === "all" ? "Loop: the whole list" : "Loop: this song"}
      >
        <svg class="line" viewBox="0 0 24 24"><path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1" /></svg>
        <!-- A little "1" when repeating just this song -->
        {#if player.loop === "one"}<span class="one">1</span>{/if}
      </button>
    </div>

    {#if live}
      <!-- Same height as the seek bar, so nothing jumps when switching to radio -->
      <div class="seek live-row">
        <span class="live-badge" class:on={player.playing && !player.buffering}>
          <span class="dot"></span>
          {player.buffering ? "Connecting…" : player.playing ? "LIVE" : "Paused"}
        </span>
      </div>
    {:else}
    <div class="seek">
      <span class="time">{formatTime(player.currentTime)}</span>
      <!-- A slider from 0 to the song's length. Dragging it jumps in the song. -->
      <input
        type="range"
        min="0"
        max={player.duration || 1}
        step="0.1"
        value={player.currentTime}
        disabled={!player.duration}
        style:--fill="{player.duration ? (player.currentTime / player.duration) * 100 : 0}%"
        oninput={(e) => player.seek(Number(e.currentTarget.value))}
        aria-label="Seek"
      />
      <span class="time">{formatTime(player.duration)}</span>
    </div>
    {/if}
  </div>

  <!-- Right: volume -->
  <div class="volume">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /></svg>
    <input
      type="range"
      min="0"
      max="1"
      step="0.01"
      value={player.volume}
      style:--fill="{player.volume * 100}%"
      oninput={(e) => player.setVolume(Number(e.currentTarget.value))}
      aria-label="Volume"
    />
  </div>
</footer>

<style>
  .player-bar {
    display: grid;
    /* three columns: info | controls | volume */
    grid-template-columns: 1fr minmax(280px, 2fr) 1fr;
    align-items: center;
    gap: 20px;
    padding: 10px 20px;
    background: var(--color-surface);
    border-top: 1px solid var(--color-border);
  }

  .now-playing {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0; /* lets long titles get cut off with "..." instead of stretching */
  }
  .now-playing .text {
    min-width: 0;
  }
  .art {
    width: 42px;
    height: 42px;
    flex-shrink: 0;
    border-radius: 6px;
    object-fit: cover;
    background: var(--color-surface-hover);
  }
  .heart {
    flex-shrink: 0;
    padding: 2px 6px;
    background: transparent;
    border-color: transparent;
    font-size: 1.2rem;
    line-height: 1;
    color: var(--color-text-muted);
  }
  .heart:hover {
    color: var(--color-accent);
  }
  .heart.on {
    color: var(--color-accent);
  }
  .title,
  .subtitle {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .title {
    font-weight: 600;
  }
  .subtitle {
    font-size: 0.85rem;
    color: var(--color-text-muted);
  }

  .center {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .buttons {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  /* Round icon buttons */
  .icon {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: 50%;
    background: transparent;
    border-color: transparent;
  }
  .icon:hover:not(:disabled) {
    background: var(--color-surface-hover);
  }
  .icon.play {
    width: 40px;
    height: 40px;
    background: var(--color-accent);
    color: var(--color-on-accent);
  }
  .icon.play:hover:not(:disabled) {
    background: var(--color-accent-hover);
  }
  /* Shuffle & Loop: grey when off, accent color when on */
  .icon.toggle {
    position: relative;
    color: var(--color-text-muted);
  }
  .icon.toggle.on {
    color: var(--color-accent);
  }
  .icon.toggle.hidden {
    visibility: hidden; /* invisible, but keeps its space */
  }
  svg.line {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .one {
    position: absolute;
    top: 3px;
    right: 3px;
    font-size: 0.6rem;
    font-weight: 700;
    line-height: 1;
  }
  .icon:disabled {
    opacity: 0.4;
    cursor: default;
  }
  svg {
    width: 18px;
    height: 18px;
    fill: currentColor;
  }

  .seek {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
  }
  .seek input {
    flex: 1;
  }
  .time {
    font-size: 0.78rem;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums; /* digits all the same width, so times don't wiggle */
    min-width: 36px;
    text-align: center;
  }

  /* The "LIVE" sign shown instead of the seek bar for radio */
  .live-row {
    justify-content: center;
    height: 20px; /* exactly the seek bar's height, so the bar doesn't change size */
  }
  .live-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--color-text-muted);
  }
  .live-badge .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: currentColor;
  }
  .live-badge.on {
    color: var(--color-accent);
  }
  .live-badge.on .dot {
    animation: pulse 1.3s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.3;
    }
  }

  .volume {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    color: var(--color-text-muted);
  }
  .volume svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
  }
  .volume input {
    width: 110px;
  }
</style>
