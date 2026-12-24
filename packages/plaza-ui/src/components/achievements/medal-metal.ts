import type { MedalMetal } from "@plaza/contracts";

const METAL_OF: Record<string, MedalMetal> = {
  "40": "bronze",
  "80": "silver",
  "160": "gold",
  bronze: "bronze",
  silver: "silver",
  gold: "gold",
};
/** The metal of a badge tier (40, 80, 160) or a tone word; bronze for anything else. */
export const metalOf = (tier: number | string | null | undefined): MedalMetal => METAL_OF[String(tier)] ?? "bronze";
