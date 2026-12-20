import { shade } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import type { Scene } from "./lobby-draw";
import type { PetDraw, PetFrame } from "./pets-layer";
import type { PetAccessory, PetCoat, PetSpot, RoomPet } from "./pets";

/**
 * The resident cats and dogs, drawn procedurally around their feet at (0, 0), lobby units. Side
 * views are drawn facing right and mirrored for left; down shows the face, up the back. Poses:
 * stand, walk, run, sit, groom, sleep (curled up, breathing), play (a cat bats yarn, a dog
 * play-bows) and sniff. A season adds a small accessory on the head or neck
 * (`PET_SEASON_ACCESSORY`).
 *
 * Shapes are soft (rounded boxes with a light top and a shaded belly, over a soft contact shadow)
 * and the motion is continuous: a smooth gait with a little squash, a wagging or curling tail,
 * breathing, ear flicks every few seconds, a dog's panting, and a head turned toward someone
 * nearby (`PetDraw.look`). All of it comes from the pet's clock (`phase` plus a per-pet offset),
 * so it is the same on every screen. Reduced motion freezes every animation (the layer passes
 * phase 0 and a still pose).
 */

type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
/** Where the head and neck are in the drawn pose, for the accessory. */
type Anchor = { head: Box; neck: { x: number; y: number }; view: "side" | "front" | "back" };

const TAU = Math.PI * 2;
const PINK = "#e99aa6";
const INK = "#1d1a1c";

/** A soft box: a rounded rectangle, so legs read as pills and bodies as rounded loaves. */
const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, colour: string) => {
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  ctx.fillStyle = colour;
  // Eyes, noses and stripes are too small to show a rounded corner: a plain fill is cheaper.
  if (w < 1.6 || h < 1.6) {
    ctx.fillRect(x, y, w, h);
    return;
  }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(3, Math.min(w, h) * 0.45));
  ctx.fill();
};

/** Fur shading over a body box: a light back and a shaded belly, flat translucent fills. */
function fur(ctx: Ctx, b: Box) {
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath();
  ctx.roundRect(b.x + 1, b.y + 0.4, b.w - 2, b.h * 0.34, Math.min(2, b.h * 0.17));
  ctx.fill();
  ctx.fillStyle = "rgba(30,18,40,0.14)";
  ctx.beginPath();
  ctx.roundRect(b.x + 1, b.y + b.h * 0.66, b.w - 2, b.h * 0.34, Math.min(2, b.h * 0.17));
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// Motion (pure, tested)

/** A dog's tail swing at `t` ms, -1 to 1: a brisk wag, faster when excited (a pat, play). */
export const wagCurve = (t: number, excited: boolean): number =>
  t <= 0 ? 0 : Math.sin(t / (excited ? 55 : 95)) * (excited ? 1 : 0.75);

/** A cat's tail curl at `t` ms, -1 to 1: a slow lazy sway with a flick near the tip. */
export const curlCurve = (t: number): number => (t <= 0 ? 0 : Math.sin(t / 650) * 0.8 + Math.sin(t / 210) * 0.2);

/**
 * An ear flick at `t` ms, 0 to 1: every few seconds (the gap varies by the slot), one quick
 * twitch lasting about 180 ms, then still. Zero at phase 0 (reduced motion).
 */
export function earFlick(t: number): number {
  if (t <= 0) return 0;
  const slot = Math.floor(t / 4_200);
  const at = ((slot * 2_654_435_761) % 1_000) / 1_000;
  const age = t - slot * 4_200 - at * 3_000;
  return age > 0 && age < 180 ? Math.sin((age / 180) * Math.PI) : 0;
}

/** Breathing at `t` ms, -1 to 1: slow asleep, quicker awake; a panting dog breathes fast. */
export const breath = (t: number, mode: "sleep" | "awake" | "pant"): number =>
  t <= 0 ? 0 : Math.sin(t / (mode === "sleep" ? 700 : mode === "pant" ? 95 : 420));

/** Walk or run cycle angle at `t` ms, in radians: legs swing with sin, the body bobs with |sin|. */
export const gaitAngle = (t: number, run: boolean, cat: boolean): number =>
  (t / (run ? 130 : cat ? 230 : 190)) * Math.PI * 2;

const tri = (ctx: Ctx, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
};

/** How big each kind of pet is drawn. */
function sizeOf(pet: RoomPet): number {
  if (pet.species === "cat") return 1.4;
  return pet.build === "retriever" ? 1.6 : pet.build === "corgi" ? 1.5 : 1.4;
}

/** The colours of each body part for a coat. */
function partColours(coat: PetCoat) {
  const points = coat.pattern === "points";
  return {
    body: coat.base,
    head: points ? shade(coat.base, -0.05) : coat.base,
    face: points ? coat.accent : coat.base,
    ear: points || coat.pattern === "calico" ? coat.accent : coat.base,
    tail: points || coat.pattern === "tabby" ? coat.accent : coat.base,
    leg: points ? coat.accent : coat.base,
    paw: coat.pattern === "socks" || coat.pattern === "tuxedo" ? coat.belly : points ? coat.accent : coat.base,
    far: shade(coat.base, -0.22),
    belly: coat.belly,
  };
}

/** Pattern marks over a side-view body box. */
function bodyMarks(ctx: Ctx, coat: PetCoat, b: Box) {
  switch (coat.pattern) {
    case "tabby":
      for (let x = b.x + 2; x < b.x + b.w - 1; x += 3.5) rect(ctx, x, b.y, 1.5, b.h * 0.55, coat.accent);
      break;
    case "tuxedo":
    case "socks":
      rect(ctx, b.x + 1, b.y + b.h - 2, b.w - 2, 2, coat.belly);
      break;
    case "calico":
      rect(ctx, b.x + 1, b.y, b.w * 0.35, b.h * 0.6, coat.accent);
      rect(ctx, b.x + b.w * 0.55, b.y, b.w * 0.3, b.h * 0.5, "#3b3029");
      break;
    case "patch":
      rect(
        ctx,
        b.x + b.w * 0.2,
        b.y,
        b.w * 0.45,
        b.h * 0.55,
        coat.accent === coat.base ? shade(coat.base, -0.2) : coat.accent,
      );
      rect(ctx, b.x + 1, b.y + b.h - 2, b.w - 2, 2, coat.belly);
      break;
    case "points":
    case "solid":
      rect(ctx, b.x + 1, b.y + b.h - 1.5, b.w - 2, 1.5, coat.belly);
      break;
  }
}

function legs(
  ctx: Ctx,
  xs: readonly number[],
  top: number,
  w: number,
  colour: string,
  paw: string,
  lift: readonly number[],
) {
  for (let i = 0; i < xs.length; i++) {
    const up = lift[i] ?? 0;
    rect(ctx, xs[i]!, top - up, w, -top, colour);
    rect(ctx, xs[i]!, -1.5 - up, w, 1.5, paw);
  }
}

// ---------------------------------------------------------------------------------------------
// Heads

function catEars(ctx: Ctx, h: Box, colour: string, view: Anchor["view"], flick = 0) {
  const inner = view === "back" ? colour : PINK;
  const f = flick * 1.4;
  if (view === "side") {
    tri(ctx, h.x + 0.5, h.y + 0.5, h.x + 2.5 - f * 0.5, h.y - 3.5 + f * 0.6, h.x + 4, h.y + 0.5, colour);
    tri(ctx, h.x + 4, h.y + 0.5, h.x + 6 - f, h.y - 3.5 + f * 0.8, h.x + 7.5, h.y + 0.5, colour);
    tri(ctx, h.x + 4.8, h.y, h.x + 6 - f, h.y - 2 + f * 0.5, h.x + 6.8, h.y, inner);
    return;
  }
  tri(ctx, h.x, h.y + 0.5, h.x + 1, h.y - 3.5, h.x + 3.5, h.y, colour);
  tri(ctx, h.x + h.w - 3.5, h.y, h.x + h.w - 1 + f, h.y - 3.5 + f, h.x + h.w, h.y + 0.5, colour);
  tri(ctx, h.x + 1, h.y, h.x + 1.4, h.y - 2, h.x + 2.6, h.y, inner);
  tri(ctx, h.x + h.w - 2.6, h.y, h.x + h.w - 1.4, h.y - 2, h.x + h.w - 1, h.y, inner);
}

function dogEars(ctx: Ctx, pet: RoomPet, h: Box, colour: string, view: Anchor["view"], flop: number) {
  const ear = shade(colour, -0.18);
  if (pet.build === "corgi") {
    if (view === "side") tri(ctx, h.x + 1, h.y + 0.5, h.x + 3, h.y - 5, h.x + 5, h.y + 0.5, colour);
    else {
      tri(ctx, h.x - 0.5, h.y + 1, h.x + 0.5, h.y - 5, h.x + 4, h.y, colour);
      tri(ctx, h.x + h.w - 4, h.y, h.x + h.w - 0.5, h.y - 5, h.x + h.w + 0.5, h.y + 1, colour);
      if (view === "front") {
        tri(ctx, h.x + 0.8, h.y, h.x + 1.2, h.y - 3, h.x + 2.8, h.y, PINK);
        tri(ctx, h.x + h.w - 2.8, h.y, h.x + h.w - 1.2, h.y - 3, h.x + h.w - 0.8, h.y, PINK);
      }
    }
    return;
  }
  if (pet.build === "terrier") {
    if (view === "side") tri(ctx, h.x + 1, h.y + 1, h.x + 3, h.y - 2.5, h.x + 5, h.y + 1, ear);
    else {
      tri(ctx, h.x - 0.5, h.y + 1.5, h.x + 1, h.y - 2.5, h.x + 3.5, h.y + 0.5, ear);
      tri(ctx, h.x + h.w - 3.5, h.y + 0.5, h.x + h.w - 1, h.y - 2.5, h.x + h.w + 0.5, h.y + 1.5, ear);
    }
    return;
  }
  // Floppy ears that swing a little.
  if (view === "side") rect(ctx, h.x + 1, h.y + 1 + flop * 0.3, 3, 6, ear);
  else {
    rect(ctx, h.x - 1.5, h.y + 1 + flop * 0.3, 2.5, 6, ear);
    rect(ctx, h.x + h.w - 1, h.y + 1 - flop * 0.3, 2.5, 6, ear);
  }
}

/** A head, its ears and face. `blink` closes the eyes. */
function head(
  ctx: Ctx,
  pet: RoomPet,
  h: Box,
  view: Anchor["view"],
  blink: boolean,
  flop: number,
  motion: HeadMotion = STILL_HEAD,
) {
  const c = partColours(pet.coat);
  const coat = pet.coat;
  const cat = pet.species === "cat";
  if (cat) catEars(ctx, h, c.ear, view, motion.flick);
  rect(ctx, h.x, h.y, h.w, h.h, c.head);
  // A soft light on the crown.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.roundRect(h.x + 1, h.y + 0.5, h.w - 2, h.h * 0.32, 1.5);
  ctx.fill();
  if (coat.pattern === "tabby" && view !== "side") {
    rect(ctx, h.x + h.w / 2 - 0.5, h.y, 1, 2, coat.accent);
    rect(ctx, h.x + h.w / 2 - 2.5, h.y, 1, 1.5, coat.accent);
    rect(ctx, h.x + h.w / 2 + 1.5, h.y, 1, 1.5, coat.accent);
  }
  if (coat.pattern === "calico") rect(ctx, h.x, h.y, h.w * 0.5, h.h * 0.5, coat.accent);
  if (!cat) dogEars(ctx, pet, h, c.ear, view, flop + motion.flick * 1.5);
  if (view === "back") return;
  // Eyes follow whoever the pet is looking at.
  const look = motion.look;

  if (view === "side") {
    // Muzzle forward, one eye.
    if (cat) {
      if (coat.pattern === "points") rect(ctx, h.x + h.w - 4, h.y + 1, 4, h.h - 1, c.face);
      else if (coat.pattern !== "solid" && coat.pattern !== "tabby")
        rect(ctx, h.x + h.w - 3, h.y + h.h - 3, 3, 3, coat.belly);
      if (blink) rect(ctx, h.x + h.w - 4, h.y + 3, 2, 0.8, INK);
      else {
        rect(ctx, h.x + h.w - 4, h.y + 2.2, 2, 2, coat.eyes);
        rect(ctx, h.x + h.w - 3.2 + look * 0.5, h.y + 2.2, 1, 2, INK);
      }
      rect(ctx, h.x + h.w - 0.6, h.y + h.h - 3, 1.2, 1, PINK);
    } else {
      const muzzle = coat.pattern === "points" || coat.pattern === "patch" ? coat.belly : shade(coat.base, 0.12);
      if (motion.pant > 0) rect(ctx, h.x + h.w + 0.4, h.y + h.h - 1.4, 1.8, 1.6 + motion.pant * 1.4, "#e86a7e");
      rect(ctx, h.x + h.w - 1, h.y + h.h - 4, 4, 4 - motion.pant * 0.6, muzzle);
      rect(ctx, h.x + h.w + 2, h.y + h.h - 4.2, 1.6, 1.6, INK);
      if (blink) rect(ctx, h.x + h.w - 3.5, h.y + 2.8, 2, 0.8, INK);
      else rect(ctx, h.x + h.w - 3.2, h.y + 2, 1.6, 1.8, INK);
    }
    return;
  }

  const mid = h.x + h.w / 2;
  if (coat.pattern === "points") rect(ctx, mid - 3, h.y + 2, 6, h.h - 2, c.face);
  if (coat.pattern === "tuxedo" || coat.pattern === "socks" || coat.pattern === "patch")
    tri(ctx, mid - 2.5, h.y + h.h, mid, h.y + 2.5, mid + 2.5, h.y + h.h, coat.belly);
  if (pet.build === "corgi" || (coat.pattern === "patch" && !cat)) rect(ctx, mid - 0.75, h.y, 1.5, h.h, coat.belly);
  const eyeY = h.y + h.h * 0.38;
  const ex = look * 0.6;
  if (blink) {
    rect(ctx, mid - 3.2, eyeY + 0.8, 2, 0.8, INK);
    rect(ctx, mid + 1.2, eyeY + 0.8, 2, 0.8, INK);
  } else if (cat) {
    rect(ctx, mid - 3.2, eyeY, 2, 2, coat.eyes);
    rect(ctx, mid + 1.2, eyeY, 2, 2, coat.eyes);
    rect(ctx, mid - 2.6 + ex, eyeY, 0.8, 2, INK);
    rect(ctx, mid + 1.8 + ex, eyeY, 0.8, 2, INK);
  } else {
    rect(ctx, mid - 3 + ex, eyeY, 1.6, 1.8, INK);
    rect(ctx, mid + 1.4 + ex, eyeY, 1.6, 1.8, INK);
    // A glint.
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(mid - 2.2 + ex, eyeY + 0.2, 0.5, 0.5);
    ctx.fillRect(mid + 2.2 + ex, eyeY + 0.2, 0.5, 0.5);
  }
  if (cat) rect(ctx, mid - 0.6, h.y + h.h - 2.6, 1.2, 1, PINK);
  else {
    if (motion.pant > 0) rect(ctx, mid - 1, h.y + h.h - 0.8, 2, 1.4 + motion.pant * 1.4, "#e86a7e");
    rect(ctx, mid - 2, h.y + h.h - 3.2, 4, 3.2, coat.pattern === "points" ? coat.belly : shade(coat.base, 0.12));
    rect(ctx, mid - 1, h.y + h.h - 3.4, 2, 1.4, INK);
  }
}

/** What moves on a head this frame: an ear flick (0..1), the look (-1..1, in drawing space) and panting (0..1). */
type HeadMotion = { flick: number; look: number; pant: number };
const STILL_HEAD: HeadMotion = { flick: 0, look: 0, pant: 0 };
/** Reused each pet, so drawing allocates nothing. */
const motion: HeadMotion = { flick: 0, look: 0, pant: 0 };
/** The look of the pet being drawn, in its own facing (set by `drawPet`). */
let lookNow = 0;

function headMotion(pet: RoomPet, t: number, pose: PetDraw["pose"]): HeadMotion {
  motion.flick = earFlick(t);
  motion.look = lookNow;
  // Dogs pant while they stand about or sit, and after a run.
  const pants = pet.species === "dog" && (pose === "sit" || pose === "stand" || pose === "play" || pose === "run");
  motion.pant = pants && t > 0 ? 0.5 + 0.5 * Math.abs(Math.sin(t / 95)) : 0;
  return motion;
}

// ---------------------------------------------------------------------------------------------
// Tails

function tail(ctx: Ctx, pet: RoomPet, x: number, y: number, phase: number, mode: "up" | "low" | "wag" | "floor") {
  const c = partColours(pet.coat).tail;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (pet.species === "cat") {
    const curl = curlCurve(phase);
    ctx.strokeStyle = c;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (mode === "floor") {
      // Wrapped along the floor, the tip lifting now and then.
      ctx.moveTo(x, y - 1);
      ctx.quadraticCurveTo(x - 5, y - 0.6, x - 8, y - 2 - Math.max(0, curl) * 1.5);
    } else if (mode === "low") {
      ctx.moveTo(x, y + 1);
      ctx.quadraticCurveTo(x - 4, y + 2, x - 7, y + 2.5 + curl * 0.8);
    } else {
      // Up in a question mark, swaying.
      ctx.moveTo(x - 1, y + 1);
      ctx.bezierCurveTo(x - 4, y - 1, x - 3 + curl * 1.5, y - 6, x - 2 + curl * 2.2, y - 9);
    }
    ctx.stroke();
    const ringed = pet.coat.pattern === "tabby" || pet.coat.pattern === "socks" || pet.coat.pattern === "tuxedo";
    if (ringed && mode === "up") {
      ctx.fillStyle = pet.coat.pattern === "tabby" ? shade(c, -0.25) : pet.coat.belly;
      ctx.beginPath();
      ctx.arc(x - 2 + curl * 2.2, y - 9, 1.1, 0, TAU);
      ctx.fill();
    }
    return;
  }
  const wag = mode === "wag" ? wagCurve(phase, false) * 1.6 : 0;
  ctx.strokeStyle = c;
  if (pet.build === "corgi") {
    rect(ctx, x - 2 + wag * 0.3, y - 1, 2.5, 2.5, c);
    return;
  }
  ctx.beginPath();
  if (pet.build === "terrier") {
    // A short upright tail, wagging.
    ctx.lineWidth = 1.8;
    ctx.moveTo(x - 0.5, y);
    ctx.quadraticCurveTo(x - 1.5, y - 3, x - 1 + wag, y - 5);
    ctx.stroke();
    return;
  }
  // Retriever: a feathery tail sweeping side to side.
  ctx.lineWidth = 2.4;
  ctx.moveTo(x - 0.5, y);
  ctx.quadraticCurveTo(x - 4, y - 0.5 + wag * 0.6, x - 7.5, y - 3 + wag * 1.4);
  ctx.stroke();
  ctx.strokeStyle = shade(c, 0.12);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 0.2 + wag * 0.6);
  ctx.lineTo(x - 7, y - 2 + wag * 1.4);
  ctx.stroke();
}

// ---------------------------------------------------------------------------------------------
// Poses

/** Stand, walk, run or sniff, from the side (facing right). */
function sideStanding(ctx: Ctx, pet: RoomPet, d: PetDraw, t: number): Anchor {
  const c = partColours(pet.coat);
  const cat = pet.species === "cat";
  const corgi = pet.build === "corgi";
  const legH = cat ? 4 : corgi ? 3 : pet.build === "retriever" ? 6 : 5;
  const bodyH = cat ? 7 : pet.build === "retriever" ? 8 : 7;
  const bodyW = cat ? 15 : corgi ? 18 : pet.build === "retriever" ? 18 : 15;
  const run = d.pose === "run";
  const moving = (d.pose === "walk" || run) && t > 0;
  // A smooth gait: legs swing on a sine, paws lift on its upper half, the body bobs and squashes
  // as the feet land. Standing, it breathes.
  const g = gaitAngle(t, run, cat);
  const sg = moving ? Math.sin(g) : 0;
  const cg = moving ? Math.cos(g) : 0;
  const swing = sg * (run ? 2.2 : 1.4);
  const bob = moving ? -Math.abs(sg) * (run ? 1.2 : 0.7) : 0;
  const squash = moving ? Math.abs(cg) * (run ? 0.9 : 0.5) : breath(t, "awake") * 0.3;
  const body: Box = { x: -bodyW / 2, y: -legH - bodyH + bob + squash * 0.5, w: bodyW, h: bodyH - squash * 0.5 };
  const legW = cat ? 2 : 2.5;
  const back = body.x + 1.5;
  const front = body.x + body.w - legW - 1.5;
  const up = (v: number) => (v > 0 ? v * (run ? 1.6 : 1.1) : 0);
  // Far legs first, darker.
  legs(ctx, [back + 1 - swing, front - 1 + swing], -legH, legW, c.far, shade(c.paw, -0.2), [up(-cg), up(cg)]);
  const wagMode = !cat ? "wag" : d.pose === "sniff" ? "low" : "up";
  tail(ctx, pet, body.x + 1, body.y + 2, t, wagMode);
  rect(ctx, body.x, body.y, body.w, body.h, c.body);
  bodyMarks(ctx, pet.coat, body);
  fur(ctx, body);
  legs(ctx, [back + swing, front - swing], -legH, legW, c.leg, c.paw, [up(cg), up(-cg)]);
  const hw = cat ? 8 : 8;
  const hh = cat ? 7 : 8;
  const low = d.pose === "sniff" ? 5 + Math.max(0, Math.sin(t / 170)) * 1.2 : 0;
  const nod = moving ? cg * 0.5 : 0;
  const h: Box = {
    x: body.x + body.w - hw + (cat ? 3 : 4) + lookNow * 0.6,
    y: body.y - hh + 3 + low + nod - Math.abs(lookNow) * 0.4,
    w: hw,
    h: hh,
  };
  if (!cat && pet.coat.pattern === "patch") rect(ctx, h.x - 1, body.y, 4, body.h - 1, pet.coat.belly);
  head(ctx, pet, h, "side", blinkAt(t), moving ? swing : 0, headMotion(pet, t, d.pose));
  return { head: h, neck: { x: h.x + 1, y: h.y + h.h - 0.5 }, view: "side" };
}

/** Sitting (and grooming) from the side. */
function sideSitting(ctx: Ctx, pet: RoomPet, d: PetDraw, t: number): Anchor {
  const c = partColours(pet.coat);
  const cat = pet.species === "cat";
  const tall = cat ? 0 : pet.build === "retriever" ? 3 : 1;
  tail(ctx, pet, cat ? -4 : -5, 0, t, cat ? "floor" : "wag");
  const haunch: Box = { x: -6, y: -8 - tall, w: 9, h: 8 + tall };
  rect(ctx, haunch.x, haunch.y, haunch.w, haunch.h, c.body);
  if (pet.coat.pattern === "tabby") rect(ctx, haunch.x + 2, haunch.y + 1, 1.5, 4, pet.coat.accent);
  if (pet.coat.pattern === "calico") rect(ctx, haunch.x, haunch.y, 5, 4, "#3b3029");
  fur(ctx, haunch);
  const heave = breath(t, pet.species === "dog" ? "pant" : "awake") * (pet.species === "dog" ? 0.25 : 0.35);
  const chest: Box = { x: 1, y: -13 - tall * 2 - heave, w: 6, h: 13 + tall * 2 + heave };
  rect(ctx, chest.x, chest.y, chest.w, chest.h, c.body);
  if (pet.coat.pattern !== "solid" && pet.coat.pattern !== "tabby")
    rect(ctx, chest.x + 3, chest.y + 2, 3, chest.h - 4, pet.coat.belly);
  rect(ctx, -5, -2, 4, 2, c.paw);
  const groom = d.pose === "groom";
  const lick = groom && Math.sin(t / 150) > 0;
  const lickLift = groom ? Math.max(0, Math.sin(t / 150)) : 0;
  legs(ctx, [chest.x + 3], -4, 2, c.leg, c.paw, [0]);
  if (groom) rect(ctx, chest.x + 5, chest.y + 3 - lickLift * 1.2, 2, 4, c.paw);
  else legs(ctx, [chest.x + 1], -4, 2, c.far, c.paw, [0]);
  const hw = 8;
  const hh = cat ? 7 : 8;
  const h: Box = {
    x: chest.x - 1 + (groom ? 1 : 0) + lookNow * 0.7,
    y: chest.y - hh + 2 + (groom ? 2 + lickLift * 0.6 : 0) - Math.abs(lookNow) * 0.4,
    w: hw,
    h: hh,
  };
  head(ctx, pet, h, "side", groom || blinkAt(t), 0, groom ? STILL_HEAD : headMotion(pet, t, d.pose));
  if (lick) rect(ctx, h.x + h.w - 0.5, h.y + h.h - 1.5, 1.2, 1.5, PINK);
  return { head: h, neck: { x: h.x + 2, y: h.y + h.h }, view: "side" };
}

/** Curled up asleep, breathing. Drawn the same from every side. */
function curled(ctx: Ctx, pet: RoomPet, t: number): Anchor {
  const c = partColours(pet.coat);
  const cat = pet.species === "cat";
  const w = cat ? 16 : pet.build === "retriever" ? 20 : 17;
  const h = (cat ? 6 : 7) + breath(t, "sleep") * 0.6;
  // A curled loaf: one soft oval that rises and falls.
  ctx.fillStyle = c.body;
  ctx.beginPath();
  ctx.ellipse(0, -h / 2 - 0.3, w / 2, h / 2 + 0.8, 0, 0, TAU);
  ctx.fill();
  fur(ctx, { x: -w / 2 + 1, y: -h - 1, w: w - 2, h: h + 1 });
  if (pet.coat.pattern === "tabby")
    for (let x = -w / 2 + 2; x < w / 2 - 4; x += 3.5) rect(ctx, x, -h - 1, 1.5, 3, pet.coat.accent);
  if (pet.coat.pattern === "calico") {
    rect(ctx, -w / 2 + 1, -h - 1, 5, 4, pet.coat.accent);
    rect(ctx, 0, -h, 4, 3, "#3b3029");
  }
  if (pet.coat.pattern === "patch")
    rect(
      ctx,
      -w / 2 + 3,
      -h - 1,
      6,
      3,
      pet.coat.accent === pet.coat.base ? shade(pet.coat.base, -0.2) : pet.coat.accent,
    );
  // Tail wrapped round the front, its tip twitching in a dream.
  rect(ctx, -w / 2 + 1, -2.2, w - 4, 2.2, c.tail);
  rect(ctx, -w / 2 + 0.5, -2.8 - Math.max(0, curlCurve(t * 0.6)) * 0.8, 2.4, 2.4, c.tail);
  const hb: Box = { x: w / 2 - 8, y: -h - 2, w: 7, h: 6 };
  if (cat) catEars(ctx, hb, c.ear, "side", earFlick(t * 0.5));
  rect(ctx, hb.x, hb.y, hb.w, hb.h, c.head);
  if (!cat) dogEars(ctx, pet, hb, c.ear, "side", earFlick(t * 0.5));
  rect(ctx, hb.x + hb.w - 3.5, hb.y + 2.5, 2, 0.8, INK);
  if (!cat) rect(ctx, hb.x + hb.w - 1, hb.y + hb.h - 3, 3, 3, shade(pet.coat.base, 0.12));
  return { head: hb, neck: { x: hb.x + 1, y: hb.y + hb.h }, view: "side" };
}

/** A cat crouched batting a yarn ball; a dog in a play bow, bouncing. */
function sidePlaying(ctx: Ctx, pet: RoomPet, t: number): Anchor {
  const c = partColours(pet.coat);
  if (pet.species === "cat") {
    const wiggle = Math.sin(t / 90);
    const batK = Math.max(0, Math.sin(t / 140));
    const bat = batK > 0.5;
    tail(ctx, pet, -7, -6, t, "up");
    rect(ctx, -9 + wiggle, -10, 6, 5, c.body);
    const body: Box = { x: -8, y: -8, w: 15, h: 5 };
    rect(ctx, body.x, body.y, body.w, body.h, c.body);
    bodyMarks(ctx, pet.coat, body);
    legs(ctx, [-7, -4], -3, 2, c.leg, c.paw, [0, 0]);
    fur(ctx, body);
    rect(ctx, 5, -3 - batK * 3, 5 - batK, 2, c.paw);
    const h: Box = { x: 4, y: -13, w: 8, h: 7 };
    head(ctx, pet, h, "side", false, 0, headMotion(pet, t, "play"));
    // Yarn.
    const bounce = Math.abs(Math.sin(t / 200)) * (bat ? 3 : 1);
    const yx = 15;
    const yy = -3 - bounce;
    ctx.fillStyle = "#d94f7a";
    ctx.beginPath();
    ctx.arc(yx, yy, 3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#f3a1bd";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(yx, yy, 1.8, 0.3, 2.6);
    ctx.moveTo(yx + 2, yy + 2);
    ctx.lineTo(yx + 6, yy + 3);
    ctx.stroke();
    return { head: h, neck: { x: h.x + 1, y: h.y + h.h }, view: "side" };
  }
  const hop = Math.abs(Math.sin(t / 160)) * 2;
  ctx.translate(0, -hop);
  const legH = pet.build === "corgi" ? 3 : pet.build === "retriever" ? 6 : 5;
  tail(ctx, pet, -8, -legH - 9, t, "wag");
  // Back end up, chest down, front legs stretched forward.
  legs(ctx, [-8, -5], -legH, 2.5, c.leg, c.paw, [0, 0]);
  rect(ctx, -9, -legH - 8, 9, 8, c.body);
  rect(ctx, -1, -legH - 5, 10, 6, c.body);
  rect(ctx, 4, -2, 9, 2, c.leg);
  rect(ctx, 11, -2, 2, 2, c.paw);
  const h: Box = { x: 7, y: -legH - 9, w: 8, h: 8 };
  head(ctx, pet, h, "side", false, Math.sin(t / 120) * 2, headMotion(pet, t, "play"));
  ctx.translate(0, hop);
  return { head: { ...h, y: h.y - hop }, neck: { x: h.x + 1, y: h.y + h.h - hop }, view: "side" };
}

/** Facing the viewer (down) or away (up): standing, walking or sitting. */
function frontBack(ctx: Ctx, pet: RoomPet, d: PetDraw, t: number, view: "front" | "back"): Anchor {
  const c = partColours(pet.coat);
  const cat = pet.species === "cat";
  const sitting = d.pose === "sit" || d.pose === "groom" || d.pose === "play";
  const moving = (d.pose === "walk" || d.pose === "run") && t > 0;
  const g = gaitAngle(t, d.pose === "run", cat);
  const sg = moving ? Math.sin(g) : 0;
  const hop = d.pose === "play" && !cat ? Math.abs(Math.sin(t / 160)) * 2 : moving ? Math.abs(sg) * 0.7 : 0;
  const legH = cat ? 4 : pet.build === "corgi" ? 3 : pet.build === "retriever" ? 6 : 5;
  const w = cat ? 11 : pet.build === "retriever" ? 13 : 11;
  ctx.translate(0, -hop);
  const tailX = w / 2 - 1;
  if (view === "front") tail(ctx, pet, tailX + 3, -legH - 3, t, cat ? "up" : "wag");
  let top: number;
  if (sitting) {
    const bodyH = (cat ? 11 : 13) + breath(t, pet.species === "dog" ? "pant" : "awake") * 0.3;
    top = -bodyH;
    rect(ctx, -w / 2, top, w, bodyH, c.body);
    fur(ctx, { x: -w / 2, y: top, w, h: bodyH });
    if (view === "front") {
      rect(
        ctx,
        -2,
        top + 2,
        4,
        bodyH - 3,
        pet.coat.pattern === "solid" || pet.coat.pattern === "tabby" ? shade(c.body, 0.12) : pet.coat.belly,
      );
      rect(ctx, -3.5, -2, 2.5, 2, c.paw);
      rect(ctx, 1, -2, 2.5, 2, c.paw);
    } else {
      tail(ctx, pet, 1, -1, t, cat ? "floor" : "wag");
    }
  } else {
    const bodyH = cat ? 7 : 8;
    top = -legH - bodyH;
    const xs = [-w / 2 + 0.5, -w / 2 + 3, w / 2 - 5, w / 2 - 2.5];
    const a = Math.max(0, sg) * 1.2;
    const b = Math.max(0, -sg) * 1.2;
    legs(ctx, xs, -legH, 2, c.leg, c.paw, [a, b, b, a]);
    rect(ctx, -w / 2, top, w, bodyH, c.body);
    fur(ctx, { x: -w / 2, y: top, w, h: bodyH });
    if (pet.coat.pattern === "tabby")
      for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 3) rect(ctx, x, top, 1.3, 2.5, pet.coat.accent);
    if (view === "back") tail(ctx, pet, 1, top + 1, t, cat ? "up" : "wag");
  }
  const hw = cat ? 10 : 11;
  const hh = cat ? 8 : 9;
  const h: Box = { x: -hw / 2 + (view === "front" ? lookNow * 1.2 : 0), y: top - hh + 2, w: hw, h: hh };
  head(
    ctx,
    pet,
    h,
    view,
    view === "front" && (d.pose === "groom" || blinkAt(t)),
    moving ? sg : 0,
    headMotion(pet, t, d.pose),
  );
  ctx.translate(0, hop);
  return { head: { ...h, y: h.y - hop }, neck: { x: 0, y: h.y + h.h - hop }, view };
}

/** A blink every few seconds. Phase 0 (reduced motion) keeps the eyes open. */
const blinkAt = (t: number) => t > 0 && t % 3_600 < 140;

// ---------------------------------------------------------------------------------------------
// Accessories

function accessory(ctx: Ctx, kind: PetAccessory, a: Anchor) {
  const h = a.head;
  const cx = h.x + h.w / 2;
  switch (kind.kind) {
    case "santa-hat": {
      tri(ctx, h.x + 0.5, h.y + 0.5, cx + (a.view === "side" ? -3 : 3), h.y - 8, h.x + h.w - 0.5, h.y + 0.5, "#d62f2f");
      rect(ctx, h.x - 0.5, h.y - 0.5, h.w + 1, 2, "#f6f3ee");
      ctx.fillStyle = "#f6f3ee";
      ctx.beginPath();
      ctx.arc(cx + (a.view === "side" ? -3 : 3), h.y - 8, 1.5, 0, TAU);
      ctx.fill();
      return;
    }
    case "party-hat":
      tri(ctx, cx - 3, h.y + 0.5, cx, h.y - 8, cx + 3, h.y + 0.5, kind.colour);
      rect(ctx, cx - 1.6, h.y - 3.5, 3.2, 1, "#ffd23f");
      rect(ctx, cx - 0.8, h.y - 9.5, 1.6, 1.6, "#ffd23f");
      return;
    case "witch-hat":
      rect(ctx, h.x - 2, h.y - 0.5, h.w + 4, 1.6, "#2c2238");
      tri(ctx, cx - 3, h.y, cx + 1.5, h.y - 9, cx + 3, h.y, "#2c2238");
      rect(ctx, cx - 3, h.y - 1.8, 6, 1.2, "#f28c28");
      return;
    case "bow": {
      const x = a.view === "side" ? h.x + 2 : h.x + h.w - 2.5;
      const y = h.y + 0.5;
      tri(ctx, x - 3, y - 2, x, y, x - 3, y + 2, kind.colour);
      tri(ctx, x + 3, y - 2, x, y, x + 3, y + 2, kind.colour);
      rect(ctx, x - 0.8, y - 0.8, 1.6, 1.6, shade(kind.colour, -0.25));
      return;
    }
    case "bandana": {
      const { x, y } = a.neck;
      tri(ctx, x - 3.5, y - 0.5, x + 3.5, y - 0.5, x, y + 4, kind.colour);
      rect(ctx, x - 3.5, y - 0.8, 7, 1.2, kind.stripe);
      return;
    }
    case "bunny-ears":
      for (const dx of [-2.5, 2.5]) {
        ctx.fillStyle = "#f7f4f0";
        ctx.beginPath();
        ctx.ellipse(cx + dx, h.y - 4.5, 1.6, 4.5, dx * 0.06, 0, TAU);
        ctx.fill();
        ctx.fillStyle = PINK;
        ctx.beginPath();
        ctx.ellipse(cx + dx, h.y - 4.2, 0.7, 3, dx * 0.06, 0, TAU);
        ctx.fill();
      }
      return;
    case "peci":
      rect(ctx, h.x + 0.5, h.y - 2.5, h.w - 1, 3, "#1f1d22");
      rect(ctx, h.x + 0.5, h.y - 0.5, h.w - 1, 0.8, "#3a3740");
      return;
    case "flower": {
      const x = a.view === "side" ? h.x + 2 : h.x + 1.5;
      const y = h.y + 0.5;
      ctx.fillStyle = kind.colour;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + Math.cos((i / 5) * TAU) * 1.5, y + Math.sin((i / 5) * TAU) * 1.5, 1.1, 0, TAU);
        ctx.fill();
      }
      rect(ctx, x - 0.6, y - 0.6, 1.2, 1.2, "#fff3b0");
      return;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// One pet, the floor layer and the overlays

function drawBall(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = "#cbe14a";
  ctx.beginPath();
  ctx.arc(x, y - 2.4, 2.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#f8f8ea";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(x - 1.2, y - 2.4, 1.6, -1, 1);
  ctx.stroke();
}

/** One pet at its spot: shadow, hint ring, body in its pose, accessory, a carried ball. */
export function drawPet(ctx: Ctx, d: PetDraw, frame: Pick<PetFrame, "accessory" | "reducedMotion">, accent: string) {
  const { pet } = d;
  const t = frame.reducedMotion ? 0 : d.phase + hashPhase(pet.id);
  if (d.ball === "rolling" || (d.ball === "lying" && d.pose !== "play")) drawBall(ctx, d.ballX, d.ballY);
  ctx.save();
  // Not snapped to pixels, so a walking pet glides.
  ctx.translate(d.x, d.y);
  const s = sizeOf(pet);
  // A soft contact shadow: two stacked translucent ovals, wider when lying down.
  const wide = d.pose === "sleep" ? 1.15 : 1;
  ctx.fillStyle = "rgba(20,14,30,0.1)";
  ctx.beginPath();
  ctx.ellipse(0, 0.3, 10 * s * wide, 3.2 * s, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(20,14,30,0.14)";
  ctx.beginPath();
  ctx.ellipse(0, 0.2, 7 * s * wide, 2 * s, 0, 0, TAU);
  ctx.fill();
  if (d.near) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(0, 0, 13 * s, 4.2 * s, 0, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.scale(s, s);
  const side = d.facing === "left" || d.facing === "right" || d.pose === "sleep";
  const mirrored = side && (d.facing === "left" || (d.pose === "sleep" && d.facing === "up"));
  if (mirrored) ctx.scale(-1, 1);
  // The look is in room space (+ right); drawing space flips with the pet.
  lookNow = frame.reducedMotion ? 0 : (d.look ?? 0) * (mirrored ? -1 : 1);
  let anchor: Anchor;
  if (d.pose === "sleep") anchor = curled(ctx, pet, t);
  else if (!side) anchor = frontBack(ctx, pet, d, t, d.facing === "down" ? "front" : "back");
  else if (d.pose === "sit" || d.pose === "groom") anchor = sideSitting(ctx, pet, d, t);
  else if (d.pose === "play") anchor = sidePlaying(ctx, pet, t);
  else anchor = sideStanding(ctx, pet, d, t);
  if (frame.accessory) accessory(ctx, frame.accessory, anchor);
  if (d.ball === "carried" || (d.ball === "lying" && d.pose === "play" && pet.species === "dog")) {
    const mouth = anchor.view === "side" ? anchor.head.x + anchor.head.w + 2 : anchor.head.x + anchor.head.w / 2;
    drawBall(ctx, mouth, anchor.head.y + anchor.head.h + 2.5);
  }
  ctx.restore();
}

/** A small per-pet offset so two pets in a room do not animate in step. */
const hashPhase = (id: string) => (id.charCodeAt(0) * 97 + id.length * 331) % 1_000;

/** Pet cushions on the floor, under everyone: drawn whether or not a pet is on them. */
export function drawPetFloor(ctx: Ctx, cushions: readonly PetSpot[]) {
  for (const spot of cushions) {
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y + 1, 17, 6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#8b4f6e";
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y - 1, 16, 6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#c9789f";
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y - 1.5, 11, 3.8, 0, 0, TAU);
    ctx.fill();
  }
}

/**
 * Draws the pets in `frame.items` from index `from` while their `y` is at most `maxY`, and
 * returns the next index. lobby-draw.ts calls it before each person (sorted by `y`), so pets and
 * people overlap correctly. Pets off screen are skipped.
 */
export function drawPetsUntil(ctx: Ctx, frame: PetFrame, from: number, maxY: number, accent: string): number {
  let i = from;
  const items = frame.items;
  while (i < items.length && items[i]!.y <= maxY) {
    const d = items[i]!;
    if (d.visible) drawPet(ctx, d, frame, accent);
    i++;
  }
  return i;
}

const screenUnits = (px: number, scene: Pick<Scene, "camera" | "dpr">) =>
  Math.round(px * scene.dpr) / scene.dpr / scene.camera.scale;

function heartPath(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.4, x, y - r * 0.5);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.closePath();
}

/** Over the pets: a heart after a pat, a snub's puff, sleepy z's, and the name while it reacts. */
export function drawPetOverlays(ctx: Ctx, frame: PetFrame, scene: Pick<Scene, "camera" | "dpr" | "font" | "now">) {
  for (const d of frame.items) {
    if (!d.visible) continue;
    const top = d.y - 24 * sizeOf(d.pet);
    if (d.heart >= 0) {
      const rise = frame.reducedMotion ? 4 : d.heart * 16;
      ctx.globalAlpha = frame.reducedMotion ? 1 : 1 - Math.max(0, d.heart - 0.7) / 0.3;
      ctx.fillStyle = "#e8455f";
      heartPath(ctx, d.x + 6, top - rise, 6);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (d.refused) {
      // A grey huff and a little cross mark: not today.
      ctx.fillStyle = "rgba(230,230,235,0.9)";
      for (const [dx, dy, r] of [
        [-9, -2, 2.6],
        [-13, -5, 2],
        [-16, -8, 1.4],
      ] as const) {
        ctx.beginPath();
        ctx.arc(d.x + (d.facing === "left" ? -dx : dx), top + 10 + dy, r, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = "#d8343f";
      ctx.lineWidth = 1.4;
      const mx = d.x + 7;
      const my = top - 2;
      ctx.beginPath();
      ctx.moveTo(mx - 3, my - 1);
      ctx.lineTo(mx - 1, my - 1);
      ctx.lineTo(mx - 1, my - 3);
      ctx.moveTo(mx + 3, my - 1);
      ctx.lineTo(mx + 1, my - 1);
      ctx.lineTo(mx + 1, my - 3);
      ctx.moveTo(mx - 3, my + 1);
      ctx.lineTo(mx - 1, my + 1);
      ctx.lineTo(mx - 1, my + 3);
      ctx.moveTo(mx + 3, my + 1);
      ctx.lineTo(mx + 1, my + 1);
      ctx.lineTo(mx + 1, my + 3);
      ctx.stroke();
    }
    if (d.pose === "sleep" && !d.tag) {
      // Three z's float up, sway, grow and fade, one after another.
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      for (let i = 0; i < (frame.reducedMotion ? 1 : 3); i++) {
        const k = frame.reducedMotion ? 0.3 : ((((scene.now + hashPhase(d.pet.id) * 7) / 2_600 + i / 3) % 1) + 1) % 1;
        ctx.globalAlpha = frame.reducedMotion ? 0.9 : Math.sin(k * Math.PI) * 0.9;
        ctx.font = canvasFont(scene.font, 5 + k * 4, 700);
        ctx.fillText("z", d.x + 6 + k * 6 + Math.sin(k * 6 + i) * 2, d.y - 10 - k * 18);
      }
      ctx.globalAlpha = 1;
    }
    if (d.tag) {
      const size = screenUnits(10, scene);
      ctx.font = canvasFont(scene.font, size, 600);
      const label = `${d.pet.species === "cat" ? "🐱" : "🐶"} ${d.pet.name}`;
      const w = ctx.measureText(label).width + size * 1.1;
      const h = size * 1.55;
      const y = d.y + 6;
      ctx.fillStyle = "rgba(22,24,32,0.72)";
      ctx.beginPath();
      ctx.roundRect(d.x - w / 2, y, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, d.x, y + h / 2 + size * 0.05);
    }
  }
}
