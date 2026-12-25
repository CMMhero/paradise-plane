import { z } from "zod";

/**
 * The areas an admin can switch off. `home` is always on and has no key. Each key gates one nav
 * entry or one tab of a merged one:
 *
 * | key | what it gates |
 * | --- | --- |
 * | `arena` | the Arena page (XP, Leaderboard, Badges) and the XP, leaderboard and achievements APIs |
 * | `games` | the Daily games tab and the games API |
 * | `sap-lab` | the Daily SAP, its practice and their API |
 * | `focus` | the Focus timer tab and its API |
 * | `lobby` | the Lobby page, its API and its realtime channel |
 * | `radio` | the Radio page, its API, stream and realtime channel |
 * | `display` | the Display page (Standby devices) and the Standby API |
 * | `profiles` | the Profile page and the profile APIs |
 */
export const PLAZA_FEATURES = ["arena", "games", "sap-lab", "focus", "lobby", "radio", "display", "profiles"] as const;
export type PlazaFeature = (typeof PLAZA_FEATURES)[number];
export const PlazaFeatureKey = z.enum(PLAZA_FEATURES);

/**
 * The `features` claim of a Space token (Contract 4), the list of ENABLED keys. Unknown keys are
 * kept (Space may know newer features than this build) and ignored by `isFeatureOn`; so is
 * `notes`, which older Space builds still send after Notes was removed.
 */
export const PlazaFeatures = z.array(z.string());

/**
 * Whether `key` is on for a caller whose token carries `features`.
 *
 * - `null` or `undefined`: no claim, a host that predates feature flags. Everything is on.
 * - an array: exactly the listed keys are on, so `[]` turns everything off.
 * - `home` is always on.
 */
export function isFeatureOn(features: readonly string[] | null | undefined, key: string): boolean {
  if (key === "home") return true;
  return features == null || features.includes(key);
}

/** The known keys that are on for `features`, in `PLAZA_FEATURES` order. */
export function enabledFeatures(features: readonly string[] | null | undefined): PlazaFeature[] {
  return PLAZA_FEATURES.filter((key) => isFeatureOn(features, key));
}
