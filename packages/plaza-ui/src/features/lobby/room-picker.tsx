import { floorOf, roomsByFloor, type LobbyRoomDef, type LobbyRoomId } from "@plaza/contracts";
import { ChevronDown } from "lucide-react";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { keyed, LobbyMenu, MenuBody, type MenuSection } from "./lobby-menu";
import { shortcut } from "./shortcuts";

type Props = {
  current: LobbyRoomId;
  /** People in each room, from the directory. Missing until it arrives. */
  counts: Partial<Record<LobbyRoomId, number>>;
  onPick: (room: LobbyRoomId) => void;
};

/** The rooms by floor, your floor first. A full room cannot be picked. */
function roomSections({ current, counts, onPick }: Props): MenuSection[] {
  const here = floorOf(current);
  const floors = roomsByFloor().sort((a, b) => Number(b.floor.id === here) - Number(a.floor.id === here));
  return floors.map(({ floor, rooms }) => ({
    id: floor.id,
    title: `${floor.name}${floor.id === here ? " · this floor" : ""}`,
    items: rooms.map((room) => {
      const count = counts[room.id];
      const you = room.id === current;
      const full = !you && count !== undefined && count >= room.capacity;
      return {
        id: room.id,
        label: room.name,
        detail: room.blurb,
        icon: room.emoji,
        disabled: you || full,
        current: you ? "location" : undefined,
        end: (
          <span className="shrink-0 text-right text-12 text-secondary tabular-nums">
            {you ? (
              <span className="font-medium text-accent-primary">You're here</span>
            ) : (
              <>
                {full && <span className="font-medium text-danger-primary">Full · </span>}
                {count ?? "–"}/{room.capacity}
              </>
            )}
          </span>
        ),
        onPick: () => onPick(room.id),
      };
    }),
  }));
}

/** The rooms as rows with a search box. Picking a room on another floor goes straight there, like the lift. */
export function RoomPicker(props: Props) {
  return <MenuBody label="Rooms" search="Search rooms" sections={roomSections(props)} />;
}

type MenuProps = Props & {
  room: LobbyRoomDef;
  /** People in your room right now. */
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Show the R key in the tooltip (a keyboard is at hand). */
  hints: boolean;
};

/**
 * The room's name chip over the top left of the room, as a button: it opens the rooms with how
 * many people are in each, and picking one walks you there. R opens it too.
 */
export function RoomMenu({ room, count, current, counts, open, onOpenChange, onPick, hints }: MenuProps) {
  const label = `${room.name}, ${count} of ${room.capacity} here. Switch room`;
  return (
    <LobbyMenu
      open={open}
      onOpenChange={onOpenChange}
      hint={keyed("Switch room", hints ? shortcut("rooms").label : null)}
      label="Rooms"
      search="Search rooms"
      keyboard={hints}
      sections={roomSections({ current, counts, onPick })}
    >
      <Button
        variant="ghost"
        aria-label={label}
        aria-keyshortcuts="R"
        className="pointer-events-auto h-auto min-h-9 max-w-full min-w-0 shrink gap-1 rounded-full bg-surface-1/95 py-1.5 pr-2 pl-3 text-12 font-medium text-primary shadow-overlay-100 hover:bg-surface-1 aria-expanded:bg-surface-1 max-sm:h-auto max-sm:min-h-9 max-sm:min-w-0 pointer-coarse:min-h-11"
      >
        <span aria-hidden className="min-w-0 truncate">
          {room.emoji} {room.name} ·{" "}
          <span className="tabular-nums">
            {count}/{room.capacity}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-3.5 opacity-70 transition-transform motion-reduce:transition-none", open && "rotate-180")}
        />
      </Button>
    </LobbyMenu>
  );
}
