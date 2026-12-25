import type { FocusMe } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { afterAction } from "./use-focus";

const NOW = Date.parse("2026-12-25T03:00:00.000Z");
const me = (timer: object) =>
  ({ timer: { phase: "focus", planned_s: 1500, item: null, ...timer } }) as unknown as FocusMe;

test("Pause keeps the seconds that were left, Resume runs them on, and nothing else is guessed", () => {
  const running = me({ status: "running", ends_at: "2026-12-25T03:10:00.000Z", remaining_s: 1500 });
  const paused = afterAction(running, "pause", NOW);
  expect(paused.timer).toMatchObject({ status: "paused", ends_at: null, remaining_s: 600 });
  // Five minutes later: still ten minutes to go.
  const later = afterAction(paused, "resume", NOW + 300_000);
  expect(later.timer).toMatchObject({ status: "running", ends_at: "2026-12-25T03:15:00.000Z" });
  expect(afterAction(running, "finish", NOW)).toBe(running);
  expect(afterAction(running, "resume", NOW)).toBe(running);
  expect(afterAction({ timer: null } as unknown as FocusMe, "pause", NOW).timer).toBeNull();
});
