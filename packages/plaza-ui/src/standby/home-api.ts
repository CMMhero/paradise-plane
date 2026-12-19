import { HOME_MAX_TILES, HomeFeed, SavedHome, type HomeBoard, type WidgetKey } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiJson } from "../features/common/http";
import { addWidget, HOME_BOUNDS, removeWidget } from "./layout";

export const HOME_FEED_KEY = ["home-board"] as const;

export const fetchHome = () => apiJson(HomeFeed, "/boards/home");
export const saveHome = (board: HomeBoard) => apiJson(SavedHome, "/boards/home", { method: "PUT", body: board });
export const resetHome = () => apiJson(SavedHome, "/boards/home", { method: "DELETE" });

/** Your Home layout and its tile data, refreshed every minute like a display. */
export const useHome = () => useQuery({ queryKey: HOME_FEED_KEY, queryFn: fetchHome, refetchInterval: 60_000 });

/** Save or reset, then show the saved layout at once and fetch fresh tile data for it. */
export function useHomeWrite<T>(write: (input: T) => Promise<SavedHome>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: (saved) => {
      client.setQueryData<HomeFeed>(HOME_FEED_KEY, (old) =>
        old ? { ...old, board: saved.board, version: saved.version } : old,
      );
      void client.invalidateQueries({ queryKey: HOME_FEED_KEY });
    },
  });
}

/** Whether a widget is on Home: pinning is nothing more than having a tile of it. */
export const isPinned = (board: HomeBoard | undefined, widget: WidgetKey) =>
  Boolean(board?.tiles.some((t) => t.widget === widget));

/** Home with the widget added, or with every tile of it removed. Null when Home has no room left. */
export function togglePin(board: HomeBoard, widget: WidgetKey): HomeBoard | null {
  if (isPinned(board, widget)) return { ...board, tiles: removeWidget(board.tiles, widget, HOME_BOUNDS) };
  if (board.tiles.length >= HOME_MAX_TILES) return null;
  const tiles = addWidget(board.tiles, widget, HOME_BOUNDS);
  return tiles ? { ...board, tiles } : null;
}
