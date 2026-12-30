/** The controller, what is on it, and what the user changed. Everything that the pages show comes from here. */
import { areEqual } from "../core/bytes";
import type { Changes } from "../core/changes";
import { differentProfiles, hasSameProfiles, withChanges } from "../core/changes";
import type { Button } from "../core/config";
import { decodeHeader, sourcesOf, withHeaderOf } from "../core/config";
import type { Controller, ControllerEvents } from "../core/controller";
import { note } from "../core/journal";
import { asProblem, Problem } from "../core/problem";
import { checkSaved, codeForFailure } from "../core/saving";
import { browserStorage, PassingStorage } from "../core/storage";
import { earlierExampleRecords, ExampleController, exampleRecord } from "../example/controller";
import { t } from "../texts/texts.svelte";
import { chooseDevice, findKnownDevice, isController, isSupported, openController } from "../transport/usb";
import type { Backup, Reason } from "./backups.svelte";
import { Backups } from "./backups.svelte";
import { Editor } from "./editor.svelte";
import { LiveInput } from "./live.svelte";

/** In the order of the menu, and named like there. Only `vibration` is called "Demo" in it. */
export const PAGES = ["home", "profiles", "backups", "vibration"] as const;
export type Page = (typeof PAGES)[number];
export type Link = "none" | "connecting" | "open" | "lost";
export type Work = Extract<Reason, "saving" | "restoring" | "undoing">;

const HEADER_INTERVAL = 1000;        // milliseconds between two looks at which profile is active
const DAY = 24 * 60 * 60 * 1000;

export interface Finished {
  work: Work;
  /** The numbers of the profiles that are different now. */
  profiles: readonly number[];
  before: Uint8Array;
}

/** Something that is to be written to the controller. */
interface Attempt {
  work: Work;
  before: Uint8Array;
  wanted: Uint8Array;
  changes: Changes;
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

  work = $state<Work | null>(null);
  finished = $state.raw<Finished | null>(null);

  readonly #ownBackups = new Backups(browserStorage);
  #exampleBackups = $state.raw<Backups | null>(null);
  readonly backups = $derived(this.#exampleBackups ?? this.#ownBackups);

  /** What the user changes in the profiles. */
  readonly editor = new Editor(() => this.record);
  /** What arrives from the controller. */
  readonly live = new LiveInput();
  /** The profile that the controller uses now. */
  readonly active = $derived(this.editor.original?.profiles.find(({ number }) => number === this.activeProfile));

  #controller: Controller | null = null;
  #example = $state.raw<ExampleController | null>(null);
  #timer: ReturnType<typeof setInterval> | undefined;
  /** What failed in a way that only the next connection shows what the controller has kept. */
  #unclear: (Attempt & { reason: Problem }) | null = null;

  /** The example controller, for whoever plays its user. */
  get example(): ExampleController | null {
    return this.#example;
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
        onInput: (state) => this.live.take(state, this.page === "home"),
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
      this.editor.shown = this.activeProfile ?? 1;
      this.isJustConnected = true;
    }
    this.editor.forgetSaved();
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
    this.live.clear();
  }

  async #lookAtHeader(): Promise<void> {
    if (!this.#controller || this.work) return;
    try {
      const { activeProfile } = decodeHeader(await this.#controller.readHeader());
      if (activeProfile === this.activeProfile || this.link !== "open") return;
      this.activeProfile = activeProfile;
      if (activeProfile && !this.editor.changeCount) this.editor.shown = activeProfile;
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
    this.editor.reset();
    this.live.countAgain();
    this.finished = null;
    this.#unclear = null;
    this.problem = null;
    this.wasCancelled = false;
  }

  /** The buttons that send this key in the profile that is active. */
  sourcesOf(key: string): Button[] {
    return this.active ? sourcesOf(key, this.active) : [];
  }

  // ---------------------------------------------------------------- changing
  setKey(key: string): void {
    if (this.work) return;
    this.editor.setKey(key);
    this.finished = null;
  }

  /** An empty name stands for the usual one. Shows a problem if the name is not possible. */
  setName(name: string): void {
    if (this.work) return;
    try {
      this.editor.setName(name);
      this.problem = null;
      this.finished = null;
    } catch (error) {
      this.#show(error);
    }
  }

  discard(): void {
    this.editor.discard();
    this.problem = null;
  }

  // ---------------------------------------------------------------- saving
  async save(): Promise<void> {
    await this.#replaceProfiles("saving", (now) => withChanges(now, this.editor.changes));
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
      await this.#write(controller, { work, before, wanted, changes: this.editor.changes });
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
    if (hasSameProfiles(record, attempt.before) && !this.editor.changeCount) this.editor.changes = attempt.changes;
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
