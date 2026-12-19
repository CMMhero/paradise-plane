import type { TimerPhase } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import { mmss } from "../common/time";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * The ring. The number is the real clock; the arc is a picture of it. It is not a live region:
 * a screen reader gets the phase and time when it asks, not a message every second.
 */
export function FocusRing({
  phase,
  seconds,
  plannedSeconds,
  paused,
}: {
  phase: TimerPhase | "idle";
  seconds: number;
  plannedSeconds: number;
  paused: boolean;
}) {
  const left = plannedSeconds > 0 ? Math.min(1, Math.max(0, seconds / plannedSeconds)) : 1;
  const label = phase === "break" ? "Break" : phase === "focus" ? (paused ? "Paused" : "Focus") : "Ready";
  return (
    <div
      role="img"
      aria-label={`${label}, ${mmss(seconds)} left`}
      className="relative mx-auto aspect-square w-full max-w-56 sm:max-w-64"
    >
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="10" className="stroke-(--bg-layer-2)" />
        <circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - left)}
          className={cn(
            "transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none",
            phase === "break" ? "stroke-tertiary" : "stroke-(--txt-accent-primary)",
            paused && "opacity-50",
          )}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center" aria-hidden>
        <div>
          <p className="text-32 font-semibold tracking-tight tabular-nums">{mmss(seconds)}</p>
          <p className="text-13 text-secondary">{label}</p>
        </div>
      </div>
    </div>
  );
}
