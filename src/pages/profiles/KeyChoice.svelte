<script lang="ts">
  import type { Profile } from "../../core/config";
  import { sentBy } from "../../core/config";
  import { SWAPPING_BUTTONS, USUAL_MAPPING } from "../../core/format";
  import type { Session } from "../../state/session.svelte";
  import { isPhone } from "../../state/window.svelte";
  import { t, term } from "../../texts/texts.svelte";
  import Palette from "./Palette.svelte";

  /** What the chosen button sends, and every key that it could send instead. */
  const { session, profile }: { session: Session; profile: Profile } = $props();

  const editor = $derived(session.editor);
  const key = $derived(sentBy(editor.button, profile));
  const usualKey = $derived(USUAL_MAPPING[editor.button]);
  const buttonName = $derived(term("key", editor.button));
  const canSwap = $derived(SWAPPING_BUTTONS.some((name) => name === editor.button));
  const isBusy = $derived(session.work !== null);
  const isUnsaved = $derived(editor.isChanged(editor.button));
  /** What the button sends as long as nothing is saved. */
  const keyBefore = $derived.by(() => {
    const before = editor.original?.profiles[editor.shown - 1];
    return before ? term("key", sentBy(editor.button, before)) : "";
  });
</script>

{#snippet reset()}
  {#if key !== usualKey && !isBusy}
    <button class="quiet" onclick={() => session.setKey(usualKey)}>{t("profiles.reset")}</button>
  {/if}
{/snippet}

{#snippet before()}
  <p class="unsaved-text little">{isUnsaved ? t("profiles.before", { key: keyBefore }) : ""}</p>
{/snippet}

<div class="head sends">
  <div>
    <h2>{t("drawing.sends", { button: buttonName, key: term("key", key) })}</h2>
    {#if !isPhone.current}{@render before()}{/if}
  </div>
  {#if !isPhone.current}{@render reset()}{/if}
</div>
<Palette name={buttonName} value={key} {canSwap} disabled={isBusy} onchoose={(wanted) => session.setKey(wanted)} />
{#if isPhone.current && (isUnsaved || key !== usualKey)}
  <div class="head afterwards">{@render before()}{@render reset()}</div>
{/if}

<style>
  /* so that the keys stay where they are when the line below the name comes */
  .sends { min-height: 48px; }
  .afterwards { align-items: center; }
  .afterwards p { flex: 1; }
  .afterwards p::first-letter { text-transform: uppercase; }

  @media (width < 720px) {
    /* the large buttons above say it already */
    .sends { position: absolute; width: 1px; height: 1px; min-height: 0; overflow: hidden; clip-path: inset(50%); }
  }
</style>
