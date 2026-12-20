<!--
  StartupSection.svelte — the "run when my PC starts" switch.

  It uses the Tauri autostart plugin, which does the OS-specific work:
    * Windows: adds the app to your Startup apps (registry "Run" key)
    * Linux:   writes a .desktop file into ~/.config/autostart/

  Note: while developing (`npm run tauri dev`) this registers the
  *development* build. Toggle it again once you install a real build.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { enable, disable, isEnabled } from "@tauri-apps/plugin-autostart";

  let enabled = $state(false); // is autostart currently on?
  let available = $state(true); // false if we're not running inside the app
  let busy = $state(false); // true while we're waiting on the OS

  // Ask the OS for the current setting when this section appears.
  onMount(async () => {
    try {
      enabled = await isEnabled();
    } catch {
      available = false; // e.g. opened in a normal browser
    }
  });

  async function toggle() {
    busy = true;
    try {
      if (enabled) await disable();
      else await enable();
      enabled = await isEnabled(); // re-check, so the switch shows the real state
    } catch (err) {
      console.error("Couldn't change the startup setting:", err);
    }
    busy = false;
  }
</script>

<section class="card ui-panel">
  <div class="row">
    <div>
      <h2>Run on startup</h2>
      <p class="muted">
        {available
          ? "Open Rustic Radio automatically when you sign in to your computer."
          : "Only available in the desktop app."}
      </p>
    </div>

    <!-- A button that looks like an on/off switch. `role="switch"` and
         `aria-checked` tell screen readers what it is. -->
    <button
      class="switch ui-switch flat"
      class:on={enabled}
      role="switch"
      aria-checked={enabled}
      aria-label="Run on startup"
      disabled={!available || busy}
      onclick={toggle}
    >
      <span class="knob"></span>
    </button>
  </div>
</section>

<style>
  .card {
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: calc(var(--radius) * 1.5);
    padding: 22px 24px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
  }
  h2 {
    margin: 0 0 2px;
    font-size: 1.1rem;
  }
  .muted {
    color: var(--color-text-muted);
    margin: 0;
  }

  /* ---- The on/off switch ---- */
  .switch {
    position: relative;
    flex-shrink: 0;
    width: 48px;
    height: 26px;
    padding: 0;
    border-radius: 999px;
    background: var(--color-surface-hover);
  }
  .switch.on {
    background: var(--color-accent);
    border-color: var(--color-accent);
  }
  .switch:disabled {
    opacity: 0.5;
    cursor: default;
  }
  /* The round knob slides right when the switch is on. */
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--color-text);
    transition: transform 0.2s;
  }
  .switch.on .knob {
    transform: translateX(22px);
    background: var(--color-on-accent);
  }
</style>
