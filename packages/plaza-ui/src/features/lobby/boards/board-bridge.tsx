import { useEffect, useSyncExternalStore } from "react";
import { useFeatures } from "../../../hooks/use-features";
import { useMe } from "../../../hooks/use-me";
import { useHostLobbyTools } from "../../../host-lobby-tools";
import { fetchPeople } from "../../../pages/leaderboard/api";
import { fetchFocus } from "../../focus/focus-api";
import { FOCUS_KEY, focusQueries } from "../../focus/use-focus";
import { boardFeed, type BoardKey, type BoardSlot, type BoardSources } from "./board-feed";

/**
 * Tells the board feed who is signed in and where each board's data comes from: Plaza's own API
 * for the leaderboard and the focus timer, the host's lobby tools for the rest. Mounted once by
 * the lobby page; renders nothing.
 */
export function BoardFeedBridge() {
  const tools = useHostLobbyTools();
  const features = useFeatures();
  const sub = useMe().data?.sub ?? null;
  const arena = features.isOn("arena");
  const focus = features.isOn("focus");

  useEffect(() => {
    if (!sub) {
      boardFeed.setSources(null, {});
      return;
    }
    const sources: BoardSources = {
      leaderboard: arena ? () => fetchPeople(null) : null,
      // The focus page and chip share this cache, so a timer started there shows at once.
      focus: focus
        ? () => focusQueries.fetchQuery({ queryKey: FOCUS_KEY, queryFn: fetchFocus, staleTime: 30_000 })
        : null,
      myWork: tools?.myWork ?? null,
      announcements: tools?.announcements ?? null,
      stickies: tools?.stickies ?? null,
      quickLinks: tools?.quickLinks ?? null,
      changelog: tools?.changelog ? () => tools.changelog!(1) : null,
      inbox: tools?.inboxCount ?? null,
    };
    boardFeed.setSources(`${sub}|${tools?.account ?? ""}`, sources);
  }, [sub, arena, focus, tools]);

  return null;
}

const subscribe = (listener: () => void) => boardFeed.subscribe(listener);

/** A board's slot for a panel: re-renders on every change and keeps the board fresh while shown. */
export function useBoard<K extends BoardKey>(key: K): BoardSlot<K> {
  const slot = useSyncExternalStore(
    subscribe,
    () => boardFeed.peek(key),
    () => boardFeed.peek(key),
  );
  useEffect(() => {
    boardFeed.touch(key);
    const id = setInterval(() => boardFeed.touch(key), 15_000);
    return () => clearInterval(id);
  }, [key]);
  return slot;
}
