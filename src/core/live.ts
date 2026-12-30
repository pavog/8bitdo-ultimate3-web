/** What the controller sends right now, in units that make sense to the user. */
import { GIP } from "./format";
import type { InputState } from "./gip";

export type Direction = readonly [x: number, y: number];

export function percent(trigger: number): number {
  return Math.round((trigger * 100) / GIP.triggerMaximum);
}

/** The names of all buttons that are pressed. The `buttons` of the state leave out the triggers. */
export function pressed(state: InputState): Set<string> {
  const names = new Set(state.buttons);
  if (percent(state.leftTrigger) > GIP.restingPercent) names.add("LT");
  if (percent(state.rightTrigger) > GIP.restingPercent) names.add("RT");
  return names;
}

/** From -1 to 1, with right and up as positive. */
export function fraction([x, y]: Direction): Direction {
  const limited = (value: number) => Math.max(-1, Math.min(1, value / GIP.stickMaximum));
  return [limited(x), limited(y)];
}
