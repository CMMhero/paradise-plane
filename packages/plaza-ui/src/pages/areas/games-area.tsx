import type { ReactNode } from "react";
import { TabbedPage } from "../../components/ui/tabbed-page";
import { GAMES_TABS } from "../../data/destinations";
import { GamesPage } from "../games/games-page";
import { SapLabPage } from "../sap-lab";

/** One body per tab of `GAMES_TABS` (the host's command palette lists the same tabs). */
const BODY: Record<(typeof GAMES_TABS)[number]["key"], ReactNode> = {
  daily: <GamesPage />,
  "sap-lab": <SapLabPage />,
};

/** Games: the daily puzzles and the SAP Lab. */
export function GamesArea() {
  return <TabbedPage title="Games" tabs={GAMES_TABS.map((tab) => ({ ...tab, content: BODY[tab.key] }))} />;
}
