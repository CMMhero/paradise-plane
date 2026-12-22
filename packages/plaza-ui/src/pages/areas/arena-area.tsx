import { AchievementList } from "../../components/achievements/achievement-list";
import { TabbedPage } from "../../components/ui/tabbed-page";
import { LeaderboardPage } from "../leaderboard";
import { XpPage } from "../xp-page";

/** Arena: everything that scores finished work. */
export function ArenaArea() {
  return (
    <TabbedPage
      title="Arena"
      tabs={[
        { key: "xp", label: "XP", feature: "arena", content: <XpPage /> },
        { key: "leaderboard", label: "Leaderboard", feature: "arena", content: <LeaderboardPage /> },
        { key: "badges", label: "Achievements", feature: "arena", content: <AchievementList /> },
      ]}
    />
  );
}
