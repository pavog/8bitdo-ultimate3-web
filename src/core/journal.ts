/** What happened on this page, for finding out why something did not work. It holds no serial numbers and no profiles. */
const LONGEST = 500;

const entries: string[] = [];

export function note(entry: string): void {
  entries.push(`${new Date().toISOString()}  ${entry}`);
  if (entries.length > LONGEST) entries.shift();
}

export function journal(): string {
  return [`Browser: ${navigator.userAgent}`, ...entries].join("\n");
}
