<script lang="ts" module>
  /** Where a key is in the grid: row, column, and how many columns it is wide. Arranged like the controller itself. */
  const PLACES: Readonly<Record<string, readonly [row: number, column: number, width?: number]>> = {
    LT: [1, 1, 2], RT: [1, 6, 2],
    LB: [2, 1, 2], View: [2, 3], Xbox: [2, 4], Menu: [2, 5], RB: [2, 6, 2],
    Up: [3, 2], Swap: [3, 4], Y: [3, 6],
    Left: [4, 1], Right: [4, 3], X: [4, 5], B: [4, 7],
    Down: [5, 2], A: [5, 6],
    L3: [6, 2], nothing: [6, 3, 3], R3: [6, 6],
  };
  const ROUND = ["A", "B", "X", "Y", "L3", "R3", "Xbox"];
</script>

<script lang="ts">
  import KeySign from "../../components/KeySign.svelte";
  import { t, term } from "../../texts/texts.svelte";

  interface Props {
    name: string;
    value: string;
    /** Only some buttons can be set to "Swap". */
    canSwap: boolean;
    disabled: boolean;
    onchoose: (key: string) => void;
  }

  const { name, value, canSwap, disabled, onchoose }: Props = $props();

  const keys = $derived(Object.entries(PLACES).filter(([key]) => key !== "Swap" || canSwap));
</script>

<div class="keys" role="group" aria-label={t("profiles.choose", { button: name })}>
  {#each keys as [key, [row, column, width = 1]] (key)}
    <button
      class={["key", "press", ROUND.includes(key) && "round", key.length > 3 && "small"]} style:grid-row={row}
      style:grid-column="{column} / span {width}" aria-pressed={key === value} aria-label={term("key", key)} {disabled}
      data-key={key} onclick={() => onchoose(key)}>
      <KeySign name={key} />
    </button>
  {/each}
</div>

<style>
  .keys { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .key {
    height: 44px;
    padding: 0;
    display: grid;
    place-content: center;
    border-radius: var(--round);
    border: 1px solid var(--control);
    background: var(--desk);
    font-weight: 700;
  }
  .key.small { font-size: 13px; }
  .key.round { border-radius: 22px; }
  .key[aria-pressed="true"] {
    background: var(--select);
    border-color: var(--select);
    color: var(--on-select);
  }
  .key:disabled { border-color: var(--line); color: var(--muted); }
  .key[aria-pressed="true"]:disabled { background: var(--sunk); }
  @media (hover: hover) and (pointer: fine) {
    .key:hover:enabled { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
    .key[aria-pressed="true"]:hover { border-color: var(--select); box-shadow: none; }
  }
  @media (720px <= width < 800px) {
    .keys { gap: 4px; }
  }
</style>
