import {
  COIN_GAME_XP,
  COIN_WORK_XP,
  DAILY_ITEM_EVERY,
  LEVEL_COINS,
  MONTH_GOALS,
  presenceRules,
  WEEK_FIRST_COINS,
  WEEK_ITEM_XP,
  WORK_WEEK_COINS,
} from "@plaza/contracts";
import { useState, type ReactNode } from "react";
import { Button } from "../components/ui/button";
import { Section } from "../components/ui/card";

const { lobbyMinutes, lobbyDaily } = presenceRules(true);
const levels = Object.keys(LEVEL_COINS).join(", ");
const coins = Object.values(LEVEL_COINS).join(", ");

/** Every source of card packs and item packs. `docs/balance.md` has the same table. */
export const PACK_SOURCES: readonly { from: string; cards: string; items: string }[] = [
  { from: "Most levels", cards: "1 standard, a random category", items: "-" },
  { from: "Levels 5, 15, 25 and so on", cards: "1 premium", items: "1, a random kind" },
  { from: "Levels 10, 20, 30 and so on", cards: "1 deluxe", items: "2 different kinds" },
  { from: "100 or 400 finished items, 50 or 200 on time, 10 or 40 of the heaviest", cards: "-", items: "1 or 2" },
  { from: "40 items on time in a row, 50 for other departments", cards: "-", items: "1 each" },
  { from: "All 7 SAP Lab tracks, 500 daily games won", cards: "-", items: "1 each" },
  {
    from: "Daily pack",
    cards: "1 a day, better on day 7 and 30 of a streak",
    items: `1 on every ${DAILY_ITEM_EVERY}th day`,
  },
  { from: "Season, 1st place", cards: "1 God Pack", items: "all 3 kinds" },
  { from: "Season, 2nd place", cards: "2 premium", items: "2 different kinds" },
  { from: "Season, 3rd place", cards: "1 premium", items: "2 different kinds" },
  { from: "Season, 4th to 10th place", cards: "1 premium", items: "1, a random kind" },
  { from: "Season, everybody else with work XP", cards: "1 standard", items: "-" },
  { from: "Item shop", cards: "-", items: "for coins" },
  { from: "Gifts from an admin", cards: "any", items: "any" },
];

/** What each number on the boards counts, in plain words. */
export const BOARD_RULES: readonly { name: string; counts: string }[] = [
  { name: "People, My division, Departments, Classes", counts: "Work XP of the season. Games and packs do not count." },
  { name: "Divisions", counts: "Work XP of the season, divided by the active people in the division." },
  { name: "Level", counts: "Level XP of the year: work, achievements, half of game XP, packs and the weekly bonus." },
  { name: "Achievements", counts: "Points for each tier: bronze 5, silver 10, gold 20." },
  { name: "Daily games", counts: "Games won, not XP." },
  { name: "Collection, Streaks, Mini golf", counts: "Card book slots, office days in a row, rounds finished." },
];

const Block = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1">
    <h3 className="text-13 font-semibold">{name}</h3>
    {children}
  </div>
);

/** The rules behind levels, coins, packs and boards, closed until somebody wants to read them. */
export function XpRulesGuide() {
  const [open, setOpen] = useState(false);
  return (
    <Section title="How it works">
      <Button
        variant="outline"
        size="sm"
        className="self-start max-sm:h-11"
        aria-expanded={open}
        onClick={() => setOpen((on) => !on)}
      >
        {open ? "Hide the rules" : "Read the rules"}
      </Button>
      {open && (
        <div className="mt-2 flex flex-col gap-4 text-13 text-secondary" data-testid="xp-rules">
          <Block name="The idea">
            <p>
              Your own finished work pays the most. Games, visits and clicks pay a little, and doing the same thing
              twice pays nothing more. The same rule counts for old work and new work.
            </p>
          </Block>
          <Block name="Approving">
            <p>
              Approving somebody else&apos;s item always gives XP, at least 1, also with one click and also when you
              approve many in a row. A note on what you checked gives 10% of the item&apos;s weight, and a real review
              first gives up to 17%. Sending an item back with a reason works the same way. You get it once per item,
              and nothing for your own items.
            </p>
          </Block>
          <Block name="Level">
            <p>
              Work XP counts in full and game XP counts half. The first three finished items of a week add{" "}
              {WEEK_ITEM_XP.join(", ")} XP. Levels start again on 1 January, and what you unlocked stays yours.
            </p>
          </Block>
          <Block name="Coins">
            <ul className="flex list-disc flex-col gap-0.5 pl-4">
              <li>
                Work: 1 per {COIN_WORK_XP} XP. Daily games: 1 per {COIN_GAME_XP} XP.
              </li>
              <li>The first finished item of a week: {WEEK_FIRST_COINS}.</li>
              <li>
                Weeks in a row with work: {WORK_WEEK_COINS.four} after 4, {WORK_WEEK_COINS.eight} after 8, then{" "}
                {WORK_WEEK_COINS.more} every 4 weeks.
              </li>
              <li>
                A month with {MONTH_GOALS.map((goal) => goal.xp).join(", ")} XP of your own items:{" "}
                {MONTH_GOALS.map((goal) => goal.coins).join(", ")}, each step once.
              </li>
              <li>
                Levels {levels}: {coins}, once a year.
              </li>
              <li>
                Every 7th visit day: 1. Lobby: 1 per {lobbyMinutes} active minutes, {lobbyDaily} a day. Packs can hold a
                few more.
              </li>
            </ul>
          </Block>
          <Block name="Where packs come from">
            <div className="overflow-x-auto">
              <table className="w-full min-w-md text-12">
                <thead>
                  <tr className="text-left">
                    <th className="py-1 pr-3 font-medium">From</th>
                    <th className="py-1 pr-3 font-medium">Card packs</th>
                    <th className="py-1 font-medium">Item packs</th>
                  </tr>
                </thead>
                <tbody>
                  {PACK_SOURCES.map((row) => (
                    <tr key={row.from} className="align-top">
                      <td className="py-1 pr-3 text-primary">{row.from}</td>
                      <td className="py-1 pr-3">{row.cards}</td>
                      <td className="py-1">{row.items}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              An item counts from 3 XP, so duplicates and tiny splits bring no pack. The category and the kind are
              picked for you, and a level never repeats the category before it. Most item packs come from the shop, for
              coins.
            </p>
          </Block>
          <Block name="Leaderboards">
            <ul className="flex flex-col gap-0.5">
              {BOARD_RULES.map((rule) => (
                <li key={rule.name}>
                  <span className="font-medium text-primary">{rule.name}:</span> {rule.counts}
                </li>
              ))}
            </ul>
            <p>
              When a lead corrects an item later, the change counts in the season it was made. A season that is over
              keeps its result, and its rewards are paid once.
            </p>
            <p>
              Plaza does not record when somebody changes division. Their past work counts for the division they are in
              today. A trophy keeps the division that won it. Somebody in more than one department is in each of those
              lists, but in one division only.
            </p>
          </Block>
        </div>
      )}
    </Section>
  );
}
