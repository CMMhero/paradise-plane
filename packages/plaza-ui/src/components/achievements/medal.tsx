import { medalMarkup, type MedalMark } from "@plaza/contracts";
import type { CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { metalOf } from "./medal-metal";
import "./medal.css";

/** The progress ring's radius on the medal's 100 unit grid: just outside the widest medal. */
const RING = 54;

/**
 * An achievement, crown, trophy or event badge as a drawn medal (contracts `medal-art.ts`): the shape and
 * metal are the tier, the enamel the group, the emblem the achievement. Decorative for assistive tech:
 * its name always stands beside it, or on the element around it.
 *
 * Size it with `size` (pixels) or a class. `progress` (0 to 1) draws a ring round it toward the next
 * tier. `shine` plays the short unlock moment once: it lands, and a glint crosses it.
 */
export function Medal({
  code,
  mark,
  tier,
  locked = false,
  secret = false,
  progress = null,
  shine = false,
  size,
  className,
}: {
  code?: string;
  /** An emblem named outright instead of a code (a Wrapped persona). */
  mark?: MedalMark;
  /** 40, 80, 160 or "bronze", "silver", "gold". */
  tier?: number | string | null;
  locked?: boolean;
  /** A secret not found yet: a lock instead of its emblem. */
  secret?: boolean;
  progress?: number | null;
  shine?: boolean;
  size?: number;
  className?: string;
}) {
  const metal = metalOf(tier);
  const share = progress === null ? null : Math.min(1, Math.max(0, progress));
  return (
    <span
      aria-hidden
      data-medal-art={code ?? mark?.emblem}
      data-metal={metal}
      data-locked={locked || undefined}
      className={cn("pz-medal size-11", shine && "pz-medal-shine", className)}
      style={size === undefined ? undefined : ({ width: size, height: size } satisfies CSSProperties)}
    >
      <svg viewBox={share === null ? "0 0 100 100" : "-9 -9 118 118"}>
        {share !== null && (
          <g fill="none" strokeWidth="6" transform="rotate(-90 50 50)">
            <circle cx="50" cy="50" r={RING} stroke="var(--bg-layer-3)" />
            {share > 0 && (
              <circle
                cx="50"
                cy="50"
                r={RING}
                stroke="var(--bg-accent-primary)"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray={`${share * 100} 100`}
              />
            )}
          </g>
        )}
        {/* Our own constant drawing, never anything a person typed: `code` only picks one from a table. */}
        <g
          transform={share === null ? undefined : "translate(3 3.5) scale(.94)"}
          dangerouslySetInnerHTML={{ __html: medalMarkup({ code, mark, metal, locked, secret }) }}
        />
      </svg>
    </span>
  );
}
