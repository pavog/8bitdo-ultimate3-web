/** Turns the measures in geometry.ts into what SVG needs. */
import type { Button } from "../core/config";
import { SHAPES } from "./geometry";

export type Point = readonly [x: number, y: number];

export type Shape =
  | { kind: "circle"; center: Point; radius: number }
  | { kind: "box"; from: Point; to: Point }
  | { kind: "smooth" | "polygon"; points: readonly Point[]; label: Point | null };

export function shapeOf(button: Button): Shape {
  return SHAPES[button] as unknown as Shape;
}

/** Where the label belongs, and where a line to the button ends. */
export function middleOf(button: Button): Point {
  const shape = shapeOf(button);
  if (shape.kind === "circle") return shape.center;
  if (shape.kind === "box") return [(shape.from[0] + shape.to[0]) / 2, (shape.from[1] + shape.to[1]) / 2];
  if (shape.label) return shape.label;
  const outer = shape.points.slice(1);                       // the first one is the centre of the D-pad
  const mean = (axis: 0 | 1) => outer.reduce((sum, point) => sum + point[axis], 0) / outer.length;
  return [mean(0), mean(1)];
}

/** A closed curve that is pulled towards the points. */
export function curve(points: readonly Point[]): string {
  const between = (one: Point, other: Point) => `${(one[0] + other[0]) / 2} ${(one[1] + other[1]) / 2}`;
  const next = (index: number) => points[(index + 1) % points.length]!;
  const parts = points.map((point, index) => `Q${point[0]} ${point[1]} ${between(point, next(index))}`);
  return `M${between(points.at(-1)!, points[0]!)}${parts.join("")}Z`;
}

export function star([x, y]: Point): string {
  const corners = Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 ? 2.6 : 6;
    const angle = (Math.PI * index) / 5;
    return `${x + radius * Math.sin(angle)},${y - radius * Math.cos(angle)}`;
  });
  return corners.join(" ");
}

/** The signs of the buttons that have no letters on them. */
export function sign(button: "Menu" | "View", [x, y]: Point): string {
  if (button === "Menu") return [-3.6, 0, 3.6].map((height) => `M${x - 4.6} ${y + height}h9.2`).join("");
  return `M${x - 4.7} ${y - 4.1}h6v4.8h-6zM${x - 1.3} ${y - 0.7}h6v4.8h-6z`;
}
