import type { Achievement } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { arenaRedirect, AWARDS_HREF } from "../areas/arena-tabs";
import { heldShare, ladderProgress, pinBlocker, TierLadder, type ProfilePins } from "./achievement-ladder";
import { achievementCaption, achievementDetail, eventDetail } from "./detail-data";
import { TIER_OPTIONS } from "./item-filters";
import { achievementMeta } from "./item-filter";

// The Arena's Achievements tab moved into the Collection's Awards in 2.41.4: tiers keep their schedule names
// (SCH 40/80/160), and the detail dialog carries the ladder the Arena card showed.

const at = "2026-03-04T02:00:00Z";
const make = (awarded: [boolean, boolean, boolean], over: Partial<Achievement> = {}): Achievement => ({
  code: "tepat-waktu",
  group: "work",
  name: "On time",
  emoji: "⏰",
  description: "Finish work before the target.",
  unit: "items",
  value: 9,
  tiers: ([40, 80, 160] as const).map((tier, i) => ({
    tier,
    threshold: tier / 4,
    awarded_at: awarded[i] ? at : null,
    held_by: [0.5, 0.12, 0.004][i]!,
    xp: [10, 25, 50][i],
  })),
  hidden: false,
  ...over,
});

describe("old Arena achievements links", () => {
  test("?tab=badges and ?tab=achievements land on Collection > Awards; the Arena's own tabs stay", () => {
    expect(arenaRedirect("badges")).toBe("/collection?tab=awards");
    expect(arenaRedirect("achievements")).toBe(AWARDS_HREF);
    expect(arenaRedirect("xp")).toBeNull();
    expect(arenaRedirect("leaderboard")).toBeNull();
    expect(arenaRedirect(null)).toBeNull();
  });
});

describe("tier labels", () => {
  test("captions, detail lines and filter chips name the schedule, never bronze, silver or gold", () => {
    expect(achievementCaption(make([true, true, false]))).toBe("SCH 80 · 9 / 40");
    expect(achievementCaption(make([true, true, true]))).toBe("SCH 160");
    expect(achievementDetail(make([true, true, false])).more).toEqual(["SCH 80 tier earned."]);
    expect(eventDetail({ code: "hack", name: "Hackday", emoji: "🎯", tier: 40 } as never).more).toEqual([
      "SCH 40 tier earned.",
    ]);
    expect(TIER_OPTIONS.map((option) => option.label)).toEqual(["Not started", "SCH 40", "SCH 80", "SCH 160"]);
    const all = [make([true, true, false]), make([true, false, false]), make([false, false, false])];
    const text = JSON.stringify(all.map((a) => [achievementCaption(a), achievementDetail(a).more]));
    expect(text).not.toMatch(/Bronze|Silver|Gold/);
  });

  test("the tier chip reads the best tier earned, so a one-off SCH 160 is SCH 160", () => {
    const meta = achievementMeta((a) => a.tiers.some((t) => t.awarded_at !== null));
    const oneOff = make([false, false, false], {
      tiers: [{ tier: 160, threshold: 1, awarded_at: at, held_by: 0.1 }],
    });
    expect(meta(oneOff).tier).toBe(3);
    expect(meta(make([true, true, false])).tier).toBe(2);
    expect(meta(make([false, false, false])).tier).toBe(0);
  });
});

describe("tier ladder", () => {
  test("every tier with its threshold, XP, earned date or 'not yet', and the share of people who have it", () => {
    const html = renderToStaticMarkup(<TierLadder achievement={make([true, true, false])} />);
    const rows = html.split('data-testid="tier-row"').slice(1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain("SCH 40");
    expect(rows[0]).toContain("10 items");
    expect(rows[0]).toContain("+10 XP");
    expect(rows[0]).toContain("4 Mar 2026");
    expect(rows[0]).toContain("50% of people have this");
    expect(rows[1]).toContain("SCH 80");
    expect(rows[2]).toContain("SCH 160");
    expect(rows[2]).toContain("40 items");
    expect(rows[2]).toContain("not yet");
    expect(rows[2]).toContain("&lt;1% of people have this");
    expect(html).toContain("9 / 40 items to SCH 160");
    expect(html).toContain('role="progressbar"');
  });

  test("progress: to the next tier, every tier done, or the day a one-off was earned", () => {
    expect(ladderProgress(make([false, false, false]))).toEqual({ percent: 90, text: "9 / 10 items to SCH 40" });
    expect(ladderProgress(make([true, true, true]))).toEqual({ percent: 100, text: "All tiers earned · 9 items" });
    const oneOff = make([false, false, false], { tiers: [{ tier: 40, threshold: 1, awarded_at: at, held_by: 0 }] });
    expect(ladderProgress(oneOff)).toEqual({ percent: 100, text: "Earned 4 Mar 2026" });
    expect(heldShare(0)).toBe("0%");
    expect(heldShare(0.004)).toBe("<1%");
  });

  test("a secret not yet found hides its thresholds and progress; once earned it shows them", () => {
    const secret = make([false, false, false], { hidden: true, name: "???", description: "A hint" });
    const masked = renderToStaticMarkup(<TierLadder achievement={secret} />);
    expect(masked).toContain("SCH 40");
    expect(masked).not.toContain("10 items");
    expect(masked).not.toContain('role="progressbar"');
    expect(ladderProgress(secret)).toBeNull();
    const found = renderToStaticMarkup(
      <TierLadder achievement={{ ...secret, tiers: make([true, false, false]).tiers }} />,
    );
    expect(found).toContain("10 items");
    expect(found).toContain("9 / 20 items to SCH 80");
  });
});

describe("profile pins", () => {
  const pins = (codes: string[], over: Partial<ProfilePins> = {}): ProfilePins => ({
    codes,
    max: 3,
    isDefault: false,
    held: new Set(["a", "b", "c", "d"]),
    ready: true,
    pending: false,
    failed: false,
    toggle: () => {},
    ...over,
  });
  test("a fourth pin is blocked with a reason; a pinned one can always be unpinned", () => {
    expect(pinBlocker(pins(["a", "b"]), "c")).toBeNull();
    expect(pinBlocker(pins(["a", "b", "c"]), "d")).toBe("You can pin 3. Unpin one first to make room.");
    expect(pinBlocker(pins(["a", "b", "c"]), "a")).toBeNull();
    expect(pinBlocker(pins([], { ready: false }), "a")).toBe("Your pins are still loading.");
  });
});
