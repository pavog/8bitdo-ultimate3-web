<script lang="ts" generics="Value extends string | number">
  interface Props {
    name: string;
    options: readonly { value: Value; text: string }[];
    value: Value;
    onchoose: (value: Value) => void;
  }

  const { name, options, value, onchoose }: Props = $props();
</script>

<div class="choice" role="group" aria-label={name}>
  {#each options as option (option.value)}
    <button aria-pressed={option.value === value} onclick={() => onchoose(option.value)}>{option.text}</button>
  {/each}
</div>

<style>
  .choice { display: flex; }
  button {
    flex: 1;
    min-height: 44px;
    border: 1px solid var(--control);
    background: var(--desk);
    padding: 0 6px;
    white-space: nowrap;
  }
  /* neighbours share the line between them */
  button + button { margin-left: -1px; }
  button:first-child { border-radius: var(--round) 0 0 var(--round); }
  button:last-child { border-radius: 0 var(--round) var(--round) 0; }
  button[aria-pressed="true"] {
    position: relative;
    background: var(--select);
    border-color: var(--select);
    color: var(--on-select);
    font-weight: 700;
  }
  button:focus-visible { outline-offset: -3px; }
  button[aria-pressed="true"]:focus-visible { outline-color: var(--on-select); outline-offset: -5px; }
  @media (hover: hover) and (pointer: fine) {
    button:not([aria-pressed="true"]):hover { background: var(--sunk); }
  }
</style>
