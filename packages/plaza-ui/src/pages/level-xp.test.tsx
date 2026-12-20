import { levelXpFrom, type BoardPerson } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { GameXpNote } from "../components/games/result-dialog";
import { levelParts, toNextLevel } from "../lib/xp";
import { PeopleList } from "./leaderboard/components/people-list";
import { LevelCard } from "./xp-page";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("level XP on screen", () => {
  const level = levelXpFrom({ work: 0, achievements: 35, games: 20 });

  test("the level card shows the total, the level, what is left and where it came from", () => {
    const shown = text(renderToStaticMarkup(<LevelCard level={level} />));
    expect(shown).toContain("55 level XP");
    expect(shown).toContain("Level 1");
    expect(shown).toContain("35 XP to level 2");
    expect(shown).toMatch(/Work 0 .*Achievements 35 .*Games 20/);
  });

  test("breakdown and next-level text", () => {
    expect(levelParts(level).map((part) => [part.label, part.xp])).toEqual([
      ["Work", 0],
      ["Achievements", 35],
      ["Games", 20],
    ]);
    expect(toNextLevel(levelXpFrom({ work: 10_000_000, achievements: 0, games: 0 }))).toBe("Top level");
  });

  test("a won game shows +N level XP; a win past the cap says so; nothing before a win", () => {
    expect(text(renderToStaticMarkup(<GameXpNote xp={15} />))).toContain("+15 level XP");
    expect(text(renderToStaticMarkup(<GameXpNote xp={0} />))).toContain("today's game XP is used up");
    expect(renderToStaticMarkup(<GameXpNote xp={null} />)).toBe("");
    expect(renderToStaticMarkup(<GameXpNote />)).toBe("");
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
    const shown = text(renderToStaticMarkup(<PeopleList entries={[]} me={me} caption="c" empty="e" level={level} />));
    expect(shown).toContain("Boards rank work XP only");
    expect(shown).toContain("level 1 with 55 level XP");
    expect(text(renderToStaticMarkup(<PeopleList entries={[]} me={me} caption="c" empty="e" />))).not.toContain(
      "level XP",
    );
  });
});
