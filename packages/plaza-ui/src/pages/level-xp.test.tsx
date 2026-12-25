import { levelXpFrom, type BoardPerson, type XpEvent } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { GameXpIntro, gamePayText, GameXpNote } from "../components/games/game-xp";
import { freshRows, freshXp, levelParts, newestWritten, toNextLevel } from "../lib/xp";
import { PeopleList } from "./leaderboard/components/people-list";
import { GrantRow, HeldItems, LevelCard, RecentGrants } from "./xp-page";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("level XP on screen", () => {
  const level = levelXpFrom({ work: 0, achievements: 35, games: 40, year: 2026 });

  test("the level card shows the total, the level, what is left and where it came from", () => {
    const shown = text(renderToStaticMarkup(<LevelCard level={level} />));
    expect(shown).toContain("55 level XP");
    expect(shown).toContain("Level 5");
    expect(shown).toContain("41 XP to level 6");
    expect(shown).toContain("Half of your game XP counts toward your level");
    expect(shown).toMatch(/Work 0 .*Achievements 35 .*Games, half of 40 20/);
  });

  test("the level card names the year, says it resets on 1 January and shows the peak level", () => {
    const shown = text(renderToStaticMarkup(<LevelCard level={level} peakLevel={7} />));
    expect(shown).toContain("2026 level");
    expect(shown).toContain("starts again on 1 January");
    expect(shown).toContain("highest level, level 7");
  });

  test("breakdown and next-level text", () => {
    expect(levelParts(level).map((part) => [part.label, part.xp])).toEqual([
      ["Work", 0],
      ["Achievements", 35],
      ["Games, half of 40", 20],
    ]);
    expect(toNextLevel(levelXpFrom({ work: 10_000_000, achievements: 0, games: 0 }))).toBe("Top level");
  });

  test("a finished game says what it paid and why, never a limit; nothing before the end", () => {
    const shown = text(renderToStaticMarkup(<GameXpNote xp={5} pay={{ worth: 5, why: "Solved in 3" }} />));
    expect(shown).toContain("+5 level XP");
    expect(shown).toContain("Solved in 3: 5 XP");
    expect(shown).not.toMatch(/left|limit/);
    const pay = { worth: 6, why: "No mistakes" };
    // A play from before 2.47 keeps what it paid.
    expect(gamePayText({ xp: 2, pay })).toBe("No mistakes: worth 6 XP, paid 2 under the old limit");
    expect(renderToStaticMarkup(<GameXpNote xp={null} pay={null} />)).toBe("");
    expect(renderToStaticMarkup(<GameXpNote />)).toBe("");
    const intro = text(renderToStaticMarkup(<GameXpIntro />));
    expect(intro).toContain("2 to 6 XP for a win, 1 for finishing without one. There is no daily limit");
    expect(intro).toContain("Game XP counts toward your level, and 10 game XP make 1 coin.");
    const halved = text(renderToStaticMarkup(<GameXpIntro rates={{ work: 6, games: 40 }} />));
    expect(halved).toContain("Half of your game XP counts toward your level, and 40 game XP make 1 coin.");
    expect(intro).not.toMatch(/a week|up to/i);
  });

  test("the leaderboard keeps ranking work XP and puts the viewer's level under their line", () => {
    const me: BoardPerson = {
      sub: "u-a",
      name: "Ana",
      avatar_url: null,
      division: null,
      rank: null,
      xp: 0,
      on_time_rate: null,
      movement: { direction: "new", by: 0 },
      is_me: true,
    };
    // PeopleList mounts the cosmetics lookups, which need a query client.
    const withClient = (node: ReactNode) =>
      renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);
    const shown = text(withClient(<PeopleList entries={[]} me={me} caption="c" empty="e" level={level} />));
    expect(shown).toContain("Boards rank work XP only");
    expect(shown).toContain("level 5 with 55 level XP");
    expect(text(withClient(<PeopleList entries={[]} me={me} caption="c" empty="e" />))).not.toContain("level XP");
  });
});

const event = (patch: Partial<XpEvent> & { backfill?: boolean } = {}): XpEvent => {
  const { backfill, ...rest } = patch;
  return {
    kind: "issue",
    xp: 150,
    occurred_at: "2026-12-10T03:00:00Z",
    created_at: "2026-12-10T03:00:05Z",
    counts_this_season: true,
    reason: {
      issue_ref: "PLZ-7",
      issue_name: "Replace the gasket",
      weight: 5,
      basis: "estimate_ai_agreed",
      estimate: null,
      ai: null,
      priority: "high",
      timeliness: "on_time",
      guard: null,
      review: null,
      ...(backfill && { backfill }),
    },
    ...rest,
  };
};

describe("recent XP rows", () => {
  test("show the ref, name, size, factors, amount and whether it counted this season", () => {
    const shown = text(renderToStaticMarkup(<GrantRow event={event()} />));
    for (const part of [
      "PLZ-7",
      "Replace the gasket",
      "Size L",
      "high priority, on time",
      "+150 XP",
      "Counts toward this season",
    ])
      expect(shown).toContain(part);
    expect(text(renderToStaticMarkup(<GrantRow event={event({ counts_this_season: false })} />))).toContain(
      "Not in this season's XP",
    );
  });

  test("are clean rows: a kind chip, the amount last, and no divider lines", () => {
    const html = renderToStaticMarkup(<GrantRow event={event()} />);
    expect(html).toContain("Finished work");
    expect(html).not.toMatch(/divide-|border-[tb]\b/);
    expect(text(html).trim().endsWith("+150 XP")).toBe(true);
  });
});

describe("XP found in packs", () => {
  test("sits among the work items by time, with its pack and what it counts for", () => {
    const packs = [{ pack: "Premium pack", xp: 3, at: "2099-01-01T00:00:00Z" }];
    const shown = text(renderToStaticMarkup(<RecentGrants events={[event()]} packs={packs} />));
    expect(shown).toContain("Found while opening the pack");
    expect(shown).toContain("+3 XP");
    expect(shown).toContain("Counts toward your level only");
    expect(shown.indexOf("Premium pack")).toBeLessThan(shown.indexOf("Replace the gasket"));
    expect(text(renderToStaticMarkup(<RecentGrants events={[]} packs={packs} />))).not.toContain("Nothing yet");
  });

  test("the level card names it once there is some", () => {
    const found = levelXpFrom({ work: 10, achievements: 0, games: 0, packs: 3, year: 2026 });
    expect(levelParts(found).map((part) => part.label)).toEqual(["Work", "Achievements", "Games", "Packs"]);
  });
});

describe("items that paid nothing", () => {
  test("are one quiet line, closed at first", () => {
    const zero = { count: 12, items: [{ ...event({ xp: 0 }), why: "duplicate" as const }] };
    const html = renderToStaticMarkup(<RecentGrants events={[event()]} zero={zero} />);
    expect(text(html)).toContain("12 items paid 0 XP. See why");
    expect(html).toContain('aria-expanded="false"');
    expect(text(html)).not.toContain("Same as an earlier item");
    expect(renderToStaticMarkup(<RecentGrants events={[event()]} zero={{ count: 0, items: [] }} />)).not.toContain(
      "paid 0 XP",
    );
  });
});

describe("waiting XP", () => {
  test("says what each item needs, and is gone when nothing waits", () => {
    const item = { issue_ref: "PLZ-9", issue_name: "Paint the wall", finished_at: "2026-12-10T03:00:00Z" };
    const shown = text(
      renderToStaticMarkup(
        <HeldItems
          items={[
            { ...item, hold: "description", xp: null },
            { ...item, hold: "daily_hours", xp: 40 },
          ]}
        />,
      ),
    );
    expect(shown).toContain("Write what you did in the description");
    expect(shown).toContain("explain it in a comment on the item");
    expect(shown).toContain("40 XP");
    expect(renderToStaticMarkup(<HeldItems items={[]} />)).toBe("");
  });
});

describe("+N XP toast", () => {
  const since = "2026-12-10T03:00:00Z";

  test("adds up the rows written after the mark", () => {
    const found = freshXp(
      freshRows({ recent: [event({ xp: 40 }), event({ xp: 60, created_at: "2026-12-10T03:00:09Z" })] }),
      since,
    );
    expect(found?.xp).toBe(100);
  });

  test("skips rows already announced, backfilled, capped or empty", () => {
    expect(freshXp(freshRows({ recent: [event({ created_at: since })] }), since)).toBeNull();
    expect(freshXp(freshRows({ recent: [event({ backfill: true })] }), since)).toBeNull();
    expect(freshXp(freshRows({ recent: [event({ kind: "capped" })] }), since)).toBeNull();
    expect(freshXp(freshRows({ recent: [event({ xp: -20, kind: "weight_review" })] }), since)).toBeNull();
  });

  test("the mark moves to the newest written row", () => {
    expect(newestWritten(freshRows({ recent: [event(), event({ created_at: "2026-12-11T00:00:00Z" })] }), since)).toBe(
      "2026-12-11T00:00:00Z",
    );
    expect(newestWritten([], since)).toBe(since);
  });
});
