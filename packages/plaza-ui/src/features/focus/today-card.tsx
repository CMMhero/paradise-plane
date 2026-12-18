import type { FocusBlock, FocusMe } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";

const DAILY_TARGET = 4;

const WORKLOG_TEXT: Record<FocusBlock["worklog"], string | null> = {
  none: null,
  pending: "Waiting to log in Space",
  logged: "Logged in Space",
  failed: "Space refused the log",
  unconfirmed: "Waiting for you to confirm",
  discarded: null,
};

export function TodayCard({ today }: { today: FocusMe["today"] }) {
  const dots = Math.max(DAILY_TARGET, today.blocks);
  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="today-heading">
      <h2 id="today-heading" className="text-14 font-semibold">
        Today
      </h2>
      <div className="mt-3 flex items-center gap-3">
        <ol className="flex flex-wrap gap-1.5" aria-label={`${today.blocks} focus blocks done today`}>
          {Array.from({ length: dots }, (_, index) => (
            <li
              key={index}
              className={cn(
                "size-4 rounded-full border",
                index < today.blocks ? "border-accent-strong bg-accent-primary" : "bg-layer-2",
              )}
            />
          ))}
        </ol>
        <p className="text-14 text-secondary">
          {today.blocks} {today.blocks === 1 ? "block" : "blocks"} · {today.minutes} min
        </p>
      </div>
      {today.items.length > 0 ? (
        <ul className="mt-4 flex flex-col divide-y text-14">
          {today.items.map((block) => (
            <li key={block.started_at} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
              <span className="font-medium tabular-nums">{clockText(new Date(block.started_at))}</span>
              <span className="tabular-nums">{block.minutes} min</span>
              {!block.completed && <span className="text-secondary">(finished early)</span>}
              {block.item && <span className="truncate text-secondary">{block.item.ref}</span>}
              {WORKLOG_TEXT[block.worklog] && (
                <span
                  className={cn(
                    "ml-auto text-12",
                    block.worklog === "failed" ? "text-danger-primary" : "text-secondary",
                  )}
                >
                  {WORKLOG_TEXT[block.worklog]}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-14 text-secondary">No blocks yet. Pick a work item and start one.</p>
      )}
      <p className="mt-3 text-12 text-secondary">
        Focus blocks are not XP. XP is for finished work. Time you focus on a work item is written to its time log in
        Space.
      </p>
    </section>
  );
}
