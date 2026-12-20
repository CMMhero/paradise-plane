import { Pause, Play, SkipForward, Square, Timer, Undo2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { mmss } from "../common/time";
import { cycleOf } from "./cycle";
import { focusErrorText, type TimerAction } from "./focus-api";
import { PresetPicker } from "./preset-picker";
import { lengthsText } from "./presets";
import { useFocusAlerts } from "./alerts";
import { useCountdown, useHeartbeat, useStartFocus, useTimerAction } from "./use-focus";

const messageFor = (error: unknown) => focusErrorText(error instanceof ApiError ? error.code : null);

/**
 * The focus timer in the app header: an icon button that turns into a small countdown chip while
 * a timer runs, and a popover with the clock, its controls and the presets. It reads the same
 * timer cache and joins the same heartbeat loop as the Focus page, so with both open the tab still
 * sends one heartbeat a minute and one request when the block ends. Starting here starts without a
 * work item; pick one on the Focus page.
 */
export function FocusNavMenu() {
  const { href } = usePlazaLocation();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { seconds, me } = useCountdown();
  const start = useStartFocus();
  const act = useTimerAction();
  const timer = me?.timer ?? null;
  useHeartbeat(timer?.phase === "focus" && timer.status === "running");
  useFocusAlerts();

  const busy = start.isPending || act.isPending;
  const focusing = timer?.phase === "focus";
  const onBreak = timer?.phase === "break";
  const cycle = me ? cycleOf(me) : null;
  const shown = seconds ?? (me ? me.settings.focus_min * 60 : 0);
  const run = (action: TimerAction) => {
    setError(null);
    act.mutate(action, { onError: (failure) => setError(messageFor(failure)) });
  };
  const begin = () => {
    setError(null);
    start.mutate(null, { onError: (failure) => setError(messageFor(failure)) });
  };

  const active = timer !== null && seconds !== null;
  const label = active ? `${cycle?.phase ?? "Focus"}, ${mmss(seconds)} left. Focus timer` : "Focus timer";

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <PopoverTrigger asChild>
        {active ? (
          <Button
            variant="ghost"
            aria-label={label}
            className={cn(
              "h-8 gap-1.5 rounded-full border px-2.5 tabular-nums",
              onBreak ? "border-subtle text-secondary" : "border-accent-strong/40 text-accent-primary",
              timer.status === "paused" && "opacity-70",
            )}
          >
            <Timer className="size-3.5" aria-hidden />
            <span aria-hidden>{mmss(seconds)}</span>
          </Button>
        ) : (
          <Button variant="ghost" size="icon" aria-label={label}>
            <Timer />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3">
        {open && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-14 font-semibold">Focus</p>
              <Link
                to={href("/focus")}
                onClick={() => setOpen(false)}
                className="text-12 text-accent-primary underline-offset-4 hover:underline"
              >
                Open Focus
              </Link>
            </div>
            {!me ? (
              <p className="text-14 text-secondary">Loading…</p>
            ) : (
              <>
                <div className="flex flex-col items-center gap-0.5 rounded-lg bg-layer-1 p-3 text-center">
                  <p className="text-32 font-semibold tracking-tight tabular-nums" role="timer" aria-label={label}>
                    {mmss(shown)}
                  </p>
                  <p className="text-13 text-secondary">
                    {cycle?.phase}
                    {cycle?.round && !onBreak ? ` · ${cycle.round}` : ""}
                  </p>
                  {focusing && timer.item && (
                    <p className="w-full truncate text-12 text-secondary">
                      {timer.item.ref} {timer.item.name}
                    </p>
                  )}
                  <p className="text-12 text-tertiary">
                    {me.today.blocks} {me.today.blocks === 1 ? "block" : "blocks"} today · {lengthsText(me.settings)}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {!focusing && (
                    <Button size="sm" onClick={begin} disabled={busy}>
                      <Play />
                      Start focus
                    </Button>
                  )}
                  {focusing && timer.status === "running" && (
                    <Button size="sm" onClick={() => run("pause")} disabled={busy}>
                      <Pause />
                      Pause
                    </Button>
                  )}
                  {focusing && timer.status === "paused" && (
                    <Button size="sm" onClick={() => run("resume")} disabled={busy}>
                      <Play />
                      Resume
                    </Button>
                  )}
                  {focusing && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => run("finish")} disabled={busy}>
                        <Square />
                        Finish
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Discard this block?")) run("cancel");
                        }}
                      >
                        <Undo2 />
                        Reset
                      </Button>
                    </>
                  )}
                  {onBreak && (
                    <Button size="sm" variant="outline" onClick={() => run("finish")} disabled={busy}>
                      <SkipForward />
                      Skip break
                    </Button>
                  )}
                </div>
                {error && (
                  <p className="text-center text-12 text-danger-primary" role="alert">
                    {error}
                  </p>
                )}
                <div className="flex flex-col gap-1.5">
                  <p className="text-12 font-medium text-secondary">
                    Presets{focusing ? " (the next block uses it)" : ""}
                  </p>
                  <PresetPicker settings={me.settings} sub={me.sub} compact />
                </div>
              </>
            )}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
