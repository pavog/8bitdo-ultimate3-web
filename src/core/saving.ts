/** What came of an attempt to save. */
import { hasSameProfiles } from "./changes";
import { withChecksum, withHeaderOf } from "./config";
import { MODEL } from "./format";
import type { ProblemCode } from "./problem";
import { Problem } from "./problem";

/** Right after saving, every byte has to be as it was sent. Only the header is up to the controller. */
export function checkSaved(wanted: Uint8Array, record: Uint8Array): void {
  const expected = withChecksum(withHeaderOf(wanted, record));
  const count = expected.filter((byte, index) => byte !== record[index]).length;
  if (count) throw new Problem("saved_differently", { model: MODEL.name, count });
}

/** Says what the controller has after a failed attempt. `now` is `null` if it could not be read any more. */
export function codeForFailure(
  { before, wanted }: { before: Uint8Array; wanted: Uint8Array }, now: Uint8Array | null,
): ProblemCode {
  if (!now) return "not_written_unknown";
  if (hasSameProfiles(now, before)) return "not_written_unchanged";
  return hasSameProfiles(now, wanted) ? "not_written_arrived" : "not_written_partly";
}
