import { floorOf, roomsByFloor, type LobbyRoomDef, type LobbyRoomId } from "@plaza/contracts";
import { ChevronDown } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { withKey } from "./shortcuts";

type Props = {
  current: LobbyRoomId;
  /** People in each room, from the directory. Missing until it arrives. */
  counts: Partial<Record<LobbyRoomId, number>>;
  onPick: (room: LobbyRoomId) => void;
};

/**
 * The rooms as big rows, easy to hit with a thumb, grouped by floor (your floor first). A full
 * room cannot be picked. Picking a room on another floor goes straight there, like the lift.
 */
export function RoomPicker({ current, counts, onPick }: Props) {
  const here = floorOf(current);
  const floors = roomsByFloor().sort((a, b) => Number(b.floor.id === here) - Number(a.floor.id === here));
  return (
    <section aria-label="Rooms" className="flex flex-col gap-3">
      {floors.map(({ floor, rooms }) => (
        <div key={floor.id} className="flex flex-col gap-2">
          <h2 id={`rooms-${floor.id}`} className="px-1 text-12 font-medium text-secondary">
            {floor.name}
            {floor.id === here ? " · this floor" : ""}
          </h2>
          <ul aria-labelledby={`rooms-${floor.id}`} className="flex flex-col gap-2">
            {rooms.map((room) => {
              const count = counts[room.id];
              const here = room.id === current;
              const full = !here && count !== undefined && count >= room.capacity;
              return (
                <li key={room.id}>
                  <Button
                    variant="ghost"
                    disabled={here || full}
                    aria-current={here ? "location" : undefined}
                    onClick={() => onPick(room.id)}
                    className={cn(
                      "h-auto min-h-14 w-full justify-start gap-3 rounded-lg bg-layer-1 px-3 py-2 text-left font-regular whitespace-normal max-sm:h-auto max-sm:min-h-14",
                      here ? "ring-2 ring-accent-strong" : "hover:bg-layer-transparent-hover disabled:opacity-60",
                    )}
                  >
                    <span aria-hidden className="w-8 shrink-0 text-center text-24">
                      {room.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-14 font-medium">{room.name}</span>
                      <span className="block truncate text-12 text-secondary">{room.blurb}</span>
                    </span>
                    <span className="text-right text-12 text-secondary tabular-nums">
                      {count ?? "–"}/{room.capacity}
                      <span className="block font-medium text-primary">
                        {here ? "You're here" : full ? "Full" : "Join"}
                      </span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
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
    <Popover open={open} onOpenChange={onOpenChange}>
      <Hint label={hints ? withKey("Switch room", "rooms") : "Switch room"}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            aria-label={label}
            aria-keyshortcuts="R"
            className="pointer-events-auto h-auto min-h-9 max-w-full min-w-0 shrink gap-1 rounded-full bg-surface-1/90 py-1.5 pr-2 pl-3 text-12 font-medium text-primary shadow-overlay-100 hover:bg-surface-1 aria-expanded:bg-surface-1 max-sm:h-auto max-sm:min-h-9 max-sm:min-w-0 pointer-coarse:min-h-11"
          >
            <span aria-hidden className="min-w-0 truncate">
              {room.emoji} {room.name} ·{" "}
              <span className="tabular-nums">
                {count}/{room.capacity}
              </span>
            </span>
            <ChevronDown aria-hidden className={cn("size-3.5 opacity-70 transition-transform", open && "rotate-180")} />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent
        align="start"
        className="max-h-[min(32rem,70dvh)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto p-2"
        onOpenAutoFocus={(event) => {
          // Into the list, on the first room you can pick, so the keyboard lands somewhere useful.
          event.preventDefault();
          const target = event.currentTarget as HTMLElement | null;
          target?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
        }}
        // Closing hands the keys back to the room (the lobby page focuses it), not to this chip.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <RoomPicker current={current} counts={counts} onPick={onPick} />
      </PopoverContent>
    </Popover>
  );
}
