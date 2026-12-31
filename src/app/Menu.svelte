<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import type { Session } from "../state/session.svelte";
  import { PAGES } from "../state/session.svelte";
  import { canConnect, isHandheld } from "../state/window.svelte";
  import { t } from "../texts/texts.svelte";
  import Settings from "./Settings.svelte";

  const { session }: { session: Session } = $props();

  /** The state of the connection, and one or two words for it where there is less room. */
  const controller = $derived.by(() => {
    const [name, none] = [t("link.controller"), t("link.short.none")];
    if (session.isExample) {
      const [example, meaning] = [t("link.example"), t("link.example_meaning")];
      return { light: "example", name: example, state: meaning, short: t("link.short.example") };
    }
    if (session.link === "open") return { light: "open", name, state: t("link.open"), short: t("link.short.open") };
    if (session.link === "lost") return { light: "lost", name, state: t("link.lost"), short: none };
    if (session.link === "connecting") {
      return { light: "none", name, state: t("link.connecting"), short: t("link.short.connecting") };
    }
    return { light: "none", name: t("link.none"), state: whyNone(), short: none };
  });
  const unsaved = $derived.by(() => {
    if (session.editor.changeCount === 1) return t("page.unsaved.one");
    return t("page.unsaved.many", { count: session.editor.changeCount });
  });
  const isConnectOffered = $derived(session.link === "none" && session.page === "backups" && canConnect());

  function whyNone(): string {
    if (canConnect()) return t("link.none_yet");
    return isHandheld.current ? t("link.none_handheld") : t("link.none_here");
  }
</script>

<aside>
  <div class="controller">
    <div class="state" role="status">
      <span class={["dot", controller.light]}></span>
      <b>{controller.name}</b>
      <p>{controller.state}</p>
      <span class="short">{controller.short}</span>
    </div>
    {#if session.isExample}
      <button class="quiet" aria-label={t("link.end_example")} onclick={() => session.endExample()}>
        <span class="long">{t("link.end_example")}</span><span class="short">{t("link.end_example_short")}</span>
      </button>
    {:else if isConnectOffered}
      <button class="quiet" onclick={() => session.connect()}>{t("link.connect")}</button>
    {/if}
  </div>
  <nav aria-label={t("app.menu")}>
    {#each PAGES as page (page)}
      <button aria-current={session.page === page ? "page" : undefined} onclick={() => session.open(page)}>
        <Icon name={page} />
        <span>{t(`page.${page}`)}</span>
        {#if page === "profiles" && session.editor.changeCount}
          <span class="count" title={unsaved}>{session.editor.changeCount}</span>
        {/if}
      </button>
    {/each}
  </nav>
  <Settings {session} />
</aside>

<style>
  /* a sidebar in a wide window */
  aside {
    background: var(--shell);
    border: solid var(--line);
    border-width: 0 1px 0 0;
    padding: 24px 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 20px;
    position: sticky;
    top: 0;
    height: 100dvh;
    z-index: 3;                      /* the settings open above the page */
  }
  .controller { padding: 0 12px; }
  .state { display: grid; grid-template-columns: auto 1fr; column-gap: 12px; align-items: center; }
  .state b { font-family: var(--head); }
  .state p { grid-column: 2; color: var(--muted); font-size: 13px; }
  .controller .quiet { margin-left: 14px; font-size: 13px; }
  .short { display: none; }
  .dot { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--muted); }
  .dot.open { background: var(--live); border-color: var(--live); }
  .dot.lost { background: var(--error); border-color: var(--error); }
  .dot.example { background: var(--ink); border-color: var(--ink); }

  nav { display: grid; gap: 4px; }
  nav button {
    display: grid;
    grid-template-columns: 24px 1fr auto;
    gap: 12px;
    align-items: center;
    width: 100%;
    min-height: 44px;
    border: 0;
    background: none;
    text-align: left;
    padding: 0 12px;
    border-radius: var(--round);
    font-weight: 500;
    position: relative;
  }
  nav button[aria-current] {
    background: var(--desk);
    box-shadow: inset 3px 0 0 var(--select);
    font-weight: 700;
  }
  .count {
    min-width: 20px;
    height: 20px;
    border-radius: 10px;
    padding: 0 6px;
    background: var(--unsaved);
    color: var(--on-unsaved);
    font-size: 13px;
    font-weight: 700;
    line-height: 1;
    display: grid;
    place-items: center;
  }
  @media (hover: hover) and (pointer: fine) {
    nav button:not([aria-current]):hover { background: var(--sunk); }
  }

  /* a rail with a sign and a word */
  @media (width < 1232px) {
    aside { padding: 20px 0 12px; }
    .controller { padding: 0; min-height: 48px; display: grid; justify-items: center; align-content: start; }
    .state { grid-template-columns: auto; justify-items: center; row-gap: 8px; }
    .state b, .state p, .long { display: none; }
    .short { display: block; font-size: 13px; line-height: 16px; font-weight: 500; }
    .controller .quiet { margin: 0; }
    .quiet .short { font-weight: 700; }
    nav button {
      grid-template-columns: minmax(0, 1fr);
      justify-items: center;
      align-content: center;
      gap: 4px;
      min-height: 60px;
      padding: 0;
      border-radius: 0;
      font-size: 13px;
      line-height: 16px;
    }
    .count { position: absolute; top: 4px; left: calc(50% + 6px); }
  }
  /* a phone on its side is wide enough for the rail, but very low */
  @media (720px <= width < 1232px) and (height < 480px) {
    aside { padding: 8px 0; gap: 4px; }
    .controller { min-height: 0; }
    .controller .quiet { min-height: 32px; }
    nav { gap: 0; }
    nav button { min-height: 48px; gap: 0; }
  }

  /* on a phone, the connection stays at the top and the pages are tabs at the bottom */
  @media (width < 720px) {
    aside {
      flex-direction: row;
      align-items: center;
      gap: 4px;
      height: var(--topbar-height);
      padding: 0 4px 0 16px;
      border-width: 0 0 1px;
    }
    .controller {
      flex: 1;
      min-width: 0;
      min-height: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .state { grid-template-columns: auto 1fr; justify-items: start; column-gap: 12px; row-gap: 0; }
    .state b, .state p { display: block; }
    .state b { line-height: 20px; }
    .state p { line-height: 16px; }
    .state .short { display: none; }
    .controller .quiet .short { font-size: 15px; }
    nav {
      position: fixed;
      inset: auto 0 0;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0;
      height: var(--tabs-height);
      background: var(--shell);
      border-top: 1px solid var(--line);
    }
    nav button { min-height: 0; height: 100%; }
    nav button[aria-current] { box-shadow: inset 0 3px 0 var(--select); }
  }
</style>
