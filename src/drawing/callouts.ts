/** Lines from the buttons to what they send, outside of the controller. */
import type { Button } from "../core/config";
import type { Point } from "./shapes";
import { middleOf } from "./shapes";

export interface Callout {
  button: Button;
  line: string;
  at: Point;
  anchor: "start" | "middle" | "end";
}

const LEFT: readonly Button[] = ["LT", "LB", "L3", "View", "Left", "Up", "Down"];
const RIGHT: readonly Button[] = ["RT", "RB", "Menu", "Y", "B", "X", "A", "R3", "Right"];
/** A line that would cross another button takes this way. */
const DETOURS: Partial<Record<Button, Point>> = { X: [366, 124], Menu: [290, 51], View: [142, 142], Right: [198, 222] };
const LEFT_EDGE = -14, RIGHT_EDGE = 454, TEXT_GAP = 6;
const LINE_HEIGHT = 19;

/** Whether the line goes to the left or to the right, where only a wide window has room for a text. */
export function needsRoomBeside(button: Button): boolean {
  return LEFT.includes(button) || RIGHT.includes(button);
}

function lineThrough(points: readonly Point[]): string {
  return `M${points.map((point) => point.join(" ")).join("L")}`;
}

function beside(buttons: readonly Button[], edge: number, textAt: number, anchor: "start" | "end"): Callout[] {
  const heightOf = (button: Button) => (DETOURS[button] ?? middleOf(button))[1];
  let last = -Infinity;
  return [...buttons].sort((one, other) => heightOf(one) - heightOf(other)).map((button) => {
    last = Math.max(heightOf(button), last + LINE_HEIGHT);
    const detour = DETOURS[button];
    const line = lineThrough([middleOf(button), ...(detour ? [detour] : []), [edge, last]]);
    return { button, line, at: [textAt, last], anchor };
  });
}

export function calloutsFor(buttons: readonly Button[]): Callout[] {
  const chosen = (group: readonly Button[]) => group.filter((button) => buttons.includes(button));
  const single = (button: Button, way: readonly Point[], at: Point): Callout[] =>
    buttons.includes(button) ? [{ button, line: lineThrough([middleOf(button), ...way]), at, anchor: "middle" }] : [];
  const paddle = (button: "P1" | "P2", shift: number) => {
    const x = middleOf(button)[0] + shift;
    return single(button, [[x, 328]], [x, 338]);
  };
  return [
    ...beside(chosen(LEFT), LEFT_EDGE, LEFT_EDGE - TEXT_GAP, "end"),
    ...beside(chosen(RIGHT), RIGHT_EDGE, RIGHT_EDGE + TEXT_GAP, "start"),
    ...single("Xbox", [[190, -4]], [186, -13]),
    ...single("Star", [[243, 86], [256, -4]], [262, -13]),
    ...paddle("P2", -26),
    ...paddle("P1", 26),
  ];
}
