import {
  clampToWalk,
  freeSpot,
  isBlocked,
  standingSpot,
  stepMotion,
  WALK_SPEED,
  type LobbyFacing,
  type LobbyRoomDef,
  type Point,
  type Seat,
} from "@plaza/contracts";

/**
 * Where someone ends up who gets up and goes nowhere in particular: on free floor beside the seat, never in
 * it. Away from the table or desk the seat faces, in front of a sofa, on one side of a bed.
 */

const AHEAD: Record<LobbyFacing, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
/** Seats drawn up to something: you get up backwards. */
const drawnUp = (seat: Seat) =>
  seat.kind === "desk" || seat.kind === "stool" || seat.kind === "chair" || seat.id.startsWith("picnic");
/** A sitter's feet are on the floor in front of a sofa already, and a low table may be next: up, and hardly forward. */
const FAR: Partial<Record<Seat["kind"], number>> = { bed: 50, hammock: 40, sofa: 7, podium: 28 };

const found = new WeakMap<Seat, Point>();
type Floor = Pick<LobbyRoomDef, "id" | "walk" | "blocks" | "seats" | "objects" | "doors" | "spawn">;

function clear(room: Floor, seat: Seat, at: Point): boolean {
  const walk = clampToWalk(room, at);
  if (walk.x !== at.x || walk.y !== at.y || isBlocked(room, at)) return false;
  if (room.seats.some((one) => one !== seat && Math.hypot(one.x - at.x, one.y - at.y) < 24)) return false;
  if (room.objects.some((o) => at.x > o.x - 4 && at.x < o.x + o.w + 4 && at.y > o.y && at.y < o.y + o.h)) return false;
  const reach = Math.hypot(at.x - seat.x, at.y - seat.y);
  const end = stepMotion(room, seat, { ms: 250, tx: at.x, ty: at.y }, (reach / WALK_SPEED) * 1000 + 5);
  if (end.x !== at.x || end.y !== at.y) return false;
  // Not in a gap between the furniture you cannot leave again.
  const stand = standingSpot(room, at);
  return stand.x === at.x && stand.y === at.y;
}

export function besideSeat(room: Floor, seat: Seat): Point {
  let spot = found.get(seat);
  if (spot) return spot;
  const { x, y } = AHEAD[seat.facing];
  const across = { x: Math.abs(y), y: Math.abs(x) };
  const sides = [across, { x: -across.x, y: -across.y }];
  const front = { x, y };
  const back = { x: -x, y: -y };
  const ways =
    seat.kind === "bed" || seat.kind === "podium"
      ? [...sides, back]
      : drawnUp(seat)
        ? [back, ...sides, front]
        : [front, ...sides, back];
  // Sideways the whole depth of a sofa is in front of its middle.
  const sideways = seat.kind === "sofa" && y === 0;
  const far = seat.id.startsWith("beanbag") || sideways ? 34 : (FAR[seat.kind] ?? 34);
  for (const k of [1, 0.75, 1.4]) {
    for (const way of ways) {
      const at = { x: seat.x + way.x * far * k, y: seat.y + way.y * far * k };
      if (clear(room, seat, at)) {
        found.set(seat, at);
        return at;
      }
    }
  }
  spot = freeSpot(room, { x: seat.x, y: seat.y });
  found.set(seat, spot);
  return spot;
}
