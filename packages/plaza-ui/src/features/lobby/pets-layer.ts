import { facingOfStep, freeSpot, type LobbyRoomDef, type Point, type SeasonId } from "@plaza/contracts";
import { clampDt, follower, followTo, speedOf, type Follower } from "./ease";
import type { DrawPerson } from "./lobby-draw";
import {
  clearLine,
  createPetState,
  hashSeed,
  PET_AREAS,
  petAccessory,
  petClearOfBlocks,
  petMayStand,
  petsInRoom,
  petStateAt,
  rand,
  restingSpot,
  type PetAccessory,
  type PetPose,
  type PetSpot,
  type PetState,
  type RoomPet,
} from "./pets";

/**
 * The pets of one room as this browser draws them: the shared schedule (`petStateAt`, the same
 * on every screen) plus what a pet does about the people around it, worked out here from what
 * everyone sees anyway:
 *
 * - A pet that is sitting about may come over to the nearest person and sit by them for a while
 *   (dogs often, cats now and then), on a short leash from its scheduled spot so it never strays
 *   far from where other screens show it.
 * - Tapping a pet (or E next to it) pats it: a heart floats up, its name shows and it turns to
 *   you. Cats sometimes turn away instead. A pat is yours alone; nobody else sees it.
 * - Someone sitting on the seat a cat naps on gets the cat curled up beside them instead.
 *
 * One `PetLayer` lives for as long as the canvas shows the room. Frames reuse the state and draw
 * records it holds and sort them in place; the only per-frame garbage is a few short-lived points
 * in the collision checks. A schedule plan is built once per pet every 16 seconds.
 */

/** You pat a pet from this close; a tap from further walks you over first. */
export const PAT_RANGE = 60;
/** How long a pat's heart (or a cat's snub) shows. */
export const PAT_MS = 2_200;
/** Tap target round a pet's feet, in room units. */
const HIT_W = 18;
const HIT_UP = 26;
const HIT_DOWN = 8;
/** Pets this far outside the view are skipped. */
const VIEW_MARGIN = 48;
/** How long one decision to follow (or not) lasts. */
const FOLLOW_WINDOW_MS = 9_000;
/** How far a napping pet moves over when someone sits on its seat. */
const BUDGE = 26;
/** A pet turns its head toward someone this close. */
export const LOOK_RANGE = 90;

const FOLLOW: Record<
  RoomPet["species"],
  { range: number; leash: number; keep: number; speed: number; chance: number }
> = {
  dog: { range: 170, leash: 120, keep: 34, speed: 150, chance: 0.6 },
  cat: { range: 110, leash: 50, keep: 30, speed: 90, chance: 0.22 },
};

/**
 * The walk-to state of the canvas's `Controls` (lobby-canvas.tsx). Setting `target` alone would leave
 * the old planned route (and its aim) in place, so the walk would head for the previous spot first:
 * `walkToward` clears both, as the canvas's own `walkTo` does.
 */
export type WalkControls = { target: Point | null; route: unknown; aim: Point | null };

/** Sends the walk to `point` (or stops it with null), dropping any planned route. */
export function walkToward(controls: WalkControls, point: Point | null): void {
  controls.target = point;
  controls.route = null;
  controls.aim = null;
}

/** What pets-draw.ts needs to draw one pet this frame. */
export type PetDraw = {
  pet: RoomPet;
  x: number;
  y: number;
  facing: PetState["facing"];
  pose: PetPose;
  /** Ms into the pose, for the animation frame. */
  phase: number;
  ball: PetState["ball"];
  ballX: number;
  ballY: number;
  /** How far through a pat's heart, 0 to 1, or -1 for none. */
  heart: number;
  /** The pat was refused (a cat turning away). */
  refused: boolean;
  /** Show the pet's name (while it reacts). */
  tag: boolean;
  /** Within your reach: drawn with a hint ring. */
  near: boolean;
  /** On screen this frame. */
  visible: boolean;
  /**
   * Where its head turns, -1 (to its left on screen) to 1 (right): toward the nearest person
   * within `LOOK_RANGE`, eased. Drawing only; 0 or absent looks ahead.
   */
  look?: number;
};

export type PetFrame = {
  /** Sorted back to front (by `y`) every frame. */
  items: PetDraw[];
  /** Pet cushions on the floor, drawn under everyone. */
  cushions: readonly PetSpot[];
  accessory: PetAccessory | null;
  reducedMotion: boolean;
  /** The pet whose edge is lit (the picked one), and device pixels per CSS pixel for the line. */
  outlined?: string;
  dpr?: number;
};

type Slot = {
  pet: RoomPet;
  seed: number;
  state: PetState;
  draw: PetDraw;
  /** The offset from the scheduled spot (following someone): a critically damped follower, so it never kinks. */
  off: Follower;
  /** Trotting over to its wanted spot (with hysteresis, so the gait does not flicker at the ends). */
  trotting: boolean;
  wasEasing: boolean;
  /** The last way it was heading while it trotted; kept when it slows to a stop. */
  heading: PetState["facing"];
  patAt: number;
  patX: number;
  patY: number;
  refused: boolean;
  rest: { at: Point; pose: PetPose };
  /** Seat nap spots, by position key, so a taken seat moves the pet beside it. */
  seatSpots: readonly { x: number; y: number; seat: string }[];
};

const byY = (a: PetDraw, b: PetDraw) => a.y - b.y;

export type ViewRect = { x0: number; y0: number; x1: number; y1: number };

export class PetLayer {
  readonly frameData: PetFrame;
  private readonly slots: Slot[];
  private pending: { id: string; target: Point } | null = null;
  readonly room: LobbyRoomDef;

  constructor(room: LobbyRoomDef, season: SeasonId | null = null) {
    this.room = room;
    const area = PET_AREAS[room.id];
    this.slots = petsInRoom(room.id).map((pet) => ({
      pet,
      seed: hashSeed(`plaza-pet:${pet.id}`),
      state: createPetState(),
      draw: {
        pet,
        x: 0,
        y: 0,
        facing: "down",
        pose: "sit",
        phase: 0,
        ball: "none",
        ballX: 0,
        ballY: 0,
        heart: -1,
        refused: false,
        tag: false,
        near: false,
        visible: false,
        look: 0,
      },
      off: follower(),
      trotting: false,
      wasEasing: false,
      heading: "down",
      patAt: -Infinity,
      patX: 0,
      patY: 0,
      refused: false,
      rest: restingSpot(pet),
      seatSpots: (area?.naps ?? []).flatMap((spot) =>
        spot.kind === "seat" ? [{ x: spot.x, y: spot.y, seat: spot.seat }] : [],
      ),
    }));
    this.frameData = {
      items: this.slots.map((slot) => slot.draw),
      cushions: (area?.naps ?? []).filter((spot) => spot.kind === "cushion"),
      accessory: petAccessory(season),
      reducedMotion: false,
    };
  }

  get size(): number {
    return this.slots.length;
  }

  /**
   * Works out every pet for one frame. `t` is the shared clock (the server time others are drawn
   * at), `now` the local clock for reactions, `self` where you stand (null while seated or away).
   */
  frame(input: {
    t: number;
    now: number;
    dtMs: number;
    people: readonly DrawPerson[];
    self: Point | null;
    reducedMotion: boolean;
    taken: ReadonlySet<string>;
    view: ViewRect;
  }): PetFrame {
    const { t, now, people, self, reducedMotion, taken, view } = input;
    // A frame after a stall (a hidden tab) counts as a short one: nothing flings across the room.
    const dtMs = clampDt(input.dtMs);
    this.frameData.reducedMotion = reducedMotion;
    for (const slot of this.slots) {
      const { pet, state: s, draw: d } = slot;
      const cfg = FOLLOW[pet.species];
      if (reducedMotion) {
        s.x = slot.rest.at.x;
        s.y = slot.rest.at.y;
        s.pose = slot.rest.pose;
        s.facing = "down";
        s.phase = 0;
        s.ball = "none";
        slot.off.x = 0;
        slot.off.y = 0;
        slot.off.vx = 0;
        slot.off.vy = 0;
        slot.trotting = false;
      } else {
        petStateAt(pet, t, s);
      }

      // Someone sits on the seat it naps on: curl up beside them instead.
      if (s.pose === "sleep") {
        for (const spot of slot.seatSpots) {
          if (spot.x !== s.x || spot.y !== s.y || !taken.has(spot.seat)) continue;
          const right = { x: s.x + BUDGE, y: s.y + 4 };
          const side = petMayStand(this.room, right) ? right : { x: s.x - BUDGE, y: s.y + 4 };
          s.x = side.x;
          s.y = side.y;
        }
      }

      const reacting = now - slot.patAt < PAT_MS;
      let tx = 0;
      let ty = 0;
      let follow: Point | null = null;
      const idle = s.pose !== "walk" && s.pose !== "run" && s.pose !== "sleep" && s.ball === "none";
      if (reacting) {
        tx = slot.off.x;
        ty = slot.off.y;
      } else if (
        !reducedMotion &&
        idle &&
        rand(slot.seed, Math.floor(t / FOLLOW_WINDOW_MS), 77) < cfg.chance * (0.5 + pet.playful)
      ) {
        let best = cfg.range;
        for (const person of people) {
          const distance = Math.hypot(person.pos.x - s.x, person.pos.y - s.y);
          if (distance < best) {
            best = distance;
            follow = person.pos;
          }
        }
        if (follow) {
          const dx = s.x - follow.x;
          const dy = s.y - follow.y;
          const distance = Math.max(1, Math.hypot(dx, dy));
          let ox = follow.x + (dx / distance) * cfg.keep - s.x;
          let oy = follow.y + (dy / distance) * cfg.keep - s.y;
          const length = Math.hypot(ox, oy);
          if (length > cfg.leash) {
            ox *= cfg.leash / length;
            oy *= cfg.leash / length;
          }
          const goal = { x: s.x + ox, y: s.y + oy };
          if (petMayStand(this.room, goal) && petClearOfBlocks(this.room, goal) && clearLine(this.room, s, goal)) {
            tx = ox;
            ty = oy;
          } else {
            follow = null;
          }
        }
      }

      // Ease toward the wanted offset: critically damped, capped at the pet's trot, so it speeds up
      // and slows down instead of starting and stopping dead.
      const off = slot.off;
      followTo(off, tx, ty, 0.32, dtMs, cfg.speed);
      let x = s.x + off.x;
      let y = s.y + off.y;
      if (!petMayStand(this.room, { x, y }) || !petClearOfBlocks(this.room, { x, y })) {
        // Something is in the way: draw back toward the scheduled spot, not a jump onto it.
        off.x *= 0.5;
        off.y *= 0.5;
        off.vx = 0;
        off.vy = 0;
        x = s.x + off.x;
        y = s.y + off.y;
        if (!petMayStand(this.room, { x, y }) || !petClearOfBlocks(this.room, { x, y })) {
          off.x = 0;
          off.y = 0;
          x = s.x;
          y = s.y;
        }
      }
      const pace = speedOf(off);
      const gap = Math.hypot(tx - off.x, ty - off.y);
      // Start trotting past a clear pace, stop only once nearly there and slow.
      if (slot.trotting) slot.trotting = pace > 5 || gap > 2;
      else slot.trotting = pace > 14 || gap > 8;
      const easing = slot.trotting && s.pose !== "walk" && s.pose !== "run";

      d.x = x;
      d.y = y;
      d.ball = s.ball;
      d.ballX = s.ballX;
      d.ballY = s.ballY;
      d.phase = s.phase;
      d.pose = s.pose;
      d.facing = s.facing;
      if (reacting) {
        const toward = { x: slot.patX, y: slot.patY };
        const face = facingOfStep({ x, y }, toward) ?? s.facing;
        d.facing = slot.refused ? opposite(face) : face;
        d.pose = slot.refused ? "stand" : "sit";
        d.phase = now - slot.patAt;
      } else if (easing) {
        d.pose = "walk";
        if (!slot.wasEasing) slot.heading = d.facing;
        // Only a real move turns it: a tiny one keeps the last heading (no flicker at the ends).
        if (pace > 12) slot.heading = facingOfStep({ x: 0, y: 0 }, { x: off.vx, y: off.vy }) ?? slot.heading;
        d.facing = slot.heading;
      } else if (follow) {
        d.pose = "sit";
        d.facing = facingOfStep({ x, y }, follow) ?? s.facing;
      }
      slot.wasEasing = easing && !reacting;
      d.heart = reacting && !slot.refused ? (now - slot.patAt) / PAT_MS : -1;
      d.refused = reacting && slot.refused;
      d.tag = reacting;
      d.near = self !== null && Math.hypot(self.x - x, self.y - y) <= PAT_RANGE;
      d.visible =
        x > view.x0 - VIEW_MARGIN &&
        x < view.x1 + VIEW_MARGIN &&
        y > view.y0 - VIEW_MARGIN &&
        y < view.y1 + VIEW_MARGIN;
      d.look = d.visible ? easeLook(d.look ?? 0, lookToward(x, y, d.pose, people, reducedMotion), dtMs) : 0;
    }
    this.frameData.items.sort(byY);
    return this.frameData;
  }

  /** The pet drawn under `point` (room units), nearest first, or null. */
  petAt(point: Point): RoomPet | null {
    let best: RoomPet | null = null;
    let bestDistance = Infinity;
    for (const d of this.frameData.items) {
      const dx = Math.abs(point.x - d.x);
      const dy = point.y - d.y;
      if (dx > HIT_W || dy < -HIT_UP || dy > HIT_DOWN) continue;
      const distance = Math.hypot(dx, dy + HIT_UP / 2);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = d.pet;
      }
    }
    return best;
  }

  private slotOf(id: string): Slot | null {
    return this.slots.find((slot) => slot.pet.id === id) ?? null;
  }

  /** Pats `id` from `from` at local time `now`. A cat may refuse, more often while napping. */
  pat(id: string, from: Point, now: number): boolean {
    const slot = this.slotOf(id);
    if (!slot) return false;
    const asleep = slot.draw.pose === "sleep";
    slot.patAt = now;
    slot.patX = from.x;
    slot.patY = from.y;
    slot.refused = slot.pet.species === "cat" && rand(slot.seed, Math.floor(now / 3_000), 91) < (asleep ? 0.55 : 0.3);
    return true;
  }

  /** E: pats the nearest pet in reach of `self`. False when none is close enough. */
  patNearest(self: Point, now: number): boolean {
    let best: PetDraw | null = null;
    let bestDistance = PAT_RANGE;
    for (const d of this.frameData.items) {
      const distance = Math.hypot(d.x - self.x, d.y - self.y);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = d;
      }
    }
    return best ? this.pat(best.pet.id, self, now) : false;
  }

  /**
   * A tap at `point`: on a pet in reach, pat it; on one further off, walk over (`controls.target`)
   * and pat it on arrival (see `steer`). True when the tap hit a pet.
   */
  tap(point: Point, self: Point | null, controls: WalkControls, now: number): boolean {
    const pet = this.petAt(point);
    if (!pet) return false;
    const d = this.slotOf(pet.id)!.draw;
    if (self && Math.hypot(d.x - self.x, d.y - self.y) <= PAT_RANGE) {
      this.pending = null;
      this.pat(pet.id, self, now);
      return true;
    }
    if (!self) return true;
    const target = this.approach(d, self);
    this.pending = { id: pet.id, target };
    walkToward(controls, target);
    return true;
  }

  /**
   * Each frame while walking over to pat: keeps the walk aimed at the pet (it may wander off) and
   * pats it once in reach. Any steering by key or stick, or a new tap elsewhere, drops it.
   */
  steer(self: Point | null, controls: WalkControls, steering: boolean, now: number): void {
    const pending = this.pending;
    if (!pending) return;
    const slot = this.slotOf(pending.id);
    if (!self || !slot || steering || controls.target !== pending.target) {
      this.pending = null;
      return;
    }
    const d = slot.draw;
    if (Math.hypot(d.x - self.x, d.y - self.y) <= PAT_RANGE) {
      this.pending = null;
      walkToward(controls, null);
      this.pat(pending.id, self, now);
      return;
    }
    if (Math.hypot(d.x - pending.target.x, d.y - pending.target.y) > PAT_RANGE * 0.6) {
      pending.target = this.approach(d, self);
      walkToward(controls, pending.target);
    }
  }

  /** Where to stand to pat a pet: a step short of it, on your side, on free floor. */
  private approach(d: PetDraw, self: Point): Point {
    const dx = self.x - d.x;
    const dy = self.y - d.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    return freeSpot(this.room, { x: d.x + (dx / distance) * 34, y: d.y + (dy / distance) * 34 });
  }
}

/**
 * Where a pet at (x, y) wants to look: the sideways offset of the nearest person within
 * `LOOK_RANGE`, scaled to -1..1. A sleeping or moving pet (or reduced motion) looks ahead.
 */
export function lookToward(
  x: number,
  y: number,
  pose: PetPose,
  people: readonly Pick<DrawPerson, "pos">[],
  still: boolean,
): number {
  if (still || pose === "sleep" || pose === "walk" || pose === "run") return 0;
  let best = LOOK_RANGE * LOOK_RANGE;
  let dx = 0;
  for (const person of people) {
    const ex = person.pos.x - x;
    const ey = person.pos.y - y;
    const d = ex * ex + ey * ey;
    if (d < best) {
      best = d;
      dx = ex;
    }
  }
  return Math.max(-1, Math.min(1, dx / 40));
}

/** Eases a look toward its target over about a quarter second. */
export const easeLook = (from: number, to: number, dtMs: number): number =>
  from + (to - from) * Math.min(1, dtMs / 250);

const opposite = (facing: PetState["facing"]): PetState["facing"] =>
  facing === "left" ? "right" : facing === "right" ? "left" : facing === "up" ? "down" : "up";

/** The layer of the room on screen, for E (lobby-page.tsx) to reach without threading it through props. */
let active: PetLayer | null = null;

export function setActivePetLayer(layer: PetLayer | null, only?: PetLayer): void {
  // Unmounting an old canvas must not clear the one that replaced it.
  if (layer === null && only && active !== only) return;
  active = layer;
}

/** E: pats the nearest pet in reach of `self`. False when there is none (E then does its usual thing). */
export const patPetNear = (self: Point, now: number = Date.now()): boolean => active?.patNearest(self, now) ?? false;
