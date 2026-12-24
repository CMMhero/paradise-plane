import type { SapItemView, SapRun, SapRunTrace } from "@plaza/contracts";
import { ArrowRight, CircleCheck, CircleX, CornerDownRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Options } from "./options";

type ProcessView = Extract<SapItemView, { kind: "process" }>;

/** One decision and where it led, with the better choice under a wrong one. */
export function Decision({ entry, at }: { entry: SapRunTrace; at: number }) {
  const Icon = entry.right ? CircleCheck : CircleX;
  return (
    <div className={cn("flex gap-3 rounded-lg p-3", entry.right ? "bg-success-subtle" : "bg-danger-subtle")}>
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", entry.right ? "text-success-primary" : "text-danger-primary")}
        aria-hidden
      />
      <div className="flex min-w-0 flex-col gap-1 text-14">
        <p className="text-12 font-semibold text-secondary">
          {at}. {entry.stage}
          <span className="sr-only">{entry.right ? ", good decision" : ", wrong decision"}</span>
        </p>
        <p className="font-medium">{entry.picked}</p>
        <p>{entry.outcome}</p>
        {entry.best && (
          <p className="mt-1 flex gap-2">
            <CornerDownRight className="mt-0.5 size-4 shrink-0 text-success-primary" aria-hidden />
            <span>
              <span className="font-medium">Better: {entry.best.text}.</span> {entry.best.outcome}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

/** Where the request stands: one mark per step, coloured by the decision taken there. */
function Trail({ total, trace }: { total: number; trace: readonly SapRunTrace[] }) {
  return (
    <div
      className="flex gap-1"
      role="img"
      aria-label={`Step ${Math.min(trace.length + 1, total)} of ${total}, ${trace.filter((entry) => entry.right).length} good decisions so far`}
    >
      {Array.from({ length: total }, (_, i) => {
        const entry = trace[i];
        return (
          <span
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full bg-layer-2",
              i === trace.length && "bg-accent-primary/50",
              entry && (entry.right ? "bg-success-primary" : "bg-danger-primary"),
            )}
          />
        );
      })}
    </div>
  );
}

/**
 * A request followed to its end, one decision at a time. A decision is final: the server keeps it
 * and answers with what it leads to, and the story goes on from the right path.
 */
export function ProcessRun({
  view,
  run,
  busy,
  error,
  onStep,
  onFinish,
}: {
  view: ProcessView;
  run: SapRun | null;
  busy: boolean;
  /** The last decision was not saved. */
  error: boolean;
  onStep: (step: number, option: string) => void;
  onFinish: (picks: string[]) => void;
}) {
  const [option, setOption] = useState<string | null>(null);
  const trace = run?.trace ?? [];
  /** How many outcomes the player has read. A reload shows the last one again. */
  const [read, setRead] = useState(Math.max(0, trace.length - 1));
  const outcome = useRef<HTMLDivElement>(null);
  const reading = trace.length > read;
  const last = trace[trace.length - 1];
  const next = run ? run.next : view.first;

  useEffect(() => {
    if (reading) outcome.current?.focus({ preventScroll: false });
  }, [trace.length, reading]);

  return (
    <div className="flex flex-col gap-4">
      <Trail total={view.total} trace={trace} />
      {reading && last ? (
        <div ref={outcome} tabIndex={-1} className="flex flex-col gap-3 outline-none" role="status">
          <Decision entry={last} at={trace.length} />
          {run?.next ? (
            <Button
              className="self-start"
              onClick={() => {
                setOption(null);
                setRead(trace.length);
              }}
            >
              Go on <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button className="self-start" disabled={busy} onClick={() => onFinish(run!.picks)}>
              See how it went
            </Button>
          )}
        </div>
      ) : next ? (
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-12 font-semibold text-secondary">
              Step {trace.length + 1} of {view.total} · {next.stage}
            </p>
            <p className="text-14 font-medium">{next.ask}</p>
          </div>
          <Options
            name={`${view.id}-${trace.length}`}
            options={next.options}
            value={option}
            onChange={setOption}
            disabled={busy}
          />
          <Button
            className="self-start"
            disabled={option === null || busy}
            onClick={() => option && onStep(trace.length, option)}
          >
            Decide
          </Button>
          {error && (
            <p className="text-13 text-danger-primary" role="alert">
              That decision wasn't saved. Try again.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
