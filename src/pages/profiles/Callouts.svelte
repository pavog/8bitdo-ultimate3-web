<svelte:options namespace="svg" />

<script lang="ts">
  import type { Button } from "../../core/config";
  import { calloutsFor } from "../../drawing/callouts";
  import type { Session } from "../../state/session.svelte";
  import { t } from "../../texts/texts.svelte";

  /** Lines in the drawing that say what these buttons send. */
  interface Props {
    session: Session;
    buttons: readonly Button[];
    sends: (button: Button) => string;
  }

  const { session, buttons, sends }: Props = $props();
</script>

{#each calloutsFor(buttons) as { button, line, at, anchor } (button)}
  {const isNew = $derived(session.editor.isChanged(button))}
  <path class={["line", isNew && "new"]} d={line} />
  <text class={["call", anchor, isNew && "new"]} x={at[0]} y={at[1]}>{t("drawing.call", { key: sends(button) })}</text>
{/each}

<style>
  .line { fill: none; stroke: var(--ink); stroke-width: 1.1; }
  .line.new { stroke: var(--unsaved); }
  .call { font-weight: 600; font-size: 10.5px; }
  .call.start { text-anchor: start; }
  .call.end { text-anchor: end; }
  .call.new { fill: var(--unsaved); }
</style>
