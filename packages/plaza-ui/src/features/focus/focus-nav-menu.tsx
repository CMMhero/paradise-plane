import { Pause, Play, SkipForward, Square, Timer, Undo2 } from "lucide-react";
import { useState } from "react";
import {
  HeaderWidgetHeader,
  HeaderWidgetPanel,
  HeaderWidgetSection,
  HeaderWidgetTrigger,
} from "../../components/header-widget";
import { DONUT_TEXT, ProgressDonut } from "../../components/progress-donut";
import { Button } from "../../components/ui/button";
import { Popover, PopoverTrigger } from "../../components/ui/popover";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { mmss } from "../common/time";
import { cycleOf } from "./cycle";
import { focusErrorText, type TimerAction } from "./focus-api";
import { FocusRing, focusLeft, focusTone } from "./focus-ring";
import { PresetPicker } from "./preset-picker";
import { lengthsText } from "./presets";
import { useFocusAlerts } from "./alerts";
import { useCountdown, useHeartbeat, useStartFocus, useTimerAction } from "./use-focus";

const messageFor = (error: unknown) => focusErrorText(error instanceof ApiError ? error.code : null);

/**
 * The focus timer in the app header: an icon button that turns into a small ring and countdown
 * while a timer runs, and a popover with the clock, its controls and the presets. It reads the same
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
  const tone = focusTone(timer?.phase ?? "idle", timer?.status === "paused");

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
          <HeaderWidgetTrigger label={label} wide className={DONUT_TEXT[tone]}>
            <ProgressDonut
              value={focusLeft(seconds, timer.planned_s)}
              size={18}
              thickness={3}
              tone={tone}
              resetKey={`${timer.phase}-${timer.planned_s}`}
            />
            <span aria-hidden className="text-14 font-medium">
              {mmss(seconds)}
            </span>
          </HeaderWidgetTrigger>
        ) : (
          <HeaderWidgetTrigger label={label}>
            <Timer />
          </HeaderWidgetTrigger>
        )}
      </PopoverTrigger>
      <HeaderWidgetPanel label="Focus">
        {open && (
          <>
            <HeaderWidgetHeader
              heading="Focus"
              subtitle={
                me
                  ? `${me.today.blocks} ${me.today.blocks === 1 ? "block" : "blocks"} today · ${lengthsText(me.settings)}`
                  : undefined
              }
              link={{ to: href("/focus"), label: "Open Focus" }}
              onNavigate={() => setOpen(false)}
            />
            {!me ? (
              <p className="text-14 text-secondary">Loading…</p>
            ) : (
              <>
                <div className="flex flex-col items-center gap-2 rounded-lg bg-layer-1 p-3 text-center">
                  <div role="timer" aria-label={label}>
                    <FocusRing
                      compact
                      phase={timer?.phase ?? "idle"}
                      seconds={shown}
                      plannedSeconds={timer?.planned_s ?? me.settings.focus_min * 60}
                      paused={timer?.status === "paused"}
                      detail={`${cycle?.phase ?? ""}${cycle?.round && !onBreak ? ` · ${cycle.round}` : ""}`}
                    />
                  </div>
                  {focusing && timer.item && (
                    <p className="w-full truncate text-12 text-secondary">
                      {timer.item.ref} {timer.item.name}
                    </p>
                  )}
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
                    <p className="text-12 text-danger-primary" role="alert">
                      {error}
                    </p>
                  )}
                </div>
                <HeaderWidgetSection heading={`Presets${focusing ? " (the next block uses it)" : ""}`}>
                  <PresetPicker settings={me.settings} sub={me.sub} compact />
                </HeaderWidgetSection>
              </>
            )}
          </>
        )}
      </HeaderWidgetPanel>
    </Popover>
  );
}
