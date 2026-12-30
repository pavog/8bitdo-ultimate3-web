/** Everything that can go wrong. Every language has an explanation for each of them. */
export type ProblemCode =
  // the connection
  | "browser_unsuitable" | "usb_lost" | "usb_failed" | "usb_silent" | "usb_busy" | "usb_taken_by_system"
  // what the controller answers
  | "no_answer" | "short_answer" | "changing_answers" | "record_size"
  // changing a profile
  | "unknown_flag" | "name_character" | "name_too_long"
  // saving
  | "block_unconfirmed" | "save_unconfirmed" | "saved_differently" | "saving_interrupted" | "not_written_unchanged"
  | "not_written_arrived" | "not_written_partly" | "not_written_unknown"
  // backups
  | "backup_size" | "backup_damaged" | "backups_unusable" | "file_unreadable"
  // the page itself
  | "link_not_copied" | "log_not_copied" | "unexpected";

/** A problem can be the reason of another one. */
export type Values = Record<string, string | number | Problem>;

/** What can go wrong, in a form that can be explained to the user in their language.
 *
 * `code` names the explanation and `values` fill its gaps. `details` is for the log: technical, in English, and never
 * needed to understand the problem. */
export class Problem extends Error {
  constructor(readonly code: ProblemCode, readonly values: Values = {}, readonly details = "", cause?: unknown) {
    super(details ? `${code}: ${details}` : code, { cause });
    this.name = "Problem";
  }
}

export function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** The reason that an error names, without its full stop, so that it fits into a sentence of the page. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message.replace(/\.$/, "") : String(error);
}

/** Every error as a Problem, so that whoever shows it has to know only one kind. */
export function asProblem(error: unknown): Problem {
  if (error instanceof Problem) return error;
  const technical = describeError(error);
  return new Problem("unexpected", { error: technical }, technical, error);
}
