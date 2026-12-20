import { hasLongBreak, roundOf, type FocusMe } from "@plaza/contracts";

/**
 * Where the person is in the cycle, worded for the timer. The round counts the day's completed
 * blocks, the way the server picks the long break; a break longer than the short one is the long one.
 */
export function cycleOf(me: FocusMe): { phase: string; round: string | null; longBreak: boolean } {
  const { timer, settings, today } = me;
  const cycles = hasLongBreak(settings);
  const longBreak = timer?.phase === "break" && cycles && timer.planned_s > settings.break_min * 60;
  const round = cycles ? `Round ${roundOf(today.blocks, settings)} of ${settings.rounds}` : null;
  if (timer?.phase === "break") return { phase: longBreak ? "Long break" : "Break", round: null, longBreak };
  if (timer?.phase === "focus") return { phase: timer.status === "paused" ? "Paused" : "Focus", round, longBreak };
  return { phase: "Ready", round, longBreak };
}
