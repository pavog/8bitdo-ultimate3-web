/** What arrives from the controller at the moment, and which of its buttons were tested. */
import type { InputState } from "../core/gip";
import type { Sticks } from "../core/live";
import { fraction, percent, pressed } from "../core/live";
import type { Triggers } from "../core/vibration";

export class LiveInput {
  #input = $state.raw<InputState | null>(null);
  /** The buttons that arrived since the user started to count. */
  tested = $state.raw<ReadonlySet<string>>(new Set());

  /** The names of everything that is pressed now. */
  readonly arriving = $derived<ReadonlySet<string>>(this.#input ? pressed(this.#input) : new Set());
  readonly sticks = $derived<Sticks>({
    L3: fraction(this.#input?.leftStick ?? [0, 0]),
    R3: fraction(this.#input?.rightStick ?? [0, 0]),
  });
  /** How deep LT and RT are pressed, in percent. */
  readonly triggers = $derived<Triggers>([
    percent(this.#input?.leftTrigger ?? 0), percent(this.#input?.rightTrigger ?? 0),
  ]);

  /** `isTesting` says whether what is new counts as tested. */
  take(input: InputState, isTesting: boolean): void {
    this.#input = input;
    const news = [...this.arriving].filter((name) => !this.tested.has(name));
    if (isTesting && news.length) this.tested = new Set([...this.tested, ...news]);
  }

  /** Nothing arrives any more. */
  clear(): void {
    this.#input = null;
  }

  countAgain(): void {
    this.tested = new Set();
  }
}
