import { z } from "zod";
import type { LobbyFacing, LobbyRoomDef } from "./lobby.ts";
import { paceAt, type Flight } from "./lobby-stairs.ts";

/**
 * How a character walks, shared by the browser and the server so both arrive at the same place.
 *
 * The browser never sends positions. It sends what the person pressed as steps: walk in a
 * direction for `ms`, or walk toward a point for `ms`. It walks the steps itself at once (its
 * prediction), and the server walks the same steps with the same `stepMotion` at the pace of real
 * time. Steps come grouped into numbered inputs; the server reports the last input it finished, so
 * the browser can start again from the server's position and re-walk only what is still unconfirmed.
 */

export type Point = { x: number; y: number };

/** Walking speed in lobby units per second. Both sides use it; the server only walks steps it was sent. */
export const WALK_SPEED = 234;
/** Longest single step. A browser splits longer holds. */
export const MAX_STEP_MS = 250;
/** Steps in one input, and inputs in one message. */
export const MAX_STEPS_PER_INPUT = 8;
export const MAX_INPUTS_PER_MESSAGE = 24;

const coord = z.number().finite();
const stepMs = z.int().min(1).max(MAX_STEP_MS);

/**
 * One step. `dx`/`dy` is a direction from the keys or the joystick: length 1 walks at full speed,
 * less walks slower, more is cut to 1. `tx`/`ty` walks straight toward a point and stops on it.
 */
export const MotionStep = z.union([
  z.object({ ms: stepMs, dx: z.number().min(-1).max(1), dy: z.number().min(-1).max(1) }),
  z.object({ ms: stepMs, tx: coord, ty: coord }),
]);
export type MotionStep = z.infer<typeof MotionStep>;

export const LobbyInput = z.object({
  seq: z.int().min(1),
  steps: z.array(MotionStep).min(1).max(MAX_STEPS_PER_INPUT),
});
export type LobbyInput = z.infer<typeof LobbyInput>;

/** A rectangle of floor a character's centre may not enter (a pond, a rack), in lobby units. */
export type WalkBlock = { x: number; y: number; w: number; h: number };

/** How far under a person's centre their soles are. */
export const SOLE = 17;

type Walk = Pick<LobbyRoomDef, "walk"> & { blocks?: readonly WalkBlock[]; flights?: readonly Flight[] };

export const clampToWalk = ({ walk }: Walk, { x, y }: Point): Point => ({
  x: Math.min(walk.maxX, Math.max(walk.minX, x)),
  y: Math.min(walk.maxY, Math.max(walk.minY, y)),
});

/** Whether `p` lies inside one of the room's blocks (edges are free). */
export const isBlocked = ({ blocks }: Walk, p: Point): boolean =>
  blocks?.some((b) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h) ?? false;

/** Whether every block over `next` is over `pos` too: moving there enters nothing new. */
const entersNone = ({ blocks }: Walk, pos: Point, next: Point): boolean =>
  !blocks?.some(
    (b) =>
      next.x > b.x &&
      next.x < b.x + b.w &&
      next.y > b.y &&
      next.y < b.y + b.h &&
      !(pos.x > b.x && pos.x < b.x + b.w && pos.y > b.y && pos.y < b.y + b.h),
  );

/**
 * The move from `pos` to `next`, kept out of blocks: whole if it enters none, else sliding along
 * the block on one axis, else standing still. Someone inside a block (getting up from a sofa, a layout
 * change) walks out of it freely, but not on into the next one. Both sides run it, so they agree.
 */
function slide(room: Walk, pos: Point, next: Point): Point {
  if (!room.blocks?.length || entersNone(room, pos, next)) return next;
  const alongX = { x: next.x, y: pos.y };
  if (entersNone(room, pos, alongX)) return alongX;
  const alongY = { x: pos.x, y: next.y };
  return entersNone(room, pos, alongY) ? alongY : pos;
}

/**
 * The free point nearest `p`: `p` itself, or the closest edge of the block it falls in, clamped to
 * the walkable area. For taps on a pond or a rack, so the walk has somewhere to end.
 */
export function freeSpot(room: Walk, p: Point): Point {
  const at = clampToWalk(room, p);
  const block = room.blocks?.find((b) => at.x > b.x && at.x < b.x + b.w && at.y > b.y && at.y < b.y + b.h);
  if (!block) return at;
  const exits = [
    { x: block.x, y: at.y },
    { x: block.x + block.w, y: at.y },
    { x: at.x, y: block.y },
    { x: at.x, y: block.y + block.h },
  ].map((q) => clampToWalk(room, q));
  exits.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
  return exits.find((q) => !isBlocked(room, q)) ?? at;
}

/**
 * Longest move checked against blocks at once. Thinner than the thinnest block, so nobody steps
 * through a tree trunk; a step is cut into moves this long. Cutting at a different place (the
 * server walks in tick-sized pieces, the browser in frames) changes the result by less than this,
 * and only along a block's edge.
 */
const BLOCK_STEP = 4;

/**
 * One straight move from `pos`: by `by` (a whole displacement), or `reach` units toward `goal`,
 * stopping on it. In a room with blocks it goes in pieces of at most `BLOCK_STEP`, each kept out.
 */
function move(room: Walk, pos: Point, reach: number, toward: { by: Point } | { goal: Point }): Point {
  const next = (from: Point, share: number): Point => {
    if ("by" in toward) return clampToWalk(room, { x: from.x + toward.by.x * share, y: from.y + toward.by.y * share });
    const length = reach * share;
    const distance = Math.hypot(toward.goal.x - from.x, toward.goal.y - from.y);
    if (distance <= length) return toward.goal;
    return clampToWalk(room, {
      x: from.x + ((toward.goal.x - from.x) / distance) * length,
      y: from.y + ((toward.goal.y - from.y) / distance) * length,
    });
  };
  if (!room.blocks?.length && !room.flights?.length) return next(pos, 1);
  const pieces = Math.max(1, Math.ceil(reach / BLOCK_STEP));
  let at = pos;
  for (let i = 0; i < pieces; i++) at = slide(room, at, next(at, paceAt(room, at) / pieces));
  return at;
}

/** Where `step` takes someone standing at `pos`, walking for `ms` (which may be less than `step.ms`). */
export function stepMotion(room: Walk, pos: Point, step: MotionStep, ms: number = step.ms): Point {
  const reach = (WALK_SPEED * ms) / 1000;
  if ("tx" in step) return move(room, pos, reach, { goal: clampToWalk(room, { x: step.tx, y: step.ty }) });
  const length = Math.hypot(step.dx, step.dy);
  if (length === 0) return pos;
  const k = reach / Math.max(1, length);
  return move(room, pos, reach, { by: { x: step.dx * k, y: step.dy * k } });
}

/**
 * Where somebody at `from` gets who goes for `to` in a straight line: kept out of everything solid like a walk, then
 * on along what stopped them until they are level with it. For a body drawn a step off its place (reaching for
 * something, going round somebody).
 */
export function slideTo({ walk, blocks }: Walk, from: Point, to: Point): Point {
  const room = { walk, blocks };
  const goal = clampToWalk(room, to);
  let at = from;
  for (const next of [goal, { x: goal.x, y: null }, { x: null, y: goal.y }]) {
    const { x, y } = { x: next.x ?? at.x, y: next.y ?? at.y };
    if (x !== at.x || y !== at.y) at = move(room, at, Math.hypot(x - at.x, y - at.y), { goal: { x, y } });
  }
  return at;
}

const underfoot = new WeakMap<object, readonly WalkBlock[]>();
/**
 * What is solid to whoever's place is where their feet are, not their middle: the animals and the robots. A room's
 * `blocks` are for people, `SOLE` higher up.
 */
export function blocksUnderfoot(room: { blocks?: readonly WalkBlock[] }): readonly WalkBlock[] {
  const { blocks } = room;
  if (!blocks) return [];
  let found = underfoot.get(blocks);
  if (!found) underfoot.set(blocks, (found = blocks.map((b) => ({ ...b, y: b.y + SOLE }))));
  return found;
}
const feetRooms = new WeakMap<LobbyRoomDef, LobbyRoomDef>();
/** `room` as those walk it (`blocksUnderfoot`). */
export function forFeet(room: LobbyRoomDef): LobbyRoomDef {
  let found = feetRooms.get(room);
  if (!found) feetRooms.set(room, (found = { ...room, blocks: blocksUnderfoot(room) }));
  return found;
}

/** Total walking time of some steps. */
export const stepsMs = (steps: readonly MotionStep[]) => steps.reduce((sum, step) => sum + step.ms, 0);

/**
 * Walks `inputs` from `pos`, skipping the first `skipMs` of the first input (the part the server
 * had already walked when it reported `pos`).
 */
export function replay(room: Walk, pos: Point, inputs: readonly { steps: readonly MotionStep[] }[], skipMs = 0): Point {
  let at = pos;
  let skip = skipMs;
  for (const input of inputs) {
    for (const step of input.steps) {
      const walked = Math.min(skip, step.ms);
      skip -= walked;
      if (walked < step.ms) at = stepMotion(room, at, step, step.ms - walked);
    }
    skip = 0;
  }
  return at;
}

/** Which way a step from `from` to `to` faces: the longer axis wins, a tie faces up or down. No step: null. */
export function facingOfStep(from: Point, to: Point): LobbyFacing | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/** Quantises a joystick or key direction to what travels on the wire, so both sides walk the same numbers. */
export const quantiseDirection = (value: number) => Math.round(Math.min(1, Math.max(-1, value)) * 100) / 100;

/** Real time a walker may save up while waiting for input, to walk off a burst that arrives late. */
export const CREDIT_MS = 2_500;
/** A person rejoining after a drop may replay this much walking they did while offline. */
export const RESUME_CREDIT_MS = 10_000;
/** Walking queued and not yet walked, at most; input past it is dropped (and the browser corrected). */
export const MAX_BACKLOG_MS = 10_000;
/** With this much more queued than the cushion, the walker catches up faster than real time, out of saved credit. */
const CATCH_UP_AFTER_MS = 200;
const CATCH_UP_RATE = 1.5;
/**
 * A walker that stood still waits for this much input (or for its first input to be this old)
 * before it sets off, so input arriving unevenly does not make it stop and start. It grows when
 * the walker runs dry mid-walk and shrinks again while walking goes smoothly.
 */
export const MIN_CUSHION_MS = 100;
export const MAX_CUSHION_MS = 400;
/** Input arriving this soon after the queue ran dry means it ran dry mid-walk. */
const DRY_GAP_MS = 300;

type Queued = { seq: number; steps: MotionStep[]; step: number; into: number; done: number };

/**
 * One person's walking on the server. Inputs queue up as they arrive and are walked at the pace
 * of real time (`advance` each tick), so a burst that arrives late after a stall is walked out
 * smoothly instead of in one jump, and nobody walks faster than `WALK_SPEED` over time: walking
 * spends credit that only real time refills, capped at `CREDIT_MS`. Lag never rubber-bands an
 * honest person: their steps are walked as sent, only later. A small cushion (see
 * `MIN_CUSHION_MS`) keeps the walk at an even pace for the people watching.
 */
export class Walker {
  pos: Point;
  facing: LobbyFacing;
  /** Highest input seq received. */
  last: number;
  /** Where the person stands once everything queued is walked. */
  end: Point;
  private queue: Queued[] = [];
  private backlog = 0;
  private credit: number;
  private at: number;
  private carry = 0;
  /** Input waits this long before a standing walker sets off. */
  cushion = MIN_CUSHION_MS;
  private moving = false;
  /** When the first input reached a standing walker, and when the queue last ran dry. */
  private waitingSince: number | null = null;
  private dryAt: number | null = null;
  private smoothSince = 0;

  constructor(pos: Point, facing: LobbyFacing, at: number, { ack = 0, credit = CREDIT_MS } = {}) {
    this.pos = pos;
    this.end = pos;
    this.facing = facing;
    this.last = ack;
    this.at = at;
    this.credit = credit;
  }

  /** The last input walked to its end; the browser re-walks the ones after it. */
  get ack(): number {
    return this.queue.length > 0 ? this.queue[0]!.seq - 1 : this.last;
  }

  /** Milliseconds already walked of the input after `ack`. */
  get partial(): number {
    return this.queue[0]?.done ?? 0;
  }

  get walking(): boolean {
    return this.queue.length > 0;
  }

  /**
   * Queues inputs not seen before, in seq order, as they arrive at `now`. Returns false when some
   * were dropped (over the backlog).
   */
  enqueue(room: Walk, inputs: readonly LobbyInput[], now: number = this.at): boolean {
    let whole = true;
    if (!this.moving && this.queue.length === 0) {
      this.waitingSince = now;
      // Ran dry mid-walk: the input was only late. Wait a little longer next time.
      if (this.dryAt !== null && now - this.dryAt < DRY_GAP_MS) {
        this.cushion = Math.min(MAX_CUSHION_MS, this.cushion + 40);
        this.smoothSince = now;
      }
      this.dryAt = null;
    }
    for (const input of [...inputs].sort((a, b) => a.seq - b.seq)) {
      if (input.seq <= this.last) continue;
      this.last = input.seq;
      const total = stepsMs(input.steps);
      if (this.backlog + total > MAX_BACKLOG_MS) {
        whole = false;
        continue;
      }
      this.queue.push({ seq: input.seq, steps: input.steps, step: 0, into: 0, done: 0 });
      this.backlog += total;
      this.end = replay(room, this.end, [input]);
    }
    return whole;
  }

  /** A walk to a point from a browser that predates inputs, numbered after the last input. */
  enqueueWalkTo(room: Walk, goal: Point, now: number = this.at): void {
    const distance = Math.hypot(goal.x - this.end.x, goal.y - this.end.y);
    const ms = Math.min(MAX_STEP_MS, Math.max(1, Math.ceil((distance / WALK_SPEED) * 1000)));
    this.enqueue(room, [{ seq: this.last + 1, steps: [{ ms, tx: goal.x, ty: goal.y }] }], now);
  }

  /** Walks the queue for the real time since the last call. Returns true if the position changed. */
  advance(room: Walk, now: number): boolean {
    const elapsed = Math.max(0, now - this.at);
    this.at = now;
    this.credit = Math.min(Math.max(CREDIT_MS, this.credit), this.credit + elapsed);
    if (this.queue.length === 0) {
      this.carry = 0;
      return false;
    }
    if (!this.moving) {
      const waited = now - (this.waitingSince ?? now);
      if (this.backlog < this.cushion && waited < this.cushion) return false;
      this.moving = true;
      this.carry = 0;
    } else if (now - this.smoothSince > 3_000) {
      this.cushion = Math.max(MIN_CUSHION_MS, this.cushion - 10);
      this.smoothSince = now;
    }
    const pace = elapsed * (this.backlog > this.cushion + CATCH_UP_AFTER_MS ? CATCH_UP_RATE : 1) + this.carry;
    const budget = Math.floor(Math.min(pace, this.credit, this.backlog));
    this.carry = Math.min(50, pace - budget);
    this.credit -= budget;
    this.backlog -= budget;
    const from = this.pos;
    let left = budget;
    while (left > 0 && this.queue.length > 0) {
      const head = this.queue[0]!;
      const step = head.steps[head.step]!;
      const take = Math.min(left, step.ms - head.into);
      this.pos = stepMotion(room, this.pos, step, take);
      head.into += take;
      head.done += take;
      left -= take;
      if (head.into < step.ms) continue;
      head.step += 1;
      head.into = 0;
      if (head.step >= head.steps.length) this.queue.shift();
    }
    if (this.queue.length === 0) {
      this.backlog = 0;
      this.moving = false;
      this.dryAt = now;
    }
    this.facing = facingOfStep(from, this.pos) ?? this.facing;
    return from.x !== this.pos.x || from.y !== this.pos.y;
  }

  /**
   * Walks the input under way to its end and drops the rest, so the position sits right after
   * `ack`: what a person who drops leaves behind. The browser resends what was dropped.
   */
  settle(room: Walk): void {
    const head = this.queue[0];
    if (head) {
      for (let i = head.step; i < head.steps.length; i++) {
        const step = head.steps[i]!;
        this.pos = stepMotion(room, this.pos, step, step.ms - (i === head.step ? head.into : 0));
      }
      this.last = head.seq;
    }
    this.queue = [];
    this.backlog = 0;
    this.moving = false;
    this.end = this.pos;
  }

  /** Puts the person somewhere (a seat), dropping whatever was still queued. */
  teleport(pos: Point, facing: LobbyFacing = this.facing): void {
    this.pos = pos;
    this.end = pos;
    this.facing = facing;
    this.queue = [];
    this.backlog = 0;
    this.moving = false;
  }
}
