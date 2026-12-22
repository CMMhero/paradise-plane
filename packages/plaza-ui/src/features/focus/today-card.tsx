import type { FocusBlock, FocusMe } from "@plaza/contracts";
import { Section } from "../../components/ui/card";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";

const DAILY_TARGET = 4;

const WORKLOG_TEXT: Record<FocusBlock["worklog"], string | null> = {
  none: null,
  pending: "Logging in Space",
  logged: "Logged in Space",
  failed: "Log failed",
  unconfirmed: "Needs your OK",
  discarded: null,
};

export function TodayCard({ today }: { today: FocusMe["today"] }) {
  const dots = Math.max(DAILY_TARGET, today.blocks);
  return (
    <Section title="Today">
      <div className="flex items-center gap-3">
        <ol className="flex flex-wrap gap-1.5" aria-label={`${today.blocks} focus blocks done today`}>
          {Array.from({ length: dots }, (_, index) => (
            <li
              key={index}
              className={cn(
                "size-4 rounded-full",
                index < today.blocks ? "bg-accent-primary" : "bg-layer-transparent-active",
              )}
            />
          ))}
        </ol>
        <p className="text-13 text-secondary">
          {today.blocks} {today.blocks === 1 ? "block" : "blocks"} · {today.minutes} min
        </p>
      </div>
      {today.items.length > 0 ? (
        <ul className="flex flex-col gap-1 text-13">
          {today.items.map((block) => (
            <li key={block.started_at} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-lg px-2 py-2">
              <span className="font-medium tabular-nums">{clockText(new Date(block.started_at))}</span>
              <span className="tabular-nums">{block.minutes} min</span>
              {!block.completed && <span className="text-secondary">(early)</span>}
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
        <p className="text-13 text-secondary">No blocks yet.</p>
      )}
    </Section>
  );
}
