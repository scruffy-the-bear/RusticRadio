<!--
  Splash.svelte (Y2K) — a pretend Flash intro, because in 2002 no website let
  you in without one.

  What happens:
    1. "LOADING" counts to 100% (nothing is actually loading!)
    2. The name flies in over a blob of liquid chrome, with a flash of light
    3. It fades away and calls onfinish()

  It lasts about 4 seconds. "Skip intro", a click anywhere, or any key ends it
  right away. It plays when the app opens and when you pick the theme. Switch
  off "Moving decorations" in Settings to never see it.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import type { SplashProps } from "../skins";
  import ChromeBlob from "./ChromeBlob.svelte";

  let { onfinish }: SplashProps = $props();

  let percent = $state(0);
  let stage = $state<"loading" | "title" | "leaving">("loading");

  onMount(() => {
    // The counter jumps ahead in uneven steps, like a real one on dial-up.
    const counter = setInterval(() => {
      percent = Math.min(100, percent + 3 + Math.round(Math.random() * 12));
      if (percent === 100) clearInterval(counter);
    }, 110);

    const timers = [
      setTimeout(() => {
        percent = 100;
        stage = "title";
      }, 1800),
      setTimeout(leave, 3900),
    ];
    // Runs when the intro closes: stop everything that's still waiting.
    return () => {
      clearInterval(counter);
      timers.forEach(clearTimeout);
    };
  });

  function leave() {
    if (stage === "leaving") return;
    stage = "leaving";
    setTimeout(onfinish, 450); // give the fade-out (in y2k.css) time to finish
  }
</script>

<svelte:window
  onkeydown={(e) => {
    e.preventDefault(); // so Space doesn't also press a button behind the intro
    leave();
  }}
/>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="y2-splash {stage}" onclick={leave}>
  <div class="y2-rings"><span></span><span></span><span></span></div>
  <div class="y2-splash-blob"><ChromeBlob motion width={560} height={340} /></div>

  <div class="y2-title" aria-label="Rustic Radio">
    <!-- One <span> per letter, so each can fly in a moment after the one before it -->
    {#each ["Rustic", "Radio"] as word, w (word)}
      <span class="word">
        {#each word as letter, i}<span class="letter" style:--n={w * 6 + i}>{letter}</span>{/each}
      </span>
    {/each}
  </div>
  <div class="y2-tagline">:: the future of sound ::</div>

  <div class="y2-loading">
    <div class="bar" style:--fill="{percent}%"></div>
    <span>LOADING... {percent}%</span>
  </div>
  <button class="y2-skip flat" onclick={leave}>SKIP INTRO &gt;&gt;</button>
</div>
