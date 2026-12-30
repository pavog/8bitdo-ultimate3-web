/** Tries out the motors: one after another, in patterns, or following the triggers. Saves nothing on the controller. */
import type { Strengths } from "./gip";

const TICK = 50;                 // milliseconds between two looks at whether something else is wanted

export const SILENCE: Strengths = { leftGrip: 0, rightGrip: 0, leftTrigger: 0, rightTrigger: 0 };

/** How deep LT and RT are pressed, in percent. */
export type Triggers = readonly [left: number, right: number];

export interface Step {
  strengths: Strengths;
  seconds: number;
}

type Pattern = (triggers: () => Triggers) => Generator<Step, void>;

function step(strengths: Partial<Strengths>, seconds: number): Step {
  return { strengths: { ...SILENCE, ...strengths }, seconds };
}

function only(motor: keyof Strengths): Pattern {
  return function* () {
    yield step({ [motor]: 100 }, 1);
  };
}

function* pulses(count: number, on: number, off: number, strengths: Partial<Strengths>): Generator<Step, void> {
  for (let pulse = 0; pulse < count; pulse++) {
    yield step(strengths, on);
    yield step({}, off);
  }
}

function* gears(): Generator<Step, void> {
  for (let gear = 1; gear <= 4; gear++) {
    for (let strength = 15; strength < 80; strength += 5) {
      yield step({ rightTrigger: strength, rightGrip: Math.floor(strength / 4) }, 0.03 + gear * 0.01);
    }
    yield step({ rightTrigger: 100, leftGrip: 50 }, 0.07);
    yield step({}, 0.1);
  }
}

function* heartbeat(): Generator<Step, void> {
  for (let beat = 0; beat < 4; beat++) {
    yield* pulses(1, 0.09, 0.12, { leftTrigger: 80, rightTrigger: 80 });
    yield* pulses(1, 0.07, 0.55, { leftTrigger: 45, rightTrigger: 45 });
  }
}

function* alternating(): Generator<Step, void> {
  for (let turn = 0; turn < 6; turn++) {
    yield* pulses(1, 0.15, 0.03, { leftTrigger: 80 });
    yield* pulses(1, 0.15, 0.03, { rightTrigger: 80 });
  }
}

function* swell(): Generator<Step, void> {
  for (let moment = 0; moment <= 80; moment++) {
    const strength = Math.round(50 - 50 * Math.cos((moment / 40) * 2 * Math.PI));
    yield step({ leftTrigger: strength, rightTrigger: strength }, 0.04);
  }
}

function* follow(triggers: () => Triggers): Generator<Step, void> {
  while (true) {
    const [leftTrigger, rightTrigger] = triggers();
    yield step({ leftTrigger, rightTrigger }, 0.04);
  }
}

/** RT accelerates through six gears. LT brakes, and from `absThreshold` on it rattles. */
function* drive(triggers: () => Triggers): Generator<Step, void> {
  const absThreshold = 60, tick = 0.05, secondsPerGear = 1.6;
  let speed = 0, gear = 1, isPulse = false;                // speed 1 is the moment to shift
  while (true) {
    const [brake, gas] = triggers();
    isPulse = !isPulse;
    const rattle = isPulse ? 95 : 0;
    const leftTrigger = brake >= absThreshold ? rattle : Math.floor(brake / 4);
    let rightTrigger = gas > 5 ? Math.round(10 + gas * 0.2 + speed * 40) : 0;
    let leftGrip = 0;
    if (gas > 5 && brake < absThreshold) speed += ((tick / secondsPerGear) * gas) / 100;
    else speed = Math.max(0, speed - tick);
    if (speed >= 1 && gear < 6) {
      gear += 1;
      speed = 0.35;
      rightTrigger = 100;
      leftGrip = 50;
    }
    speed = Math.min(speed, 1);
    if (gas <= 5 && speed === 0) gear = 1;
    yield step({ leftGrip, leftTrigger, rightTrigger }, tick);
  }
}

/** RT fires as long as it is pressed. LT draws a bow, which shoots when it is let go. */
function* shoot(triggers: () => Triggers): Generator<Step, void> {
  const fireThreshold = 40, drawnThreshold = 60, released = 15;
  let deepest = 0, isPulse = false;
  while (true) {
    const [draw, trigger] = triggers();
    isPulse = !isPulse;
    const fires = trigger >= fireThreshold && isPulse;
    const shoots = deepest >= drawnThreshold && draw < released;
    deepest = draw < released ? 0 : Math.max(deepest, draw);
    const tension = draw > 10 ? Math.floor(draw / 2) : 0;
    yield step({
      leftGrip: shoots ? 60 : 0,
      rightGrip: fires ? 40 : 0,
      leftTrigger: shoots ? 100 : tension,
      rightTrigger: fires ? 100 : 0,
    }, shoots ? 0.12 : 0.05);
  }
}

export const SINGLE = {
  "left trigger": only("leftTrigger"),
  "right trigger": only("rightTrigger"),
  "left grip": only("leftGrip"),
  "right grip": only("rightGrip"),
} satisfies Record<string, Pattern>;

export const PATTERNS = {
  abs: () => pulses(16, 0.05, 0.06, { leftTrigger: 90, leftGrip: 15 }),
  automatic: () => pulses(16, 0.04, 0.06, { rightTrigger: 100, rightGrip: 40 }),
  shotgun: () => pulses(2, 0.14, 0.7, { rightTrigger: 100, leftGrip: 100, rightGrip: 60 }),
  gears,
  heartbeat,
  alternating,
  swell,
} satisfies Record<string, Pattern>;

/** They need LT and RT, and never end. */
export const FOLLOWING = { follow, drive, shoot } satisfies Record<string, Pattern>;

export const ALL: Record<Vibration, Pattern> = { ...SINGLE, ...PATTERNS, ...FOLLOWING };

export type Vibration = keyof typeof SINGLE | keyof typeof PATTERNS | keyof typeof FOLLOWING;

export function isSingle(name: Vibration): name is keyof typeof SINGLE {
  return name in SINGLE;
}

/** Whether the pattern waits for LT and RT. */
export function isFollowing(name: Vibration): name is keyof typeof FOLLOWING {
  return name in FOLLOWING;
}

function scaled(strengths: Strengths, percent: number): Strengths {
  const scale = (strength: number) => Math.max(0, Math.min(100, Math.round((strength * percent) / 100)));
  return {
    leftGrip: scale(strengths.leftGrip),
    rightGrip: scale(strengths.rightGrip),
    leftTrigger: scale(strengths.leftTrigger),
    rightTrigger: scale(strengths.rightTrigger),
  };
}

export interface Motors {
  vibrate(strengths: Strengths): Promise<void>;
}

/** Plays a pattern until it ends or until `isOver()`. The motors are off afterwards, whatever happens. `report` gets
 * every change of their strengths. */
export async function play(
  motors: Motors, name: Vibration, percent: number, triggers: () => Triggers, isOver: () => boolean,
  report: (strengths: Strengths) => void = () => {},
): Promise<void> {
  try {
    for (const { strengths, seconds } of ALL[name](triggers)) {
      if (isOver()) return;
      const end = performance.now() + seconds * 1000;
      const now = scaled(strengths, percent);
      report(now);
      await motors.vibrate(now);
      for (let left = end - performance.now(); left > 0 && !isOver(); left = end - performance.now()) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(left, TICK)));
      }
    }
  } finally {
    report(SILENCE);
    await motors.vibrate(SILENCE).catch(() => {});           // without a connection, they stop on their own
  }
}
