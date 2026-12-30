/** What the controller had before every change. */
import { areEqual } from "../core/bytes";
import { isDamaged } from "../core/config";
import { note } from "../core/journal";
import { describeError, Problem } from "../core/problem";
import type { Storage } from "../core/storage";
import { MODEL } from "../core/format";

export type Reason = "own" | "saving" | "restoring" | "undoing" | "file";

export interface Backup {
  id: string;
  time: Date;
  reason: Reason;
  /** Its name, if it was opened from a file. */
  file?: string;
  record: Uint8Array;
}

const NAME = "backups";
const UNREADABLE = "backups-unreadable";

interface Entry extends Omit<Backup, "time" | "record"> {
  time: string;
  record: string;                    // base64
}

function toEntry({ time, record, ...rest }: Backup): Entry {
  return { ...rest, time: time.toISOString(), record: btoa(String.fromCharCode(...record)) };
}

function fromEntry({ time, record, ...rest }: Entry): Backup {
  const bytes = Uint8Array.from(atob(record), (character) => character.charCodeAt(0));
  if (bytes.length !== MODEL.configSize || Number.isNaN(Date.parse(time))) throw new Error("this is no backup");
  return { ...rest, time: new Date(time), record: bytes };
}

/** Such as "2026-12-24-211205.bin", so that the files are in the right order. */
export function fileName({ time }: Backup): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const day = [time.getFullYear(), two(time.getMonth() + 1), two(time.getDate())].join("-");
  return `${day}-${two(time.getHours())}${two(time.getMinutes())}${two(time.getSeconds())}.bin`;
}

export class Backups {
  readonly #storage: Storage;
  /** The newest first. */
  all = $state.raw<readonly Backup[]>([]);
  #selectedId = $state<string | null>(null);
  /** The one that was deleted last, until something else happens. */
  deleted = $state.raw<Backup | null>(null);
  readonly selected = $derived(this.all.find(({ id }) => id === this.#selectedId) ?? this.all[0] ?? null);

  constructor(storage: Storage) {
    this.#storage = storage;
    this.load();
  }

  /** Another tab may have changed them. */
  load(): void {
    const text = this.#storage.read(NAME);
    if (text === null) {
      this.all = [];
      return;
    }
    try {
      this.all = (JSON.parse(text) as Entry[]).map(fromEntry);
    } catch (error) {
      note(`the backups cannot be read, they are kept as "${UNREADABLE}": ${describeError(error)}`);
      this.#keep(UNREADABLE, text);
      this.all = [];
    }
  }

  #keep(name: string, text: string): void {
    try {
      this.#storage.write(name, text);
    } catch (error) {
      const reason = error instanceof Error ? error.message.replace(/\.$/, "") : String(error);
      throw new Problem("backups_unusable", { reason }, describeError(error), error);
    }
  }

  #replace(all: readonly Backup[]): void {
    const sorted = [...all].sort((one, other) => other.time.getTime() - one.time.getTime());
    this.#keep(NAME, JSON.stringify(sorted.map(toEntry)));
    this.all = sorted;
  }

  select(id: string): void {
    this.#selectedId = id;
  }

  /** Throws a Problem if the browser did not keep it. */
  add(record: Uint8Array, reason: Reason, { time = new Date(), file }: { time?: Date; file?: string } = {}): Backup {
    this.load();
    const backup: Backup = { id: crypto.randomUUID(), time, reason, record: record.slice(), ...(file && { file }) };
    this.#replace([backup, ...this.all]);
    this.deleted = null;
    note(`backup made, ${reason}`);
    return backup;
  }

  /** Takes a file that was saved earlier. */
  async addFile(file: File): Promise<Backup> {
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch (error) {
      const reason = error instanceof Error ? error.message.replace(/\.$/, "") : String(error);
      throw new Problem("file_unreadable", { file: file.name, reason }, describeError(error), error);
    }
    if (bytes.length !== MODEL.configSize) {
      throw new Problem("backup_size", { file: file.name, size: bytes.length, expected: MODEL.configSize });
    }
    if (isDamaged(bytes)) throw new Problem("backup_damaged", { file: file.name });
    const known = this.all.find(({ record, file: name }) => name === file.name && areEqual(record, bytes));
    const backup = known ?? this.add(bytes, "file", { time: new Date(file.lastModified), file: file.name });
    this.select(backup.id);
    return backup;
  }

  delete(backup: Backup): void {
    this.load();
    this.#replace(this.all.filter(({ id }) => id !== backup.id));
    this.deleted = backup;
  }

  undelete(): void {
    if (!this.deleted) return;
    this.load();
    this.#replace([this.deleted, ...this.all]);
    this.select(this.deleted.id);
    this.deleted = null;
  }
}
