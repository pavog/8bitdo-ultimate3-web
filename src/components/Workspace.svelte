<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Session } from "../state/session.svelte";

  /** The drawing and the panel that belongs to it. From 720 px, the drawing is at the same place on every page. */
  interface Props {
    session: Session;
    /** What is above the drawing: the name of the page, or the profiles. Without it, its place stays free. */
    head?: Snippet;
    drawing: Snippet;
    /** What is directly below the drawing on a phone. */
    below?: Snippet;
    /** The two parts of the panel: below each other, or side by side if the panel is below the drawing. */
    first: Snippet;
    second: Snippet;
    /** Whether the drawing stays in view on a phone while the panel scrolls. */
    isPinned?: boolean;
  }

  const { session, head, drawing, below, first, second, isPinned = false }: Props = $props();
</script>

<div class={["workspace", isPinned && "pinned"]}>
  <div class="stage">
    <div class={["sheet", head && "headed"]}>
      <div class="above">{@render head?.()}</div>
      <div class="controller">{@render drawing()}</div>
    </div>
    {@render below?.()}
  </div>
  <section class={["panel", session.isJustConnected && "arriving"]}>
    <div class="part">{@render first()}</div>
    <div class="part">{@render second()}</div>
  </section>
</div>

<style>
  .workspace {
    --head-height: 88px;
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 376px;
  }
  .sheet {
    position: sticky;
    top: 0;
    z-index: 0;
    /* without the bar, even if there is none now: else the drawing would jump when it comes */
    height: calc(100dvh - var(--bar-height));
    min-height: 420px;
    display: grid;
    grid-template-rows: var(--head-height) minmax(0, 1fr);
  }
  /* the squared paper is only behind the drawing, never behind a heading */
  .sheet::before {
    --squares: color-mix(in srgb, var(--line) 16%, transparent);
    content: "";
    position: absolute;
    z-index: -1;
    inset: 0 0 calc(-1 * var(--bar-height));
    background-image:
      linear-gradient(var(--squares) 1px, transparent 1px),
      linear-gradient(90deg, var(--squares) 1px, transparent 1px);
    background-size: 24px 24px;
  }
  .sheet.headed::before { top: var(--head-height); }
  .above { padding: 0 32px; display: grid; align-items: center; }
  .controller { display: grid; padding: 8px 24px; }

  .panel {
    background: var(--shell);
    border-left: 1px solid var(--line);
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .part { display: contents; }

  /* a new controller changes only the panel: it shows that by coming in, once */
  .arriving { animation: arriving 240ms var(--ease-out); }
  @keyframes arriving { from { opacity: 0; transform: translateX(8px); } }

  @media (width < 1232px) {
    .above { padding-inline: 24px; }
  }
  @media (width < 996px) {
    .workspace { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
    .sheet {
      position: relative;
      height: auto;
      min-height: 0;
      /* as large as possible while the panel and the bar have room below it */
      grid-template-rows: var(--head-height) clamp(300px, 100dvh - 604px, 508px);
    }
    .sheet::before { bottom: 0; }
    .panel {
      border: 0;
      border-top: 1px solid var(--line);
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 32px;
      align-items: start;
    }
    .part { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  }
  @media (width < 800px) {
    .panel { padding-inline: 16px; gap: 24px; }
    .above { padding-inline: 16px; }
  }
  @media (width < 720px) {
    .workspace { --sheet-height: 248px; display: flex; flex-direction: column; }
    .controller { padding: 8px 16px; }
    .sheet { grid-template-rows: auto var(--sheet-height); }
    /* the profiles need some of the room, and everything up to the keys fits into one screen */
    .sheet:has(:global([role="tablist"])) { --sheet-height: 228px; }
    .sheet:has(:global([role="tablist"])) .controller { padding-block: 0; }
    .sheet.headed::before { top: 0; }
    .above { padding: 0; background: var(--desk); }
    .panel { flex: 1; grid-template-columns: minmax(0, 1fr); padding-block: 16px; gap: 16px; align-content: start; }
    /* what stays in view while the panel scrolls would leave with its part, if that was a box of its own */
    .part { display: contents; }
  }
  /* a lower window needs its room for the panel */
  @media (width < 720px) and (height >= 700px) {
    .pinned .stage { position: sticky; top: var(--topbar-height); z-index: 1; background: var(--desk); }
  }
  /* a line between the two parts of the panel, if they are below each other */
  @media (720px <= width < 996px) {
    .panel :global(.between) { display: none; }
  }
</style>
