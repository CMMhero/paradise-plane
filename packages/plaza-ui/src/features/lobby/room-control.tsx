import type { LobbyRoomDef } from "@plaza/contracts";
import { ChevronDown, Map as MapIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { keyed } from "./lobby-menu";
import { shortcut } from "./shortcuts";

const KEY = "plaza-lobby-minimap";

function readFolded(fallback: boolean): boolean {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "open" ? false : value === "closed" ? true : fallback;
  } catch {
    return fallback;
  }
}
function saveFolded(folded: boolean) {
  try {
    window.localStorage.setItem(KEY, folded ? "closed" : "open");
  } catch {
    // Only a convenience.
  }
}

export type RoomControlProps = {
  room: LobbyRoomDef;
  /** People in your room right now. */
  count: number;
  /** The panel with the rooms and the map (lobby-map.tsx) is open. */
  open: boolean;
  onToggle: () => void;
  /** Show the key in the tooltip (a keyboard is at hand). */
  hints: boolean;
  /** The small map of this room, folded in under the name; null while something else shows it or needs the space. */
  minimap: ReactNode;
  /** Folded until the person unfolds it (a phone). */
  startFolded: boolean;
};

/**
 * Where you are and the way to anywhere else, top left over the room: the room's name and how many
 * people are in it open the panel with all rooms and the map of the building (M or R too). A
 * minimap of this room hangs under it, folded away or not as this browser left it.
 */
export function RoomControl({ room, count, open, onToggle, hints, minimap, startFolded }: RoomControlProps) {
  const [folded, setFolded] = useState(() => readFolded(startFolded));
  const fold = () => {
    setFolded(!folded);
    saveFolded(!folded);
  };
  const shown = minimap !== null && !folded;
  return (
    <div
      data-room-control
      className="pointer-events-auto flex max-w-full min-w-0 shrink flex-col rounded-[18px] bg-surface-1/95 shadow-overlay-100"
    >
      <div className="flex min-w-0 items-center">
        <Hint label={keyed("Rooms and map", hints ? shortcut("map").label : null)}>
          <Button
            variant="ghost"
            aria-label={`${room.name}, ${count} of ${room.capacity} here. Rooms and map`}
            aria-keyshortcuts="M R"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={onToggle}
            className={cn(
              "h-auto min-h-9 min-w-0 flex-1 justify-start gap-1.5 rounded-[18px] py-1.5 pl-3 text-12 font-medium text-primary max-sm:h-auto max-sm:min-h-9 max-sm:min-w-0 pointer-coarse:min-h-11",
              minimap ? "pr-1" : "pr-3",
            )}
          >
            <MapIcon aria-hidden className="size-4 shrink-0 text-secondary" />
            <span aria-hidden className="min-w-0 truncate">
              {room.name} ·{" "}
              <span className="tabular-nums">
                {count}/{room.capacity}
              </span>
            </span>
          </Button>
        </Hint>
        {minimap && (
          <Hint label={folded ? "Show the minimap" : "Hide the minimap"}>
            <Button
              variant="ghost"
              size="icon"
              aria-label={folded ? "Show the minimap" : "Hide the minimap"}
              aria-expanded={!folded}
              onClick={fold}
              className="size-9 shrink-0 rounded-full max-sm:size-9 pointer-coarse:size-11"
            >
              <ChevronDown
                aria-hidden
                className={cn("size-4 transition-transform motion-reduce:transition-none", shown && "rotate-180")}
              />
            </Button>
          </Hint>
        )}
      </div>
      {shown && <div className="flex justify-center px-1.5 pb-1.5">{minimap}</div>}
    </div>
  );
}
