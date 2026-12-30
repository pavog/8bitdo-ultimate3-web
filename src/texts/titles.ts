import type { Profile } from "../core/config";
import { isEmpty } from "../core/config";
import { t } from "./texts.svelte";

/** What a profile is called. */
export function titleOf(profile: Profile): string {
  if (isEmpty(profile)) return t("profile.empty");
  if (!profile.isUsed) return t("profile.unreadable");
  return profile.name || t("profile.no_name");
}
