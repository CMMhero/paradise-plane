import type { SeasonTrophy } from "@plaza/contracts";
import type { CupTone } from "../../components/cards/trophy-cup";

/** `2026-Q4` → `Q4 2026`. */
export const quarterLabel = (season: string) => {
  const match = /^(\d{4})-Q([1-4])$/.exec(season);
  return match ? `Q${match[2]} ${match[1]}` : season;
};

const PLACE_NAME = { 1: "Season champion", 2: "Runner-up", 3: "Third place" } as const;
const TONE: Record<1 | 2 | 3, CupTone> = { 1: "gold", 2: "silver", 3: "bronze" };
const GLOW: Record<CupTone, string> = { gold: "#f0b94a", silver: "#cfd6df", bronze: "#c0763a", division: "#ff9ad5" };

/** What one trophy shows: the cup, its title and where it was won. */
export function trophyView(trophy: SeasonTrophy) {
  const division = trophy.kind === "division";
  const tone: CupTone = division ? "division" : TONE[trophy.place];
  return {
    key: `${trophy.season}:${trophy.kind}`,
    tone,
    title: division ? "Top division" : PLACE_NAME[trophy.place],
    detail: `${quarterLabel(trophy.season)} · ${Math.round(trophy.score).toLocaleString("en-US")} XP`,
    glow: GLOW[tone],
  };
}
