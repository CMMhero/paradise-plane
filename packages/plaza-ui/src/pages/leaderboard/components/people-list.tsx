import type { BoardPerson, LevelXp } from "@plaza/contracts";
import { EyeOff } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Card } from "../../../components/ui/card";
import { Hint } from "../../../components/ui/tooltip";
import { percent } from "../api";
import { cn } from "../../../lib/utils";
import { PeopleStyles, PersonName as StyledPersonName } from "../../../components/cosmetics";
import { MovementBadge } from "./movement";
import { PersonAvatar } from "../../../components/person-avatar";
import { PinnedBar, usePinnedRow } from "./pinned";

const rankText = (rank: number | null) => (rank === null ? "–" : String(rank));

function PersonName({ person }: { person: BoardPerson }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={person.name} url={person.avatar_url} sub={person.sub} />
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-13 font-medium">
          <StyledPersonName sub={person.sub}>{person.name}</StyledPersonName>
          {person.is_me && <Badge className="ml-2 font-regular">You</Badge>}
        </span>
        {person.division && (
          <span className="truncate text-12 text-secondary">
            {person.division.emoji} {person.division.nama}
          </span>
        )}
      </div>
    </div>
  );
}

export function PersonLine({ person }: { person: BoardPerson }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-8 text-center font-semibold tabular-nums">{rankText(person.rank)}</span>
      <div className="min-w-0 flex-1">
        <PersonName person={person} />
      </div>
      <span className="font-semibold tabular-nums">{person.xp.toLocaleString("en-US")} XP</span>
      <MovementBadge movement={person.movement} />
    </div>
  );
}

/**
 * The ranked list. `me` is pinned at the bottom of the screen while the caller's own row is
 * scrolled out of view, and shown under the list when the caller has no rank yet.
 */
export function PeopleList({
  entries,
  me,
  caption,
  empty,
  onHide,
  level,
}: {
  entries: BoardPerson[];
  me: BoardPerson | null;
  caption: string;
  empty: string;
  onHide?: (sub: string) => void;
  /** The viewer's level XP, shown under their line; boards themselves rank work XP only. */
  level?: LevelXp;
}) {
  const own = entries.find((entry) => entry.is_me);
  const { ref, show } = usePinnedRow<HTMLTableRowElement>();
  if (entries.length === 0 && !me) return <Card className="text-13 text-secondary">{empty}</Card>;
  return (
    <PeopleStyles subs={[...entries.map((entry) => entry.sub), ...(me ? [me.sub] : [])]}>
      <div className="flex flex-col gap-3">
        {entries.length === 0 ? (
          <Card className="text-13 text-secondary">{empty}</Card>
        ) : (
          <div className="overflow-hidden rounded-xl bg-layer-1">
            <table className="w-full table-fixed text-13">
              <caption className="sr-only">{caption}</caption>
              <thead className="bg-layer-2/50 text-12 text-secondary">
                <tr>
                  <th scope="col" className="w-12 py-2 pr-2 pl-3 text-left font-medium">
                    Rank
                  </th>
                  <th scope="col" className="py-2 pr-3 text-left font-medium">
                    Person
                  </th>
                  <th scope="col" className="hidden py-2 pr-4 text-right font-medium sm:table-cell">
                    On time
                  </th>
                  <th scope="col" className="w-20 py-2 pr-3 text-right font-medium">
                    XP
                  </th>
                  <th scope="col" className="w-16 py-2 pr-3 text-right font-medium">
                    Move
                  </th>
                  {onHide && (
                    <th scope="col" className="w-10 py-2 pr-2">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {entries.map((person) => (
                  <PersonRow key={person.sub} person={person} onHide={onHide} rowRef={person.is_me ? ref : undefined} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {me && !own && (
          <div className="rounded-xl bg-accent-primary/10 px-3 py-2" aria-label="Your standing">
            <PersonLine person={me} />
            <p className="mt-1 pl-11 text-12 text-secondary">No rank yet.</p>
          </div>
        )}
        {me && level && (
          <p className="px-3 text-12 text-secondary">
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

function PersonRow({
  person,
  onHide,
  rowRef,
}: {
  person: BoardPerson;
  onHide?: (sub: string) => void;
  rowRef?: (node: HTMLTableRowElement | null) => void;
}) {
  return (
    <tr
      ref={rowRef}
      aria-current={person.is_me ? "true" : undefined}
      className={cn("border-t first:border-t-0", person.is_me && "bg-accent-primary/10")}
    >
      <th scope="row" className="w-12 py-2.5 pr-2 pl-3 text-left font-semibold tabular-nums">
        {rankText(person.rank)}
      </th>
      <td className="py-2.5 pr-3">
        <PersonName person={person} />
      </td>
      <td className="hidden py-2.5 pr-4 text-right text-secondary tabular-nums sm:table-cell">
        {percent(person.on_time_rate)}
      </td>
      <td className="w-20 py-2.5 pr-3 text-right font-semibold tabular-nums">{person.xp.toLocaleString("en-US")}</td>
      <td className="w-16 py-2.5 pr-3 text-right">
        <MovementBadge movement={person.movement} />
      </td>
      {onHide && (
        <td className="w-10 py-2.5 pr-2 text-right">
          <Hint label="Hide test account">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Hide ${person.name} from the boards`}
              onClick={() => onHide(person.sub)}
            >
              <EyeOff aria-hidden />
            </Button>
          </Hint>
        </td>
      )}
    </tr>
  );
}
