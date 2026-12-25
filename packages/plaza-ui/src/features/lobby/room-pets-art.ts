import { drawAsArt, pointAlong, putFoot, restPose } from "./critter-art";
import { HEADS } from "./figure-pets-head-table";
import { four, J, type Quad } from "./figure-pets-draw";
import type { Coat } from "./figure-pets-coats";
import { celShade, oval, type Mount, type PetArt, type PetPose } from "./figure-pets-kit";
import { atHead, headSeen, type Head, type Patch, type Tone } from "./figure-pets-heads";
import { locks, soft } from "./figure-pets-shapes";
import { softOval } from "./light-cast";
import { clamp, clamp01, lerp, smoothstep } from "./procedural";
import type { RoomPet } from "./pets";
import { FLOOR } from "./pets-motion";
import { buildOf, R, type Rig } from "./pets-rig";

/**
 * How each resident looks: the companions' four-legged rig (`figure-pets-draw.ts`), a row and a coat of its
 * own for every one, a little longer in the leg and smaller in the head than a companion. What it is doing comes
 * from pets-rig.ts and pets-motion.ts as joint heights and planted feet; `residentPose` reads those as a pose.
 */

type Ctx = CanvasRenderingContext2D;
type Look = { art: PetArt; coat: Coat; size: number; half: number; dog: boolean };

const face = (from: Head, over: Omit<Partial<Head>, "eye"> & { iris?: Tone }): Head => {
  const { iris, ...rest } = over;
  return { ...from, ...rest, eye: { ...from.eye, ...(iris ? { iris } : {}) } };
};
const NO_PATCH: readonly Patch[] = [];

const CAT: Omit<Quad, "face"> = {
  len: 7.4,
  rh: 2.85,
  rs: 2.6,
  leg: 4.1,
  tuck: 0.24,
  lw: 1.6,
  hr: 3.95,
  hx: 2.1,
  hy: -4.6,
  ear: "point",
  tail: { len: 11.5, up: 0.75, on: 1.2, w0: 1.9, w1: 1.4, beat: 640 },
};
const HOUND: Omit<Quad, "face"> = {
  len: 7.2,
  rh: 2.9,
  rs: 3,
  leg: 4.5,
  lw: 1.75,
  hr: 4,
  hx: 2.1,
  hy: -4.7,
  ear: "flop",
  tail: "wag",
  over: (c, p, _co, m) => tongue(c, p, m),
};

/** A dog's tongue, out as it pants (`glide` says how far: a walker has no other use for it). */
function tongue(c: Ctx, p: PetPose, m: Mount) {
  const out = p.glide * (1 - p.nap);
  if (out < 0.3 || p.groom > 0.1 || !headSeen()) return;
  const pant = p.t ? Math.sin(p.t / 90) * 0.25 : 0;
  c.save();
  c.translate(m.hx, m.hy);
  c.rotate(m.rot);
  oval(c, m.hr * atHead(1.2, 0.1), m.hr * 0.66 + pant, 0.8, 1.2 + pant, "#f27c92");
  c.restore();
}

/** Blotches with soft edges. */
const BLOT = [-0.9, -0.4, -0.1, -1.02, 0.8, -0.72, 1.05, 0.1, 0.5, 0.78, -0.3, 0.98, -1.02, 0.4] as const;
/** The bars across a tabby's back. */
function bars(c: Ctx, tone: string, hx: number, hy: number, sx: number, sy: number) {
  c.strokeStyle = tone;
  c.lineWidth = 0.95;
  c.beginPath();
  for (const k of [-0.12, 0.16, 0.44, 0.72]) {
    const x = lerp(hx, sx, k);
    const y = lerp(hy, sy, k) - 3.2;
    c.moveTo(x - 0.3, y);
    c.quadraticCurveTo(x + 0.9, y + 1.5, x + 0.1, y + 3.4);
  }
  c.stroke();
}
/** A pale bib down the front of the chest, out of sight from behind. */
const bib = (c: Ctx, co: Coat, sx: number, sy: number, f: number) =>
  J.e > -0.3 && oval(c, sx + 1.7 * f, sy + 0.7, 2 + 0.4 * (1 - f), 3.2, co.belly);

const LOOKS: Readonly<Record<string, Look>> = {
  // A corgi with a white collar, socks and blaze.
  kopral: {
    dog: true,
    size: 1.6,
    half: 4.1,
    coat: { body: "#dd8f41", belly: "#fdf6e8", dark: "#a5602a", accent: "#e8606f", stars: false },
    art: four({
      ...HOUND,
      face: HEADS.corgi,
      len: 8.2,
      rh: 3,
      rs: 3.1,
      leg: 2.9,
      lw: 1.9,
      hr: 4.2,
      hx: 1.8,
      hy: -4.5,
      ear: "tall",
      tail: "stub",
      paw: "belly",
      hide: (c, co, _hx, _hy, sx, sy, f) => void bib(c, co, sx, sy, f),
    }),
  },
  // An orange tabby.
  mochi: {
    dog: false,
    size: 1.5,
    half: 3.7,
    coat: { body: "#ee9d4e", belly: "#fbe5c4", dark: "#bd6424", accent: "#f2a3b3", stars: false },
    art: four({
      ...CAT,
      face: face(HEADS.cat, { iris: "#8fc04a" }),
      tail: { len: 11.5, up: 0.75, on: 1.2, w0: 1.9, w1: 1.5, beat: 640, tip: "dark" },
      hide: (c, co, hx, hy, sx, sy) => bars(c, co.dark, hx, hy, sx, sy),
    }),
  },
  // Black, in four white socks.
  tinta: {
    dog: false,
    size: 1.45,
    half: 3.7,
    coat: { body: "#363641", belly: "#f7f5f0", dark: "#22222b", accent: "#f2a3b3", stars: false },
    art: four({
      ...CAT,
      face: face(HEADS.cat, { iris: "#f0cc3e", patches: [[0, 30, 0.08, 0.4, 0, "belly"]] }),
      paw: "belly",
      tail: { len: 11.5, up: 0.75, on: 1.2, w0: 1.8, w1: 1.5, beat: 640, tip: "belly" },
      hide: (c, co, _hx, _hy, sx, sy, f) => void bib(c, co, sx, sy, f),
    }),
  },
  // Cream with dark points and blue eyes.
  kopi: {
    dog: false,
    size: 1.5,
    half: 3.75,
    coat: { body: "#f0e2c9", belly: "#fbf4e6", dark: "#5e4131", accent: "#4a9be4", stars: false },
    art: four({
      ...CAT,
      len: 7.5,
      rh: 2.55,
      rs: 2.4,
      leg: 4.5,
      lw: 1.45,
      hr: 3.85,
      face: face(HEADS.cat, {
        iris: "#4a9be4",
        skull: [0.94, 0.94, 0.84],
        lumps: [[0.74, 0, -0.34, 0.42, 0.36, 0.28, "dark"]],
        patches: [
          [0, -10, 0.4, 0.58, 0, "dark"],
          [34, -8, 0.32, 0.38, 16, "dark"],
        ],
      }),
      darkEars: true,
      socks: true,
      legs: "dark",
      tail: { len: 12.5, up: 0.75, on: 1, w0: 1.5, w1: 1, beat: 620, tone: "dark" },
    }),
  },
  // Round, grey and mostly asleep: a British shorthair.
  bantal: {
    dog: false,
    size: 1.55,
    half: 3.5,
    coat: { body: "#a0a8b5", belly: "#c9ced8", dark: "#77808f", accent: "#f2a3b3", stars: false },
    art: four({
      ...CAT,
      len: 7,
      rh: 3.4,
      rs: 3.1,
      leg: 3.4,
      lw: 1.9,
      hr: 4.35,
      hy: -4.5,
      tuck: 0.08,
      face: face(HEADS.cat, { iris: "#eaa02e", skull: [0.98, 1.2, 0.94], tufts: 0.1, patches: NO_PATCH }),
      earSize: 0.82,
      tail: { len: 9.5, up: 0.7, on: 1.1, w0: 2.4, w1: 2, beat: 760, plump: true },
    }),
  },
  // A golden retriever, feathered at the chest and the tail.
  bolu: {
    dog: true,
    size: 1.66,
    half: 4.1,
    coat: { body: "#e6b566", belly: "#fbe6bb", dark: "#c48f3e", accent: "#e8606f", stars: false },
    art: four({
      ...HOUND,
      len: 8.2,
      rh: 3.1,
      rs: 3.3,
      leg: 4.7,
      lw: 1.95,
      hr: 4.15,
      hx: 2.3,
      hy: -4.8,
      neck: [2.6, 2.2],
      face: face(HEADS.dog, { patches: NO_PATCH, iris: "#5f3d22" }),
      tail: { len: 8.6, up: 0.4, on: 0.7, w0: 2.4, w1: 4.6, beat: 90, plump: true, tip: "belly" },
      hide: (c, co, _hx, _hy, sx, sy, f) => void bib(c, co, sx, sy, f),
      nape(c, p, co) {
        // Longer hair down its front.
        if (p.nap > 0.5 || p.e < -0.3) return;
        const x = J.sx + 1.9 * p.f;
        locks(c, co.belly, x - 2, J.sy + 1, x + 0.9, J.sy + 0.4, 2.6, 4, p.drag * 0.8);
      },
    }),
  },
  // A Jack Russell: white with a brown saddle and mask.
  kacang: {
    dog: true,
    size: 1.5,
    half: 3.4,
    coat: { body: "#faf6ee", belly: "#ffffff", dark: "#8a5330", accent: "#e8606f", stars: false },
    art: four({
      ...HOUND,
      len: 6.8,
      rh: 2.7,
      rs: 2.8,
      leg: 4.2,
      lw: 1.6,
      hr: 3.9,
      face: face(HEADS.dog, {
        patches: [
          [36, 14, 0.4, 0.46, 0, "dark"],
          [-36, 20, 0.44, 0.52, 0, "dark"],
          [150, 24, 0.8, 0.7, 0, "dark"],
        ],
        iris: "#5f3d22",
      }),
      tail: { len: 5, up: 1.2, on: 0.4, w0: 2, w1: 1.1, beat: 80 },
      hide(c, co, hx, hy, sx) {
        soft(c, co.dark, BLOT, lerp(hx, sx, 0.2), hy - 1.7, 2.7, 1.9);
        soft(c, co.dark, BLOT, hx - 2.2, hy - 0.4, 1.3, 1.5);
      },
    }),
  },
  // A calico: white under patches of orange and black.
  belang: {
    dog: false,
    size: 1.45,
    half: 3.7,
    coat: { body: "#fbf7ee", belly: "#ffffff", dark: "#e58a34", accent: "#f2a3b3", stars: false },
    art: four({
      ...CAT,
      face: face(HEADS.cat, {
        iris: "#7fb548",
        patches: [
          [40, 34, 0.44, 0.52, 0, "#e58a34"],
          [-44, 40, 0.42, 0.5, 0, "#3f3732"],
          [150, 30, 0.7, 0.6, 0, "#e58a34"],
        ],
      }),
      marked: true,
      tail: { len: 11.5, up: 0.75, on: 1.2, w0: 1.8, w1: 1.5, beat: 640, tip: "dark" },
      hide(c, co, hx, hy, sx, sy) {
        soft(c, co.dark, BLOT, hx - 0.4, hy - 1.5, 2.3, 1.9);
        soft(c, "#3f3732", BLOT, lerp(hx, sx, 0.5), lerp(hy, sy, 0.5) - 1.9, -1.8, 1.4);
        soft(c, co.dark, BLOT, sx + 0.4, sy - 1.5, 1.5, -1.5);
        soft(c, "#3f3732", BLOT, hx - 2.4, hy + 0.6, 0.9, 1.1);
      },
    }),
  },
  // Rocky: black and tan, two tan dots over his eyes.
  bos: {
    dog: true,
    size: 1.55,
    half: 3.5,
    coat: { body: "#46444d", belly: "#cf935a", dark: "#2c2a33", accent: "#e8606f", stars: false },
    art: four({
      ...HOUND,
      len: 7,
      rh: 2.8,
      rs: 3,
      legs: "belly",
      socks: true,
      face: face(HEADS.dog, {
        patches: [
          [24, 40, 0.14, 0.12, 0, "belly"],
          [-24, 40, 0.14, 0.12, 0, "belly"],
        ],
        brow: undefined as never,
        iris: "#a8672e",
      }),
      tail: { len: 5.6, up: 1.1, on: 0.4, w0: 2.1, w1: 1.2, beat: 82 },
      hide(c, co, hx, hy, sx, sy, f) {
        soft(c, celShade(co.body, 0.2), BLOT, lerp(hx, sx, 0.4), hy - 1.9, 3.4, 1.5);
        if (J.e > -0.3) oval(c, sx + 2 * f, sy + 1.4, 1.4, 1.9, co.belly);
      },
    }),
  },
  // Baut, the warehouse's cat: a dinner jacket and green eyes.
  baut: {
    dog: false,
    size: 1.5,
    half: 3.7,
    coat: { body: "#2f2f38", belly: "#f9f7f2", dark: "#1d1d25", accent: "#f2a3b3", stars: false },
    art: four({
      ...CAT,
      face: face(HEADS.cat, { iris: "#9bdc52", patches: [[0, 12, 0.12, 0.62, 0, "belly"]] }),
      paw: "belly",
      hide(c, co, hx, hy, sx, sy, f) {
        bib(c, co, sx, sy, f);
        oval(c, lerp(hx, sx, 0.45), lerp(hy, sy, 0.45) + 2.6, 3.4, 1.2, co.belly);
      },
    }),
  },
};
export const lookOf = (pet: RoomPet): Look => LOOKS[pet.id] ?? LOOKS[pet.species === "cat" ? "mochi" : "bolu"]!;

const pose = restPose();
/** What the layer knows of a pet besides its rig: strides covered, flat out or not, and how far through a pat. */
export type Doing = { t: number; seed: number; pace: number; cycles: number; run: number; heart: number };

/** The rig as a companion's pose, pointing along `heading`; its feet stay where the room has them. */
export function residentPose(
  pet: RoomPet,
  rig: Rig,
  feet: ArrayLike<number>,
  heading: number,
  d: Doing,
): { pose: PetPose; m: 1 | -1 } {
  const look = lookOf(pet);
  const b = buildOf(pet);
  const { t } = d;
  const curl = rig[R.curl]!;
  const up = 1 - curl;
  const down = clamp01(((b.hipZ - rig[R.hipZ]!) / (b.hipZ - b.hipR * 0.92) - 0.3) / 0.62) * up;
  const bow = clamp01(((b.shoZ - rig[R.shoZ]!) / b.shoZ - 0.16) / 0.3) * up * (1 - down);
  const m = pointAlong(pose, heading, rig[R.headYaw]! + rig[R.bend]! * 0.6);
  const paw = clamp01(rig[R.paw]!);
  pose.t = t;
  pose.seed = d.seed % 97;
  pose.walk = d.pace;
  pose.run = d.run;
  pose.phase = (d.cycles - Math.floor(d.cycles)) * Math.PI * 2;
  pose.sit = down;
  pose.nap = smoothstep(curl);
  pose.stretch = smoothstep(bow);
  pose.groom = paw * down;
  pose.scratch = clamp01(rig[R.kick]!) * down;
  pose.pat = d.heart < 0 ? 0 : smoothstep(d.heart / 0.12) * smoothstep((1 - d.heart) / 0.15);
  pose.sniff = clamp01((-rig[R.headPitch]! - 0.3) / 0.25) * (1 - down) * up * (1 - bow);
  pose.shut = 1 - clamp01(rig[R.eye]!);
  // A dog pants with its tongue out; a mouth wide open in a stretch is a yawn.
  pose.glide = look.dog ? clamp01(rig[R.pant]!) * (1 - bow) : 0;
  pose.yawn = clamp01(rig[R.pant]!) * bow;
  pose.look = clamp(rig[R.headPitch]! * 0.9 - rig[R.headRoll]! * 1.1, -0.8, 0.8) * (1 - pose.sniff) * (1 - pose.groom);
  pose.ear = Math.max(rig[R.flick]!, rig[R.ear]! * 0.6);
  pose.wag = clamp01(look.dog ? rig[R.tailWag]! : 0.25 + rig[R.tailSway]! * 0.4);
  pose.breath = rig[R.breath]! * 40;
  pose.drag = d.pace * (0.3 + d.run * 0.5);
  pose.hop = clamp01(rig[R.lift]! / 4) * (1 - d.pace);
  pose.bounce = t > 0 ? Math.sin(d.cycles * Math.PI * 4) * 0.35 * d.pace : 0;

  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const scale = b.size;
  for (let i = 0; i < 4; i++) {
    const fore = i < 2;
    const side = i % 2 === 0 ? -1 : 1;
    // Its legs stand closer than the skeleton's: each print moves in by what is between the two.
    const df = (fore ? 1 : -1) * (b.half * scale - look.half * look.size);
    const dl = side * (b.stance * scale - 1.5 * look.size);
    let x = feet[i * 3]! * scale - (cos * df - sin * dl);
    let y = feet[i * 3 + 1]! * scale - (sin * df + cos * dl) * FLOOR;
    let z = feet[i * 3 + 2]! * scale;
    if (fore && paw > 0.02 && down < 0.5 && side > 0 === rig[R.hand]! >= 0) {
      // A paw out at the yarn.
      const f = (rig[R.pawF]! - b.half + look.half) * scale;
      x = lerp(x, cos * f, paw);
      y = lerp(y, sin * f * FLOOR, paw);
      z = lerp(z, rig[R.pawZ]! * scale, paw);
    }
    putFoot(pose, i, m, look.size, x, y, z);
  }
  return { pose, m };
}

/** Draws a resident at the origin. Where its head is, in the space of the origin; null never happens here. */
export function drawResident(ctx: Ctx, pet: RoomPet, p: PetPose, m: 1 | -1): { at: Mount; size: number } {
  const look = lookOf(pet);
  return { at: drawAsArt(ctx, look.art, look.coat, p, m, look.size), size: look.size };
}

const napping = restPose();
/** A ginger cat asleep across a laptop's keys, its middle at the origin. `t` 0 holds still. */
export function drawNapper(ctx: Ctx, t: number): void {
  const look = LOOKS.mochi!;
  const m = pointAlong(napping, Math.PI - 0.25, 0);
  napping.t = t;
  napping.nap = 1;
  napping.shut = 1;
  napping.breath = t > 0 ? Math.sin(t / 900) : 0;
  napping.ear = t > 0 ? clamp01(Math.sin(t / 1_900) * 9 - 8) : 0;
  softOval(ctx, 0, 5, 13, 3.4, 0.24);
  ctx.save();
  ctx.translate(1.5, 5);
  drawAsArt(ctx, look.art, look.coat, napping, m, 1.05);
  ctx.restore();
}
