import { outlined } from "./interact-outline";
import { CEL_CONTACT, celOval } from "./cel";
import { shade } from "./figure-draw";
import { castBelow, softOval } from "./light-cast";
import { canvasFont } from "./lobby-font";
import type { Scene } from "./lobby-draw";
import { lerp } from "./procedural";
import type { PetDraw, PetFrame } from "./pets-layer";
import type { PetAccessory, PetSpot } from "./pets";
import { FLOOR, petClock, petSeed, restingFeet } from "./pets-motion";
import { drawResident, residentPose, type Doing } from "./room-pets-art";
import { buildOf, createRig, poseInto, R, yarnAt, type PetBuild, type Rig } from "./pets-rig";

/**
 * The resident cats and dogs in the room: their shadow, their body at any heading (room-pets-art.ts draws it from
 * the rig of pets-rig.ts), the toys they play with and what a season puts on them (`PET_SEASON_ACCESSORY`). Turning
 * they turn: side, three quarters, front and back are one drawing. Reduced motion draws a still rig (the layer
 * passes phase 0).
 */

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const PINK = "#e99aa6";

const tri = (ctx: Ctx, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
};
const box = (ctx: Ctx, x: number, y: number, w: number, h: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
};
const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, rot = 0) => {
  if (rx <= 0.05 || ry <= 0.05) return;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
};

/** Where the head and neck ended up, for the accessory. */
type Anchor = {
  /** Middle of the head, its radius, how far it faces the viewer (-1 back, 1 front) and right. */
  x: number;
  y: number;
  r: number;
  toward: number;
  right: number;
  roll: number;
  neckX: number;
  neckY: number;
  earX: number;
  earY: number;
};
const anchor: Anchor = {
  x: 0,
  y: 0,
  r: 4,
  toward: 0,
  right: 1,
  roll: 0,
  neckX: 0,
  neckY: 0,
  earX: 0,
  earY: 0,
};

// ---------------------------------------------------------------------------------------------
// Accessories

function accessory(ctx: Ctx, kind: PetAccessory, a: Anchor) {
  const { r } = a;
  ctx.save();
  if (kind.kind === "bandana") ctx.translate(a.neckX, a.neckY);
  else if (kind.kind === "bow" || kind.kind === "flower") ctx.translate(a.earX, a.earY);
  else {
    ctx.translate(a.x, a.y);
    ctx.rotate(a.roll);
    ctx.translate(-a.right * r * 0.12, -r * 0.72);
  }
  // Below, the crown of the head is y 0 and half its width `w`.
  const w = r * 0.82;
  const lean = -a.right * 3;
  switch (kind.kind) {
    case "santa-hat":
      tri(ctx, -w, 0.6, lean, -7.6, w, 0.6, "#d62f2f");
      ctx.strokeStyle = "#f6f3ee";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w, 0.4);
      ctx.lineTo(w, 0.4);
      ctx.stroke();
      oval(ctx, lean, -7.6, 1.5, 1.5, "#f6f3ee");
      break;
    case "party-hat":
      tri(ctx, -3, 0.6, 0, -8, 3, 0.6, kind.colour);
      box(ctx, -1.6, -3.5, 3.2, 1, "#ffd23f");
      oval(ctx, 0, -8.4, 1, 1, "#ffd23f");
      break;
    case "witch-hat":
      oval(ctx, 0, 0.3, w + 2.2, 1.1, "#2c2238");
      tri(ctx, -3, 0.2, 1.5, -9, 3, 0.2, "#2c2238");
      box(ctx, -2.8, -1.8, 5.5, 1.2, "#f28c28");
      break;
    case "bow":
      tri(ctx, -3, -2, 0, 0, -3, 2, kind.colour);
      tri(ctx, 3, -2, 0, 0, 3, 2, kind.colour);
      oval(ctx, 0, 0, 0.9, 0.9, shade(kind.colour, -0.25));
      break;
    case "bandana":
      tri(ctx, -3.5, -0.5, 3.5, -0.5, 0, 4, kind.colour);
      box(ctx, -3.5, -0.8, 7, 1.2, kind.stripe);
      break;
    case "bunny-ears":
      for (const dx of [-2, 2]) {
        oval(ctx, dx, -4.2, 1.6, 4.5, "#f7f4f0", dx * 0.08);
        oval(ctx, dx, -4, 0.7, 3, PINK, dx * 0.08);
      }
      break;
    case "peci":
      box(ctx, -w * 0.9, -2.4, w * 1.8, 3, "#1f1d22");
      box(ctx, -w * 0.9, -0.3, w * 1.8, 0.8, "#3a3740");
      break;
    case "flower":
      for (let i = 0; i < 5; i++)
        oval(ctx, Math.cos((i / 5) * TAU) * 1.5, Math.sin((i / 5) * TAU) * 1.5, 1.1, 1.1, kind.colour);
      oval(ctx, 0, 0, 0.7, 0.7, "#fff3b0");
      break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// One pet, the floor layer and the overlays

function drawBall(ctx: Ctx, x: number, y: number, turn = 0) {
  oval(ctx, x, y - 2.4, 2.4, 2.4, "#cbe14a");
  ctx.strokeStyle = "#f8f8ea";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(x + Math.cos(turn) * 1.2, y - 2.4 + Math.sin(turn) * 1.2, 1.6, turn + Math.PI - 1, turn + Math.PI + 1);
  ctx.stroke();
}

/** A dog's ball between the floor in front of it (`held` 0) and its mouth (1), where it was last drawn. */
function mouthBall(ctx: Ctx, b: PetBuild, heading: number, held: number) {
  const reach = b.half + 6;
  drawBall(
    ctx,
    lerp(Math.cos(heading) * reach, anchor.x + anchor.right * anchor.r * 1.05, held),
    lerp(Math.sin(heading) * reach * FLOOR, anchor.y + anchor.r * 0.62 + 2.4, held),
  );
}

const yarn = { f: 0, z: 0, turn: 0 };
function drawYarn(ctx: Ctx, b: PetBuild, heading: number, tau: number, there: number) {
  if (there <= 0.02) return;
  yarnAt(b, tau, yarn);
  // It rolls in from further off, and away again when the game is over.
  yarn.f += (1 - there) * 13;
  yarn.turn += (1 - there) * 5.4;
  ctx.globalAlpha = Math.min(1, there * 2);
  const x = Math.cos(heading) * yarn.f;
  const y = Math.sin(heading) * yarn.f * FLOOR;
  oval(ctx, x, y + 0.2, 2.6, 1, CEL_CONTACT(0.2));
  // The loose end trails back over the floor.
  ctx.strokeStyle = "#f3a1bd";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x, y - 0.4);
  ctx.quadraticCurveTo(x + 3, y + 1.4, x + 5.5, y + 0.4 + Math.sin(yarn.turn) * 0.8);
  ctx.stroke();
  celOval(ctx, x, y - 2.7 - yarn.z, 2.8, 2.8, "#d94f7a");
  ctx.strokeStyle = "#f3a1bd";
  ctx.beginPath();
  ctx.arc(x, y - 2.7 - yarn.z, 1.7, yarn.turn, yarn.turn + 2.3);
  ctx.moveTo(x + Math.cos(yarn.turn + 3.6) * 0.9, y - 2.7 - yarn.z + Math.sin(yarn.turn + 3.6) * 0.9);
  ctx.arc(x, y - 2.7 - yarn.z, 0.9, yarn.turn + 3.6, yarn.turn + 5.6);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

const HEADINGS = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 } as const;
/** The rig of a pet the layer gave no motion (a still picture of a pose). */
const stillRig = createRig();
const stillFeet = new Float64Array(12);

/** The pet in its own units (`b.size` of the room's), `anchor` left where its head is. */
function paintPet(
  ctx: Ctx,
  d: PetDraw,
  rig: Rig,
  feet: ArrayLike<number>,
  heading: number,
  t: number,
  worn: PetAccessory | null,
) {
  const { pet, motion } = d;
  const s = buildOf(pet).size;
  doing.t = t;
  doing.seed = petSeed(pet);
  doing.pace = motion?.pace ?? (d.pose === "walk" || d.pose === "run" ? 1 : 0);
  doing.cycles = motion?.cycles ?? d.phase;
  doing.run = motion?.run ?? (d.pose === "run" ? 1 : 0);
  doing.heart = d.refused ? -1 : d.heart;
  const { pose, m } = residentPose(pet, rig, feet, heading, doing);
  const shift = rig[R.shift]!;
  ctx.save();
  ctx.scale(1 / s, 1 / s);
  ctx.translate(Math.cos(heading) * shift * s, Math.sin(heading) * shift * s * FLOOR - rig[R.lift]! * s * 0.8);
  const { at, size } = drawResident(ctx, pet, pose, m);
  ctx.restore();
  const k = size / s;
  const x = Math.cos(heading) * shift;
  const y = Math.sin(heading) * shift * FLOOR - rig[R.lift]! * 0.8;
  anchor.x = x + at.hx * m * k;
  anchor.y = y + at.hy * k;
  anchor.r = at.hr * k;
  anchor.toward = Math.sin(heading);
  anchor.right = Math.cos(heading);
  anchor.roll = at.rot * m;
  anchor.neckX = x + at.nx * m * k;
  anchor.neckY = y + at.ny * k;
  anchor.earX = anchor.x - anchor.right * anchor.r * 0.45;
  anchor.earY = anchor.y - anchor.r * 0.95;
  if (worn) accessory(ctx, worn, anchor);
}
const doing: Doing = { t: 0, seed: 0, pace: 0, cycles: 0, run: 0, heart: -1 };

/** One pet at its spot: shadow, body (its edge lit when it is the one picked) in its pose, accessory, its toys. */
export function drawPet(
  ctx: Ctx,
  d: PetDraw,
  frame: Pick<PetFrame, "accessory" | "reducedMotion" | "outlined" | "dpr">,
  accent: string,
) {
  const { pet } = d;
  const b = buildOf(pet);
  const heading = d.motion ? d.motion.heading : HEADINGS[d.facing];
  const t = frame.reducedMotion ? 0 : (d.clock ?? petClock(pet, d.phase));
  let rig = stillRig;
  let feet: Float64Array = stillFeet;
  if (d.motion) {
    rig = d.motion.rig;
    feet = d.motion.feet;
  } else {
    poseInto(rig, pet, d.pose, frame.reducedMotion ? 0 : d.phase, t, petSeed(pet));
    restingFeet(pet, rig, heading, feet);
  }
  const s = b.size;
  // The ball is out in front of the dog, on the floor or in its mouth (`ballHeld`), wherever it points.
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const held = d.ball === "carried" ? 1 : d.ball === "lying" ? (d.ballHeld ?? 1) : 0;
  const reach = (b.half + 6) * s;
  if (d.ball === "rolling") {
    oval(ctx, d.ballX + cos * reach, d.ballY + sin * reach * FLOOR + 0.3, 2.4, 0.9, CEL_CONTACT(0.2));
    drawBall(ctx, d.ballX + cos * reach, d.ballY + sin * reach * FLOOR - (d.ballZ ?? 0), (d.ballX + d.ballY) / 2.4);
  }
  ctx.save();
  // Not snapped to pixels, so a walking pet glides.
  ctx.translate(d.x, d.y);
  ctx.scale(s, s);
  // Its shadow: the light's, and an oval lying the way the body does, smaller when it is off the floor.
  const up = 1 - Math.min(0.35, rig[R.lift]! * 0.07);
  const long = b.half * rig[R.len]! + b.shoR * 0.8;
  castBelow(ctx, 0, 0.3, b.half * 0.8, b.half * 1.9, rig[R.lift]!);
  softOval(
    ctx,
    cos * rig[R.shift]!,
    0.3 + sin * rig[R.shift]! * FLOOR,
    Math.hypot(long * cos, (b.stance + 2.4) * sin) * up,
    Math.hypot(long * sin * FLOOR, (b.stance + 1) * cos * 0.75) * up,
    0.25,
  );
  const toy = d.motion ? d.motion.toy : d.pose === "play" && pet.species === "cat" ? 1 : 0;
  const toyAt = d.motion ? d.motion.toyAt : d.phase;
  // Pointing up the screen, what is in front of it is behind it for the viewer.
  const ahead = sin > -0.3;
  if (!ahead) {
    drawYarn(ctx, b, heading, toyAt, toy);
    if (d.ball === "carried" || d.ball === "lying") mouthBall(ctx, b, heading, held);
  }
  const paint = (c: Ctx) => paintPet(c, d, rig, feet, heading, t, frame.accessory);
  if (frame.outlined === pet.id) outlined(ctx, accent, frame.dpr ?? 1, 40, paint);
  else paint(ctx);
  if (ahead) {
    drawYarn(ctx, b, heading, toyAt, toy);
    if (d.ball === "carried" || d.ball === "lying") mouthBall(ctx, b, heading, held);
  }
  ctx.restore();
}

/** A small per-pet offset so two pets in a room do not animate in step. */
const hashPhase = (id: string) => (id.charCodeAt(0) * 97 + id.length * 331) % 1_000;

/** A pet's bed from the floor up: its side, the stuffed rim, the hollow and the soft lining, as [y, rx, ry, color]. */
const BED = [
  [2.2, 17, 7, "#8d4c70"],
  [-0.8, 17, 6.8, "#cf85aa"],
  [-0.4, 11.8, 4.1, "#a35a80"],
  [0.2, 11, 3.4, "#f3dbe4"],
] as const;
/** Pet beds on the floor, under everyone: drawn whether or not a pet is on them. */
export function drawPetFloor(ctx: Ctx, cushions: readonly PetSpot[]) {
  for (const spot of cushions) {
    ctx.fillStyle = CEL_CONTACT(0.2);
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y + 4, 19, 7, 0, 0, TAU);
    ctx.fill();
    for (const [dy, rx, ry, color] of BED) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(spot.x, spot.y + dy, rx, ry, 0, 0, TAU);
      ctx.fill();
    }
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
    const top = d.y - 24 * buildOf(d.pet).size;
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
        // Quarter steps: a new size every frame is a new font for the browser to look up and rasterise.
        ctx.font = canvasFont(scene.font, Math.round((5 + k * 4) * 4) / 4, 700);
        ctx.fillText("z", d.x + 6 + k * 6 + Math.sin(k * 6 + i) * 2, d.y - 10 - k * 18);
      }
      ctx.globalAlpha = 1;
    }
    if (d.tag) {
      const size = screenUnits(10, scene);
      ctx.font = canvasFont(scene.font, size, 600);
      const label = d.pet.name;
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
