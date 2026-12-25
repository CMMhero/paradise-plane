import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export type DonutTone = "focus" | "break" | "paused" | "idle";

const ARC_TONE: Record<DonutTone, string> = {
  focus: "stroke-(--txt-accent-primary)",
  break: "stroke-(--txt-success-primary)",
  paused: "stroke-(--txt-warning-primary)",
  // Full and ready, in the colour it will run in, only fainter.
  idle: "stroke-[color-mix(in_srgb,var(--txt-accent-primary)_38%,transparent)]",
};

/** The text colour that goes with a tone, for the clock in the middle or beside a small ring. */
export const DONUT_TEXT: Record<DonutTone, string> = {
  focus: "text-accent-primary",
  break: "text-success-primary",
  paused: "text-warning-primary",
  idle: "text-secondary",
};

/**
 * A ring that empties as time runs out. `value` is the part left, 0 to 1. Between the once-a-second
 * ticks the arc glides for a second, so it moves without a stop; with reduced motion it steps
 * once a second instead. Change `resetKey` when a new block starts, so the arc jumps back full
 * instead of sweeping backwards. Decorative: say the time in text next to it or in `children`.
 */
export function ProgressDonut({
  value,
  size,
  thickness = Math.max(2, Math.round(size / 10)),
  tone,
  resetKey,
  fluid = false,
  className,
  children,
}: {
  value: number;
  /** Width and height in px; with `fluid`, only the drawing's scale (size it with `className`). */
  size: number;
  thickness?: number;
  tone: DonutTone;
  resetKey?: string | number;
  fluid?: boolean;
  className?: string;
  /** Drawn in the middle, e.g. the clock. */
  children?: ReactNode;
}) {
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const left = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
  return (
    <span
      data-slot="progress-donut"
      data-tone={tone}
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={fluid ? undefined : { width: size, height: size }}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          className="stroke-(--bg-layer-2)"
        />
        <circle
          key={resetKey}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - left)}
          data-slot="progress-donut-arc"
          className={cn(
            "transition-[stroke-dashoffset,stroke] duration-1000 ease-linear motion-reduce:transition-none",
            ARC_TONE[tone],
          )}
        />
      </svg>
      {children && <span className="relative">{children}</span>}
    </span>
  );
}
