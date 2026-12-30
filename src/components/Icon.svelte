<script lang="ts" module>
  const PATHS = {
    profiles: "M7 7h10c3 0 4 3 4.500 6s.5 5-1.500 5c-2.500 0-3-4-5-4H9c-2 0-2.500 4-5 4-2 0-2-2-1.500-5S4 7 7 7z"
      + "M8 9.500v3M6.500 11h3M15.500 10h.01M17.500 12h.01",
    backups: "M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4M12 8v4.500l3 2",
    home: "M4 11.500L12 5l8 6.500M6.500 10v9h11v-9M10 19v-5h4v5",
    vibration: "M9 6h6v12H9zM5.500 9v6M2.500 10.500v3M18.500 9v6M21.500 10.500v3",
    settings: "M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
    more: "M6 9.500l6 6l6-6",
  };
  export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
  const { name }: { name: IconName } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>

<style>
  svg {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
    display: block;
  }
</style>
