import type { LobbyFacing } from "./lobby.ts";
import type { Point } from "./lobby-motion.ts";

/**
 * People walking behind each other in one line, like a train (`/follow`). Whom each person follows
 * is shared state (`LobbyPerson.following`); who stands where in the line is worked out from that
 * alone, so the server and every browser agree.
 *
 * The server moves the followers: each one sits a fixed distance behind the leader along the path
 * the leader really walked (`Trail`), so the line takes every corner as the leader did and starts
 * and stops with them, whatever anyone's connection is like.
 */

/** Distance between two people in the line, along the path: figures nearly touch, faces stay readable. */
export const TRAIN_GAP = 38;

type InTrain = { sub: string; following?: { sub: string; t: number } | null };

/**
 * Every line of two or more in `people`, leader first. Following is taken in the order it began:
 * whoever follows any member of a line, with everyone already behind them, goes to its tail.
 * Following someone who is not here, or someone in your own line (a loop), changes nothing.
 */
export function trainsOf(people: Iterable<InTrain>): string[][] {
  const line = new Map<string, string[]>();
  const links: { sub: string; to: string; t: number }[] = [];
  for (const { sub, following } of people) {
    line.set(sub, [sub]);
    if (following) links.push({ sub, to: following.sub, t: following.t });
  }
  if (links.length === 0) return [];
  links.sort((a, b) => a.t - b.t || (a.sub < b.sub ? -1 : 1));
  for (const { sub, to } of links) {
    const ahead = line.get(to);
    const behind = line.get(sub)!;
    if (!ahead || ahead === behind) continue;
    ahead.push(...behind);
    for (const one of behind) line.set(one, ahead);
  }
  return [...new Set(line.values())].filter((one) => one.length > 1);
}

/** The line `sub` is in, leader first, or null when they neither lead nor follow anyone here. */
export function trainOf(people: Iterable<InTrain>, sub: string): string[] | null {
  return trainsOf(people).find((line) => line.includes(sub)) ?? null;
}

/** Turned toward (`dx`, `dy`); near a diagonal the facing they have (`now`) wins, so it never flickers. */
export function facingAlong(dx: number, dy: number, now: LobbyFacing): LobbyFacing {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < 0.5) return now;
  const level = now === "left" || now === "right";
  if (level ? ax > ay * 0.8 : ax > ay * 1.25) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/** Path points are kept at least this far apart; the head itself is always exact. */
const TRAIL_STEP = 5;
/** Path remembered, in lobby units: about seven seconds of walking. */
const TRAIL_LENGTH = 1_600;
/** A move longer than this is not a walk (a door, a teleport): the path starts over. */
const TRAIL_BREAK = 120;

/** The path someone walked lately, measured back from where they are now. */
export class Trail {
  private points: (Point & { at: number })[] = [];
  /** Distance walked up to the head. */
  walked = 0;

  /** They are at `p` now. */
  push(p: Point): void {
    const { points } = this;
    const head = points.at(-1);
    if (!head) {
      points.push({ x: p.x, y: p.y, at: this.walked });
      return;
    }
    const step = Math.hypot(p.x - head.x, p.y - head.y);
    if (step === 0) return;
    if (step > TRAIL_BREAK) {
      points.length = 0;
      points.push({ x: p.x, y: p.y, at: this.walked });
      return;
    }
    // The head moves along until it is a step past the last kept point.
    const kept = points.at(-2);
    if (kept && head.at - kept.at < TRAIL_STEP) {
      head.x = p.x;
      head.y = p.y;
      head.at = Math.max(head.at, kept.at + Math.hypot(p.x - kept.x, p.y - kept.y));
      this.walked = head.at;
    } else {
      this.walked += step;
      points.push({ x: p.x, y: p.y, at: this.walked });
    }
    if (points[0]!.at < this.walked - TRAIL_LENGTH * 1.25) {
      const from = points.findIndex((point) => point.at >= this.walked - TRAIL_LENGTH);
      points.splice(0, from);
    }
  }

  /** Takes the path to have come from `p`, straight to where it began. */
  extend(p: Point): void {
    const start = this.points[0];
    if (!start) return;
    const far = Math.hypot(p.x - start.x, p.y - start.y);
    if (far > 0.01) this.points.unshift({ x: p.x, y: p.y, at: start.at - far });
  }

  /** How far back the path is known. */
  get length(): number {
    return this.points.length > 0 ? this.walked - this.points[0]!.at : 0;
  }

  /** The point `back` units behind the head along the path; past either end, that end. Null when empty. */
  at(back: number, out: Point = { x: 0, y: 0 }): Point | null {
    const { points } = this;
    const head = points.at(-1);
    if (!head) return null;
    const want = this.walked - back;
    let i = points.length - 1;
    while (i > 0 && points[i - 1]!.at > want) i -= 1;
    const b = points[i]!;
    const a = points[i - 1];
    const f = a && want < b.at ? (want - a.at) / (b.at - a.at || 1) : 1;
    out.x = a ? a.x + (b.x - a.x) * f : b.x;
    out.y = a ? a.y + (b.y - a.y) * f : b.y;
    return out;
  }

  /** The place on the path nearest `p`: how far behind the head (`back`) and how far off it (`off`). */
  nearest(p: Point): { back: number; off: number } | null {
    const { points } = this;
    const head = points.at(-1);
    if (!head) return null;
    let back = 0;
    let off = Math.hypot(p.x - head.x, p.y - head.y);
    for (let i = points.length - 1; i > 0; i--) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const f = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const away = Math.hypot(p.x - a.x - dx * f, p.y - a.y - dy * f);
      if (away >= off) continue;
      off = away;
      back = this.walked - (a.at + (b.at - a.at) * f);
    }
    return { back, off };
  }
}
