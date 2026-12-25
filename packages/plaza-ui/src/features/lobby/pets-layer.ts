import { forFeet, freeSpot, SOLE, type LobbyRoomDef, type Point, type SeasonId } from "@plaza/contracts";
import { seasonIn } from "./season-decor";
import { angleDiff, clampDt, follower, followTo, speedOf, type Follower } from "./ease";
import type { DrawPerson } from "./lobby-draw";
import { detour, goRound, type Detour } from "./npc-way";
import {
  clearLine,
  createPetState,
  facingOfHeading,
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
import {
  createPetMotion,
  petClock,
  petMotionAt,
  restingFeet,
  shuffleFeet,
  trotFeet,
  type PetMotion,
} from "./pets-motion";
import { buildOf, createRig, mirrorRig, patInto, poseInto, R, strideInto, type Rig } from "./pets-rig";
import {
  blendPose,
  clamp01,
  easeInOutSine,
  poseBlend,
  smoothDamp,
  spring,
  type PoseBlend,
  type Spring,
} from "./procedural";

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
 * - A patted pet stops where it is and enjoys it. Its own day waits: afterwards it hurries along its
 *   route until it has caught up with the clock, so it is back where every other screen shows it.
 * - A pet's head follows whoever comes near.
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
/** As far round as a head turns, radians. */
export const LOOK_MAX = 1.15;
/** A pet held up by pats never falls further behind its day than this, ms. */
const MAX_LAG_MS = 12_000;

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
  /** The body this frame: heading, rig and feet (pets-motion.ts). Absent, the pose is drawn at rest. */
  motion?: PetMotion;
  /** The running clock of its small signals, ms (`petClock`). */
  clock?: number;
  /** A rolling ball's hop, and how far a lying one is up in the mouth (see `PetState`). */
  ballZ?: number;
  ballHeld?: number;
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

/** What a pet is up to: its scheduled day, or something about a person. */
type Mode = "day" | "pat" | "refuse" | "trot" | "sit";

/** From the middle of a pet to the shoes it goes round. */
const CLEAR = 24;
const ownFeet = new Float64Array(12);

type Slot = {
  pet: RoomPet;
  seed: number;
  state: PetState;
  draw: PetDraw;
  /** The offset from the scheduled spot (following someone): a critically damped follower, so it never kinks. */
  off: Follower;
  /** Its steps round somebody standing in its way (npc-way.ts). */
  way: Detour;
  /** Trotting over to its wanted spot (with hysteresis, so the gait does not flicker at the ends). */
  trotting: boolean;
  /** Where it points while it does something about a person, radians. */
  heading: number;
  /** Strides walked while coming over, and how much it is walking (0..1). */
  strides: number;
  trot: Spring;
  /** What it does about people, blended with its own day. */
  blend: PoseBlend;
  want: Rig;
  /** How far it is turned from its scheduled heading, radians. */
  turn: Spring;
  /** Its head's turn toward someone, radians, and how much it looks (0..1). */
  look: Spring;
  attention: Spring;
  /** How far behind the shared clock its day runs, ms (a pat holds it up), and at what rate it runs. */
  lag: number;
  rate: Spring;
  /** Moved over from a taken seat, 0..1. */
  budge: Spring;
  budgeX: number;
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
  /** Where people who are up have their feet, this frame. */
  private readonly shoes: Point[] = [];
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
        motion: createPetMotion(),
        clock: 1,
        ballZ: 0,
        ballHeld: 0,
      },
      off: follower(),
      way: detour(),
      trotting: false,
      heading: 0,
      strides: 0,
      trot: spring(),
      blend: poseBlend(createRig().length),
      want: createRig(),
      turn: spring(),
      look: spring(),
      attention: spring(),
      lag: 0,
      rate: spring(1),
      budge: spring(),
      budgeX: 0,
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
      accessory: petAccessory(seasonIn(room, season)),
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
    // A tab that slept wakes up where the clock says, with nothing left over from before.
    const woke = !(input.dtMs < 1_000);
    const dt = dtMs / 1000;
    this.shoes.length = 0;
    for (const { pos, entry } of people) if (entry.person.seat === null) this.shoes.push({ x: pos.x, y: pos.y + SOLE });
    for (const slot of this.slots) {
      const { pet, state: s, draw: d } = slot;
      const cfg = FOLLOW[pet.species];
      const reacting = now - slot.patAt < PAT_MS;
      if (reducedMotion) {
        s.x = slot.rest.at.x;
        s.y = slot.rest.at.y;
        s.pose = slot.rest.pose;
        s.facing = "down";
        s.phase = 0;
        s.ball = "none";
        slot.off = follower();
        slot.trotting = false;
        slot.lag = 0;
      } else {
        this.runDay(slot, reacting, dtMs, dt, woke);
        petStateAt(pet, t - slot.lag, s);
      }
      this.budge(slot, taken, dt, reducedMotion || woke);
      if (reducedMotion || woke) slot.way = detour();
      else if (s.pose === "walk" || s.pose === "run" || slot.way.side !== 0)
        goRound(slot.way, forFeet(this.room), s, this.shoes, CLEAR, dt, s);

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
      const wasX = off.x;
      const wasY = off.y;
      followTo(off, tx, ty, 0.32, dtMs, cfg.speed);
      if ((off.x !== 0 || off.y !== 0) && !this.fits(s.x + off.x, s.y + off.y)) {
        // Something is in the way: draw in toward the scheduled spot, by no more than it takes.
        let k = 0.9;
        while (k > 0 && !this.fits(s.x + off.x * k, s.y + off.y * k)) k -= 0.1;
        off.x *= Math.max(0, k);
        off.y *= Math.max(0, k);
        off.vx = 0;
        off.vy = 0;
      }
      const x = s.x + off.x;
      const y = s.y + off.y;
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
      d.ballZ = s.ballZ;
      d.ballHeld = s.ballHeld;
      d.phase = s.phase;
      d.pose = s.pose;
      d.heart = reacting && !slot.refused ? (now - slot.patAt) / PAT_MS : -1;
      d.refused = reacting && slot.refused;
      d.tag = reacting;
      d.near = self !== null && Math.hypot(self.x - x, self.y - y) <= PAT_RANGE;
      d.visible =
        x > view.x0 - VIEW_MARGIN &&
        x < view.x1 + VIEW_MARGIN &&
        y > view.y0 - VIEW_MARGIN &&
        y < view.y1 + VIEW_MARGIN;

      // What it does about people: patted, coming over, or sitting by someone.
      const mode: Mode = reacting ? (slot.refused ? "refuse" : "pat") : easing ? "trot" : follow ? "sit" : "day";
      let toward: number | null = null;
      if (reacting) {
        toward = Math.atan2(slot.patY - y, slot.patX - x) + (slot.refused ? Math.PI : 0);
        d.pose = slot.refused || pet.species === "cat" ? "stand" : "sit";
        d.phase = now - slot.patAt;
      } else if (easing) {
        if (pace > 12) slot.heading = Math.atan2(off.vy, off.vx);
        toward = slot.heading;
        d.pose = "walk";
      } else if (follow) {
        toward = Math.atan2(follow.y - y, follow.x - x);
        d.pose = "sit";
      }
      if (toward !== null) slot.heading = toward;
      d.facing = toward === null ? s.facing : facingOfHeading(toward);
      if (d.visible || reacting) {
        const moved = Math.hypot(off.x - wasX, off.y - wasY);
        this.move(slot, mode, toward, moved, people, t, now, dt, reducedMotion || woke);
      }
    }
    this.frameData.items.sort(byY);
    return this.frameData;
  }

  /** Whether a pet may be drawn at (x, y). */
  private fits(x: number, y: number): boolean {
    const p = { x, y };
    return petMayStand(this.room, p) && petClearOfBlocks(this.room, p);
  }

  /** Runs a pet's own clock: it slows to a stop for a pat, then goes a little fast until it has caught up. */
  private runDay(slot: Slot, reacting: boolean, dtMs: number, dt: number, woke: boolean) {
    if (woke) {
      slot.lag = 0;
      slot.rate = spring(1);
      return;
    }
    if (!reacting && slot.lag === 0) return;
    const held = reacting && slot.lag < MAX_LAG_MS;
    smoothDamp(slot.rate, held ? 0 : 1 + Math.min(0.6, slot.lag / 1_200), 0.14, dt);
    slot.lag = Math.max(0, slot.lag + (1 - slot.rate.x) * dtMs);
    if (!reacting && slot.lag < 6) {
      slot.lag = 0;
      slot.rate = spring(1);
    }
  }

  /** Someone sits on the seat it naps on: it shuffles over and curls up beside them instead. */
  private budge(slot: Slot, taken: ReadonlySet<string>, dt: number, snap: boolean) {
    const s = slot.state;
    let over = false;
    if (s.pose === "sleep") {
      for (const spot of slot.seatSpots) {
        if (spot.x !== s.x || spot.y !== s.y || !taken.has(spot.seat)) continue;
        over = true;
        slot.budgeX = petMayStand(this.room, { x: s.x + BUDGE, y: s.y + 4 }) ? BUDGE : -BUDGE;
      }
    }
    if (snap) slot.budge = spring(over ? 1 : 0);
    else if (over || slot.budge.x > 0) smoothDamp(slot.budge, over ? 1 : 0, 0.35, dt);
    if (!over && slot.budge.x < 0.002) slot.budge.x = 0;
    if (over && slot.budge.x > 0.998) slot.budge.x = 1;
    s.x += slot.budgeX * slot.budge.x;
    s.y += 4 * slot.budge.x;
  }

  /** Works out the body for this frame: the scheduled one, with what it does about people blended in. */
  private move(
    slot: Slot,
    mode: Mode,
    toward: number | null,
    moved: number,
    people: readonly DrawPerson[],
    t: number,
    now: number,
    dt: number,
    snap: boolean,
  ) {
    const { pet, state: s, draw: d, seed } = slot;
    const motion = d.motion!;
    const { rig, feet } = motion;
    if (this.frameData.reducedMotion) {
      d.clock = 0;
      motion.heading = d.pose === "sleep" ? 0.3 : 1.1;
      motion.pace = 0;
      poseInto(rig, pet, d.pose, 0, 0, seed);
      restingFeet(pet, rig, motion.heading, feet);
      slot.blend.id = null;
      return;
    }
    const clock = petClock(pet, t);
    d.clock = clock;
    petMotionAt(pet, t - slot.lag, motion);

    // The body it wants instead, if any, blended over the scheduled one.
    let want: Rig = rig;
    if (mode === "pat" || mode === "refuse")
      want = patInto(slot.want, pet, now - slot.patAt, clock, seed, mode === "refuse");
    else if (mode === "sit") want = poseInto(slot.want, pet, "sit", 1_000, clock, seed);
    else if (mode === "trot") want = poseInto(slot.want, pet, "walk", 1_000, clock, seed);
    if (toward !== null && Math.cos(toward) < 0) mirrorRig(want);
    const b = buildOf(pet);
    if (snap) slot.blend.id = null;
    if (mode === "trot" || slot.trot.x > 0) {
      smoothDamp(slot.trot, mode === "trot" ? 1 : 0, 0.12, dt);
      if (mode !== "trot" && slot.trot.x < 0.01) slot.trot = spring();
      slot.strides += moved / b.walkStride;
      if (mode === "trot") strideInto(want, pet, false, slot.strides, slot.trot.x);
    }
    const lying = rig[R.curl]!;
    const shown = blendPose(slot.blend, mode, want, now, 320);
    const scheduled = mode === "day" && now - slot.blend.start >= slot.blend.dur;
    // Feet that walk or lie by the schedule fade to standing ones under a body that does its own thing.
    const own = scheduled ? 0 : mode === "day" ? 1 - clamp01((now - slot.blend.start) / slot.blend.dur) : 1;
    if (!scheduled) rig.set(shown);

    // Turning toward someone: off the scheduled heading by the short way, back again after.
    const aim = toward === null ? 0 : slot.turn.x + angleDiff(motion.heading + slot.turn.x, toward);
    if (snap) slot.turn = spring(aim);
    else if (aim !== 0 || slot.turn.x !== 0) {
      // Back at its day it takes the short way home, whole turns dropped.
      if (toward === null) slot.turn.x = angleDiff(0, slot.turn.x);
      smoothDamp(slot.turn, aim, 0.2, dt);
      if (toward === null && Math.abs(slot.turn.x) < 0.002 && Math.abs(slot.turn.v) < 0.01) slot.turn = spring();
      rig[R.headYaw]! += Math.max(-0.7, Math.min(0.7, slot.turn.v * 0.13));
      rig[R.bend]! += Math.max(-0.3, Math.min(0.3, slot.turn.v * 0.05));
    }
    motion.heading += slot.turn.x;
    if (own > 0 || slot.turn.x !== 0) {
      restingFeet(pet, rig, motion.heading, ownFeet);
      const k = Math.max(own, clamp01(Math.abs(slot.turn.x) * 4)) * (1 - motion.pace * (1 - own));
      for (let i = 0; i < 12; i++) feet[i] = feet[i]! + (ownFeet[i]! - feet[i]!) * easeInOutSine(k);
      shuffleFeet(feet, slot.turn.x, clamp01(Math.abs(slot.turn.v) / 3) * (1 - slot.trot.x));
      const pace = speedOf(slot.off);
      if (pace > 0.01 && slot.trot.x > 0) {
        motion.pace = Math.max(motion.pace, slot.trot.x);
        motion.cycles = slot.strides;
        motion.run = 0;
        trotFeet(pet, feet, slot.strides, slot.off.vx / pace, slot.off.vy / pace, slot.trot.x);
      }
    }

    // The head follows whoever is near, unless it is busy, asleep or on its way somewhere.
    const looks = mode === "sit" || (mode === "day" && LOOKS.has(s.pose) && lying < 0.05 && motion.pace < 0.05);
    const yaw = looks ? lookAt(d.x, d.y, motion.heading, people) : null;
    if (snap) {
      slot.look = spring(yaw ?? 0);
      slot.attention = spring(yaw === null ? 0 : 1);
    } else {
      if (yaw !== null) {
        if (slot.attention.x < 0.02) slot.look = spring(rig[R.headYaw]!);
        smoothDamp(slot.look, yaw, 0.16, dt);
      }
      if (yaw !== null || slot.attention.x > 0) smoothDamp(slot.attention, yaw === null ? 0 : 1, 0.2, dt);
      if (yaw === null && slot.attention.x < 0.01) slot.attention = spring();
    }
    const w = clamp01(slot.attention.x);
    if (w > 0) {
      rig[R.headYaw]! += (slot.look.x - rig[R.headYaw]!) * w;
      rig[R.headPitch]! += (0.16 - rig[R.headPitch]!) * w * 0.7;
      rig[R.tailWag]! += pet.species === "dog" ? 0.35 * w : 0;
    }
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

/** Poses in which a pet minds the people around it. */
const LOOKS: ReadonlySet<PetPose> = new Set(["stand", "sit"]);

/**
 * How far a pet at (x, y) pointing along `heading` turns its head to look at the nearest person within
 * `LOOK_RANGE`, in radians (at most `LOOK_MAX` either way), or null with nobody near. Someone right
 * behind it is out of sight.
 */
export function lookAt(
  x: number,
  y: number,
  heading: number,
  people: readonly Pick<DrawPerson, "pos">[],
): number | null {
  let best = LOOK_RANGE * LOOK_RANGE;
  let yaw: number | null = null;
  for (const person of people) {
    const dx = person.pos.x - x;
    const dy = person.pos.y - y;
    const d = dx * dx + dy * dy;
    if (d >= best) continue;
    const by = angleDiff(heading, Math.atan2(dy, dx));
    if (Math.abs(by) > 2.5) continue;
    best = d;
    yaw = Math.max(-LOOK_MAX, Math.min(LOOK_MAX, by));
  }
  return yaw;
}

/** The layer of the room on screen, for E (lobby-page.tsx) to reach without threading it through props. */
let active: PetLayer | null = null;

export function setActivePetLayer(layer: PetLayer | null, only?: PetLayer): void {
  // Unmounting an old canvas must not clear the one that replaced it.
  if (layer === null && only && active !== only) return;
  active = layer;
}

/** E: pats the nearest pet in reach of `self`. False when there is none (E then does its usual thing). */
export const patPetNear = (self: Point, now: number = Date.now()): boolean => active?.patNearest(self, now) ?? false;
