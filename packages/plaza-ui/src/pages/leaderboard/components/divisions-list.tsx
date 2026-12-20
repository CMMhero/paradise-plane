import type { BoardDivision } from "@plaza/contracts";
import { Badge } from "../../../components/ui/badge";
import { Card } from "../../../components/ui/card";
import { Hint } from "../../../components/ui/tooltip";
import { cn } from "../../../lib/utils";
import { MovementBadge } from "./movement";
import { PinnedBar, usePinnedRow } from "./pinned";

const rankText = (rank: number | null) => (rank === null ? "–" : String(rank));

function DivisionLine({ entry }: { entry: BoardDivision }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-8 text-center font-semibold tabular-nums">{rankText(entry.rank)}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-14 font-medium">
          {entry.division.emoji} {entry.division.nama}
          {entry.is_mine && <Badge className="ml-2 font-regular">Yours</Badge>}
        </span>
        <span className="text-12 text-secondary">
          {entry.member_count} {entry.member_count === 1 ? "member" : "members"} · {entry.xp.toLocaleString("en-US")} XP
        </span>
      </div>
      <span className="text-right text-14 font-semibold tabular-nums">
        {entry.score.toLocaleString("en-US", { maximumFractionDigits: 1 })}
        <span className="ml-1 text-12 font-regular text-secondary">XP each</span>
      </span>
      <MovementBadge movement={entry.movement} />
    </div>
  );
}

/** Divisions ranked on XP per active member. The caller's own division is highlighted and pinned like a person row. */
export function DivisionsList({ entries, empty }: { entries: BoardDivision[]; empty: string }) {
  const { ref, show } = usePinnedRow<HTMLLIElement>();
  const mine = entries.find((entry) => entry.is_mine);
  if (entries.length === 0) return <Card className="text-13 text-secondary">{empty}</Card>;
  return (
    <div className="flex flex-col gap-3">
      <Hint label="XP per active member, so a small team can beat a big one">
        <ol aria-label="Divisions" className="overflow-hidden rounded-xl bg-layer-1">
          {entries.map((entry) => (
            <li
              key={entry.division.id}
              ref={entry.is_mine ? ref : undefined}
              aria-current={entry.is_mine ? "true" : undefined}
              className={cn("border-t px-3 py-3 first:border-t-0", entry.is_mine && "bg-accent-primary/10")}
            >
              <DivisionLine entry={entry} />
            </li>
          ))}
        </ol>
      </Hint>
      {mine && (
        <PinnedBar show={show}>
          <DivisionLine entry={mine} />
        </PinnedBar>
      )}
    </div>
  );
}
