import { objectById, roomById, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import { Maximize2, X } from "lucide-react";
import { useEffect } from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { WatchScreen } from "./watch-screen";
import { setWatchDock, useWatch, useWatchDock } from "./watch-store";

/**
 * The docked mini player: a TV's video in the corner of the stage while you walk around. It
 * belongs to one room; changing room (a door, the lift, the room picker) closes it, and so does
 * the TV going idle, so audio never follows you out.
 */
export function WatchDock({
  room,
  bottom,
  onOpen,
}: {
  room: LobbyRoomId;
  /** Space kept free for the action bar under it. */
  bottom: string;
  onOpen: (object: RoomObject) => void;
}) {
  const dock = useWatchDock();
  const heard = useWatch(dock?.object ?? "");
  const stale = dock !== null && dock.room !== room;
  const idle = dock !== null && !heard?.state.current;

  useEffect(() => {
    if (stale || idle) setWatchDock(null);
  }, [stale, idle]);

  if (!dock || stale || idle) return null;
  const object = objectById(roomById(room), dock.object);
  if (!object) return null;
  const current = heard?.state.current;
  return (
    <div
      data-lobby-app
      role="region"
      aria-label="Mini player"
      className="pointer-events-auto absolute left-3 z-20 flex w-72 max-w-[calc(100%-1.5rem)] flex-col gap-2 rounded-xl bg-surface-1 p-2 shadow-overlay-200"
      style={{ bottom }}
    >
      <div className="flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-12 font-medium">
          <span aria-hidden>📺 </span>
          {current?.title ?? "Watching together"}
        </p>
        <Hint label="Open the Watch panel">
          <Button
            variant="ghost"
            size="icon-xs"
            className="pointer-coarse:size-11"
            aria-label="Open the Watch panel"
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
            onClick={() => setWatchDock(null)}
          >
            <X aria-hidden />
          </Button>
        </Hint>
      </div>
      <WatchScreen object={dock.object} compact />
    </div>
  );
}
