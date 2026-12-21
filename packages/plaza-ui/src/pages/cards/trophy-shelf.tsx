import type { SeasonTrophy } from "@plaza/contracts";
import { TrophyCup, type CupTone } from "../../components/cards/trophy-cup";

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

/** The shelf under the book: one cup per season trophy, gold, silver or bronze, oldest season first (as on a real shelf). */
export function TrophyShelf({ trophies }: { trophies: readonly SeasonTrophy[] | undefined }) {
  const views = [...(trophies ?? [])]
    .sort((a, b) => a.season.localeCompare(b.season) || Number(a.kind === "division") - Number(b.kind === "division"))
    .map(trophyView);
  return (
    <div className="tcg-shelf" data-testid="trophy-shelf">
      <div className="tcg-shelf-t">TROPHY SHELF · SEASON WINNERS</div>
      {views.length === 0 ? (
        <p className="tcg-shelf-empty">
          {trophies ? "No trophies yet. The top three of each quarter get a cup, gold, silver or bronze." : "Loading…"}
        </p>
      ) : (
        <div className="tcg-trophies">
          {views.map((view) => (
            <div className="tcg-trophy" key={view.key} style={{ ["--tg" as string]: view.glow }}>
              <TrophyCup tone={view.tone} className="tcg-cup" />
              <b>{view.title}</b>
              <small>{view.detail}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
