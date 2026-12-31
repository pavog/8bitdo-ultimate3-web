<script lang="ts">
  import type { Button } from "../../core/config";
  import type { Session } from "../../state/session.svelte";
  import { t, term } from "../../texts/texts.svelte";

  /** The buttons that send something else than usual, for choosing one of them. */
  interface Props {
    session: Session;
    buttons: readonly Button[];
    sends: (button: Button) => string;
  }

  const { session, buttons, sends }: Props = $props();

  const editor = $derived(session.editor);
  const sorted = $derived([...buttons].sort((one, other) => term("key", one).localeCompare(term("key", other))));
</script>

<div>
  <span class="muted little">{t("profiles.different", { number: editor.shown })}</span>
  <ul>
    {#each sorted as button (button)}
      <li>
        <button onclick={() => (editor.button = button)}>
          <b>{term("key", button)}</b>
          <span>{t("drawing.call", { key: sends(button) })}</span>
          {#if editor.isChanged(button)}<span class="new">{t("profiles.new")}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
</div>

<style>
  li { border-bottom: 1px solid var(--sunk); }
  button {
    display: grid;
    grid-template-columns: 4em 1fr auto;
    gap: 12px;
    align-items: center;
    min-height: 44px;
    border: 0;
    border-radius: var(--round);
    background: none;
    text-align: left;
    padding: 0;
    width: 100%;
  }
  .new { color: var(--unsaved); font-size: 13px; font-weight: 700; }

  @media (hover: hover) and (pointer: fine) {
    /* the shadow is a margin around the words that takes no room */
    button:hover { background: var(--sunk); box-shadow: 8px 0 0 var(--sunk), -8px 0 0 var(--sunk); }
  }
</style>
