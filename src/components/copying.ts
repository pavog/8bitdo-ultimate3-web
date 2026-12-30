import { describeError, Problem } from "../core/problem";
import type { Session } from "../state/session.svelte";

/** Puts a text on the clipboard. If the browser does not allow that, the page says so with the given problem. */
export async function copyText(
  text: string, code: "log_not_copied" | "link_not_copied", session: Session,
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    const reason = error instanceof Error ? error.message.replace(/\.$/, "") : String(error);
    session.report(new Problem(code, { reason }, describeError(error), error));
    return false;
  }
}
