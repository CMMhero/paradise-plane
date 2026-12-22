import type { BoardPerson, LevelXp } from "@plaza/contracts";
import { Badge } from "../../../components/ui/badge";
import { Card } from "../../../components/ui/card";
import { percent } from "../api";
import { cn } from "../../../lib/utils";
import { PeopleStyles, PersonName as StyledPersonName } from "../../../components/cosmetics";
import { MovementBadge } from "./movement";
import { OpenProfile } from "../../../features/profiles/profile-popup";
import { PersonAvatar } from "../../../components/person-avatar";
import { PinnedBar, usePinnedRow } from "./pinned";
import { RankChip } from "./rank-chip";

/** One person on a board: rank, who (opens their profile), on-time rate on wide screens, XP and movement. */
export function PersonLine({ person }: { person: BoardPerson }) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <RankChip rank={person.rank} />
      <OpenProfile
        sub={person.sub}
        name={person.name}
        className="-my-1 flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg py-1 pr-1 text-left outline-none hover:bg-layer-2/60 focus-visible:ring-2 focus-visible:ring-accent-strong/60"
      >
        <PersonAvatar name={person.name} url={person.avatar_url} size="lg" sub={person.sub} />
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-14 font-medium">
              <StyledPersonName sub={person.sub}>{person.name}</StyledPersonName>
            </span>
            {person.is_me && <Badge className="font-regular">You</Badge>}
          </span>
          {person.division && (
            <span className="truncate text-12 text-secondary">
              {person.division.emoji} {person.division.nama}
            </span>
          )}
        </span>
      </OpenProfile>
      <span className="hidden w-20 shrink-0 text-right text-12 text-secondary tabular-nums sm:block">
        {percent(person.on_time_rate)} on time
      </span>
      <span className="flex w-14 shrink-0 flex-col items-end leading-tight">
        <span className="text-14 font-semibold tabular-nums">{person.xp.toLocaleString("en-US")}</span>
        <span className="text-11 text-secondary">XP</span>
      </span>
      <MovementBadge movement={person.movement} className="w-10 shrink-0" />
    </div>
  );
}

/**
 * The ranked list. The caller's own row is highlighted, and pinned at the bottom of the screen
 * while it is scrolled out of view; without a rank yet, their line sits under the list.
 */
export function PeopleList({
  entries,
  me,
  caption,
  empty,
  level,
}: {
  entries: BoardPerson[];
  me: BoardPerson | null;
  caption: string;
  empty: string;
  /** The viewer's level XP, shown under the list; boards themselves rank work XP only. */
  level?: LevelXp;
}) {
  const own = entries.find((entry) => entry.is_me);
  const { ref, show } = usePinnedRow<HTMLLIElement>();
  if (entries.length === 0 && !me) return <Card className="text-13 text-secondary">{empty}</Card>;
  return (
    <PeopleStyles subs={[...entries.map((entry) => entry.sub), ...(me ? [me.sub] : [])]}>
      <div className="flex flex-col gap-3">
        {entries.length === 0 ? (
          <Card className="text-13 text-secondary">{empty}</Card>
        ) : (
          <ol aria-label={caption} className="overflow-hidden rounded-xl bg-layer-1">
            {entries.map((person) => (
              <li
                key={person.sub}
                ref={person.is_me ? ref : undefined}
                aria-current={person.is_me ? "true" : undefined}
                className={cn(
                  "border-t border-subtle px-3 py-2 first:border-t-0",
                  person.is_me && "bg-accent-primary/10 shadow-[inset_3px_0_0] shadow-accent-primary",
                )}
              >
                <PersonLine person={person} />
              </li>
            ))}
          </ol>
        )}
        {me && !own && (
          <div className="rounded-xl bg-accent-primary/10 px-3 py-2" aria-label="Your standing">
            <PersonLine person={me} />
            <p className="mt-1 pl-11 text-12 text-secondary">No rank yet. Finish a task to get on the board.</p>
          </div>
        )}
        {me && level && (
          <p className="px-1 text-12 text-secondary">
            Boards rank work XP only. You are level {level.level} with {level.total.toLocaleString("en-US")} level XP
            (work, achievements and games).
          </p>
        )}
        {own && (
          <PinnedBar show={show}>
            <PersonLine person={own} />
          </PinnedBar>
        )}
      </div>
    </PeopleStyles>
  );
}
