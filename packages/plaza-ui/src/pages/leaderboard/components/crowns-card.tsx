import type { Crowns } from "@plaza/contracts";
import { Crown } from "lucide-react";
import { Section } from "../../../components/ui/card";
import { Hint } from "../../../components/ui/tooltip";
import { weekLabel } from "../api";
import { PersonAvatar } from "./person-avatar";

const PLACE = { 1: "1st", 2: "2nd", 3: "3rd" } as const;

/** Last week's crowns: the top three people and the top division. Badges are the only prize. */
export function CrownsCard({ crowns }: { crowns: Crowns }) {
  const empty = crowns.people.length === 0 && !crowns.division;
  return (
    <Section
      title={
        <Hint label="Top three people and the top division of the week. Badges are the only prize.">
          <span className="flex items-center gap-2">
            <Crown className="size-4 text-accent-primary" aria-hidden /> Crowns, {weekLabel(crowns.week)}
          </span>
        </Hint>
      }
    >
      {empty ? (
        <p className="text-13 text-secondary">No crowns yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ol className="flex flex-col gap-2" aria-label="Top three people">
            {crowns.people.map((person) => (
              <li key={person.sub} className="flex items-center gap-3">
                <span className="w-9 text-12 font-semibold text-secondary">{PLACE[person.place]}</span>
                <PersonAvatar name={person.name} url={person.avatar_url} size="sm" />
                <span className="min-w-0 flex-1 truncate text-13 font-medium">{person.name}</span>
                <span className="text-13 text-secondary tabular-nums">{person.xp.toLocaleString("en-US")} XP</span>
              </li>
            ))}
          </ol>
          {crowns.division && (
            <div className="flex flex-col gap-1 rounded-lg bg-layer-2/50 p-3">
              <p className="text-12 font-semibold text-secondary">Top division</p>
              <p className="text-14 font-medium">
                {crowns.division.division.emoji} {crowns.division.division.nama}
              </p>
              <p className="text-13 text-secondary">
                {crowns.division.score.toLocaleString("en-US", { maximumFractionDigits: 1 })} XP per member,{" "}
                {crowns.division.members.length} crowned
              </p>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
