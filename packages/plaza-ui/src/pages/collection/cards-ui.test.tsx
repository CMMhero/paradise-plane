import type { SeasonTrophy } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { elbow, gateValve } from "../../components/cards/fixtures";
import { newPacks, packToastTitle } from "../../components/cards/pack-toaster";
import { packsLabel } from "../../components/cards/open-packs-cta";
import type { CardsMe } from "../../lib/cards-api";
import { CoverPicker } from "./cover-picker";
import { Pocket } from "./pocket";
import {
  achievementCounts,
  achievementSections,
  awardEntries,
  awardMeta,
  eventAchievements,
  pinCodeOf,
} from "./book-sections";
import { quarterLabel, trophyView } from "./trophy-shelf";

const covers: CardsMe["covers"] = [
  { id: "bara", name: "Bara", unlocked: true, requirement: "Free" },
  { id: "leather", name: "Leather", unlocked: false, requirement: "Reach level 10" },
  { id: "gold", name: "Gold", unlocked: false, requirement: "Coming with Wrapped" },
];

describe("covers", () => {
  const picker = (extra: Partial<React.ComponentProps<typeof CoverPicker>> = {}) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <CoverPicker covers={covers} selected="bara" onPick={() => {}} {...extra} />
      </QueryClientProvider>,
    );

  test("every cover is a tile with its real cover drawn; a locked one is dimmed, says what unlocks it and stays tappable", () => {
    const html = picker();
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*data-cover="bara"/);
    expect(html).toMatch(/<button[^>]*data-cover="leather"[^>]*data-locked="true"/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*data-cover="leather"/);
    expect(html.match(/data-preview="cover"/g)).toHaveLength(3);
    expect(html).toContain("Reach level 10");
    expect(html).toContain("Coming with Wrapped");
    // Only the unlocked, unused cover would get a one-tap Use; here the only unlocked one is in use.
    expect(html).not.toContain("tcg-cover-use");
  });

  test("a failed pick shows its message", () => {
    expect(picker({ error: "That cover is still locked." })).toContain("still locked");
  });
});

describe("pockets", () => {
  test("an owned card shows the card with its finish and a count; a missing one shows number and silhouette", () => {
    const own = renderToStaticMarkup(
      <Pocket
        slot={{
          key: "a",
          card: gateValve,
          finish: "special",
          owned: { card_id: gateValve.id, finish: "special", count: 2, first_at: "", serials: [12, 7], editions: [] },
        }}
        total={412}
        onInspect={() => {}}
      />,
    );
    expect(own).toContain('data-slot-state="owned"');
    expect(own).toContain("SE 07/50");
    expect(own).toContain("×2");
    const missing = renderToStaticMarkup(
      <Pocket slot={{ key: "b", card: elbow, finish: "standard", owned: null }} total={412} onInspect={() => {}} />,
    );
    expect(missing).toContain('data-slot-state="missing"');
    expect(missing).toContain("014/412");
    expect(missing).toContain("/public/cards/art/elbow-cs.webp");
    expect(missing).not.toContain("tcg-card");
  });

  test("an empty pocket for a finish names the finish", () => {
    const html = renderToStaticMarkup(
      <Pocket slot={{ key: "c", card: elbow, finish: "foil", owned: null }} total={412} onInspect={() => {}} />,
    );
    expect(html).toContain("FOIL");
  });
});

describe("trophy shelf", () => {
  const trophy = (over: Partial<SeasonTrophy>): SeasonTrophy => ({
    season: "2026-Q3",
    kind: "person",
    place: 1,
    score: 1234,
    division: null,
    awarded_at: "2026-10-01T00:00:00+07:00",
    ...over,
  });

  test("gold, silver and bronze cups for places 1 to 3, a pink one for the division", () => {
    expect(trophyView(trophy({ place: 1 })).tone).toBe("gold");
    expect(trophyView(trophy({ place: 2 })).tone).toBe("silver");
    expect(trophyView(trophy({ place: 3 })).tone).toBe("bronze");
    expect(trophyView(trophy({ kind: "division" })).tone).toBe("division");
    expect(trophyView(trophy({ place: 1 })).detail).toBe("Q3 2026 · 1,234 XP");
    expect(quarterLabel("2026-Q4")).toBe("Q4 2026");
  });

  const tier = (awarded: boolean, value = 40) => ({
    tier: value,
    threshold: 1,
    awarded_at: awarded ? "2026-01-01" : null,
    held_by: 0,
  });
  const achievement = (code: string, held: boolean) =>
    ({
      code,
      group: "work",
      name: code,
      emoji: "x",
      description: "",
      unit: "",
      value: 0,
      hidden: false,
      tiers: [tier(held)],
    }) as never;

  test("the awards list the shelf oldest season first, then achievements (earned, event, the rest), season rewards", () => {
    const entries = awardEntries(
      [trophy({ season: "2026-Q3" }), trophy({ season: "2026-Q2", place: 2 })],
      [{ code: "crown", name: "Crown", emoji: "👑", tier: 160 } as never],
      [achievement("late", false), achievement("early", true)],
      [{ season: "2026-Q2", reward: "border", label: "Top 10 ring", rank: 4 } as never],
    );
    expect(entries.map((entry) => entry.key)).toEqual([
      "trophy:2026-Q2:person",
      "trophy:2026-Q3:person",
      "achievement:early",
      "event:crown",
      "achievement:late",
      "reward:2026-Q2:border",
    ]);
    expect(entries.map((entry) => awardMeta(entry).category)).toEqual([
      "trophies",
      "trophies",
      "work",
      "event",
      "work",
      "season_rewards",
    ]);
    expect(awardMeta(entries[0]!)).toMatchObject({ name: "Runner-up", owned: true, tier: null });
    expect(awardMeta(entries[3]!)).toMatchObject({ name: "Crown", owned: true, tier: 3 });
    expect(awardMeta(entries[4]!).owned).toBe(false);
  });

  test("badges and achievements are one list: a catalog badge is its achievement once, an event badge joins as Event", () => {
    const badges = [
      // A catalog tier the person holds: already the "early" achievement, never a second tile.
      { code: "early", name: "early", emoji: "x", tier: 40 },
      // An event badge held at two tiers (or sent twice): one tile at the best tier.
      { code: "hackday", name: "Hackday", emoji: "🎯", tier: 40 },
      { code: "hackday", name: "Hackday", emoji: "🎯", tier: 80 },
    ] as never[];
    const achievements = [achievement("early", true), achievement("late", false)];
    const entries = awardEntries([], badges, achievements, []);
    expect(entries.map((entry) => entry.key)).toEqual(["achievement:early", "event:hackday", "achievement:late"]);
    const event = entries[1]!;
    expect(event.kind === "event" && event.badge.tier).toBe(80);
    expect(new Set(entries.map((entry) => entry.key)).size).toBe(entries.length);
    expect(eventAchievements(badges, achievements).map((badge) => badge.code)).toEqual(["hackday"]);
    const counts = achievementCounts(badges, achievements);
    expect(counts).toEqual({ earned: 1, total: 2, events: 1 });
  });

  test("achievements sit under their group headings (catalog order), event ones last; pins mark what is pinned", () => {
    const games = { ...(achievement("golf", true) as object), group: "games" } as never;
    const achievements = [achievement("late", false), games, achievement("early", true)];
    const badges = [{ code: "hackday", name: "Hackday", emoji: "🎯", tier: 80 }] as never[];
    const entries = awardEntries([], badges, achievements, []);
    const sections = achievementSections(entries, achievements, 1);
    expect(sections.map((section) => [section.key, section.title, section.count])).toEqual([
      ["achievements-work", "Work and streaks", "1/2"],
      ["achievements-games", "Games", "1/1"],
      ["achievements-event", "Events", "1"],
    ]);
    expect(sections[0]!.items.map((entry) => entry.key)).toEqual(["achievement:early", "achievement:late"]);
    expect(sections[2]!.items.map((entry) => entry.key)).toEqual(["event:hackday"]);
    expect(entries.map(pinCodeOf)).toEqual(["golf", "early", "hackday", "late"]);
    expect(entries.map((entry) => awardMeta(entry, ["early", "hackday"]).pinned)).toEqual([false, true, true, false]);
  });
});

describe("pack call to action and toast", () => {
  test("the button says how many packs wait", () => {
    expect(packsLabel(3)).toBe("Open packs (3)");
  });

  test("the toast fires only for packs not seen before", () => {
    const packs = [{ id: "a" }, { id: "b" }];
    expect(newPacks(null, packs)).toEqual([]);
    expect(newPacks(["a"], packs)).toEqual([{ id: "b" }]);
    expect(newPacks(["a", "b", "c"], packs)).toEqual([]);
    // One opened and one gained between two looks: the count is the same, the gain still shows.
    expect(newPacks(["a", "c"], packs)).toEqual([{ id: "b" }]);
  });

  test("only a level pack says Level up", () => {
    const from = (...sources: (string | null)[]) => packToastTitle(sources.map((source) => ({ source })));
    expect(from("level")).toBe("Level up! You got a pack");
    expect(from("level", "premium_level")).toBe("Level up! You got 2 packs");
    expect(from(null)).toBe("Level up! You got a pack");
    expect(from("daily")).toBe("Daily pack claimed");
    expect(from("season")).toBe("Season reward! You got a pack");
    expect(from("admin")).toBe("A gift! You got a pack");
    expect(from("something-new")).toBe("You got a pack");
    expect(from("daily", "season")).toBe("You got 2 packs");
  });
});
