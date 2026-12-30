/** Days and times the way the user writes them. */
import { language, sentence, t } from "../texts/texts.svelte";

const DAY = 24 * 60 * 60 * 1000;

export function timeOf(date: Date): string {
  return new Intl.DateTimeFormat(language(), { hour: "2-digit", minute: "2-digit" }).format(date);
}

/** "Today", "Yesterday", "24 December", and with the year if it is another one. */
export function dayOf(date: Date, now = new Date()): string {
  const midnight = (day: Date) => new Date(day).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(date) - midnight(now)) / DAY);
  if (days === 0 || days === -1) {
    return sentence(new Intl.RelativeTimeFormat(language(), { numeric: "auto" }).format(days, "day"));
  }
  const isThisYear = date.getFullYear() === now.getFullYear();
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" };
  if (!isThisYear) options.year = "numeric";
  return new Intl.DateTimeFormat(language(), options).format(date);
}

export function whenOf(date: Date): string {
  return t("backups.time", { day: dayOf(date), time: timeOf(date) });
}
