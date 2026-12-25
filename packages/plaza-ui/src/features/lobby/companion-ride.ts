import { AVATAR_RADIUS, type LobbyPet } from "@plaza/contracts";
import { clamp01, easeInOutSine, lerp, smoothstep } from "./procedural";

/**
 * Off the floor: the companions that climb, flutter or glide up onto their owner's shoulder when they
 * stand about, the bat that would rather hang from a lamp, and the winged ones coming in after a door.
 * Where a pet is on its way is one number (`State.ride`, 0 on the floor to 1 up there), so it can turn
 * back at any moment; on the way down it heads for its own place on the floor, wherever that has moved
 * to, so an owner who sets off never drags it along.
 */

type Species = Exclude<LobbyPet, "none">;
const R = AVATAR_RADIUS;

type Way = "climb" | "flutter" | "glide" | "leap";
export type Ride = {
  /** Seconds the owner stands still before it goes up (a few more by its seed), and how long that takes. */
  after: number;
  ms: number;
  way: Way;
  /** Looks for a lamp to hang from first. */
  hangs?: boolean;
  /** Lands on the head, not the shoulder. */
  crown?: boolean;
};
export const RIDES: Partial<Record<Species, Ride>> = {
  monkey: { after: 4, ms: 950, way: "climb" },
  chameleon: { after: 7, ms: 2_300, way: "climb" },
  tarsier: { after: 4, ms: 520, way: "leap" },
  parrot: { after: 2.2, ms: 850, way: "flutter" },
  "sugar-glider": { after: 1.3, ms: 1_350, way: "glide" },
  bat: { after: 1, ms: 950, way: "flutter", hangs: true },
  lovebird: { after: 1.6, ms: 700, way: "flutter" },
  cockatiel: { after: 3, ms: 900, way: "flutter" },
  gecko: { after: 5, ms: 1_250, way: "climb" },
  squirrel: { after: 3.5, ms: 620, way: "climb" },
  ferret: { after: 6, ms: 800, way: "climb" },
  koala: { after: 5, ms: 2_600, way: "climb" },
  // It sets off at once, and is a while about it.
  sloth: { after: 3, ms: 7_500, way: "climb" },
  butterfly: { after: 1.2, ms: 1_500, way: "flutter", crown: true },
  ladybug: { after: 4, ms: 900, way: "flutter", crown: true },
  fairy: { after: 2, ms: 1_100, way: "flutter" },
};
/** They come in through the air when their owner arrives in a room. */
export const FLIES_IN: ReadonlySet<LobbyPet> = new Set<LobbyPet>([
  "sugar-glider",
  "bat",
  "parrot",
  "lovebird",
  "cockatiel",
  "garuda",
  "butterfly",
  "ladybug",
  "fairy",
  "pegasus",
  "griffin",
]);
export const FLY_IN_S = 1.15;
/** Down again, quicker than up. */
export const DOWN_MS = 430;

/** The top of the shoulder, over the floor and to the side of the owner's middle. */
export const SHOULDER_H = R * 1.2;
const SHOULDER_X = R * 0.88;
/** Up there it is drawn a little smaller, so it does not crowd its owner's face. */
export const RIDE_SIZE = 0.8;

export type Perch = { x: number; y: number; h: number };
const perch: Perch = { x: 0, y: 0, h: 0 };

/** The top of the head, hair and most hats under it. */
const CROWN_H = R * 2.62;

/** A shoulder of an owner at (ox, oy): the one on `side`; or the top of their head. */
export function shoulderOf(ox: number, oy: number, side: number, crown = false): Perch {
  perch.x = ox + side * SHOULDER_X * (crown ? 0.16 : 1);
  perch.y = oy;
  perch.h = crown ? CROWN_H : SHOULDER_H;
  return perch;
}

const spot = { x: 0, y: 0, z: 0 };
/** Where it is, `k` (0..1) of the way from the floor at (x, y) up to `to`: how depends on its way. */
export function rideAt(way: Way, k: number, x: number, y: number, to: Perch): { x: number; y: number; z: number } {
  const e = easeInOutSine(k);
  if (way === "climb") {
    // To the foot of it, then up, hand over hand.
    const over = smoothstep(k * 2.6);
    const up = clamp01((k - 0.28) / 0.72);
    spot.x = lerp(x, to.x, over);
    spot.y = lerp(y, to.y, over);
    spot.z = to.h * (up + Math.sin(up * Math.PI * 6) * 0.022);
    return spot;
  }
  if (way === "glide") {
    // A quick scramble up into the air behind, then a long flat glide over and in.
    const up = smoothstep(k / 0.34);
    const out = clamp01((k - 0.26) / 0.74);
    const back = Math.sin(clamp01(k / 0.5) * Math.PI) * (x < to.x ? -16 : 16);
    spot.x = lerp(x, to.x, smoothstep(out)) + back;
    spot.y = lerp(y, to.y, smoothstep(out));
    spot.z = lerp(up * (to.h + 26), to.h, easeInOutSine(out));
    return spot;
  }
  spot.x = lerp(x, to.x, e);
  spot.y = lerp(y, to.y, e);
  spot.z = to.h * e + Math.sin(k * Math.PI) * (way === "leap" ? 9 : 6);
  return spot;
}

/** How a pet that flies in is off its place, `k` 1 at first and 0 there: from high up and to `side`. */
export function flyIn(k: number, side: number): { x: number; y: number; z: number } {
  const e = k * k * (3 - 2 * k);
  spot.x = side * 96 * e;
  spot.y = -6 * e;
  spot.z = 62 * e ** 1.4;
  return spot;
}
