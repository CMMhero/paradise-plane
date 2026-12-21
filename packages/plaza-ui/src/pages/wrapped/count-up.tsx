import { useEffect, useRef } from "react";
import { easeOutExpo } from "./story-state";
import { formatNumber } from "./slides";

/**
 * A number that counts up from 0 with an ease-out, written straight to the DOM each frame so the
 * slide does not re-render 60 times a second. The final value is in the text from the start for
 * screen readers (`aria-label`) and is what shows under reduced motion. `tabular-nums` keeps the
 * width steady while it counts, so nothing shifts.
 */
export function CountUp({
  value,
  ms = 1600,
  delay = 0,
  reduced,
  suffix = "",
  onDone,
  className,
}: {
  value: number;
  ms?: number;
  delay?: number;
  reduced: boolean;
  suffix?: string;
  onDone?: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const final = `${formatNumber(value)}${suffix}`;
    if (reduced || value <= 0) {
      el.textContent = final;
      done.current?.();
      return;
    }
    let frame = 0;
    let start = 0;
    el.textContent = `0${suffix}`;
    const tick = (t: number) => {
      if (!start) start = t + delay;
      const p = (t - start) / ms;
      if (p < 0) {
        frame = requestAnimationFrame(tick);
        return;
      }
      el.textContent = `${formatNumber(value * easeOutExpo(p))}${suffix}`;
      if (p < 1) frame = requestAnimationFrame(tick);
      else {
        el.textContent = final;
        done.current?.();
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms, delay, reduced, suffix]);
  return (
    <span ref={ref} className={className} aria-label={`${formatNumber(value)}${suffix}`}>
      {formatNumber(value)}
      {suffix}
    </span>
  );
}
