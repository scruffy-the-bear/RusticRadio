<!--
  Scene.svelte (Early Web) — the things a proper 1997 homepage can't go without:

    * a banner with a rainbow "WordArt" title, a dancing boombox and a globe
    * a scrolling <marquee>
    * a visitor counter, badges and an "under construction" sign

  The styling is in geocities.css, and the GIFs are drawn by
  scripts/retro-art/make-gifs.mjs. Everything here is decoration, so it's
  hidden from screen readers (aria-hidden).
-->
<script lang="ts">
  import type { SceneProps } from "../skins";

  let { motion, launches }: SceneProps = $props();

  // import.meta.glob asks Vite for a list of every file that matches. `eager`
  // = right away, and "default" = just give us each file's address.
  const moving = import.meta.glob<string>("./gifs/*.gif", { eager: true, import: "default" });
  const still = import.meta.glob<string>("./gifs/still/*.gif", { eager: true, import: "default" });

  /** The address of a GIF. A frozen copy when moving decorations are off. */
  const gif = (name: string) => (!motion && still[`./gifs/still/${name}.gif`]) || moving[`./gifs/${name}.gif`];

  // 42 → ["0","0","0","0","4","2"], one little box per digit.
  // It's a real counter: it goes up every time the app is opened.
  const digits = $derived([...String(launches).padStart(6, "0")]);

  const news =
    "*~*~* WELCOME TO RUSTIC RADIO, the coolest music page on the World Wide Web!!! *~*~* " +
    "Turn up your speakers!!! *~*~* Please do not press the STOP button, the GIFs worked very hard on this *~*~* " +
    "This page is best enjoyed with a can of soda and no one waiting to use the phone *~*~*";
</script>

<div class="gc-banner" aria-hidden="true">
  <img class="gc-boombox" src={gif("boombox")} alt="" />
  <div class="gc-title">
    <span class="gc-stars">~*~</span>
    <!-- The word is drawn twice: a dark one for the chunky 3D side, a colorful one on top. -->
    <span class="gc-wordart" data-text="Rustic Radio">Rustic Radio</span>
    <span class="gc-stars">~*~</span>
  </div>
  <img class="gc-globe" src={gif("globe")} alt="" />
</div>

<!-- The REAL <marquee> tag! Browsers still support it. (Using svelte:element
     because Svelte, quite rightly, warns against putting one on a page.)
     Moving 4 pixels every 110 ms is what makes it look so wonderfully jerky. -->
<div class="gc-marquee" aria-hidden="true">
  {#if motion}
    <svelte:element this={"marquee"} scrollamount="4" scrolldelay="110" truespeed="true">{news}</svelte:element>
  {:else}
    *~*~* WELCOME TO RUSTIC RADIO *~*~*
  {/if}
</div>

<div class="gc-extras" aria-hidden="true">
  <img class="gc-construction" src={gif("construction")} alt="" />
  <div class="gc-counter">
    You are visitor no.
    <div class="gc-digits">
      {#each digits as digit, i (i)}<span>{digit}</span>{/each}
    </div>
  </div>
  <div class="gc-badges">
    {#each ["badge-now", "badge-800x600", "badge-notepad", "badge-ears"] as badge (badge)}<img src={gif(badge)} alt="" />{/each}
  </div>
</div>
