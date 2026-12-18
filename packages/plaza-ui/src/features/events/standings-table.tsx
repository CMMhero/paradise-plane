import type { EventDetail, StandingEntry } from "@plaza/contracts";
import { PersonAvatar } from "../../pages/leaderboard/components/person-avatar";
import { cn } from "../../lib/utils";
import { MEDAL } from "./format";

/** Ranks that more than one entry holds, to mark ties. */
const sharedRanks = (entries: StandingEntry[]) => {
  const seen = new Map<number, number>();
  for (const e of entries) if (e.rank !== null) seen.set(e.rank, (seen.get(e.rank) ?? 0) + 1);
  return new Set([...seen].filter(([, n]) => n > 1).map(([rank]) => rank));
};

function Row({ entry, tied, goals }: { entry: StandingEntry; tied: boolean; goals: EventDetail["goals"] }) {
  return (
    <tr
      aria-current={entry.is_me ? "true" : undefined}
      className={cn("border-t first:border-t-0", entry.is_me && "bg-accent-primary/10")}
    >
      <th scope="row" className="w-16 py-2.5 pr-2 pl-3 text-left font-semibold tabular-nums">
        {entry.rank ?? "–"}
        {entry.medal && (
          <span role="img" aria-label={MEDAL[entry.medal].label} className="ml-1">
            {MEDAL[entry.medal].emoji}
          </span>
        )}
      </th>
      <td className="py-2.5 pr-3">
        <div className="flex min-w-0 items-center gap-3">
          {entry.members === null ? (
            <PersonAvatar name={entry.name} url={entry.avatar_url} />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-layer-2" aria-hidden>
              {entry.emoji || "👥"}
            </span>
          )}
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium">
              {entry.name}
              {entry.is_me && (
                <span className="ml-2 rounded-full bg-accent-primary px-2 py-0.5 text-12 text-on-color">You</span>
              )}
              {tied && <span className="ml-2 text-12 text-secondary">tied</span>}
            </span>
            {entry.division && (
              <span className="truncate text-12 text-secondary">
                {entry.division.emoji} {entry.division.nama}
              </span>
            )}
            {entry.progress && goals.length > 0 && (
              <ul className="text-12 text-secondary">
                {goals.map((goal, index) => (
                  <li key={goal.key}>
                    {goal.label}: {Math.min(entry.progress![index] ?? 0, goal.target)}/{goal.target}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </td>
      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{entry.rank === null ? "–" : entry.label}</td>
    </tr>
  );
}

export function StandingsTable({
  entries,
  me,
  caption,
  empty,
  goals,
}: {
  entries: StandingEntry[];
  me: StandingEntry | null;
  caption: string;
  empty: string;
  goals: EventDetail["goals"];
}) {
  const tied = sharedRanks(entries);
  const mine = me && !entries.some((e) => e.key === me.key) ? me : null;
  if (entries.length === 0 && !mine)
    return <p className="rounded-xl border bg-layer-1 p-5 text-14 text-secondary">{empty}</p>;
  return (
    <div className="flex flex-col gap-3">
      {entries.length > 0 && (
        <div className="overflow-hidden rounded-xl border bg-layer-1">
          <table className="w-full table-fixed text-14">
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-layer-2/50 text-12 text-secondary">
              <tr>
                <th scope="col" className="w-16 py-2 pr-2 pl-3 text-left font-medium">
                  Rank
                </th>
                <th scope="col" className="py-2 pr-3 text-left font-medium">
                  Name
                </th>
                <th scope="col" className="w-40 py-2 pr-3 text-right font-medium">
                  Result
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <Row key={entry.key} entry={entry} tied={entry.rank !== null && tied.has(entry.rank)} goals={goals} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {mine && (
        <div
          className="rounded-xl border border-accent-strong/40 bg-accent-primary/10 px-3 py-2 text-14"
          aria-label="Your standing"
        >
          <span className="font-medium">You</span>
          <span className="ml-2 text-secondary">No result yet, so no rank.</span>
        </div>
      )}
    </div>
  );
}
