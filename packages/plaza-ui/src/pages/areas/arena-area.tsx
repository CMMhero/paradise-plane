import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { TabbedPage } from "../../components/ui/tabbed-page";
import { ARENA_TABS } from "../../data/destinations";
import { Moved } from "../../route-guards";
import { LeaderboardPage } from "../leaderboard";
import { XpPage } from "../xp-page";
import { arenaRedirect } from "./arena-tabs";

/** One body per tab of `ARENA_TABS` (the host's command palette lists the same tabs): a new tab cannot be left without one. */
const BODY: Record<(typeof ARENA_TABS)[number]["key"], ReactNode> = {
  leaderboard: <LeaderboardPage />,
  xp: <XpPage />,
};

/** Arena: everything that scores finished work. Achievements live in the Collection's Awards bookmark. */
export function ArenaArea() {
  const [params] = useSearchParams();
  const moved = arenaRedirect(params.get("tab"));
  if (moved) return <Moved to={moved} />;
  return <TabbedPage title="Arena" tabs={ARENA_TABS.map((tab) => ({ ...tab, content: BODY[tab.key] }))} />;
}
