/** The test of the motors. Only the user starts it, and it ends as soon as they look at something else. */
import type { Strengths } from "../core/gip";
import { note } from "../core/journal";
import { percent } from "../core/live";
import { asProblem } from "../core/problem";
import type { Vibration } from "../core/vibration";
import { play, SILENCE } from "../core/vibration";
import type { Session } from "./session.svelte";

export const STRENGTHS = [40, 70, 100] as const;

export class VibrationTest {
  readonly #session: Session;
  playing = $state<Vibration | null>(null);
  strengths = $state.raw<Strengths>(SILENCE);
  /** Percent of what a pattern usually has. */
  strength = $state<number>(100);
  /** Counts the starts, so that an older pattern notices that it is over. */
  #run = 0;
  #last: Promise<void> = Promise.resolve();

  constructor(session: Session) {
    this.#session = session;
  }

  /** What runs already gets the new strength, too. */
  setStrength(strength: number): void {
    this.strength = strength;
    if (this.playing) this.#start(this.playing);
  }

  /** Starts a pattern, or ends it if it is the one that runs. */
  toggle(name: Vibration): void {
    if (this.playing === name) this.stop();
    else this.#start(name);
  }

  stop(): void {
    this.#run++;
    this.playing = null;
  }

  #start(name: Vibration): void {
    const motors = this.#session.motors;
    if (!motors) return;
    const run = ++this.#run;
    this.playing = name;
    note(`vibration: ${name}, ${this.strength} %`);
    // the one before has to switch the motors off first
    this.#last = this.#last.then(() => this.#play(name, run, motors));
  }

  async #play(name: Vibration, run: number, motors: NonNullable<Session["motors"]>): Promise<void> {
    const triggers = (): [number, number] => {
      const input = this.#session.input;
      return input ? [percent(input.leftTrigger), percent(input.rightTrigger)] : [0, 0];
    };
    const isOver = () => this.#run !== run || this.#session.motors !== motors;
    try {
      await play(motors, name, this.strength, triggers, isOver, (strengths) => (this.strengths = strengths));
    } catch (error) {
      note(`vibration failed: ${asProblem(error).message}`);         // the lost connection is shown by the session
    }
    if (this.#run === run) this.playing = null;
  }
}
