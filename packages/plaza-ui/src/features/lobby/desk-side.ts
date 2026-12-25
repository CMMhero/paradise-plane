import { LOBBY_ROOMS, type RoomObject } from "@plaza/contracts";

/**
 * Which way the things on a desk are turned. They belong to whoever sits at it: where the chair is beyond
 * the desk (the sitter faces us) we see their backs, and what is at the sitter's right hand is on our left.
 * One rule for every desk, from its seat; the painters of each thing ask here.
 */

/** From a seat facing us to its desk top (room-art.ts `deskTop`), and how far a curved desk's edge runs off it. */
const TOP = { half: 48, from: -12, to: 48 };

let away: WeakSet<object> | null = null;

function find(): WeakSet<object> {
  const out = new WeakSet<object>();
  for (const { seats, objects } of LOBBY_ROOMS) {
    const desks = seats.filter((seat) => seat.kind === "desk" && seat.facing === "down");
    // The reception counter has staff behind it instead of a seat.
    const counter = objects.find((o) => o.kind === "prop" && o.bind === "reception");
    for (const o of objects) {
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      const onDesk = desks.some(
        ({ x, y }) => Math.abs(cx - x) < TOP.half && cy > y + TOP.from && cy < y + TOP.to && o.y + o.h < y + TOP.to,
      );
      const onCounter =
        counter !== undefined &&
        o !== counter &&
        cx > counter.x &&
        cx < counter.x + counter.w &&
        cy > counter.y &&
        cy < counter.y + counter.h;
      if (onDesk || onCounter) out.add(o);
    }
  }
  return out;
}

/** Whether `o` lies on a desk whose sitter faces us, so it shows us its back. */
export const facesAway = (o: Pick<RoomObject, "x" | "y">): boolean => (away ??= find()).has(o);
