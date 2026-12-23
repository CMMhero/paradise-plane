import { cn } from "../../lib/utils";

/**
 * A small completion ring with the percentage inside. `value` is 0..1. Decorative for assistive
 * tech apart from the label, which says "owned of total".
 */
export function ProgressRing({
  value,
  size = 44,
  stroke = 4,
  label,
  className,
}: {
  value: number;
  size?: number;
  stroke?: number;
  /** Read out instead of the bare percentage, e.g. "12 of 30 collected". */
  label?: string;
  className?: string;
}) {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const text = `${Math.round(clamped * 100)}%`;
  return (
    <span
      role="img"
      aria-label={label ?? text}
      data-testid="progress-ring"
      data-value={Math.round(clamped * 100)}
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} stroke="var(--bg-layer-3)" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          stroke="var(--bg-accent-primary)"
          className="transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute text-11 font-semibold tabular-nums" aria-hidden>
        {text}
      </span>
    </span>
  );
}
