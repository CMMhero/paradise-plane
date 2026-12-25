import { clamp01, smoothDamp, smoothstep, spring, stepSpring, type Spring } from "./procedural";

/**
 * Between sitting (or lying) and standing. One number, `up`, runs from 0 on the seat to 1 on their feet at an
 * even pace, and everything the body does follows from it: the weight goes forward over the feet, the legs
 * push, the head overshoots a little and settles. Turning back half way just runs it the other way, from where
 * the body is.
 *
 * Walking starts before they are quite up: `go` is how much of a step already counts. What the body stays
 * behind is kept as an offset from where they really are and made up over the next steps, so nothing stops
 * between getting up and walking off, and nobody's place, hit box or camera hears of it.
 */

export type PostureKind = "seat" | "bed" | "hammock";

/** All the way, ms. */
export const RISE_MS: Record<PostureKind, number> = { seat: 230, bed: 430, hammock: 430 };
const LOWER_MS: Record<PostureKind, number> = { seat: 260, bed: 480, hammock: 480 };
/** From this far up the first step begins. */
const STEP_AT: Record<PostureKind, number> = { seat: 0.18, bed: 0.4, hammock: 0.4 };
/** Smoothing times, seconds: making up what the body stayed behind, and sliding onto a seat. */
const CATCH_S = 0.5;
/** ...once they stand still again: a short step aside is soon over. */
const CLOSE_S = 0.24;
const GLIDE_S = 0.12;
const RATE_S = 0.02;
/** A place this far off in one go is a door, not a slide. */
const GLIDE_MAX = 150;

/** Lying, from the bed's own point: the head on the pillow; across the hammock. */
const PILLOW_DY = -12;
const HAMMOCK_DX = -18;
const HAMMOCK_DY = -2;
/** Sitting on the edge of the bed with the feet on the floor beside it; in front of the hammock. */
const EDGE_DX = 34;
const HAMMOCK_OUT = 14;
/** From here up the feet are on the floor, and the body is on its way to their own place. */
export const FEET_AT = 0.56;
const lain = { x: 0, y: 0 };
/** Where the body lies or sits, from the bed's own point, below `FEET_AT`. Reused. */
export function lainAt(kind: PostureKind, up: number, side: number): Readonly<{ x: number; y: number }> {
  const edge = smoothstep((up - 0.06) / 0.5);
  const bed = kind === "bed";
  lain.x = bed ? side * EDGE_DX * edge : HAMMOCK_DX * (1 - edge);
  lain.y = bed ? PILLOW_DY * (1 - edge) : HAMMOCK_DY * (1 - edge) + side * HAMMOCK_OUT * edge;
  return lain;
}

export type Posture = {
  kind: PostureKind;
  up: number;
  rate: Spring;
  /** How far from their place the body still is. */
  x: Spring;
  y: Spring;
  /** The bounce of the push, and the give of the cushion. */
  pop: Spring;
  /** The side of the bed (or hammock) they get out at, -1..1. */
  side: Spring;
  way: number;
  /** Their feet are on the floor (beds and hammocks). */
  out: boolean;
  /** When they were last quite up, and from what. */
  upAt: number;
};

export const posture = (kind: PostureKind | null): Posture => ({
  kind: kind ?? "seat",
  up: kind ? 0 : 1,
  rate: spring(0),
  x: spring(0),
  y: spring(0),
  pop: spring(0),
  side: spring(1),
  way: 1,
  out: !kind || kind === "seat",
  upAt: 0,
});

const settle = (s: Spring, x = 0) => {
  s.x = x;
  s.v = 0;
};

/** How much of a step counts by now. */
export const goOf = (p: Pick<Posture, "kind" | "up">): number =>
  smoothstep((p.up - STEP_AT[p.kind]) / (1 - STEP_AT[p.kind]));
/** 1 sitting .. 0 standing, for `FigurePose.sit`. */
export const sitOf = (up: number): number => 1 - smoothstep((up - 0.16) / 0.72);
/** The weight over the feet, 0..1..0; under way in the first frame. */
export const leanOf = (up: number): number => (up <= 0 || up >= 1 ? 0 : Math.sin(Math.PI * clamp01(up / 0.92) ** 0.55));

export type PostureFrame = {
  /** What they are on, or null. */
  on: PostureKind | null;
  /** They changed seat this frame, and were drawn `dx, dy` from where they are now. */
  switched: boolean;
  dx: number;
  dy: number;
  /** How far they walked this frame. */
  mx: number;
  my: number;
  /** The side of the bed that is free. */
  side: number;
  now: number;
  dt: number;
  still: boolean;
};

export function stepPosture(p: Posture, f: PostureFrame): void {
  const { dt } = f;
  if (f.on) p.kind = f.on;
  const aim = f.on ? 0 : 1;
  if (f.still) {
    p.up = aim;
    p.out = aim === 1 || p.kind === "seat";
    settle(p.rate);
    settle(p.x);
    settle(p.y);
    settle(p.pop);
    return;
  }
  if (f.switched) {
    const near = Math.hypot(f.dx, f.dy) < GLIDE_MAX;
    settle(p.x, near ? f.dx : 0);
    settle(p.y, near ? f.dy : 0);
    if (p.up <= 0 || p.up >= 1) {
      const along = p.kind === "hammock" ? f.dy : f.dx;
      p.way = f.on && Math.abs(along) > 3 ? Math.sign(along) : f.side;
      settle(p.side, p.way);
    }
  }
  const was = p.up;
  if (p.up !== aim) {
    smoothDamp(p.rate, aim ? 1000 / RISE_MS[p.kind] : -1000 / LOWER_MS[p.kind], RATE_S, dt);
    p.up = clamp01(p.up + p.rate.x * dt);
    if (p.up === aim) settle(p.rate);
  }
  // The edge of the bed is a place of its own: what is left between it and theirs is walked like any step.
  const out = p.kind === "seat" || p.up >= FEET_AT;
  if (out !== p.out) {
    const k = out ? 1 : -1;
    const at = lainAt(p.kind, FEET_AT, p.side.x);
    p.x.x += at.x * k;
    p.y.x += at.y * k;
    p.out = out;
  }
  // The legs push them a touch past upright; the cushion gives under them and comes back.
  if (aim && was < 0.7 && p.up >= 0.7) p.pop.v += 26;
  else if (!aim && was > 0.12 && p.up <= 0.12) p.pop.v -= 40;
  if (aim && was < 1 && p.up === 1) p.upAt = f.now;
  stepSpring(p.pop, 0, 300, 17, dt);

  const go = goOf(p);
  if (aim && !f.switched && p.up < 1) {
    p.x.x -= f.mx * (1 - go);
    p.y.x -= f.my * (1 - go);
    // Out on the side they set off to.
    const along = p.kind === "hammock" ? f.my : f.mx;
    if (p.up < 0.4 && Math.abs(along) > 0.6) p.way = Math.sign(along);
  }
  // Into bed: they sit down where they stopped, at its edge, not where the walk ends.
  const downs = !aim && p.kind !== "seat" && p.out && !f.switched;
  if (downs) {
    p.x.x -= f.mx;
    p.y.x -= f.my;
  }
  if (!p.out) smoothDamp(p.side, p.way, 0.09, dt);
  if (!f.switched && !downs) {
    const time = !aim ? GLIDE_S : f.mx === 0 && f.my === 0 ? CLOSE_S : CATCH_S;
    smoothDamp(p.x, 0, time, aim ? dt * go : dt);
    smoothDamp(p.y, 0, time, aim ? dt * go : dt);
    if (Math.abs(p.x.x) + Math.abs(p.y.x) < 0.02) {
      settle(p.x);
      settle(p.y);
    }
  }
}
