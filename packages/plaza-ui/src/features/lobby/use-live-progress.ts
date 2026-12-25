import type { LobbyMe } from "@plaza/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { fetchLobbyMe } from "./lobby-api";
import { lobbySession } from "./use-lobby-session";
import { LOBBY_ME_KEY } from "./use-lobby";

/** In the lobby, how often to look for new XP and unlocks. React Query stops this while the tab is hidden. */
export const PROGRESS_EVERY_MS = 30_000;

/** Everything that can change when you earn XP: refetched (only what is on screen) once it does. */
const FOLLOWS_XP = new Set([
  "achievements",
  "cards",
  "collection",
  "leaderboard",
  "packs",
  "profiles",
  "streaks",
  "xp",
]);
const LOBBY_FOLLOWS = new Set(["inventory", "showcase"]);

/** Whether a query shows something XP can change. */
export const followsProgress = (key: readonly unknown[]): boolean =>
  FOLLOWS_XP.has(String(key[0])) || (key[0] === "lobby" && LOBBY_FOLLOWS.has(String(key[1])));

/** Changes when XP, the level, the season or what is locked changes. */
export const progressMark = ({ unlocks, season }: Pick<LobbyMe, "unlocks" | "season">): string =>
  [unlocks?.xp, unlocks?.level, season, unlocks?.locked.map((part) => `${part.field}:${part.value}`).join()].join("|");

/**
 * Keeps the lobby current without a reload: polls your XP and unlocks, hands them to the session
 * (the Look panel, the wardrobe) and, when they changed, refetches what depends on them (packs,
 * Collection, inventory, achievements). The unlock toast reads the same query, so it comes along.
 */
export function useLiveProgress() {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: LOBBY_ME_KEY,
    queryFn: fetchLobbyMe,
    refetchInterval: PROGRESS_EVERY_MS,
    // The page opens on the session's own answer, seconds old at most: not asked for again on the way in.
    staleTime: PROGRESS_EVERY_MS / 2,
  });
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!data) return;
    const mark = progressMark(data);
    const before = seen.current;
    if (mark === before) return;
    seen.current = mark;
    lobbySession().adoptProgress(data);
    if (before !== null) void client.invalidateQueries({ predicate: (query) => followsProgress(query.queryKey) });
  }, [client, data]);
}
