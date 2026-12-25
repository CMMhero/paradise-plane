import type { LobbyPet } from "@plaza/contracts";
import { petArt } from "./figure-pets-all";
import type { Coat } from "./figure-pets-coats";
import { mount, setLite, type Mount, type PetArt, type PetPose } from "./figure-pets-kit";
import { angleDiff } from "./ease";

/**
 * The room's own animals wear the companions' drawings (`figure-pets-draw.ts` and its late ones): one duck, one
 * squirrel, one cat for the whole lobby. Their days are their own (ducks.ts, squirrels.ts, pets-motion.ts);
 * each fills in a `PetPose` from it and hands it over here with the size it is in the room.
 */

type Ctx = CanvasRenderingContext2D;

export const restPose = (): PetPose => ({
  t: 0,
  seed: 0,
  walk: 0,
  phase: 0,
  run: 0,
  sit: 0,
  lie: 0,
  nap: 0,
  breath: 0,
  shut: 0,
  ear: 0,
  look: 0,
  sniff: 0,
  scratch: 0,
  stretch: 0,
  shake: 0,
  groom: 0,
  yawn: 0,
  pat: 0,
  spit: 0,
  wag: 0,
  drag: 0,
  bounce: 0,
  tip: 0,
  hat: false,
  f: 1,
  e: 0,
  head: 0,
  feet: new Float32Array(18),
  near: 1,
  hop: 0,
  crouch: 0,
  air: 0,
  flap: 0,
  beat: 0,
  roll: 0,
  slideX: 0,
  slideY: 0,
  ride: 0,
  glide: 0,
  hang: 0,
  howl: 0,
  melt: 0,
  spine: new Float32Array(44),
  lite: false,
});

/** Under this many screen pixels a unit, the fine marks are left out. */
const LITE = 1.15;
/** How many pixels a unit of `ctx` is now. */
export const scaleOf = (ctx: Ctx): number => {
  const m = ctx.getTransform?.();
  return m ? Math.hypot(m.a, m.b) : 2;
};

/** Points `p` along `heading` with its head at `gaze` from there; 1 when it is drawn as it is, -1 mirrored. */
export function pointAlong(p: PetPose, heading: number, gaze: number): 1 | -1 {
  const m = Math.cos(heading) < 0 ? -1 : 1;
  p.f = Math.abs(Math.cos(heading));
  p.e = Math.sin(heading);
  const h = heading + gaze;
  p.head = angleDiff(0, m > 0 ? h : Math.PI - h);
  p.near = m > 0 ? 1 : 0;
  return m;
}

/** A pose as a name, for its picture (critter-stamps.ts): every number that is not at rest. */
export function poseKey(p: PetPose): string {
  let key = "";
  for (const name of NAMED) {
    const v = p[name];
    if (v !== 0) key += `${name}${Math.round(v * 100)} `;
  }
  for (let i = 0; i < 12; i++) key += `${Math.round(p.feet[i]! * 8)},`;
  return key;
}
const NAMED = [
  "t",
  "walk",
  "phase",
  "run",
  "sit",
  "nap",
  "breath",
  "shut",
  "ear",
  "look",
  "sniff",
  "scratch",
  "stretch",
  "shake",
  "groom",
  "wag",
  "drag",
  "bounce",
  "f",
  "e",
  "head",
] as const satisfies readonly (keyof PetPose)[];

/** Foot `i` at (x, y) in the room from its spot, `up` off the floor, for an animal drawn at `size`. */
export function putFoot(p: PetPose, i: number, m: 1 | -1, size: number, x: number, y: number, up: number) {
  p.feet[i * 3] = (m * x) / size;
  p.feet[i * 3 + 1] = y / size;
  p.feet[i * 3 + 2] = up / size;
}

/**
 * Draws it with its spot at the origin of `ctx`. Null while its drawing is on its way; else where its head is, in
 * the space of the origin.
 */
export function drawAs(
  ctx: Ctx,
  kind: Exclude<LobbyPet, "none">,
  coat: Coat,
  p: PetPose,
  m: 1 | -1,
  size: number,
): Mount | null {
  const art = petArt(kind);
  return art && drawAsArt(ctx, art, coat, p, m, size);
}

/** The same with a drawing of its own. */
export function drawAsArt(ctx: Ctx, art: PetArt, coat: Coat, p: PetPose, m: 1 | -1, size: number): Mount {
  p.lite = scaleOf(ctx) * size < LITE;
  ctx.save();
  ctx.scale(m * size, size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  setLite(p.lite);
  art.draw(ctx, p, coat);
  ctx.restore();
  setLite(false);
  return mount;
}
