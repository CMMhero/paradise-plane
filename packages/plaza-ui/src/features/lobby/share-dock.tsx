import { objectById, roomById, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import { Maximize2, Square, X } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { shareController, useShareLocal } from "./share";
import { ShareScreen } from "./share-screen";
import { allShares, setShareDock, subscribeShare, useShare, useShareDock } from "./share-store";

/**
 * The share's corner of the stage: the mini player (the shared screen while you walk round the
 * meeting room; it closes when you leave the room or the share ends) and, while you present, the
 * "You are sharing" bar with Stop and any take-over ask, which stays whatever panel is open.
 * Mounting it starts the tab's share controller, so people in the meeting room see a share on the
 * wall without opening anything.
 */
export function ShareDock({
  room,
  bottom,
  right = "0.75rem",
  onOpen,
}: {
  room: LobbyRoomId;
  /** Space kept free for the action bar under it. */
  bottom: string;
  /** Space kept free on the right: the docked side panel, so the "You are sharing" bar stays in sight. */
  right?: string;
  onOpen: (object: RoomObject) => void;
}) {
  const local = useShareLocal();
  // Right of the watch dock, so both can be open.
  const dock = useShareDock();
  const heard = useShare(dock?.object ?? "");
  const live = useSyncExternalStore(subscribeShare, () => allShares()[0]?.state ?? null);
  const stale = dock !== null && dock.room !== room;
  const idle = dock !== null && !heard?.state.sid;

  useEffect(() => {
    if (stale || idle) setShareDock(null);
  }, [stale, idle]);

  const presenting = local.phase === "presenting" && live?.sid === local.sid;
  const object = dock && !stale && !idle ? objectById(roomById(room), dock.object) : null;
  if (!presenting && local.phase !== "asking" && !object) return null;

  return (
    <div
      data-lobby-app
      className="pointer-events-none absolute z-20 flex w-72 max-w-[calc(100%-1.5rem)] flex-col gap-2"
      style={{ bottom, right }}
    >
      {(presenting || local.phase === "asking") && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex flex-col gap-2 rounded-xl bg-surface-1 p-2 shadow-overlay-200"
        >
          <div className="flex items-center gap-2">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-danger-primary motion-safe:animate-pulse" />
            <p className="min-w-0 flex-1 truncate text-12 font-medium">
              {local.phase === "asking"
                ? "Waiting to take over…"
                : local.paused
                  ? "You are sharing (paused)"
                  : "You are sharing"}
            </p>
            <Button size="xs" variant="destructive" onClick={() => shareController().stop()}>
              <Square aria-hidden /> {local.phase === "asking" ? "Cancel" : "Stop"}
            </Button>
          </div>
          {presenting && live?.request && (
            <div className="flex flex-wrap items-center gap-1">
              <p className="min-w-0 flex-1 text-12">{live.request.name} asks to take over.</p>
              <Button size="xs" onClick={() => shareController().answer(true)}>
                Hand over
              </Button>
              <Button size="xs" variant="outline" onClick={() => shareController().answer(false)}>
                Keep
              </Button>
            </div>
          )}
        </div>
      )}
      {object && dock && (
        <div
          role="region"
          aria-label="Shared screen mini player"
          className="pointer-events-auto flex flex-col gap-2 rounded-xl bg-surface-1 p-2 shadow-overlay-200"
        >
          <div className="flex items-center gap-1">
            <p className="min-w-0 flex-1 truncate text-12 font-medium">
              <span aria-hidden>🖥️ </span>
              {heard?.state.presenter_name ?? "Shared screen"}
            </p>
            <Hint label="Open the Share panel">
              <Button
                variant="ghost"
                size="icon-xs"
                className="pointer-coarse:size-11"
                aria-label="Open the Share panel"
                onClick={() => onOpen(object)}
              >
                <Maximize2 aria-hidden />
              </Button>
            </Hint>
            <Hint label="Close the mini player">
              <Button
                variant="ghost"
                size="icon-xs"
                className="pointer-coarse:size-11"
                aria-label="Close the mini player"
                onClick={() => setShareDock(null)}
              >
                <X aria-hidden />
              </Button>
            </Hint>
          </div>
          <ShareScreen object={dock.object} compact />
        </div>
      )}
    </div>
  );
}
