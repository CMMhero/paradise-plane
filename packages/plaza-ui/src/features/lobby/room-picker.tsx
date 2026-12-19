import { LOBBY_ROOMS, type LobbyRoomId } from "@plaza/contracts";
import { cn } from "../../lib/utils";

type Props = {
  current: LobbyRoomId;
  /** People in each room, from the directory. Missing until it arrives. */
  counts: Partial<Record<LobbyRoomId, number>>;
  onPick: (room: LobbyRoomId) => void;
};

/** The rooms as a list of big rows, easy to hit with a thumb. A full room cannot be picked. */
export function RoomPicker({ current, counts, onPick }: Props) {
  return (
    <section aria-labelledby="rooms-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5">
      <h2 id="rooms-heading" className="text-16 font-semibold">
        Rooms
      </h2>
      <ul className="flex flex-col gap-2">
        {LOBBY_ROOMS.map((room) => {
          const count = counts[room.id];
          const here = room.id === current;
          const full = !here && count !== undefined && count >= room.capacity;
          return (
            <li key={room.id}>
              <button
                type="button"
                disabled={here || full}
                aria-current={here ? "location" : undefined}
                onClick={() => onPick(room.id)}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-lg border bg-surface-1 px-3 py-2 text-left focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none",
                  here ? "border-accent-strong" : "hover:bg-layer-2 disabled:opacity-60",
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
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
