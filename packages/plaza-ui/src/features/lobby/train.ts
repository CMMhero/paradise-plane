import {
  facingAlong,
  trainOf as lineOf,
  Trail,
  type LobbyFacing,
  type LobbyPerson,
  type Point,
} from "@plaza/contracts";
import { damp } from "./interp";
import { startJump } from "./jump";
import { jumpMoveFor } from "./jump-moves";

/**
 * People walking behind each other in one line. The server walks everyone behind the leader (see
 * lobby-train.ts in the contracts); here is what a browser needs on top: who stands where in the
 * line, the leader's own view of it, and a hop rippling down it.
 */

/** The line `sub` is in, leader first, or null when they neither lead nor follow anyone here. */
export function trainOf(people: Iterable<LobbyPerson>, sub: string): string[] | null {
  return lineOf(people, sub);
}

/** A hop passes down the line this much later per person. */
const RIPPLE_MS = 95;

/** `sub` hopped: so does everyone being walked along behind them, one after the other. */
export function trainJump(
  people: ReadonlyMap<string, { person: LobbyPerson; back: number | null }>,
  sub: string,
  now: number,
): void {
  const hop = (who: string, at: number) => {
    const look = people.get(who)?.person.avatar;
    startJump(who, at, look && jumpMoveFor(look));
  };
  hop(sub, now);
  const line = trainOf(
    [...people.values()].map((entry) => entry.person),
    sub,
  );
  if (!line) return;
  const from = line.indexOf(sub);
  line.slice(from + 1).forEach((next, i) => {
    if (people.get(next)?.back != null) hop(next, now + (i + 1) * RIPPLE_MS);
  });
}

const SLIP_HALF_LIFE_MS = 90;
/** A change of view that moves someone further than this is shown at once. */
const SLIP_MAX = 170;

type Shown = Point & { mode: string; slipX: number; slipY: number; back: number; facing: LobbyFacing };
export type Drawn = Point & { facing: LobbyFacing; moving: boolean };

/**
 * Where people in a train are drawn on this screen. You are drawn ahead of what the server has
 * said (your walking is predicted), so in your own view your followers are placed on the path you
 * were just drawn along, as far behind you as the server walks them: right at your heels, with no
 * delay. Any change between two ways of placing someone fades instead of jumping.
 */
export class TrainView {
  private readonly trail = new Trail();
  private readonly shown = new Map<string, Shown>();
  private readonly spot: Point = { x: 0, y: 0 };

  /** You are drawn at `p` this frame. */
  lead(p: Point): void {
    this.trail.push(p);
  }

  /** `sub`'s drawn place this frame, `mode` naming how `p` was worked out. */
  settle(sub: string, mode: string, p: Point, dtMs: number): Point {
    let one = this.shown.get(sub);
    if (!one) {
      one = { x: p.x, y: p.y, mode, slipX: 0, slipY: 0, back: 0, facing: "down" };
      this.shown.set(sub, one);
    }
    if (one.mode !== mode) {
      one.mode = mode;
      one.slipX = one.x - p.x;
      one.slipY = one.y - p.y;
      if (Math.hypot(one.slipX, one.slipY) > SLIP_MAX) one.slipX = one.slipY = 0;
    }
    const k = 0.5 ** (Math.max(0, dtMs) / SLIP_HALF_LIFE_MS);
    one.slipX = Math.abs(one.slipX) < 0.05 ? 0 : one.slipX * k;
    one.slipY = Math.abs(one.slipY) < 0.05 ? 0 : one.slipY * k;
    one.x = p.x + one.slipX;
    one.y = p.y + one.slipY;
    return one;
  }

  /**
   * Someone the server walks `back` units behind you and last put at `heard`, or null when your path
   * does not reach that far yet. Lined up behind you while you stood still, they are on a stretch you
   * never walked: it is added to your path, so they set off with your first step.
   */
  behind(sub: string, back: number, heard: Drawn, dtMs: number): Drawn | null {
    const before = this.shown.get(sub);
    const led = before?.mode === "led";
    const at = led ? damp(before.back, back, 14, dtMs) : back;
    const beyond = at - this.trail.length;
    if (beyond > 1) {
      const start = this.trail.at(this.trail.length, this.spot);
      if (heard.moving || !start) return null;
      if (Math.abs(Math.hypot(heard.x - start.x, heard.y - start.y) - beyond) > 2) return null;
      this.trail.extend(heard);
    }
    const on = this.trail.at(at, this.spot);
    if (!on) return null;
    const fromX = before?.x ?? on.x;
    const fromY = before?.y ?? on.y;
    const p = this.settle(sub, "led", on, dtMs);
    const one = this.shown.get(sub)!;
    one.back = at;
    const ahead = this.trail.at(Math.max(0, at - 14), this.spot)!;
    one.facing = facingAlong(ahead.x - p.x, ahead.y - p.y, led ? one.facing : heard.facing);
    const moving = Math.hypot(p.x - fromX, p.y - fromY) > 0.02 * dtMs;
    return { x: p.x, y: p.y, facing: one.facing, moving };
  }

  /** Forgets everyone not in `subs` (they left). */
  keep(subs: ReadonlyMap<string, unknown>): void {
    if (this.shown.size <= subs.size) return;
    for (const sub of this.shown.keys()) if (!subs.has(sub)) this.shown.delete(sub);
  }
}
