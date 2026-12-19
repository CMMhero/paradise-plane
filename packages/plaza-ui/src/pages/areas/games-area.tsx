import { TabbedPage } from "../../components/ui/tabbed-page";
import { GamesPage } from "../games/games-page";
import { SapLabPage } from "../sap-lab";

/** Games: the daily puzzles and the SAP Lab. */
export function GamesArea() {
  return (
    <TabbedPage
      title="Games"
      tabs={[
        { key: "daily", label: "Daily games", feature: "games", content: <GamesPage /> },
        { key: "sap-lab", label: "SAP Lab", feature: "sap-lab", content: <SapLabPage /> },
      ]}
    />
  );
}
