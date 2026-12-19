import { Timer } from "lucide-react";
import { Link } from "react-router";
import { usePlazaLocation } from "../../plaza-context";
import { useCountdown, useHeartbeat } from "./use-focus";
import { mmss } from "../common/time";
import { cn } from "../../lib/utils";

/** The running timer, visible on every page. */
export function FocusChip() {
  const { href } = usePlazaLocation();
  const { seconds, me } = useCountdown();
  const timer = me?.timer ?? null;
  useHeartbeat(timer?.phase === "focus" && timer.status === "running");

  if (!timer || seconds === null) return null;
  const label = timer.phase === "break" ? "Break" : timer.status === "paused" ? "Paused" : "Focus";
  return (
    <Link
      to={href("/focus")}
      aria-label={`${label}, ${mmss(seconds)} left. Open the timer`}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-full border px-3 text-14 font-medium tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50",
        timer.phase === "break" ? "border-subtle text-secondary" : "border-accent-strong/40 text-accent-primary",
        timer.status === "paused" && "opacity-70",
      )}
    >
      <Timer className="size-3.5" aria-hidden />
      <span aria-hidden>{mmss(seconds)}</span>
    </Link>
  );
}
