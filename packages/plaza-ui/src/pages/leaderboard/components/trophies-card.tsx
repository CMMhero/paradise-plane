import type { SeasonPodium, SeasonTrophy } from "@plaza/contracts";
import { Trophy } from "lucide-react";
import { Section } from "../../../components/ui/card";
import { Hint } from "../../../components/ui/tooltip";
import { seasonLabel } from "../api";
import { PeopleStyles, PersonName as StyledPersonName } from "../../../components/cosmetics";
import { PersonAvatar } from "../../../components/person-avatar";

const PLACE = { 1: "1st", 2: "2nd", 3: "3rd" } as const;
const METAL = { 1: "gold", 2: "silver", 3: "bronze" } as const;

/** What the viewer holds, as one line: `2 gold, 1 bronze, 1 division`. Empty when there is none. */
export function trophySummary(trophies: readonly SeasonTrophy[]): string {
  const counts = [1, 2, 3].flatMap((place) => {
    const n = trophies.filter((t) => t.kind === "person" && t.place === place).length;
    return n > 0 ? [`${n} ${METAL[place as 1 | 2 | 3]}`] : [];
  });
  const divisions = trophies.filter((t) => t.kind === "division").length;
  return (divisions > 0 ? [...counts, `${divisions} division`] : counts).join(", ");
}

/** The last closed season's trophies: the top three people and the top division, plus the viewer's own shelf. */
export function TrophiesCard({ podium, mine }: { podium: SeasonPodium; mine: readonly SeasonTrophy[] }) {
  const empty = podium.people.length === 0 && !podium.division;
  const summary = trophySummary(mine);
  return (
    <PeopleStyles subs={podium.people.map((person) => person.sub)}>
      <Section
        title={
          <Hint label="Top three people and the top division of a closed season. Trophies are permanent; they are the only prize.">
            <span className="flex items-center gap-2">
              <Trophy className="size-4 text-accent-primary" aria-hidden /> Trophies, {seasonLabel(podium.season)}
            </span>
          </Hint>
        }
      >
        {empty ? (
          <p className="text-13 text-secondary">No trophies yet. They are awarded when a season closes.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ol className="flex flex-col gap-2" aria-label="Top three people">
              {podium.people.map((person) => (
                <li key={person.sub} className="flex items-center gap-3">
                  <span className="w-9 text-12 font-semibold text-secondary">{PLACE[person.place]}</span>
                  <PersonAvatar name={person.name} url={person.avatar_url} size="sm" sub={person.sub} />
                  <span className="min-w-0 flex-1 truncate text-13 font-medium">
                    <StyledPersonName sub={person.sub}>{person.name}</StyledPersonName>
                  </span>
                  <span className="text-13 text-secondary tabular-nums">{person.xp.toLocaleString("en-US")} XP</span>
                </li>
              ))}
            </ol>
            {podium.division && (
              <div className="flex flex-col gap-1 rounded-lg bg-layer-2/50 p-3">
                <p className="text-12 font-semibold text-secondary">Top division</p>
                <p className="text-14 font-medium">
                  {podium.division.division.emoji} {podium.division.division.nama}
                </p>
                <p className="text-13 text-secondary">
                  {podium.division.score.toLocaleString("en-US", { maximumFractionDigits: 1 })} XP per member,{" "}
                  {podium.division.members.length} awarded
                </p>
              </div>
            )}
          </div>
        )}
        {summary && <p className="mt-3 text-13 text-secondary">Your trophies: {summary}.</p>}
      </Section>
    </PeopleStyles>
  );
}
