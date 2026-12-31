/** What the page does with a controller, without the page. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { toHex } from "../src/core/bytes";
import type { Button } from "../src/core/config";
import { changeProfile, decode } from "../src/core/config";
import { COMMANDS } from "../src/core/format";
import { fileName } from "../src/state/backups.svelte";
import { Session } from "../src/state/session.svelte";
import { VibrationTest } from "../src/state/vibration.svelte";
import cases from "./cases.json";
import type { FakeUsb, Request } from "./fake-usb";
import { installFakeUsb } from "./fake-usb";
import { fromHex } from "./hex";

const [A, B] = [0x10, 0x20];
const RECORD = cases.records.find(({ name }) => name === "paddles")!.bytes;       // profile 1 has P1 = A, P2 = B

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/150.0.0.0";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150.0.0.0";

const kept = new Map<string, string>();
let fake: FakeUsb;
let session: Session;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance", "Date"] });
  kept.clear();
  vi.stubGlobal("localStorage", {
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, text: string) => void kept.set(name, text),
  });
  useSystem(MAC);
  fake = installFakeUsb({ record: RECORD });
  session = new Session();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function useSystem(userAgent: string): void {
  Object.defineProperty(navigator, "userAgent", { value: userAgent, configurable: true });
}

async function pass<Result>(work: Promise<Result>, milliseconds = 10_000): Promise<Result> {
  const [result] = await Promise.all([work, vi.advanceTimersByTimeAsync(milliseconds)]);
  return result;
}

const connect = () => pass(session.connect());

/** The commands of everything that is not a question. */
function commandsSent(): number[] {
  const commands = fake.requests.map((request) => fromHex(request)[1]!);
  return commands.filter((command) => command !== COMMANDS.read);
}

/** What a button sends according to these bytes. */
function keyIn(record: Uint8Array, button: Button, number = 1): string | undefined {
  return decode(record).profiles[number - 1]!.mapping?.[button];
}

async function plugInAgain(): Promise<void> {
  fake.plugIn();
  await vi.advanceTimersByTimeAsync(5000);
}

test("connects and reads, and never sends anything but questions", async () => {
  await connect();
  expect(session.link).toBe("open");
  expect(toHex(session.record!)).toBe(RECORD);
  expect(session.activeProfile).toBe(1);
  expect(commandsSent()).toEqual([]);
});

test("says that nothing was chosen", async () => {
  fake.picksController = false;
  await connect();
  expect([session.link, session.wasCancelled, session.problem]).toEqual(["none", true, null]);
});

test("tries again if the controller is not ready at once", async () => {
  fake.failingOpenings = 1;
  fake.failingConfigurations = 2;
  fake.failingClaims = 2;
  fake.ignoredHandshakes = 1;
  await connect();
  expect(session.link).toBe("open");
});

test.each([
  ["usb_busy", () => (fake.failingClaims = 99)],
  ["usb_failed", () => (fake.failingConfigurations = 99)],
  ["usb_failed", () => (fake.failingOpenings = 99)],
  ["usb_silent", () => (fake.ignoredHandshakes = 99)],
  ["no_answer", () => (fake.lostAnswers = 99)],
  ["short_answer", () => (fake.shortAnswers = 1)],
])("explains %s, and works afterwards", async (code, breakIt) => {
  breakIt();
  await connect();
  expect([session.link, session.problem?.code]).toEqual(["none", code]);
  Object.assign(fake, { failingOpenings: 0, failingClaims: 0, failingConfigurations: 0, ignoredHandshakes: 0 });
  Object.assign(fake, { lostAnswers: 0, shortAnswers: 0 });
  await connect();
  expect([session.link, session.problem]).toEqual(["open", null]);
});

test.each(["failingClaims", "failingConfigurations"] as const)("blames the driver of Windows for %s", async (step) => {
  useSystem(WINDOWS);
  fake[step] = 99;
  await connect();
  expect(session.problem?.code).toBe("usb_taken_by_system");
});

test("asks again if an answer gets lost", async () => {
  fake.lostAnswers = 2;
  await connect();
  expect(session.link).toBe("open");
});

test("connects by itself to a controller from an earlier visit", async () => {
  fake = installFakeUsb({ record: RECORD, isKnown: true });
  const stop = session.watch();
  await vi.advanceTimersByTimeAsync(5000);
  expect(session.link).toBe("open");
  stop();
});

test("keeps the changes when the controller is gone, and goes on when it is back", async () => {
  const stop = session.watch();
  await connect();
  session.setKey("Y");
  fake.unplug();
  await vi.advanceTimersByTimeAsync(10);
  expect([session.link, session.editor.changeCount]).toEqual(["lost", 1]);
  expect(session.lostAt).toBeInstanceOf(Date);
  fake.plugIn();
  await vi.advanceTimersByTimeAsync(5000);
  expect([session.link, session.editor.changeCount, session.lostAt]).toEqual(["open", 1, null]);
  stop();
});

test("shows what arrives and where it comes from", async () => {
  await connect();
  session.open("home");
  fake.press(A, 0, 1023);
  await vi.advanceTimersByTimeAsync(10);
  expect([...session.live.arriving].sort()).toEqual(["A", "RT"]);
  expect(session.sourcesOf("A")).toEqual(["A", "P1"]);
  fake.press(B);
  await vi.advanceTimersByTimeAsync(10);
  expect([...session.live.arriving]).toEqual(["B"]);
  expect([...session.live.tested].sort()).toEqual(["A", "B", "RT"]);
});

test("notices when another profile gets active, but stays where changes are", async () => {
  await connect();
  fake.record[2] = 1;
  await vi.advanceTimersByTimeAsync(1500);
  expect([session.activeProfile, session.editor.shown]).toEqual([2, 2]);
  session.setKey("X");
  fake.record[2] = 2;
  await vi.advanceTimersByTimeAsync(1500);
  expect([session.activeProfile, session.editor.shown]).toEqual([3, 2]);
});

test("counts changes, and forgets one that is taken back", async () => {
  await connect();
  session.setKey("Y");
  session.setName("Rallye");
  expect([session.editor.changeCount, session.editor.changedProfiles]).toEqual([2, [1]]);
  session.setKey("A");
  session.setName("P1 = A");
  expect([session.editor.changeCount, session.editor.changes]).toEqual([0, {}]);
});

test("creates an empty profile with the first change, and empties it again without one", async () => {
  await connect();
  session.editor.shown = 3;
  session.setKey("A");
  expect(session.editor.profile).toMatchObject({ isUsed: true, name: "Profile 3" });
  session.setKey("nothing");
  session.discard();
  expect(session.editor.profile?.isUsed).toBe(false);
});

test("warns if an important key is nowhere any more", async () => {
  await connect();
  session.editor.button = "Menu";
  session.setKey("X");
  expect(session.editor.missing).toEqual({ number: 1, keys: ["Menu"] });
});

test("refuses a name that cannot be saved", async () => {
  await connect();
  session.setName("a\u202eb");
  expect([session.problem?.code, session.editor.changeCount]).toEqual(["name_character", 0]);
});

test("saves with the messages that the controller expects, after a backup", async () => {
  await connect();
  session.setKey("Y");
  await pass(session.save());
  expect(fake.requests.filter((request) => fromHex(request)[1] !== COMMANDS.read)).toEqual(cases.writing);
  expect(session.problem).toBeNull();
  expect(session.finished).toMatchObject({ work: "saving", profiles: [1] });
  expect([keyIn(fake.saved, "P1"), keyIn(fake.saved, "P2"), session.editor.changeCount]).toEqual(["Y", "B", 0]);
  expect(toHex(session.record!)).toBe(toHex(fake.saved));
  expect(new Session().backups.all.map(({ reason, record }) => [reason, toHex(record)])).toEqual([["saving", RECORD]]);
});

test("undoes and restores on a real controller", async () => {
  await connect();
  session.setKey("Y");
  await pass(session.save());
  await pass(session.undo());
  expect([session.finished?.work, toHex(fake.saved)]).toEqual(["undoing", RECORD]);
  const [, first] = [...session.backups.all].reverse();
  await pass(session.restore(first!));
  expect([session.finished?.work, keyIn(fake.saved, "P1")]).toEqual(["restoring", "Y"]);
  expect(session.backups.all.map(({ reason }) => reason)).toEqual(["restoring", "undoing", "saving"]);
});

test("does not write without a backup", async () => {
  await connect();
  session.setKey("Y");
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("The quota is full."); } });
  await pass(session.save());
  expect([session.problem?.code, session.editor.changeCount, session.work]).toEqual(["backups_unusable", 1, null]);
  expect(commandsSent()).toEqual([]);
});

test("changes what the controller has now, not what it had when it was connected", async () => {
  await connect();
  session.setKey("Y");
  fake.record = changeProfile(fake.record, 2, { name: "Neu", buttons: { P2: "X" } });     // by something else
  await pass(session.save());
  expect([keyIn(fake.saved, "P1"), keyIn(fake.saved, "P2", 2)]).toEqual(["Y", "X"]);
  expect(keyIn(session.backups.all[0]!.record, "P2", 2)).toBe("X");
});

const LAST_BLOCK = 512;

test.each<[string, string, string, () => void]>([
  ["not_written_unchanged", "block_unconfirmed", "A", () => (fake.unanswered = { command: COMMANDS.write, offset: 0 })],
  ["not_written_unchanged", "saved_differently", "A", () => (fake.ignoresWrites = true)],
  ["not_written_arrived", "save_unconfirmed", "Y", () => (fake.unanswered = { command: COMMANDS.save, offset: 0 })],
])("says %s after %s", async (code, reason, key, breakIt) => {
  await connect();
  session.setKey("Y");
  breakIt();
  await pass(session.save(), 20_000);
  expect(session.problem).toMatchObject({ code, values: { reason: { code: reason } } });
  expect([session.finished, session.work, session.link]).toEqual([null, null, "open"]);
  expect(keyIn(session.record!, "P1")).toBe(key);
  fake.press(A);                                             // it reports its buttons again
  await vi.advanceTimersByTimeAsync(10);
  expect([...session.live.arriving]).toEqual(["A"]);
});

test("never sends a block twice, and does not save if one is not confirmed", async () => {
  await connect();
  session.setKey("Y");
  fake.unanswered = { command: COMMANDS.write, offset: 64 };
  await pass(session.save(), 20_000);
  const { reports, write } = COMMANDS;
  expect(commandsSent()).toEqual([reports, write, write, write, reports]);
  expect(toHex(fake.saved)).toBe(RECORD);
});

test("says so if only a part of the profiles arrived", async () => {
  await connect();
  session.setKey("Y");
  session.editor.shown = 3;
  session.setKey("X");
  fake.unanswered = { command: COMMANDS.write, offset: 256 };
  await pass(session.save(), 20_000);
  expect(session.problem?.code).toBe("not_written_partly");
});

const interruptions: [string, Request][] = [
  ["the first block", { command: COMMANDS.write, offset: 0 }],
  ["the last block", { command: COMMANDS.write, offset: LAST_BLOCK }],
  ["saving", { command: COMMANDS.save, offset: 0 }],
];

test.each(interruptions)("looks what the controller has if it was unplugged before %s", async (_, request) => {
  const stop = session.watch();
  await connect();
  session.setKey("Y");
  fake.unplugsAt = request;
  await pass(session.save());
  expect([session.link, session.problem?.code, session.work]).toEqual(["lost", "not_written_unknown", null]);
  fake.unplugsAt = null;
  await plugInAgain();
  expect([session.link, session.problem?.code, session.editor.changeCount]).toEqual(["open", "not_written_unchanged", 1]);
  await pass(session.save());
  expect([session.problem, keyIn(fake.saved, "P1")]).toEqual([null, "Y"]);
  stop();
});

test("confirms afterwards that everything was saved, if that was not certain", async () => {
  const stop = session.watch();
  await connect();
  session.setKey("Y");
  fake.unanswered = { command: COMMANDS.save, offset: 0 };
  await pass(session.save(), 20_000);
  expect(session.problem?.code).toBe("not_written_arrived");
  fake.unplug();
  await vi.advanceTimersByTimeAsync(10);
  await plugInAgain();
  expect([session.problem, session.editor.changeCount]).toEqual([null, 0]);
  expect(session.finished).toMatchObject({ work: "saving", profiles: [1] });
  stop();
});

test("brings the changes back if the controller lost them after all", async () => {
  const stop = session.watch();
  await connect();
  session.setKey("Y");
  fake.unanswered = { command: COMMANDS.write, offset: LAST_BLOCK };       // it has every block, but no order to save
  await pass(session.save(), 20_000);
  expect([session.problem?.code, session.editor.changeCount]).toEqual(["not_written_arrived", 0]);
  fake.unplug();
  await vi.advanceTimersByTimeAsync(10);
  await plugInAgain();
  expect([session.problem?.code, session.editor.changeCount]).toEqual(["not_written_unchanged", 1]);
  stop();
});

test("saves in the example, makes a backup before, and undoes it", async () => {
  await pass(session.startExample());
  expect([session.link, session.isExample, session.backups.all.length]).toEqual(["open", true, 3]);
  const before = session.record!;
  session.setKey("Y");
  await pass(session.save());
  expect(session.finished).toMatchObject({ work: "saving", profiles: [1] });
  expect([session.editor.changeCount, session.backups.all.length]).toEqual([0, 4]);
  expect(decode(session.record!).profiles[0]!.mapping!.P1).toBe("Y");
  await pass(session.undo());
  expect(toHex(session.record!)).toBe(toHex(before));
  expect(kept.has("ultimate3.backups")).toBe(false);         // the example does not touch the real backups
  await pass(session.endExample());
  expect([session.link, session.record, session.backups.all.length]).toEqual(["none", null, 0]);
});

test("restores a backup in the example", async () => {
  await pass(session.startExample());
  const oldest = session.backups.all.at(-1)!;
  await pass(session.restore(oldest));
  expect(session.finished?.profiles).toEqual([1, 2]);
  expect(session.hasProfilesOf(oldest.record)).toBe(true);
});

test("keeps backups until the next visit, and brings back a deleted one", async () => {
  await connect();
  session.backUp();
  expect(new Session().backups.all.map(({ record }) => toHex(record))).toEqual([RECORD]);
  session.backups.delete(session.backups.all[0]!);
  expect(new Session().backups.all).toEqual([]);
  session.backups.undelete();
  expect(new Session().backups.all).toHaveLength(1);
});

test("says so if the browser does not keep a backup", async () => {
  await connect();
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("The quota is full."); } });
  session.backUp();
  expect(session.problem).toMatchObject({ code: "backups_unusable", values: { reason: "The quota is full" } });
});

test("does not lose backups that it cannot read", () => {
  kept.set("ultimate3.backups", "[{}]");
  expect(new Session().backups.all).toEqual([]);
  expect(kept.get("ultimate3.backups-unreadable")).toBe("[{}]");
});

test("takes files that are backups, and only those", async () => {
  const bytes = fromHex(RECORD);
  const time = new Date(2026, 11, 24, 21, 12, 5);
  const file = (content: Uint8Array<ArrayBuffer>) => new File([content], "a.bin", { lastModified: time.getTime() });
  await session.openFile(file(Uint8Array.from(bytes)));
  expect(session.backups.selected).toMatchObject({ reason: "file", file: "a.bin", time });
  expect(fileName(session.backups.selected!)).toBe("2026-12-24-211205.bin");
  await session.openFile(file(Uint8Array.from(bytes)));
  expect(session.backups.all).toHaveLength(1);
  await session.openFile(file(Uint8Array.from(bytes.subarray(1))));
  expect(session.problem?.code).toBe("backup_size");
  bytes[100]! ^= 1;
  await session.openFile(file(Uint8Array.from(bytes)));
  expect(session.problem?.code).toBe("backup_damaged");
});

test("vibrates until it is stopped, and is silent afterwards", async () => {
  await connect();
  const vibration = new VibrationTest(session);
  vibration.strength = 40;
  vibration.toggle("left trigger");
  await vi.advanceTimersByTimeAsync(100);
  expect(fake.vibrations.at(-1)).toEqual([0, 15, 40, 0, 0, 0, 255, 0, 0]);
  vibration.toggle("right grip");                            // ends the one before
  await vi.advanceTimersByTimeAsync(100);
  expect([vibration.playing, vibration.strengths.rightGrip]).toEqual(["right grip", 40]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(vibration.playing).toBeNull();
  expect(fake.vibrations.at(-1)).toEqual([0, 15, 0, 0, 0, 0, 255, 0, 0]);
});

test("follows the triggers", async () => {
  await connect();
  const vibration = new VibrationTest(session);
  vibration.toggle("follow");
  fake.press(0, 0, 1023);
  await vi.advanceTimersByTimeAsync(200);
  expect(fake.vibrations.at(-1)?.slice(2, 4)).toEqual([0, 100]);
  fake.unplug();
  await vi.advanceTimersByTimeAsync(200);
  expect([vibration.playing, session.link]).toEqual([null, "lost"]);
});
