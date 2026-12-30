import type { ProblemCode } from "../texts/texts.svelte";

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

/** Every error as a Problem, so that whoever shows it has to know only one kind. */
export function asProblem(error: unknown): Problem {
  if (error instanceof Problem) return error;
  const technical = describeError(error);
  return new Problem("unexpected", { error: technical }, technical, error);
}
