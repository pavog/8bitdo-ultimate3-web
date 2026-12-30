/** The numbers of the Ultimate 3-mode Controller for Xbox: its messages and its record, see `docs/PROTOCOL.md`. */

export const MODEL = {
  name: "Ultimate 3-mode Controller for Xbox",
  vendorId: 11720,
  productId: 8219,
  configSize: 532,
  headerSize: 4,
  slotCount: 3,
  slotSize: 176,
} as const;

export const PROTOCOL = { channel: 4, chunk: 32, replyHeaderSize: 16, saveParameter: 0 } as const;

// The website cannot send any other one. "reports" switches the input reports off (0) and on (1).
export const COMMANDS = { write: 1, read: 2, save: 6, reports: 7 } as const;

export const GIP = {
  acknowledge: 1,
  announce: 2,
  identify: 4,
  power: 5,
  led: 10,
  authenticate: 6,
  vendorReply: 18,
  vendorRequest: 19,
  input: 32,
  fragment: 128,
  firstFragment: 64,
  system: 32,
  wantsAcknowledge: 16,
  clientMask: 15,
  powerOn: [0],
  ledOn: [0, 1, 20],
  authenticated: [1, 0],
  packetSize: 64,
  requestSize: 60,
  inputSize: 14,
  vibrate: 9,
  allMotors: 15,
  longestVibration: 255,
  triggerMaximum: 1023,
  stickMaximum: 32768,
  restingPercent: 5,
} as const;

export const INPUT_BITS = {
  Menu: 4,
  View: 8,
  A: 16,
  B: 32,
  X: 64,
  Y: 128,
  Up: 256,
  Down: 512,
  Left: 1024,
  Right: 2048,
  LB: 4096,
  RB: 8192,
  L3: 16384,
  R3: 32768,
} as const;

export const RECORD = {
  enabled: 538970385,
  unusedFlags: [0, 4294967295],
  checksumSize: 2,
  noChecksum: [255, 255],
  activeProfile: 2,
  mode: 3,
} as const;

// Offsets from the start of a profile.
export const PROFILE = {
  flag: 0,
  name: 8,
  nameSize: 32,
  mapping: 40,
  vibration: 124,
  sticks: 144,
  triggers: 152,
  options: 160,
} as const;

export const MODES = { "2": "cable", "3": "Bluetooth" } as const;

export const BUTTONS = [
  "A", "B", "X", "Y", "LB", "RB", "LT", "RT", "L3", "R3", "View", "Menu", "Star", "Xbox", "Up", "Down", "Left",
  "Right", "P1", "P2",
] as const;

// Only these can be set to "Swap".
export const SWAPPING_BUTTONS = ["Star", "P1", "P2"] as const;

export const KEY_CODES = {
  "0": "nothing",
  "1": "Menu",
  "2": "L3",
  "4": "R3",
  "8": "View",
  "16": "X",
  "32": "Y",
  "64": "Right",
  "128": "Left",
  "256": "Down",
  "512": "Up",
  "1024": "LB",
  "2048": "RB",
  "4096": "B",
  "8192": "A",
  "16384": "LT",
  "32768": "RT",
  "65536": "Turbo",
  "131072": "Xbox",
  "4194304": "Screenshot",
  "8388608": "Turbo 3",
  "16777216": "Auto turbo",
  "134217728": "Swap",
} as const;

export const USUAL_MAPPING = {
  A: "A",
  B: "B",
  X: "X",
  Y: "Y",
  LB: "LB",
  RB: "RB",
  LT: "LT",
  RT: "RT",
  L3: "L3",
  R3: "R3",
  View: "View",
  Menu: "Menu",
  Star: "Swap",
  Xbox: "Xbox",
  Up: "Up",
  Down: "Down",
  Left: "Left",
  Right: "Right",
  P1: "nothing",
  P2: "nothing",
} as const;

// Characters; the few that UTF-16 stores in two parts count twice.
export const NAME_LENGTH = 16 as const;

export const OPTION_BITS = {
  "invert left stick X": 1,
  "invert left stick Y": 2,
  "invert right stick X": 4,
  "invert right stick Y": 8,
  "swap sticks": 16,
  "swap triggers": 128,
  "swap D-pad and left stick": 256,
  "swap right stick and triggers": 1024,
  "motion sensitivity": 2048,
  "disable dead zone": 4096,
  "four-way D-pad": 8192,
  "disable trigger vibration": 16384,
  "disable grip vibration": 32768,
} as const;

export const MOTORS = ["left grip", "right grip", "left trigger", "right trigger"] as const;

export const MAXIMUM = { sticks: 128, triggers: 255, vibration: 100 } as const;
