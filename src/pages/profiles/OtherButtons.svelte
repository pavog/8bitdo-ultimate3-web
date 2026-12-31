<script lang="ts">
  import type { Button } from "../../core/config";
  import { BUTTONS } from "../../core/format";
  import type { Session } from "../../state/session.svelte";
  import { t, term } from "../../texts/texts.svelte";

  /** For a phone, where the buttons in the drawing are too small for a finger: which button to change. */
  const { session, sends }: { session: Session; sends: (button: Button) => string } = $props();

  const editor = $derived(session.editor);
  const PADDLES = ["P1", "P2"] as const;
  const OTHERS = BUTTONS.filter((name) => !PADDLES.some((paddle) => paddle === name));
  const other = $derived(OTHERS.find((name) => name === editor.button));

  function choose(event: Event & { currentTarget: HTMLSelectElement }): void {
    const chosen = OTHERS.find((name) => name === event.currentTarget.value);
    if (chosen) editor.button = chosen;
  }
</script>

{#snippet words(button: Button)}
  <b>{term("key", button)}</b>
  <span class={{ "unsaved-text": editor.isChanged(button) }}>{t("drawing.call", { key: sends(button) })}</span>
{/snippet}

<div class="which" role="group" aria-label={t("profiles.which")}>
  {#each PADDLES as button (button)}
    <button class="chip press" aria-pressed={editor.button === button} onclick={() => (editor.button = button)}>
      {@render words(button)}
    </button>
  {/each}
  <!-- the list of the phone itself opens, it is the easiest one to use there -->
  <label class={["chip", other && "chosen"]}>
    {#if other}{@render words(other)}{:else}<span>{t("profiles.others")}</span>{/if}
    <select aria-label={t("profiles.choose_other")} value={other ?? ""} onchange={choose}>
      <option value="" disabled>{t("profiles.others")}</option>
      {#each OTHERS as button (button)}
        <option value={button}>{t("drawing.sends", { button: term("key", button), key: sends(button) })}</option>
      {/each}
    </select>
  </label>
</div>

<style>
  .which { display: flex; gap: 8px; padding: 0 16px 8px; }
  .chip {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 48px;
    display: flex;
    flex-wrap: wrap;
    align-content: center;
    align-items: center;
    column-gap: 8px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--round);
    box-shadow: inset 0 0 0 1px var(--control);
    background: none;
    line-height: 20px;
    text-align: left;
    position: relative;
  }
  label.chip { flex-grow: 0; cursor: pointer; }
  .chip[aria-pressed="true"], .chip.chosen { background: var(--shell); box-shadow: inset 0 0 0 2px var(--select); }
  /* all three say what they send, so they share the room */
  .which:has(.chosen) .chip { flex: 1 1 0; padding: 0 7px; }
  .chip:focus-within:has(:focus-visible) { outline: 3px solid var(--select); outline-offset: 2px; }
  select { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; appearance: none; }
</style>
