import { expect, test } from "vite-plus/test";
import { followsProgress, progressMark } from "./use-live-progress";

test("new XP, a level or an opened part changes the mark; the same answer again does not", () => {
  const unlocks = { level: 3, xp: 120, next_level_xp: 200, locked: [{ field: "hat", value: "crown" }] } as never;
  const base = progressMark({ unlocks, season: null });
  expect(progressMark({ unlocks: structuredClone(unlocks), season: null })).toBe(base);
  expect(progressMark({ unlocks: { ...(unlocks as object), xp: 130 } as never, season: null })).not.toBe(base);
  expect(progressMark({ unlocks: { ...(unlocks as object), locked: [] } as never, season: null })).not.toBe(base);
});

test("what depends on XP is refetched, and nothing else", () => {
  for (const key of [
    ["packs", "me"],
    ["collection", "me"],
    ["lobby", "inventory"],
    ["achievements", "me"],
  ])
    expect(followsProgress(key)).toBe(true);
  // The poll itself, or it would run twice; and moderation.
  for (const key of [["lobby", "me"], ["lobby", "moderation"], ["focus"]]) expect(followsProgress(key)).toBe(false);
});
