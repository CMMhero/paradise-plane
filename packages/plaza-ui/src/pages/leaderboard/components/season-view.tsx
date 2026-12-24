import type { SeasonBoard } from "@plaza/contracts";
import { Card, Section } from "../../../components/ui/card";
import { PeopleStyles, PersonName as StyledPersonName, PersonTitle } from "../../../components/cosmetics";
import { OpenProfile } from "../../../features/profiles/profile-popup";
import { PersonAvatar } from "../../../components/person-avatar";
import { cn } from "../../../lib/utils";

/** The quarter's season by flange class, highest class first. Read from the XP ledger; the XP page shows your own progress. */
export function SeasonView({ board }: { board: SeasonBoard }) {
  if (board.classes.length === 0) {
    return <Card className="text-13 text-secondary">No XP this season yet.</Card>;
  }
  return (
    <PeopleStyles subs={board.classes.flatMap((group) => group.members.map((person) => person.sub))}>
      <div className="flex flex-col gap-4">
        {board.classes.map((group) => (
          <Section
            key={group.flange_class}
            title={
              <>
                Class {group.flange_class} <span className="font-regular text-secondary">({group.members.length})</span>
              </>
            }
          >
            <ul className="grid grid-cols-1 gap-1 @xl/page:grid-cols-2">
              {group.members.map((person) => (
                <li
                  key={person.sub}
                  aria-current={person.is_me ? "true" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-2 py-1.5",
                    person.is_me && "bg-accent-primary/10",
                  )}
                >
                  <OpenProfile
                    sub={person.sub}
                    name={person.name}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none hover:bg-layer-1 focus-visible:ring-2 focus-visible:ring-accent-strong/60"
                  >
                    <PersonAvatar name={person.name} url={person.avatar_url} size="sm" sub={person.sub} />
                    <span className="min-w-0 flex-1 truncate text-13 font-medium">
                      <StyledPersonName sub={person.sub}>{person.name}</StyledPersonName>
                      <PersonTitle sub={person.sub} />
                    </span>
                  </OpenProfile>
                  <span className="text-13 text-secondary tabular-nums">
                    {person.season_xp.toLocaleString("en-US")} XP
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
    </PeopleStyles>
  );
}
