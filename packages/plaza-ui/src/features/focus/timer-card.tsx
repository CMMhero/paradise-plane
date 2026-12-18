import type { FocusItemList, FocusMe } from "@plaza/contracts";
import { Pause, Play, SkipForward, Square, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { WorkItemSelect } from "../common/work-item-select";
import { useStartFocus, useTimerAction } from "./use-focus";
import { focusErrorText, type TimerAction } from "./focus-api";
import { ApiError } from "../common/http";
import { FocusRing } from "./focus-ring";

const messageFor = (error: unknown) => focusErrorText(error instanceof ApiError ? error.code : null);

/** The ring and its controls. The timer itself lives on the server; these buttons only ask it to change. */
export function TimerCard({
  me,
  seconds,
  items,
}: {
  me: FocusMe;
  seconds: number | null;
  items: FocusItemList | undefined;
}) {
  const { timer, settings } = me;
  const start = useStartFocus();
  const act = useTimerAction();
  const [issueId, setIssueId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = start.isPending || act.isPending;

  const run = (action: TimerAction) => {
    setError(null);
    act.mutate(action, { onError: (failure) => setError(messageFor(failure)) });
  };
  const begin = () => {
    setError(null);
    start.mutate(issueId || null, { onError: (failure) => setError(messageFor(failure)) });
  };

  const focusing = timer?.phase === "focus";
  const onBreak = timer?.phase === "break";

  return (
    <section
      className="flex flex-col gap-5 self-start rounded-xl border bg-layer-1 p-5"
      aria-labelledby="timer-heading"
    >
      <h2 id="timer-heading" className="sr-only">
        Timer
      </h2>
      <FocusRing
        phase={timer?.phase ?? "idle"}
        seconds={seconds ?? settings.focus_min * 60}
        plannedSeconds={timer?.planned_s ?? settings.focus_min * 60}
        paused={timer?.status === "paused"}
      />

      {focusing && (
        <p className="text-center text-14 text-secondary">
          {timer.item ? (
            <>
              Working on{" "}
              <span className="font-medium text-primary">
                {timer.item.ref} {timer.item.name}
              </span>
            </>
          ) : (
            "No work item. Nothing will be logged in Space."
          )}
        </p>
      )}
      {onBreak && <p className="text-center text-14 text-secondary">Break. Stretch, drink some water.</p>}

      {!focusing && (
        <WorkItemSelect
          id="focus-item"
          label="Work item"
          items={items}
          value={issueId}
          onChange={setIssueId}
          disabled={busy}
          className="mx-auto w-full max-w-sm"
        />
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {!focusing && (
          <Button onClick={begin} disabled={busy}>
            <Play />
            Start focus
          </Button>
        )}
        {focusing && timer.status === "running" && (
          <Button onClick={() => run("pause")} disabled={busy}>
            <Pause />
            Pause
          </Button>
        )}
        {focusing && timer.status === "paused" && (
          <Button onClick={() => run("resume")} disabled={busy}>
            <Play />
            Resume
          </Button>
        )}
        {focusing && (
          <>
            <Button variant="outline" onClick={() => run("finish")} disabled={busy}>
              <Square />
              Finish and log
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Discard this block? Nothing will be logged.")) run("cancel");
              }}
            >
              <Undo2 />
              Discard
            </Button>
          </>
        )}
        {onBreak && (
          <Button variant="outline" onClick={() => run("finish")} disabled={busy}>
            <SkipForward />
            Skip break
          </Button>
        )}
      </div>

      <p className="min-h-5 text-center text-14 text-danger-primary" role="alert">
        {error}
      </p>
    </section>
  );
}
