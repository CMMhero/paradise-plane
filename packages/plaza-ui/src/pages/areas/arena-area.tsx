import { useSearchParams } from "react-router";
import { TabbedPage } from "../../components/ui/tabbed-page";
import { Moved } from "../../route-guards";
import { LeaderboardPage } from "../leaderboard";
import { XpPage } from "../xp-page";
import { arenaRedirect } from "./arena-tabs";

/** Arena: everything that scores finished work. Achievements live in the Collection's Awards bookmark. */
export function ArenaArea() {
  const [params] = useSearchParams();
  const moved = arenaRedirect(params.get("tab"));
  if (moved) return <Moved to={moved} />;
  return (
    <TabbedPage
      title="Arena"
      tabs={[
        { key: "xp", label: "XP", feature: "arena", content: <XpPage /> },
        { key: "leaderboard", label: "Leaderboard", feature: "arena", content: <LeaderboardPage /> },
      ]}
    />
  );
}
