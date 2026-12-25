import { floorOf, roomsByFloor, type LobbyFloorId, type LobbyRoomId } from "@plaza/contracts";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { cn } from "../../lib/utils";
import { RoomIcon } from "./line-icon";

type Props = {
  /** The room the lift is in: its floor is the one you are on. */
  room: LobbyRoomId;
  /** People in each room, from the directory. */
  counts: Partial<Record<LobbyRoomId, number>>;
  onPick: (floor: LobbyFloorId) => void;
  onClose: () => void;
};

/**
 * The lift's panel: one big button per floor, top floor first like a real lift, each listing its
 * rooms and how many people are there. Your own floor is lit and cannot be picked.
 */
export function LiftPicker({ room, counts, onPick, onClose }: Props) {
  const here = floorOf(room);
  const floors = [...roomsByFloor()].reverse();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[24rem]">
        <DialogTitle>Lift</DialogTitle>
        <DialogDescription>Pick a floor. The doors open at that floor's lift.</DialogDescription>
        <ul className="flex flex-col gap-2">
          {floors.map(({ floor, rooms }) => {
            const current = floor.id === here;
            const people = rooms.reduce((sum, candidate) => sum + (counts[candidate.id] ?? 0), 0);
            return (
              <li key={floor.id}>
                <Button
                  variant="ghost"
                  disabled={current}
                  aria-current={current ? "location" : undefined}
                  onClick={() => onPick(floor.id)}
                  className={cn(
                    "h-auto min-h-14 w-full justify-start gap-3 rounded-lg bg-layer-1 px-3 py-2 text-left font-regular whitespace-normal max-sm:h-auto max-sm:min-h-14",
                    current ? "ring-2 ring-accent-strong" : "hover:bg-layer-transparent-hover",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-full text-16 font-semibold tabular-nums",
                      current ? "bg-accent-primary text-on-color" : "bg-surface-1 text-primary shadow-overlay-100",
                    )}
                  >
                    {floor.short}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-14 font-medium">{floor.name}</span>
                    <span className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-12 text-secondary">
                      {rooms.map((candidate) => (
                        <span key={candidate.id} className="inline-flex items-center gap-1">
                          <RoomIcon room={candidate} className="size-3.5" />
                          {candidate.name}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="text-right text-12 text-secondary tabular-nums">
                    {current ? "You're here" : `${people} there`}
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
