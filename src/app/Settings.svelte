<script lang="ts">
  import Choice from "../components/Choice.svelte";
  import { copyText } from "../components/copying";
  import Icon from "../components/Icon.svelte";
  import { journal } from "../core/journal";
  import type { Session } from "../state/session.svelte";
  import { APPEARANCES, settings } from "../state/settings.svelte";
  import { t } from "../texts/texts.svelte";

  const { session }: { session: Session } = $props();

  let isOpen = $state(false);
  let isCopied = $state(false);
  let box: HTMLElement;

  const languages = [{ value: "de", text: "Deutsch" }, { value: "en", text: "English" }] as const;
  const appearances = $derived(APPEARANCES.map((value) => ({ value, text: t(`settings.${value}`) })));

  function toggle(): void {
    isOpen = !isOpen;
    isCopied = false;
  }

  async function copy(): Promise<void> {
    isCopied = await copyText(journal(), "log_not_copied", session);
    if (!isCopied) isOpen = false;                           // the bar below says why
  }
</script>

<svelte:window
  onclick={(event) => { if (event.target instanceof Node && !box.contains(event.target)) isOpen = false; }}
  onkeydown={(event) => { if (event.key === "Escape") isOpen = false; }} />

<div class="settings" bind:this={box}>
  <button class="opener" aria-expanded={isOpen} aria-label={t("settings.title")} onclick={toggle}>
    <Icon name="settings" /><span>{t("settings.title")}</span>
  </button>
  {#if isOpen}
    <div class="box">
      <div class="group">
        <span class="muted little">{t("settings.language")}</span>
        <Choice
          name={t("settings.language")} options={languages} value={settings.language}
          onchoose={(value) => (settings.language = value)} />
      </div>
      <div class="group">
        <span class="muted little">{t("settings.appearance")}</span>
        <Choice
          name={t("settings.appearance")} options={appearances} value={settings.appearance}
          onchoose={(value) => (settings.appearance = value)} />
      </div>
      <button class="quiet" onclick={copy}>{isCopied ? t("settings.copied") : t("settings.copy_log")}</button>
    </div>
  {/if}
</div>

<style>
  .settings { position: relative; margin-top: auto; }
  .opener {
    display: flex;
    gap: 12px;
    align-items: center;
    width: 100%;
    min-height: 44px;
    border: 0;
    background: none;
    padding: 0 12px;
    border-radius: var(--round);
    font-weight: 500;
    text-align: left;
  }
  .box {
    position: absolute;
    left: 0;
    bottom: calc(100% + 6px);
    width: 288px;
    padding: 16px;
    display: grid;
    gap: 16px;
    background: var(--shell);
    border: 1px solid var(--control);
    border-radius: 3px;
    box-shadow: 0 10px 30px #0004;
    /* it grows out of the button that opens it */
    transform-origin: bottom left;
    transition: transform 160ms var(--ease-out), opacity 160ms var(--ease-out);
    @starting-style { transform: scale(0.97); opacity: 0; }
  }
  .quiet { justify-self: start; margin-left: -8px; }
  @media (hover: hover) and (pointer: fine) {
    .opener:hover { background: var(--sunk); }
  }
  @media (width < 1232px) {
    .opener {
      flex-direction: column;
      justify-content: center;
      gap: 4px;
      min-height: 60px;
      padding: 0;
      border-radius: 0;
      font-size: 13px;
      line-height: 16px;
    }
    .box { left: 8px; }
  }
  @media (720px <= width < 1232px) and (height < 480px) {
    .opener { min-height: 48px; gap: 0; }
  }
  @media (width < 720px) {
    .settings { margin: 0; }
    .opener { width: 44px; min-height: 44px; border-radius: var(--round); }
    .opener span { display: none; }
    .box { left: auto; right: 4px; bottom: auto; top: calc(100% + 4px); transform-origin: top right; }
  }
  @media (prefers-reduced-motion: reduce) {
    .box { @starting-style { transform: none; } }
  }
</style>
