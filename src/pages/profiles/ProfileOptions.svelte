<script lang="ts">
  import Icon from "../../components/Icon.svelte";
  import type { Profile, Range } from "../../core/config";
  import { strengthRange } from "../../core/config";
  import { MOTORS } from "../../core/format";
  import { listing, sentence, t, term } from "../../texts/texts.svelte";

  /** What else is in a profile. It is only shown, because its meaning is not confirmed. */
  const { profile }: { profile: Profile } = $props();

  const range = ([start, end]: Range) => (start ? t("profiles.range", { start, end }) : String(end));
  const both = (ranges: readonly [Range, Range] | null) =>
    ranges ? t("profiles.left_right", { left: range(ranges[0]), right: range(ranges[1]) }) : t("profiles.default");

  function vibration(values: readonly number[] | null): string {
    if (!values) return t("profiles.default");
    const parts = values.map((value, index) => {
      const strength = strengthRange(value);
      const shown = strength ? t("percent", { percent: range(strength) }) : t("profiles.unknown_value", { value });
      return `${term("motor", MOTORS[index] ?? "")} ${shown}`;
    });
    return sentence(parts.join(", "));
  }

  function options(names: readonly string[] | null): string {
    if (!names) return t("profiles.default");
    return names.length ? sentence(listing(names.map((name) => term("option", name)))) : t("profiles.none");
  }
</script>

<details>
  <summary><span>{t("profiles.more")}</span><Icon name="more" /></summary>
  <dl>
    <dt>{t("profiles.sticks")}</dt><dd>{both(profile.sticks)}</dd>
    <dt>{t("profiles.triggers")}</dt><dd>{both(profile.triggers)}</dd>
    <dt>{t("profiles.vibration")}</dt><dd>{vibration(profile.vibration)}</dd>
    <dt>{t("profiles.options")}</dt><dd>{options(profile.options)}</dd>
  </dl>
  <p class="muted little">{t("profiles.only_shown")}</p>
</details>

<style>
  summary {
    min-height: 44px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
  summary::-webkit-details-marker { display: none; }
  details[open] summary :global(svg) { transform: rotate(180deg); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin: 4px 0 12px; }
  dd { text-align: right; }
</style>
