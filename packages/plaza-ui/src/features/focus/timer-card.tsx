import type { FocusItemList, FocusMe } from "@plaza/contracts";
import { Pause, Play, SkipForward, Square, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { WorkItemSelect } from "../common/work-item-select";
import { useStartFocus, useTimerAction } from "./use-focus";
import { focusErrorText, type TimerAction } from "./focus-api";
import { ApiError } from "../common/http";
import { FocusRing } from "./focus-ring";
import { cycleOf } from "./cycle";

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
  const cycle = cycleOf(me);
  const onBreak = timer?.phase === "break";

  return (
    <Card className="flex flex-col gap-4 self-start" aria-label="Timer">
      <FocusRing
        phase={timer?.phase ?? "idle"}
        seconds={seconds ?? settings.focus_min * 60}
        plannedSeconds={timer?.planned_s ?? settings.focus_min * 60}
        paused={timer?.status === "paused"}
      />

      {focusing && (
        <p className="text-center text-13 text-secondary">
          {timer.item ? (
            <>
              Working on{" "}
              <span className="font-medium text-primary">
                {timer.item.ref} {timer.item.name}
              </span>
            </>
          ) : (
            "No work item, so nothing is logged."
          )}
        </p>
      )}
      {onBreak && <p className="text-center text-13 text-secondary">{cycle.phase}</p>}
      {!onBreak && cycle.round && <p className="text-center text-12 text-secondary">{cycle.round}</p>}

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
                if (window.confirm("Discard this block?")) run("cancel");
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

      {error && (
        <p className="text-center text-13 text-danger-primary" role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}
