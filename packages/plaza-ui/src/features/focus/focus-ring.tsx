import type { TimerPhase } from "@plaza/contracts";
import { ProgressDonut, type DonutTone } from "../../components/progress-donut";
import { mmss } from "../common/time";

/** The ring's colour: focus, break or paused, or idle before a block starts. */
export const focusTone = (phase: TimerPhase | "idle", paused: boolean): DonutTone =>
  phase === "idle" ? "idle" : paused ? "paused" : phase;

/** The part of the block left, 0 to 1; a full ring while nothing runs. */
export const focusLeft = (seconds: number, plannedSeconds: number) =>
  plannedSeconds > 0 ? Math.min(1, Math.max(0, seconds / plannedSeconds)) : 1;

/**
 * The ring. The number is the real clock; the arc is a picture of it. It is not a live region:
 * a screen reader gets the phase and time when it asks, not a message every second.
 */
export function FocusRing({
  phase,
  seconds,
  plannedSeconds,
  paused,
  compact = false,
  detail,
}: {
  phase: TimerPhase | "idle";
  seconds: number;
  plannedSeconds: number;
  paused: boolean;
  /** The header popover's smaller ring. */
  compact?: boolean;
  /** A line under the phase, e.g. the round. Replaces the phase label when given. */
  detail?: string;
}) {
  const label = phase === "break" ? "Break" : phase === "focus" ? (paused ? "Paused" : "Focus") : "Ready";
  return (
    <div
      role="img"
      aria-label={`${label}, ${mmss(seconds)} left`}
      className={compact ? "mx-auto" : "mx-auto aspect-square w-full max-w-56 @xl/page:max-w-64"}
    >
      <ProgressDonut
        value={focusLeft(seconds, plannedSeconds)}
        size={120}
        thickness={compact ? 8 : 10}
        tone={focusTone(phase, paused)}
        resetKey={`${phase}-${plannedSeconds}`}
        fluid
        className={compact ? "size-36" : "size-full"}
      >
        <span className="block text-center" aria-hidden>
          <span
            className={
              compact
                ? "block text-24 font-semibold tracking-tight tabular-nums"
                : "block text-32 font-semibold tracking-tight tabular-nums"
            }
          >
            {mmss(seconds)}
          </span>
          <span className="block text-13 text-secondary">{detail ?? label}</span>
        </span>
      </ProgressDonut>
    </div>
  );
}
