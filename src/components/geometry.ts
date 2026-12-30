/** The measures of the drawing. Partly from https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux, see LICENSE. */

export const SIZE = { width: 440, height: 330 } as const;

export const BODY = [
  [105, 18], [132, 20], [138, 26], [171, 24], [301, 26], [305, 21], [310, 19], [340, 18], [368, 25], [395, 43],
  [396, 52], [406, 60], [417, 82], [428, 128], [439, 227], [439, 260], [435, 285], [428, 301], [418, 313], [403, 321],
  [388, 326], [367, 304], [333, 248], [320, 235], [299, 229], [131, 230], [120, 234], [111, 241], [74, 303],
  [52, 326], [49, 326], [29, 318], [15, 306], [7, 293], [2, 275], [0, 229], [10, 136], [20, 88], [30, 66], [36, 57],
  [44, 52], [44, 43], [49, 39], [75, 24],
] as const;

export const SHAPES = {
  LT: {
    kind: "smooth",
    points: [[52, 36], [62, 22], [84, 8], [116, 3], [140, 8], [146, 22], [120, 22], [80, 26]],
    label: [112, 13],
  },
  RT: {
    kind: "smooth",
    points: [[388, 36], [378, 22], [356, 8], [324, 3], [300, 8], [294, 22], [320, 22], [360, 26]],
    label: [328, 13],
  },
  LB: {
    kind: "smooth",
    points: [
      [44, 48], [44, 43], [49, 39], [75, 24], [105, 18], [132, 20], [138, 26], [114, 32], [84, 37], [62, 44],
    ],
    label: [101, 26],
  },
  RB: {
    kind: "smooth",
    points: [
      [396, 48], [396, 43], [391, 39], [365, 24], [335, 18], [308, 20], [302, 26], [326, 32], [356, 37], [378, 44],
    ],
    label: [339, 26],
  },
  L3: { kind: "circle", center: [93, 106], radius: 24 },
  R3: { kind: "circle", center: [281, 177], radius: 24 },
  Up: { kind: "polygon", points: [[159, 175], [145, 161], [145, 137], [173, 137], [173, 161]], label: null },
  Right: { kind: "polygon", points: [[159, 175], [173, 161], [197, 161], [197, 189], [173, 189]], label: null },
  Down: { kind: "polygon", points: [[159, 175], [173, 189], [173, 213], [145, 213], [145, 189]], label: null },
  Left: { kind: "polygon", points: [[159, 175], [145, 189], [121, 189], [121, 161], [145, 161]], label: null },
  Y: { kind: "circle", center: [347, 73], radius: 15 },
  A: { kind: "circle", center: [347, 136], radius: 15 },
  X: { kind: "circle", center: [316, 104], radius: 15 },
  B: { kind: "circle", center: [379, 104], radius: 15 },
  Xbox: { kind: "circle", center: [220, 67], radius: 17 },
  View: { kind: "circle", center: [186, 104], radius: 11 },
  Star: { kind: "circle", center: [220, 104], radius: 11 },
  Menu: { kind: "circle", center: [254, 104], radius: 11 },
  P2: { kind: "box", from: [174, 292], to: [212, 312] },
  P1: { kind: "box", from: [228, 292], to: [266, 312] },
} as const;

export const LABELS = ["LT", "RT", "LB", "RB", "L3", "R3", "Y", "A", "X", "B", "Xbox", "P1", "P2"] as const;

export const BEHIND_THE_BODY = ["LT", "RT"] as const;

export const STICKS = ["L3", "R3"] as const;

export const STICK_RADIUS = 32 as const;

export const SHARE_BUTTON = [209, 131, 231, 143] as const;

export const PROFILE_BUTTON = [209, 206, 231, 218] as const;

export const LIGHTS = [[220, 161], [220, 174.5], [220, 188]] as const;
