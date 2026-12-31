/** The controller, what is on it, and what the user changed. Everything that the pages show comes from here. */
import { areEqual } from "../core/bytes";
import type { Button, Change, Configuration, Profile } from "../core/config";
import {
  changeProfile, decode, decodeHeader, encodeName, isEmpty, withChecksum, withHeaderOf,
} from "../core/config";
import type { Controller, ControllerEvents } from "../core/controller";
import type { InputState } from "../core/gip";
import { note } from "../core/journal";
import type { Direction } from "../core/live";
import { fraction, pressed } from "../core/live";
import { asProblem, Problem } from "../core/problem";
import { browserStorage, PassingStorage } from "../core/storage";
import { earlierExampleRecords, ExampleController, exampleRecord } from "../example/controller";
import { BUTTONS, INPUT_BITS, MODEL, USUAL_MAPPING } from "../core/format";
import { t } from "../texts/texts.svelte";
import { chooseDevice, findKnownDevice, isController, isSupported, openController } from "../transport/usb";
import type { Backup, Reason } from "./backups.svelte";
import { Backups } from "./backups.svelte";

/** In the order of the menu, and named like there. Only `vibration` is called "Demo" in it. */
export const PAGES = ["home", "profiles", "backups", "vibration"] as const;
export type Page = (typeof PAGES)[number];
export type Link = "none" | "connecting" | "open" | "lost";
export type Work = Extract<Reason, "saving" | "restoring" | "undoing">;

/** Without these, many games cannot be used. */
const IMPORTANT_KEYS = ["A", "B", "Menu", "Xbox"];
/** What a controller reports. It keeps Xbox, Star, P1 and P2 for itself. */
export const REPORTED_BUTTONS: readonly Button[] =
  BUTTONS.filter((name) => name in INPUT_BITS || name === "LT" || name === "RT");
const HEADER_INTERVAL = 1000;        // milliseconds between two looks at which profile is active
const DAY = 24 * 60 * 60 * 1000;

export interface Finished {
  work: Work;
  /** The numbers of the profiles that are different now. */
  profiles: readonly number[];
  before: Uint8Array;
}

type Changes = Readonly<Record<number, Change>>;

/** Something that is to be written to the controller. */
interface Attempt {
  work: Work;
  before: Uint8Array;
  wanted: Uint8Array;
  changes: Changes;
}

/** What a button sends in this profile. */
export function sentBy(button: Button, profile: Profile): string {
  return profile.mapping?.[button] ?? USUAL_MAPPING[button];
}

export class Session {
  page = $state<Page>("home");
  link = $state<Link>("none");
  isExample = $state(false);
  /** Whether the user closed the list of the browser without choosing a controller. */
  wasCancelled = $state(false);
  problem = $state.raw<Problem | null>(null);
  lostAt = $state.raw<Date | null>(null);
  /** Until the user goes to another page. */
  isJustConnected = $state(false);

  /** What the controller has, or had when it was last connected. */
  record = $state.raw<Uint8Array | null>(null);
  activeProfile = $state<number | null>(null);
  changes = $state.raw<Changes>({});
  /** The number of the profile that is shown. */
  shown = $state(1);
  button = $state<Button>("P1");

  input = $state.raw<InputState | null>(null);
  /** The buttons that arrived since the user started to count. */
  tested = $state.raw<ReadonlySet<string>>(new Set());

  work = $state<Work | null>(null);
  finished = $state.raw<Finished | null>(null);

  readonly #ownBackups = new Backups(browserStorage);
  #exampleBackups = $state.raw<Backups | null>(null);
  readonly backups = $derived(this.#exampleBackups ?? this.#ownBackups);

  readonly original = $derived<Configuration | null>(this.record && decode(this.record));
  readonly #draft = $derived(this.record && withChanges(this.record, this.changes));
  readonly current = $derived<Configuration | null>(this.#draft && decode(this.#draft));
  readonly profile = $derived(this.current?.profiles[this.shown - 1] ?? null);
  readonly changedProfiles = $derived(this.#numbers().filter((number) => this.countChanges(number) > 0));
  readonly changeCount = $derived(this.#numbers().reduce((sum, number) => sum + this.countChanges(number), 0));
  /** The names of everything that arrives from the controller now. */
  readonly arriving = $derived<ReadonlySet<string>>(this.input ? pressed(this.input) : new Set());
  /** How far the sticks are moved. */
  readonly sticks = $derived<Record<"L3" | "R3", Direction>>({
    L3: fraction(this.input?.leftStick ?? [0, 0]),
    R3: fraction(this.input?.rightStick ?? [0, 0]),
  });
  /** The first changed profile that has no button for an important key any more. */
  readonly missing = $derived(this.#findMissing());

  #controller: Controller | null = null;
  #example = $state.raw<ExampleController | null>(null);
  #timer: ReturnType<typeof setInterval> | undefined;
  /** What failed in a way that only the next connection shows what the controller has kept. */
  #unclear: (Attempt & { reason: Problem }) | null = null;

  /** The example controller, for whoever plays its user. */
  get example(): ExampleController | null {
    return this.#example;
  }

  #numbers(): number[] {
    return Array.from({ length: MODEL.slotCount }, (_, index) => index + 1);
  }

  // ---------------------------------------------------------------- connecting
  /** Look for a controller that the user chose on an earlier visit, and notice when one is plugged in. */
  watch(): () => void {
    if (!isSupported()) return () => {};
    const connected = ({ device }: USBConnectionEvent) => {
      if (isController(device) && !this.isExample) void this.#openCable(device);
    };
    navigator.usb.addEventListener("connect", connected);
    void this.reconnect();
    return () => navigator.usb.removeEventListener("connect", connected);
  }

  async reconnect(): Promise<void> {
    const device = isSupported() ? await findKnownDevice() : null;
    if (device && !this.isExample) await this.#openCable(device);
  }

  /** Let the user choose a controller. Only works right after a click. */
  async connect(): Promise<void> {
    this.wasCancelled = false;
    this.problem = null;
    if (!isSupported()) {
      this.problem = new Problem("browser_unsuitable");
      return;
    }
    try {
      const device = await chooseDevice();
      if (device) await this.#openCable(device);
      else this.wasCancelled = true;
    } catch (error) {
      this.#show(error);
    }
  }

  async #openCable(device: USBDevice): Promise<void> {
    await this.#open((events) => openController(device, events));
  }

  async #open(connect: (events: ControllerEvents) => Promise<Controller>): Promise<void> {
    if (this.link === "connecting" || this.link === "open") return;
    const before = this.link;
    this.link = "connecting";
    this.problem = null;
    this.wasCancelled = false;
    let controller: Controller | null = null;
    try {
      controller = await connect({
        onInput: (state) => this.#take(state),
        onLost: (problem) => this.#lose(problem),
      });
      const record = await controller.read();
      this.#controller = controller;
      this.#showRecord(record);
      this.link = "open";
      this.lostAt = null;
      this.#timer = setInterval(() => void this.#lookAtHeader(), HEADER_INTERVAL);
      note("connected");
      this.#clearUp(record);
    } catch (error) {
      await controller?.close();
      this.link = before;
      this.#show(error);
    }
  }

  #show(error: unknown): void {
    this.problem = asProblem(error);
    note(`problem: ${this.problem.message}`);
  }

  #showRecord(record: Uint8Array): void {
    const isFirst = this.record === null;
    this.record = record;
    this.activeProfile = decodeHeader(record).activeProfile;
    if (isFirst) {
      this.shown = this.activeProfile ?? 1;
      this.isJustConnected = true;
    }
    // a change that the controller has already is none any more
    for (const number of this.#numbers()) if (this.countChanges(number) === 0) this.#forget(number);
  }

  #lose(problem: Problem): void {
    note(`connection lost: ${problem.message}`);
    this.#stop();
    if (this.link === "open") {
      this.link = "lost";
      this.lostAt = new Date();
    }
  }

  #stop(): void {
    clearInterval(this.#timer);
    this.#controller = null;
    this.input = null;
  }

  async #lookAtHeader(): Promise<void> {
    if (!this.#controller || this.work) return;
    try {
      const { activeProfile } = decodeHeader(await this.#controller.readHeader());
      if (activeProfile === this.activeProfile || this.link !== "open") return;
      this.activeProfile = activeProfile;
      if (activeProfile && !this.changeCount) this.shown = activeProfile;
    } catch (error) {
      note(`the active profile could not be read: ${asProblem(error).message}`);
    }
  }

  // ---------------------------------------------------------------- the example
  async startExample(): Promise<void> {
    const names = { shooter: t("example.shooter"), racing: t("example.racing") };
    const backups = new Backups(new PassingStorage());
    const [oldest, older, newest] = earlierExampleRecords(names);
    const evening = new Date().setHours(20, 40, 0, 0) - 2 * DAY;
    if (oldest) backups.add(oldest, "saving", { time: new Date(evening) });
    if (older) backups.add(older, "saving", { time: new Date(evening + 32 * 60 * 1000) });
    if (newest) backups.add(newest, "own", { time: new Date(evening + DAY) });
    this.#forgetEverything();
    this.isExample = true;
    this.#exampleBackups = backups;
    await this.#open(async (events) => {
      this.#example = new ExampleController(exampleRecord(names), events);
      return this.#example;
    });
  }

  async endExample(): Promise<void> {
    this.#stop();
    this.#forgetEverything();
    this.#example = null;
    this.#exampleBackups = null;
    this.isExample = false;
    await this.reconnect();
  }

  switchExampleProfile(): void {
    this.#example?.switchProfile();
    void this.#lookAtHeader();
  }

  #forgetEverything(): void {
    this.link = "none";
    this.lostAt = null;
    this.isJustConnected = false;
    this.record = null;
    this.activeProfile = null;
    this.changes = {};
    this.shown = 1;
    this.button = "P1";
    this.tested = new Set();
    this.finished = null;
    this.#unclear = null;
    this.problem = null;
    this.wasCancelled = false;
  }

  // ---------------------------------------------------------------- what is pressed
  #take(state: InputState): void {
    this.input = state;
    const news = [...pressed(state)].filter((name) => !this.tested.has(name));
    if (this.page === "home" && news.length) this.tested = new Set([...this.tested, ...news]);
  }

  /** How `BUTTONS` have to be pressed for this key, in the profile that is active. */
  sourcesOf(key: string): Button[] {
    const active = this.original?.profiles.find(({ number }) => number === this.activeProfile);
    return active ? BUTTONS.filter((name) => sentBy(name, active) === key) : [];
  }

  // ---------------------------------------------------------------- changing
  isChanged(button: Button, number = this.shown): boolean {
    const [now, before] = [this.current?.profiles[number - 1], this.original?.profiles[number - 1]];
    return Boolean(now && before && sentBy(button, now) !== sentBy(button, before));
  }

  countChanges(number: number): number {
    const [now, before] = [this.current?.profiles[number - 1], this.original?.profiles[number - 1]];
    if (!now || !before) return 0;
    return BUTTONS.filter((name) => this.isChanged(name, number)).length + Number(now.name !== before.name);
  }

  setKey(key: string): void {
    const before = this.original?.profiles[this.shown - 1];
    if (!before || this.work) return;
    const { [this.button]: _, ...others } = this.changes[this.shown]?.buttons ?? {};
    const buttons = key === sentBy(this.button, before) ? others : { ...others, [this.button]: key };
    this.#change({ ...this.changes[this.shown], buttons });
  }

  /** An empty name stands for the usual one. Shows a problem if the name is not possible. */
  setName(name: string): void {
    const before = this.original?.profiles[this.shown - 1];
    if (!before || this.work) return;
    const wanted = name.trim() || (before.name && t("profile.number", { number: this.shown }));
    try {
      encodeName(wanted);
      this.problem = null;
    } catch (error) {
      this.#show(error);
      return;
    }
    const buttons = this.changes[this.shown]?.buttons ?? {};
    this.#change(wanted && wanted !== before.name ? { buttons, name: wanted } : { buttons });
  }

  #change(change: Change): void {
    const before = this.original?.profiles[this.shown - 1];
    this.finished = null;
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

  discard(): void {
    this.changes = {};
    this.problem = null;
  }

  #findMissing(): { number: number; keys: string[] } | null {
    for (const number of this.changedProfiles) {
      const profile = this.current?.profiles[number - 1];
      const keys = IMPORTANT_KEYS.filter((key) => profile && !BUTTONS.some((name) => sentBy(name, profile) === key));
      if (keys.length) return { number, keys };
    }
    return null;
  }

  // ---------------------------------------------------------------- saving
  async save(): Promise<void> {
    await this.#replaceProfiles("saving", (now) => withChanges(now, this.changes));
  }

  async restore({ record }: Backup): Promise<void> {
    await this.#replaceProfiles("restoring", () => record);
  }

  async undo(): Promise<void> {
    const before = this.finished?.before;
    if (before) await this.#replaceProfiles("undoing", () => before);
  }

  /** Whether the controller has exactly these profiles. */
  hasProfilesOf(record: Uint8Array): boolean {
    return Boolean(this.record && areEqual(withHeaderOf(record, this.record), this.record));
  }

  /** Writes what `change` makes of the record that the controller has now. Nothing is written without a backup. */
  async #replaceProfiles(work: Work, change: (now: Uint8Array) => Uint8Array): Promise<void> {
    const controller = this.#controller;
    if (!controller || this.work) return;
    this.problem = null;
    this.finished = null;
    this.work = work;
    try {
      const before = await controller.read();
      const wanted = withHeaderOf(change(before), before);
      this.backups.add(before, work);
      await this.#write(controller, { work, before, wanted, changes: this.changes });
    } catch (error) {
      this.#show(error);
    } finally {
      this.work = null;
    }
  }

  async #write(controller: Controller, attempt: Attempt): Promise<void> {
    try {
      const record = await controller.save(attempt.wanted);
      checkSaved(attempt.wanted, record);
      this.#finish(attempt, record);
    } catch (error) {
      const reason = asProblem(error);
      const now = await controller.read().catch(() => null);           // the reason matters more than a second problem
      this.#explainFailure(attempt, reason, now);
    }
  }

  #finish({ work, before }: Attempt, record: Uint8Array): void {
    this.#unclear = null;
    this.#showRecord(record);
    this.finished = { work, before, profiles: differentProfiles(before, record) };
    note(`${work}: done`);
  }

  #explainFailure(attempt: Attempt, reason: Problem, now: Uint8Array | null): void {
    if (now) this.#showRecord(now);
    const code = codeForFailure(attempt, now);
    // this is shown after the next connection, when "is not connected any more" would be wrong
    const reasonLater = reason.code === "usb_lost" ? new Problem("saving_interrupted") : reason;
    this.#unclear = code === "not_written_unchanged" ? null : { ...attempt, reason: reasonLater };
    this.#show(new Problem(code, { reason }, reason.message));
  }

  /** After a new connection, it is certain what came of a failed attempt. */
  #clearUp(record: Uint8Array): void {
    const attempt = this.#unclear;
    if (!attempt) return;
    if (hasSameProfiles(record, attempt.wanted)) {
      this.#finish(attempt, record);
      return;
    }
    if (hasSameProfiles(record, attempt.before) && !this.changeCount) this.changes = attempt.changes;
    this.#explainFailure(attempt, attempt.reason, record);
  }

  backUp(): void {
    if (!this.record) return;
    try {
      this.backups.select(this.backups.add(this.record, "own").id);
    } catch (error) {
      this.#show(error);
    }
  }

  async openFile(file: File): Promise<void> {
    this.problem = null;
    try {
      await this.backups.addFile(file);
    } catch (error) {
      this.#show(error);
    }
  }

  // ---------------------------------------------------------------- the rest of the page
  open(page: Page): void {
    this.page = page;
    this.isJustConnected = false;
    this.finished = null;
    this.problem = this.link === "none" ? this.problem : null;
    this.backups.deleted = null;
  }

  dismissProblem(): void {
    this.problem = null;
  }

  report(problem: Problem): void {
    this.#show(problem);
  }

  /** What the test of the vibration needs. */
  get motors(): Pick<Controller, "vibrate"> | null {
    return this.#controller;
  }
}

function withChanges(record: Uint8Array, changes: Changes): Uint8Array {
  const numbers = Object.keys(changes).map(Number);
  const apply = (changed: Uint8Array, number: number) =>
    changeProfile(changed, number, changes[number] ?? { buttons: {} });
  return numbers.reduce(apply, record);
}

function differentProfiles(before: Uint8Array, after: Uint8Array): number[] {
  const [old, now] = [decode(before), decode(after)];
  return now.profiles.filter((profile, index) => JSON.stringify(profile) !== JSON.stringify(old.profiles[index]))
    .map(({ number }) => number);
}

/** Compares what the profiles mean. Some bytes in them are changed by the controller itself, some time after saving. */
function hasSameProfiles(one: Uint8Array, other: Uint8Array): boolean {
  return differentProfiles(one, other).length === 0;
}

/** Right after saving, every byte has to be as it was sent. Only the header is up to the controller. */
function checkSaved(wanted: Uint8Array, record: Uint8Array): void {
  const expected = withChecksum(withHeaderOf(wanted, record));
  const count = expected.filter((byte, index) => byte !== record[index]).length;
  if (count) throw new Problem("saved_differently", { model: MODEL.name, count });
}

function codeForFailure({ before, wanted }: Attempt, now: Uint8Array | null) {
  if (!now) return "not_written_unknown";
  if (hasSameProfiles(now, before)) return "not_written_unchanged";
  return hasSameProfiles(now, wanted) ? "not_written_arrived" : "not_written_partly";
}

/** What a profile is called. */
export function titleOf(profile: Profile): string {
  if (isEmpty(profile)) return t("profile.empty");
  if (!profile.isUsed) return t("profile.unreadable");
  return profile.name || t("profile.no_name");
}
