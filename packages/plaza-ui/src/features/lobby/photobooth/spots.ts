import { photoSpots, type RoomObject } from "@plaza/contracts";

/** The studio floor's middle, in front of the backdrop: its x is the booth's, y a little below the stand. */
export const floorCentre = (booth: Pick<RoomObject, "x" | "w" | "stand">) => ({
  x: booth.x + booth.w / 2,
  y: booth.stand.y + 22,
});

/** Where person `index` of `count` stands on the room's floor. Null when `index` is not in `count`. */
export function spotPoint(booth: Pick<RoomObject, "x" | "w" | "stand">, index: number, count: number) {
  const spot = photoSpots(count)[index];
  if (!spot) return null;
  const c = floorCentre(booth);
  return { x: c.x + spot.dx, y: c.y + spot.dy, row: spot.row };
}
