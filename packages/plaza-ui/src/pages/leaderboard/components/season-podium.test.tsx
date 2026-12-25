import type { BoardDivision, BoardPerson, QuarterInfo, SeasonTrophy } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { DivisionsList } from "./divisions-list";
import { PeopleList } from "./people-list";
import { SeasonPodium, trophySummary } from "./season-podium";

const render = (node: ReactNode) =>
  renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

const person = (over: Partial<BoardPerson>): BoardPerson => ({
  rank: 1,
  sub: "a",
  name: "Ann",
  avatar_url: null,
  division: null,
  xp: 120,
  on_time_rate: 0.5,
  movement: { direction: "same", by: 0 },
  is_me: false,
  ...over,
});

const division = (over: Partial<BoardDivision>): BoardDivision => ({
  rank: 1,
  division: { id: "d1", kode: "LOG", nama: "Logistics", emoji: "🚚" },
  xp: 900,
  member_count: 4,
  score: 225,
  movement: { direction: "up", by: 1 },
  is_mine: false,
  ...over,
});

const season = (over: Partial<QuarterInfo> = {}): QuarterInfo => ({
  id: "2026-Q4",
  start: "2026-09-30T17:00:00.000Z",
  end: "2026-12-31T17:00:00.000Z",
  closed: false,
  current_season_id: "2026-Q4",
  earliest_season_id: "2026-Q3",
  ...over,
});

const NOW = new Date("2026-12-22T05:00:00.000Z");
const noop = () => {};

describe("season podium", () => {
  test("shows the running season live with a countdown, its top three and top division", () => {
    const html = render(
      <SeasonPodium
        season={season()}
        people={[
          person({}),
          person({ sub: "b", name: "Budi", rank: 2, xp: 90, is_me: true, movement: { direction: "up", by: 3 } }),
          person({ sub: "c", name: "Citra", rank: 3, xp: 40 }),
          person({ sub: "d", name: "Dewi", rank: 4, xp: 10 }),
        ]}
        division={division({ is_mine: true })}
        trophies={[]}
        now={NOW}
        onSeason={noop}
      />,
    );
    expect(html).toContain("Live");
    expect(html).toContain("Ends in 10 days");
    expect(html).toContain("Top three people right now");
    for (const name of ["Ann", "Budi", "Citra"]) expect(html).toContain(`Open ${name}&#x27;s profile`);
    expect(html).not.toContain("Dewi");
    expect(html).toContain("Up 3 places");
    expect(html).toContain("Top division");
    expect(html).toContain("Logistics");
    expect(html).toContain("Yours");
  });

  test("a closed season is final and leaves empty steps open", () => {
    const html = render(
      <SeasonPodium
        season={season({ id: "2026-Q3", closed: true, end: "2026-09-30T17:00:00.000Z" })}
        people={[person({})]}
        division={undefined}
        trophies={[]}
        now={NOW}
        onSeason={noop}
      />,
    );
    expect(html).toContain("Final, ended 30 Sept 2026");
    expect(html).not.toContain("Live");
    expect(html.match(/Open spot/g)).toHaveLength(2);
    expect(html).not.toContain("Top division");
  });

  test("an empty season says who takes gold", () => {
    const html = render(
      <SeasonPodium season={season()} people={[]} division={undefined} trophies={[]} now={NOW} onSeason={noop} />,
    );
    expect(html).toContain("The first finished task takes gold.");
  });

  test("summarizes the viewer's trophies", () => {
    const trophy = (kind: SeasonTrophy["kind"], place: SeasonTrophy["place"]): SeasonTrophy => ({
      season: "2026-Q3",
      kind,
      place,
      score: 1,
      division: null,
      awarded_at: "2026-10-01T00:00:00.000Z",
    });
    expect(trophySummary([trophy("person", 1), trophy("person", 1), trophy("person", 3), trophy("division", 1)])).toBe(
      "2 gold, 1 bronze, 1 division",
    );
    expect(trophySummary([])).toBe("");
  });
});

describe("people list", () => {
  test("every row opens a profile, the viewer's row is marked, and there is no hide control", () => {
    const html = render(
      <PeopleList
        entries={[person({}), person({ sub: "b", name: "Budi", rank: 2, is_me: true })]}
        me={person({ sub: "b", name: "Budi", rank: 2, is_me: true })}
        caption="People"
        empty="Nobody yet."
      />,
    );
    expect(html).toContain("Open Ann&#x27;s profile");
    expect(html).toContain("Open Budi&#x27;s profile");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("You");
    expect(html).not.toMatch(/Hide .* from the boards/);
  });

  test("a viewer without a rank gets their line under the list", () => {
    const html = render(
      <PeopleList
        entries={[person({})]}
        me={person({ sub: "me", name: "Mia", rank: null, xp: 0 })}
        caption="People"
        empty="Nobody yet."
      />,
    );
    expect(html).toContain("Your standing");
    expect(html).toContain("No rank yet.");
  });
});

describe("divisions list", () => {
  test("shows XP per member and marks the viewer's division", () => {
    const html = render(<DivisionsList entries={[division({ is_mine: true })]} empty="None." />);
    expect(html).toContain("225");
    expect(html).toContain("XP each");
    expect(html).toContain('aria-current="true"');
  });
});
