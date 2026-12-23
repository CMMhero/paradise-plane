import { celOval } from "./cel";
import { hashSeed, rand } from "./pets";
import { gaze, window01 } from "./pets-rig";
import { clamp, clamp01, lerp, smoothstep } from "./procedural";

/**
 * The garden's six small birds. Their day is a function of the clock (`birdGoal`): time runs in slots
 * of 25 s, each little flock sits on one perch for a slot and flies on to the next at its end. In
 * between they hop, peck in quick bursts, and look about in the sudden turns of the head birds make.
 * critters.ts startles them and calls them to the feeder; it uses the same `flight`.
 *
 * A flight: a crouch, a steep climb on hard beats, bursts of beats with short glides between along a
 * bowed path, then a flare with the body thrown up and the feet out, and a dip as they land.
 */

type Ctx = CanvasRenderingContext2D;
type Pt = { x: number; y: number };
const TAU = Math.PI * 2;
const SEED = hashSeed("plaza-birds");

/** Where birds sit: bench backs, tree canopies, the hedge top (approximate: art may move a pixel). */
export const PERCHES: readonly Pt[] = [
  { x: 710, y: 346 },
  { x: 810, y: 346 },
  { x: 710, y: 640 },
  { x: 810, y: 640 },
  { x: 198, y: 158 },
  { x: 434, y: 158 },
  { x: 984, y: 68 },
  { x: 170, y: 702 },
  { x: 1262, y: 402 },
  { x: 600, y: 70 },
];
const FEEDER_SPOTS: readonly Pt[] = [
  { x: 480, y: 147 },
  { x: 461, y: 214 },
  { x: 499, y: 214 },
  { x: 480, y: 221 },
];
/** Which flock each bird belongs to: three, a pair, and one on its own. */
const FLOCK = [0, 0, 0, 1, 1, 2] as const;
export const SLOT_MS = 25_000;
/** The flock leaves this long before its slot ends, one bird after another; all are down by then. */
const LEAVE_MS = 3_300;
const CROUCH_MS = 200;
const SETTLE_MS = 300;

export type BirdPose = {
  x: number;
  y: number;
  /** -1 left .. 1 right; near 0 while it turns round. */
  face: number;
  /** In the air, 0..1, and off its line over the ground, units (for the shadow). */
  fly: number;
  height: number;
  /** Pressed down before a spring and after a landing, 0..1. */
  crouch: number;
  /** Wing beat phase, radians, and how hard it beats (0 glides with the wings held out). */
  beat: number;
  flap: number;
  /** Nose up, radians. */
  pitch: number;
  /** Banked into a turn, -1..1. */
  bank: number;
  /** Feet out for the landing, 0..1. */
  feet: number;
  /** A hop on the perch, units up. */
  hop: number;
  peck: number;
  /** Head turned, -1..1, and feathers fluffed, 0..1. */
  look: number;
  fluff: number;
  alert: number;
  /** 0 out of sight .. 1. */
  shown: number;
};
export const createBirdPose = (): BirdPose => ({
  x: 0,
  y: 0,
  face: 1,
  fly: 0,
  height: 0,
  crouch: 0,
  beat: 0,
  flap: 0,
  pitch: 0,
  bank: 0,
  feet: 0,
  hop: 0,
  peck: 0,
  look: 0,
  fluff: 0,
  alert: 0,
  shown: 1,
});

/** One hop every so often: a sideways skip with a little arc. */
const HOP_EVERY_MS = 2_600;
const HOP_MS = 230;

const sideAt = (i: number, cycle: number) => (rand(SEED + i, cycle, 2) - 0.5) * 7;
const faceAt = (i: number, cycle: number) => (rand(SEED + i, cycle, 4) > 0.5 ? 1 : -1);
const perchOf = (i: number, slot: number) =>
  PERCHES[Math.floor(rand(SEED + FLOCK[i]! * 97, slot, 11) * PERCHES.length)]!;

/** What a bird sitting still does at `now`: hops, pecks, glances. Offsets are written round (0, 0). */
function sitting(i: number, now: number, p: BirdPose) {
  p.fly = 0;
  p.height = 0;
  p.flap = 0;
  p.pitch = 0;
  p.bank = 0;
  p.feet = 0;
  p.crouch = 0;
  p.shown = 1;
  p.alert = 0;
  if (now <= 0) {
    p.x = 0;
    p.y = 0;
    p.face = faceAt(i, 0);
    p.hop = 0;
    p.peck = 0;
    p.look = 0;
    p.fluff = 0;
    return;
  }
  const at = now + i * 1_370;
  const cycle = Math.floor(at / HOP_EVERY_MS);
  const into = at - cycle * HOP_EVERY_MS;
  // A dip, the hop, a dip.
  const k = clamp01((into - 90) / HOP_MS);
  p.x = lerp(sideAt(i, cycle - 1), sideAt(i, cycle), smoothstep(k));
  p.y = 0;
  p.hop = k > 0 && k < 1 ? 4 * k * (1 - k) * 3.2 : 0;
  p.crouch = window01(into, 0, 130, 60) * 0.8 + window01(into, 90 + HOP_MS - 20, 90 + HOP_MS + 170, 70) * 0.6;
  // It turns round in the air.
  p.face = lerp(faceAt(i, cycle - 1), faceAt(i, cycle), smoothstep(k));
  // Two or three quick pecks in a row, in some of the pauses.
  const pecks = rand(SEED + i, cycle, 6) < 0.55 ? 2 + Math.floor(rand(SEED + i, cycle, 7) * 2) : 0;
  const jab = (into - 900) / 190;
  p.peck = jab > 0 && jab < pecks ? Math.sin((jab - Math.floor(jab)) * Math.PI) ** 0.8 : 0;
  p.look = gaze(at, SEED + i, 640, 75) * (1 - p.peck);
  // Now and then it fluffs itself up and settles.
  const fluffAt = at % 14_300;
  p.fluff = window01(fluffAt, 1_600, 3_000, 220) * (1 + Math.sin(at / 24) * 0.12);
}

/** Puts `p` `k` (0..1) of the way through a flight between two spots, rising `arc` over the line. */
export function flight(
  p: BirdPose,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  k: number,
  arc: number,
  now: number,
  i: number,
) {
  const e = smoothstep(k);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const far = Math.hypot(dx, dy);
  const bow = Math.sin(k * Math.PI);
  const side = i % 2 ? 1 : -1;
  // Out to one side and back, and up and over; between beats it sinks a little.
  const out = bow * Math.min(46, far * 0.12) * side;
  const nx = far > 1 ? -dy / far : 0;
  const ny = far > 1 ? dx / far : 0;
  const gust = Math.sin(now / 330 + i * 2.1);
  p.height = Math.sin(e * Math.PI) * (arc + Math.min(34, far * 0.06)) + gust * 2.4 * bow;
  p.x = lerp(x0, x1, e) + nx * out;
  p.y = lerp(y0, y1, e) + ny * out * 0.6 - p.height;
  p.fly = smoothstep(Math.min(k / 0.05, (1 - k) / 0.06));
  const climb = 1 - smoothstep((k - 0.18) / 0.16);
  const flare = smoothstep((k - 0.76) / 0.14);
  const burst = smoothstep(gust * 2.2 + 0.9);
  p.flap = Math.max(climb, flare * 0.9, burst);
  p.beat = (now / 1000) * TAU * 7.5 + i * 1.3;
  p.pitch = climb * 0.5 * smoothstep(k / 0.06) + flare * 0.75 * smoothstep((1 - k) / 0.05);
  p.bank = Math.sin(k * TAU) * 0.6 * side * Math.min(1, far / 200);
  p.feet = Math.max(1 - smoothstep(k / 0.15), smoothstep((k - 0.8) / 0.12));
  p.crouch = 0;
  p.hop = 0;
  p.peck = 0;
  p.look = 0;
  p.fluff = 0;
  p.alert = 0;
}

const perched = createBirdPose();

/** Where bird `i` is at `now` when nothing bothers it (`fed`: at the feeder), and what it does there. */
export function birdGoal(i: number, now: number, fed: boolean, p: BirdPose): BirdPose {
  sitting(i, now, p);
  if (fed) {
    const spot = FEEDER_SPOTS[i % FEEDER_SPOTS.length]!;
    p.x = spot.x + p.x * 0.5;
    p.y += spot.y;
    // Seed to eat: hardly a glance between pecks.
    if (now > 0)
      p.peck = Math.max(
        p.peck,
        Math.max(0, Math.sin(now / 105 + i * 2)) * window01((now + i * 700) % 2_400, 300, 1_900, 150),
      );
    return p;
  }
  const row = (i - 2.5) * 10;
  const slot = Math.floor(now / SLOT_MS);
  const from = perchOf(i, slot);
  const to = perchOf(i, slot + 1);
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  const take = clamp(700 + far * 2.6, 900, 2_600);
  const at = now - slot * SLOT_MS - (SLOT_MS - LEAVE_MS) - (i % 3) * 140 - rand(SEED + i, slot, 15) * 90;
  if (now <= 0 || from === to || at < -CROUCH_MS) {
    p.x += from.x + row;
    p.y += from.y;
    return p;
  }
  const k = at / take;
  if (k >= 1) {
    p.x += to.x + row;
    p.y += to.y;
    // The dip of the landing.
    p.crouch = Math.max(p.crouch, window01(at - take, -40, SETTLE_MS, 110) * 0.8);
    // Turned the way it came in, then the way it sits.
    p.face = lerp(to.x >= from.x ? 1 : -1, p.face, smoothstep((at - take) / SETTLE_MS));
    return p;
  }
  const way = to.x >= from.x ? 1 : -1;
  const { x, y, face, crouch } = Object.assign(perched, p);
  if (k <= 0) {
    // Turning to go, and the crouch before the spring.
    const w = smoothstep((at + CROUCH_MS) / CROUCH_MS);
    p.x = from.x + row + x;
    p.y = from.y + y;
    p.face = lerp(face, way, w);
    p.crouch = Math.max(crouch, w);
    p.peck *= 1 - w;
    return p;
  }
  flight(p, from.x + row + x, from.y + y, to.x + row + x, to.y + y, k, 16, now, i);
  p.face = way;
  p.crouch = 1 - smoothstep(k / 0.06);
  return p;
}

// ---------------------------------------------------------------------------------------------
// Drawing

const COLOURS: readonly (readonly [string, string, string])[] = [
  ["#8a6a4a", "#d9c7a3", "#5c4630"],
  ["#7a8a96", "#c8553d", "#4c5a66"],
  ["#4b7fc4", "#f2d85a", "#2e4f82"],
  ["#8a6a4a", "#d9c7a3", "#5c4630"],
  ["#6e6a63", "#e9e4d8", "#3f3c37"],
  ["#4b7fc4", "#f2d85a", "#2e4f82"],
];
const BILL = "#f2a93b";
const INK = "#1d1a1c";

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, rot = 0) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rot, 0, TAU);
  ctx.fill();
};

/** A wing from the shoulder: up on the way up, fingers trailing the wrist. `reach` is how far it spreads. */
function wing(ctx: Ctx, x: number, y: number, up: number, late: number, reach: number, colour: string) {
  ctx.fillStyle = colour;
  const wristX = x - 0.6;
  const wristY = y - up * 3.6 * reach;
  const tipX = x - 3.4;
  const tipY = y - (up * 3.6 + late * 4) * reach;
  ctx.beginPath();
  ctx.moveTo(x + 1.5, y);
  ctx.quadraticCurveTo(wristX + 1.8, wristY - up * 0.6, tipX, tipY);
  ctx.quadraticCurveTo(x - 2.6, lerp(y, wristY, 0.35), x - 2.1, y + 0.3);
  ctx.closePath();
  ctx.fill();
}

/** One bird, by `alpha`. */
export function drawBird(ctx: Ctx, p: BirdPose, i: number, anim: number, alpha: number) {
  const a = alpha * p.shown;
  if (a <= 0.01) return;
  const [body, belly, wingColour] = COLOURS[i % COLOURS.length]!;
  // Turning round it narrows instead of flipping.
  const dir = p.face >= 0 ? 1 : -1;
  const wide = 0.42 + 0.58 * Math.abs(p.face);
  const air = p.fly;
  ctx.save();
  ctx.lineCap = "round";
  if (p.height < 30) {
    ctx.globalAlpha = a * (1 - p.height / 30) * 0.2;
    oval(ctx, p.x, p.y + p.height + 0.3, 3.2 - p.hop * 0.25, 1, "#0a0a16");
  }
  ctx.globalAlpha = a;
  ctx.translate(p.x, p.y - p.hop);
  ctx.scale(dir * wide, 1);
  const squash = p.crouch;
  const puff = 1 + p.fluff * 0.16;
  const legs = lerp(1.5 - squash * 1, 0.9, air);
  // Feet: on the perch, tucked in flight, thrown forward to land.
  if (air < 0.6 || p.feet > 0.1) {
    ctx.strokeStyle = "#5a4632";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    const ahead = air * p.feet * 1.6;
    ctx.moveTo(-0.7, -legs - 0.6);
    ctx.lineTo(-0.9 + ahead, air * p.feet * 0.6);
    ctx.moveTo(0.9, -legs - 0.6);
    ctx.lineTo(1 + ahead, air * p.feet * 0.6);
    ctx.stroke();
  }
  ctx.translate(0, -legs - 1.6 + squash * 0.4);
  // Sitting, a bird stands at a slant; flying it lies along its way, nose up to climb and to brake.
  const slope = lerp(-0.2 - p.alert * 0.4 + p.peck * 0.75 + squash * 0.12, -p.pitch * 0.9, air);
  ctx.rotate(slope);
  const down = Math.sin(p.beat);
  const late = Math.sin(p.beat - 0.9);
  const up = p.flap * down + (1 - p.flap) * 0.22;
  const lag = p.flap * late + (1 - p.flap) * 0.12;
  if (air > 0.05) wing(ctx, 0.3, -0.7, up + p.bank * 0.35, lag + p.bank * 0.35, air, body);
  // Tail: a slim fan, spread to brake, flicked after a hop.
  const flick = p.hop * 0.25 + p.crouch * 0.5 + (anim > 0 ? window01(anim % 3_100, 0, 260, 90) * 0.7 : 0);
  const fan = 0.7 + air * p.feet * 1.1;
  ctx.fillStyle = wingColour;
  ctx.beginPath();
  ctx.moveTo(-2, -0.7);
  ctx.lineTo(-6.2, -fan * 0.6 + 0.3 - flick * (1 - air));
  ctx.lineTo(-6.1, fan * 0.6 + 0.7 - flick * (1 - air));
  ctx.lineTo(-2, 0.9);
  ctx.fill();
  celOval(ctx, 0, 0, lerp(3.4, 3.7, air) * puff, lerp(2.5, 1.9, air) * puff * (1 - squash * 0.08), body);
  oval(ctx, 0.8, 0.8, 2.1 * puff, 1.3 * puff, belly);
  if (air < 0.95) {
    ctx.globalAlpha = a * (1 - air);
    oval(ctx, -0.9, -0.4 + p.fluff * 0.3, 2.4, 1.35 * puff, wingColour, 0.12);
    ctx.globalAlpha = a;
  }
  if (air > 0.05) wing(ctx, 0.4, -0.2, up - p.bank * 0.35, lag - p.bank * 0.35, air, wingColour);
  // The head keeps level whatever the body does, and jabs down to peck.
  ctx.rotate(-slope * 0.8);
  const hx = lerp(2.7, 3.5, air) + p.peck * 1.3;
  const hy = lerp(-2.7 - p.alert * 1.3 + squash * 0.5 + p.fluff * 0.5, -0.9, air) + p.peck * 2.6;
  const look = p.look * (1 - air);
  oval(ctx, hx, hy, 1.95, 1.9, body);
  oval(ctx, hx + 2 - Math.abs(look) * 0.7, hy + 0.3 + p.peck * 0.5, 1.05, 0.5, BILL, p.peck * 0.6);
  const shut = anim > 0 && (anim + i * 911) % 2_900 < 110;
  oval(ctx, hx + 0.75 - look * 0.75, hy - 0.4, 0.5, shut ? 0.12 : 0.5, INK);
  ctx.restore();
}
