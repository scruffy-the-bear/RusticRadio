<!--
  Sidebar.svelte — the navigation menu on the left side of the app.

  To add a new page to the menu:
    1. Make a folder in src/routes/ (e.g. src/routes/podcasts/)
       with a +page.svelte file inside it.
    2. Add one line to the `sections` list below.
-->
<script lang="ts">
  // `page` tells us which URL we're currently on, so we can highlight it.
  import { page } from "$app/state";

  // The menu, grouped into labeled sections.
  // `href` must match the page's folder name inside src/routes/.
  const sections = [
    {
      heading: "Listen",
      links: [
        { href: "/music", label: "Music" },
        { href: "/radio", label: "Radio" },
        { href: "/equalizer", label: "Equalizer" },
      ],
    },
    {
      heading: "Create",
      links: [
        { href: "/sfx", label: "Sound Effects" },
        { href: "/sfx-editor", label: "SFX Editor" },
      ],
    },
  ];

  // Returns true if `href` is the page we're on right now.
  // (Exactly that page, or a page inside it like "/music/something". A plain
  //  "starts with" check would light up "/sfx" while you're on "/sfx-editor".)
  function isActive(href: string): boolean {
    const path = page.url.pathname;
    return path === href || path.startsWith(`${href}/`);
  }
</script>

<nav class="sidebar">
  <div class="brand">
    <span class="brand-dot"></span>
    Rustic Radio
  </div>

  <!-- {#each} repeats the block once for every item in the list. -->
  {#each sections as section}
    <div class="section-heading">{section.heading}</div>
    {#each section.links as link}
      <!-- class:active={...} adds the "active" class only when the condition is true -->
      <a href={link.href} class="nav-link" class:active={isActive(link.href)}>
        {link.label}
      </a>
    {/each}
  {/each}

  <!-- Settings is pinned to the bottom, separate from the other pages. -->
  <div class="spacer"></div>
  <a href="/settings" class="nav-link" class:active={isActive("/settings")}>
    Settings
  </a>
</nav>

<!-- Styles inside a .svelte file only affect THIS component, never other pages. -->
<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 20px 12px;
    background: var(--color-surface);
    border-right: 1px solid var(--color-border);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 12px 20px;
    font-size: 1.05rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  /* The little glowing dot next to the app name, like a "recording" light. */
  .brand-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--color-accent);
    box-shadow: 0 0 10px var(--color-accent);
  }

  .section-heading {
    padding: 16px 12px 6px;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  .nav-link {
    display: block;
    padding: 8px 12px;
    border-radius: var(--radius);
    border-left: 3px solid transparent;
    color: var(--color-text-muted);
    text-decoration: none;
    transition: background 0.15s, color 0.15s;
  }
  .nav-link:hover {
    background: var(--color-surface-hover);
    color: var(--color-text);
  }
  /* The page you're currently on: accent bar on the left + brighter text. */
  .nav-link.active {
    background: var(--color-surface-hover);
    border-left-color: var(--color-accent);
    color: var(--color-text);
  }

  /* Pushes Settings down to the bottom of the sidebar. */
  .spacer {
    flex: 1;
  }
</style>
