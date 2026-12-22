import type { BoardDivision } from "@plaza/contracts";
import { Badge } from "../../../components/ui/badge";
import { Card } from "../../../components/ui/card";
import { cn } from "../../../lib/utils";
import { MovementBadge } from "./movement";
import { PinnedBar, usePinnedRow } from "./pinned";
import { RankChip } from "./rank-chip";

const xpEach = (score: number) => score.toLocaleString("en-US", { maximumFractionDigits: 1 });

function DivisionLine({ entry }: { entry: BoardDivision }) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <RankChip rank={entry.rank} />
      <span aria-hidden className="text-20 leading-none">
        {entry.division.emoji}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-14 font-medium">{entry.division.nama}</span>
          {entry.is_mine && <Badge className="font-regular">Yours</Badge>}
        </span>
        <span className="truncate text-12 text-secondary">
          {entry.member_count} {entry.member_count === 1 ? "member" : "members"}
          <span className="hidden sm:inline"> · {entry.xp.toLocaleString("en-US")} XP</span>
        </span>
      </div>
      <span className="flex shrink-0 flex-col items-end leading-tight">
        <span className="text-14 font-semibold tabular-nums">{xpEach(entry.score)}</span>
        <span className="text-11 text-secondary">XP each</span>
      </span>
      <MovementBadge movement={entry.movement} className="w-10 shrink-0" />
    </div>
  );
}

/**
 * Divisions ranked on XP per active member, as compact cards (two columns on wide screens). The
 * caller's own division is highlighted and pinned like a person row.
 */
export function DivisionsList({ entries, empty }: { entries: BoardDivision[]; empty: string }) {
  const { ref, show } = usePinnedRow<HTMLLIElement>();
  const mine = entries.find((entry) => entry.is_mine);
  if (entries.length === 0) return <Card className="text-13 text-secondary">{empty}</Card>;
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-12 text-secondary">Ranked on XP per active member, so a small team can beat a big one.</p>
      <ol aria-label="Divisions" className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {entries.map((entry) => (
          <li
            key={entry.division.id}
            ref={entry.is_mine ? ref : undefined}
            aria-current={entry.is_mine ? "true" : undefined}
            className={cn(
              "rounded-xl bg-layer-1 px-3 py-2.5",
              entry.is_mine && "bg-accent-primary/10 shadow-[inset_3px_0_0] shadow-accent-primary",
            )}
          >
            <DivisionLine entry={entry} />
          </li>
        ))}
      </ol>
      {mine && (
        <PinnedBar show={show}>
          <DivisionLine entry={mine} />
        </PinnedBar>
      )}
    </div>
  );
}
