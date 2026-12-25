import { slideTo, type LobbyRoomDef, type Point } from "@plaza/contracts";
import { clamp01, smoothDamp, smoothstep, spring, type Spring } from "./procedural";

/**
 * How whoever lives here goes round the people in their way (staff.ts, pets-layer.ts). Their day is worked out from
 * the clock, so where they should be is given; this is the few steps to the side they take off it. They bend round
 * somebody ahead early and smoothly, stay clear of the furniture there, take the other side if one is closed, and
 * come back to their way behind them. They never push anyone and never stop anyone.
 */

/** From this far off they begin to go to the side. */
const AHEAD = 78;
/** How long they take to get there, seconds. */
const EASE_S = 0.24;

export type Detour = {
  dx: Spring;
  dy: Spring;
  /** Which side of the way they pass on: 1 the right hand, -1 the left, 0 not chosen. */
  side: number;
  /** The way they are going, and where that was last seen. */
  wx: number;
  wy: number;
  at: Point | null;
};
export const detour = (): Detour => ({ dx: spring(), dy: spring(), side: 0, wx: 0, wy: 1, at: null });

const push = { x: 0, y: 0 };
/** How far to the side of `at` they have to be to pass `clear` from everybody of `people`, on `side`. Into `push`. */
function aside(d: Detour, at: Point, people: readonly Point[], clear: number, side: number) {
  let most = 0;
  for (const p of people) {
    const rx = at.x - p.x;
    const ry = at.y - p.y;
    const along = Math.abs(rx * d.wx + ry * d.wy);
    if (along > AHEAD) continue;
    // Off to the right of the way, positive.
    const lateral = rx * -d.wy + ry * d.wx;
    const need = clear - lateral * side;
    if (need > 0 && Math.abs(lateral) < clear)
      most = Math.max(most, need * smoothstep(clamp01(2 - (2 * along) / AHEAD)));
  }
  push.x = -d.wy * side * most;
  push.y = d.wx * side * most;
  return most;
}

/**
 * Where they are drawn this frame, into `out`: `at` with their steps to the side. `room` holds what is solid for
 * what `at` and `people` say (middles, or feet: contracts `forFeet`).
 */
export function goRound(
  d: Detour,
  room: LobbyRoomDef,
  at: Point,
  people: readonly Point[],
  clear: number,
  dt: number,
  out: Point,
): Point {
  if (d.at) {
    const x = at.x - d.at.x;
    const y = at.y - d.at.y;
    const far = Math.hypot(x, y);
    // Somewhere else altogether: nothing left over from before.
    if (far > 60) Object.assign(d, detour());
    else if (far > 0.05) {
      d.wx = x / far;
      d.wy = y / far;
    }
  }
  d.at ??= { x: 0, y: 0 };
  d.at.x = at.x;
  d.at.y = at.y;
  if (d.side === 0) {
    // The side they are on already, unless it is closed.
    const left = aside(d, at, people, clear, -1);
    const right = aside(d, at, people, clear, 1);
    if (Math.max(left, right) > 0) d.side = left < right ? -1 : 1;
  }
  let far = d.side === 0 ? 0 : aside(d, at, people, clear, d.side);
  if (far > 0) {
    const to = slideTo(room, at, { x: at.x + push.x, y: at.y + push.y });
    if (Math.hypot(to.x - at.x - push.x, to.y - at.y - push.y) > far * 0.4) {
      const { x, y } = push;
      const other = aside(d, at, people, clear, -d.side);
      const there = slideTo(room, at, { x: at.x + push.x, y: at.y + push.y });
      if (Math.hypot(there.x - at.x - push.x, there.y - at.y - push.y) < other * 0.4) {
        d.side = -d.side;
        far = other;
      } else {
        push.x = x;
        push.y = y;
      }
    }
  } else {
    push.x = push.y = 0;
    d.side = 0;
  }
  smoothDamp(d.dx, push.x, EASE_S, dt);
  smoothDamp(d.dy, push.y, EASE_S, dt);
  if (far === 0 && Math.abs(d.dx.x) + Math.abs(d.dy.x) < 0.02) {
    d.dx.x = d.dx.v = d.dy.x = d.dy.v = 0;
    out.x = at.x;
    out.y = at.y;
    return out;
  }
  const to = slideTo(room, at, { x: at.x + d.dx.x, y: at.y + d.dy.x });
  out.x = to.x;
  out.y = to.y;
  return out;
}
