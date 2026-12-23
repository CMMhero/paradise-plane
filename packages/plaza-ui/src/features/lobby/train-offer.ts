import type { LobbyPerson } from "@plaza/contracts";
import { trainOf } from "./train";

/**
 * "Join the train": the line of people following each other that you could walk at the end of, and
 * the marker on the floor behind its tail.
 */

type Point = { x: number; y: number };
type Placed = { entry: { person: LobbyPerson }; pos: Point };

/** The tail (or anyone in the line) this close to you offers the train. */
export const TRAIN_RANGE = 110;
/** How far behind the tail the free place is, as `FOLLOW_GAP` (follow.ts). */
const PLACE_GAP = 40;

export type TrainOffer = {
  /** Whom joining follows: the head of the line, so you line up last whoever drops out. */
  leader: string;
  name: string;
  size: number;
  /** The free place behind the last one. */
  place: Point;
};

/** The nearest train you are not in, or null. */
export function trainOffer(people: readonly Placed[], you: string, at: Point): TrainOffer | null {
  // Nobody follows anybody most of the time: no lines to work out.
  if (!people.some(({ entry }) => entry.person.following)) return null;
  const everyone = people.map(({ entry }) => entry.person);
  let best: TrainOffer | null = null;
  let bestD = TRAIN_RANGE;
  const seen = new Set<string>();
  for (const { entry, pos } of people) {
    const { person } = entry;
    const d = Math.hypot(pos.x - at.x, pos.y - at.y);
    if (person.sub === you || d > bestD || (seen.has(person.sub) && d >= bestD)) continue;
    const line = trainOf(everyone, person.sub);
    if (!line || line.includes(you)) continue;
    for (const sub of line) seen.add(sub);
    const tail = people.find((one) => one.entry.person.sub === line.at(-1))!;
    const ahead = people.find((one) => one.entry.person.sub === line.at(-2))!;
    const leader = people.find((one) => one.entry.person.sub === line[0])!;
    const dx = tail.pos.x - ahead.pos.x;
    const dy = tail.pos.y - ahead.pos.y;
    const length = Math.hypot(dx, dy);
    best = {
      leader: leader.entry.person.sub,
      name: leader.entry.person.name,
      size: line.length,
      place:
        length < 4
          ? { x: tail.pos.x, y: tail.pos.y + PLACE_GAP }
          : { x: tail.pos.x + (dx / length) * PLACE_GAP, y: tail.pos.y + (dy / length) * PLACE_GAP },
    };
    bestD = d;
  }
  return best;
}

/** The free place at the end of the line: a dashed foot ring that breathes, with two footprints in it. */
export function drawTrainPlace(ctx: CanvasRenderingContext2D, at: Point, accent: string, now: number, still: boolean) {
  const breathe = still ? 0.5 : (1 + Math.sin(now / 420)) / 2;
  ctx.save();
  ctx.translate(at.x, at.y + 13.5);
  ctx.globalAlpha = 0.55 + breathe * 0.35;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.setLineDash([5, 5]);
  ctx.lineDashOffset = still ? 0 : -now / 90;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17 + breathe * 1.5, 7 + breathe * 0.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.ellipse(-4, 0.6, 2.2, 3.1, 0.12, 0, Math.PI * 2);
  ctx.ellipse(4, -0.8, 2.2, 3.1, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
