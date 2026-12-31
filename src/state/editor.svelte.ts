/** What the user changes in the profiles, and which of them they look at. Nothing here is saved yet. */
import type { Changes } from "../core/changes";
import { differentButtons, missingKeys, withChanges } from "../core/changes";
import type { Button, Change, Configuration } from "../core/config";
import { decode, encodeName, sentBy } from "../core/config";
import { MODEL } from "../core/format";
import { t } from "../texts/texts.svelte";

const NUMBERS: readonly number[] = Array.from({ length: MODEL.slotCount }, (_, index) => index + 1);
const FIRST_BUTTON = "P1";

export class Editor {
  readonly #record: () => Uint8Array | null;

  changes = $state.raw<Changes>({});
  /** The number of the profile that is shown. */
  shown = $state(1);
  button = $state<Button>(FIRST_BUTTON);

  /** What the controller has. */
  readonly original = $derived.by<Configuration | null>(() => {
    const record = this.#record();
    return record && decode(record);
  });
  /** What it would have if the changes were saved. */
  readonly current = $derived.by<Configuration | null>(() => {
    const record = this.#record();
    return record && decode(withChanges(record, this.changes));
  });
  readonly profile = $derived(this.current?.profiles[this.shown - 1] ?? null);
  readonly changedProfiles = $derived(NUMBERS.filter((number) => this.countChanges(number) > 0));
  readonly changeCount = $derived(NUMBERS.reduce((sum, number) => sum + this.countChanges(number), 0));
  /** The first changed profile that has no button for an important key any more. */
  readonly missing = $derived(this.#findMissing());

  /** `record` says what the controller has. */
  constructor(record: () => Uint8Array | null) {
    this.#record = record;
  }

  isChanged(button: Button, number = this.shown): boolean {
    const [now, before] = this.#both(number);
    return Boolean(now && before && sentBy(button, now) !== sentBy(button, before));
  }

  countChanges(number: number): number {
    const [now, before] = this.#both(number);
    if (!now || !before) return 0;
    return differentButtons(now, before).length + Number(now.name !== before.name);
  }

  /** Lets the chosen button of the shown profile send this key. */
  setKey(key: string): void {
    const [, before] = this.#both(this.shown);
    if (!before) return;
    const { [this.button]: _, ...others } = this.changes[this.shown]?.buttons ?? {};
    const buttons = key === sentBy(this.button, before) ? others : { ...others, [this.button]: key };
    this.#change({ ...this.changes[this.shown], buttons });
  }

  /** An empty name stands for the usual one. Throws a Problem if a profile cannot have this name. */
  setName(name: string): void {
    const [, before] = this.#both(this.shown);
    if (!before) return;
    const wanted = name.trim() || (before.name && t("profile.number", { number: this.shown }));
    encodeName(wanted);
    const buttons = this.changes[this.shown]?.buttons ?? {};
    this.#change(wanted && wanted !== before.name ? { buttons, name: wanted } : { buttons });
  }

  discard(): void {
    this.changes = {};
  }

  /** A change that the controller has already is none any more. */
  forgetSaved(): void {
    for (const number of NUMBERS) if (this.countChanges(number) === 0) this.#forget(number);
  }

  /** As if nobody had looked at a profile yet. */
  reset(): void {
    this.changes = {};
    this.shown = 1;
    this.button = FIRST_BUTTON;
  }

  #both(number: number) {
    return [this.current?.profiles[number - 1], this.original?.profiles[number - 1]] as const;
  }

  #change(change: Change): void {
    const [, before] = this.#both(this.shown);
    if (!Object.keys(change.buttons).length && !change.name) {
      this.#forget(this.shown);
      return;
    }
    const needsName = before && !before.isUsed && !change.name;
    const named = needsName ? { ...change, name: t("profile.number", { number: this.shown }) } : change;
    this.changes = { ...this.changes, [this.shown]: named };
  }

  #forget(number: number): void {
    if (!(number in this.changes)) return;
    const { [number]: _, ...others } = this.changes;
    this.changes = others;
  }

  #findMissing(): { number: number; keys: string[] } | null {
    for (const number of this.changedProfiles) {
      const [now] = this.#both(number);
      const keys = now ? missingKeys(now) : [];
      if (keys.length) return { number, keys };
    }
    return null;
  }
}
