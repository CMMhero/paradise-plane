import { AVATAR_RADIUS } from "@plaza/contracts";
import type { FigureAnim } from "./figure-anim";
import { drawContactShadow, drawFigure, figureSeed, restPose, type FigurePose } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import { livingTarget, outlined } from "./interact-outline";
import type { DrawPerson, Scene } from "./lobby-draw";
import { FEET_AT, lainAt } from "./posture";
import { clamp01, lerp, smoothstep } from "./procedural";
import { rgba, shade } from "./room-art-kit";
import { beddingOf } from "./room-art-world";

/**
 * Someone in a bed or hammock, and on their way in or out of it. Everything follows one number that runs
 * evenly from 0 (lying) to 1 (on their feet), `1 - anim.lie` (posture.ts), so nothing pops, others see the
 * same, and changing their mind half way runs it back from where the body is:
 *
 * - Bed: the eyes open, the blanket folds back from the side they get out at while they sit up and swing
 *   over to that edge; feet on the floor they push up and step off, toward wherever they already walk.
 * - Hammock: they tip up out of the cloth, which sinks back, put their feet down and stand; it swings on
 *   for a moment without them (`drawSwings`).
 *
 * The blanket and the cloth slide into the ones painted in the room, so there is no moment they vanish.
 */

const R = AVATAR_RADIUS;
/** The pillow: where a sleeper's feet origin sits, above the bed's seat point. */
const PILLOW_DY = -12;
/** How far the body comes up while it swings round. */
const SIT_UP = 5;

const NOWHERE = { x: 0, y: 0 };
const shown: FigurePose = restPose();

/** Draws someone resting or getting in or out of a bed or hammock. False (nothing drawn) otherwise. */
export function drawResting(
  ctx: CanvasRenderingContext2D,
  scene: Pick<Scene, "now" | "reducedMotion" | "font" | "photos" | "accent"> & Partial<Pick<Scene, "interact" | "dpr">>,
  drawn: Pick<DrawPerson, "entry" | "isYou" | "facing">,
  anim: Pick<FigureAnim, "lie" | "rest" | "pose" | "x" | "y"> & Partial<Pick<FigureAnim, "side" | "lift" | "out">>,
  /** The lean of the walk they are getting into. */
  lean = 0,
): boolean {
  const rest = anim.rest;
  if (!rest || !(anim.lie > 0)) return false;
  const { now, reducedMotion } = scene;
  const person = drawn.entry.person;
  const t = reducedMotion ? 0 : now;
  const up = 1 - anim.lie;
  const side = anim.side ?? 1;
  const bed = rest.kind === "bed";
  // Over to the edge, then onto their feet and away.
  const edge = smoothstep((up - 0.06) / 0.5);
  const off = smoothstep((up - 0.5) / 0.5);
  const lying = 1 - edge;
  Object.assign(shown, anim.pose);
  shown.sit = up < 0.02 ? 1 : Math.min(0.999, 1 - smoothstep((up - 0.52) / 0.4));
  shown.stride *= off;
  const push = up > 0.45 ? Math.sin(Math.PI * clamp01((up - 0.45) / 0.55)) : 0;
  const toward = side < 0 ? ("left" as const) : ("right" as const);
  const facing = up < 0.2 ? ("down" as const) : up > 0.62 ? drawn.facing : bed ? toward : ("down" as const);
  const across = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  if (across === 0) shown.lookY = (shown.lookY ?? 0) + 2 * push;
  const figure = {
    avatar: person.avatar,
    photo: person.photo,
    facing,
    seated: shown.sit >= 1,
    walking: false,
    now,
    reducedMotion,
    font: scene.font,
    photos: scene.photos,
    seed: figureSeed(person.sub),
    lying: !bed && up < 0.95,
    petApart: true,
    lean: across * 0.15 * push + lean * off,
    mood: up < 0.05 ? ("sleep" as const) : null,
    pose: shown,
  };
  // Pointed at by someone else: the sleeper's own edge is lit, never the bed's.
  const { interact } = scene;
  const lit = interact?.pointed && livingTarget(interact.target).sub === person.sub;
  const sleeper = () =>
    lit ? outlined(ctx, scene.accent, scene.dpr ?? 1, R * 5, (c) => drawFigure(c, figure)) : drawFigure(ctx, figure);
  // Where the body is, from the seat: in bed or cloth and over to the edge, then on its way to its own place.
  const at = (anim.out ?? up >= FEET_AT) ? NOWHERE : lainAt(rest.kind, up, side);
  const dx = anim.x - rest.x + at.x;
  const dy = anim.y - rest.y + at.y - SIT_UP * Math.sin(Math.PI * clamp01(up / 0.55)) - (anim.lift ?? 0);
  // Their own contact shadow, and your ring, come in under the feet as these find the floor.
  const floor = smoothstep((up - 0.35) / 0.5);
  if (floor > 0) {
    ctx.save();
    ctx.globalAlpha *= floor;
    ctx.translate(rest.x + dx, rest.y + dy + (anim.lift ?? 0));
    drawContactShadow(ctx);
    if (drawn.isYou) {
      ctx.strokeStyle = scene.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, R * 0.75, R * 1.05, R * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(rest.x, rest.y);
  // A hammock sways; the sleeper lies across it, head to the left.
  if (!bed) {
    ctx.rotate(Math.sin(t / 900) * 0.04 * lying);
    if (!reducedMotion && up > 0.05) noteSwing(rest.x, rest.y, now);
  }
  ctx.save();
  ctx.translate(dx, dy);
  if (bed) ctx.rotate(side * 0.2 * Math.sin(Math.PI * clamp01(up / 0.6)));
  else ctx.rotate((-Math.PI / 2) * lying);
  sleeper();
  ctx.restore();
  if (bed) blanket(ctx, rest.index, up, side);
  else hammock(ctx, smoothstep(up / 0.55));
  // Zzz.
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const base = ctx.globalAlpha;
  for (let i = 0; i < 3; i++) {
    const phase = reducedMotion ? i / 3 : (((t / 1400 + i / 3) % 1) + 1) % 1;
    ctx.globalAlpha = base * (reducedMotion ? 0.9 : 1 - phase) * clamp01(1 - up * 6);
    if (ctx.globalAlpha <= 0) continue;
    ctx.font = canvasFont(scene.font, R * (0.45 + phase * 0.4), 700);
    ctx.fillText("z", 12 + phase * 14, -26 - phase * 24);
  }
  ctx.globalAlpha = base;
  ctx.restore();
  return true;
}

const FOOT = PILLOW_DY + 59;
const quilts = new Map<string, string>();
function quilt(colour: string): string {
  let line = quilts.get(colour);
  if (!line) quilts.set(colour, (line = rgba(shade(colour, -0.2), 0.5)));
  return line;
}
/** The blanket over a sleeper, folding back to the foot of the bed as they get `up`, first on the `side` they leave by. */
function blanket(ctx: CanvasRenderingContext2D, index: number, up: number, side: number) {
  const pulled = PILLOW_DY + 4;
  const near = lerp(pulled, FOOT, smoothstep(up / 0.42));
  const far = lerp(pulled, FOOT, smoothstep((up - 0.12) / 0.75));
  const right = (1 + side) / 2;
  const l = lerp(near, far, right);
  const r = lerp(far, near, right);
  if (l >= FOOT - 0.5 && r >= FOOT - 0.5) return;
  const colour = beddingOf(index);
  const cloth = (grow: number, drop: number) => {
    ctx.beginPath();
    ctx.moveTo(-29.4 - grow, l + drop);
    // The fold hangs a little between the corners.
    ctx.quadraticCurveTo(0, (l + r) / 2 + drop + Math.abs(l - r) * 0.16, 29.4 + grow, r + drop);
    ctx.lineTo(29.4 + grow, FOOT - 5 + drop);
    ctx.quadraticCurveTo(29.4 + grow, FOOT + drop, 22, FOOT + drop);
    ctx.lineTo(-22, FOOT + drop);
    ctx.quadraticCurveTo(-29.4 - grow, FOOT + drop, -29.4 - grow, FOOT - 5 + drop);
    ctx.closePath();
  };
  // A soft shadow where it lies on the mattress, then the cloth.
  ctx.fillStyle = "rgba(20,12,30,0.16)";
  cloth(0, 2.5);
  ctx.fill();
  ctx.save();
  ctx.fillStyle = colour;
  cloth(0, 0);
  ctx.fill();
  ctx.clip();
  // The quilting and the turned-down band of the painted duvet (prop-store.ts `singleBed`), so that it ends as that one.
  ctx.strokeStyle = quilt(colour);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const y of [-4, 8, 20, 32, 44]) {
    ctx.moveTo(-27, y);
    ctx.quadraticCurveTo(0, y + 2.4, 26, y);
  }
  for (const x of [-14, 1, 15]) {
    ctx.moveTo(x, pulled);
    ctx.quadraticCurveTo(x + 1.6, 22, x, FOOT);
  }
  ctx.stroke();
  for (const [wide, tone, drop] of [
    [17, "#d9d6dd", 0.8],
    [15.2, "#ffffff", 0],
  ] as const) {
    ctx.strokeStyle = tone;
    ctx.lineWidth = wide;
    ctx.beginPath();
    ctx.moveTo(-31, l + drop);
    ctx.quadraticCurveTo(0, (l + r) / 2 + Math.abs(l - r) * 0.16 + drop, 31, r + drop);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// The hammock, with and without someone in it
// ---------------------------------------------------------------------------------------------

const swings = new Map<string, { x: number; y: number; at: number }>();
const SWING_MS = 2_600;
function noteSwing(x: number, y: number, now: number) {
  const key = `${x}|${y}`;
  const one = swings.get(key);
  if (one) one.at = now;
  else swings.set(key, { x, y, at: now });
}
/** The hammocks someone just got out of, swinging to rest over the painted ones. Before the people. */
export function drawSwings(ctx: CanvasRenderingContext2D, now: number) {
  for (const [key, one] of swings) {
    const age = now - one.at;
    if (age > SWING_MS || age < 0) {
      swings.delete(key);
      continue;
    }
    if (age === 0) continue;
    const left = (1 - age / SWING_MS) ** 2;
    ctx.save();
    ctx.translate(one.x + Math.sin(age / 210) * 2.4 * left, one.y - 1.2 * left * Math.abs(Math.sin(age / 210)));
    ctx.rotate(Math.sin(age / 210) * 0.035 * left);
    sling(ctx);
    ctx.restore();
  }
}
/** The whole cloth, as painted in the room (prop-store.ts `hammock`). */
function sling(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(-46, -15);
  ctx.quadraticCurveTo(0, -6, 46, -15);
  ctx.quadraticCurveTo(42, 6, 30, 14);
  ctx.quadraticCurveTo(0, 22, -30, 14);
  ctx.quadraticCurveTo(-42, 6, -46, -15);
  ctx.closePath();
  ctx.fillStyle = "#dd5a45";
  ctx.fill();
  ctx.clip();
  for (const [dy, h, colour] of STRIPES) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(-48, dy - 15);
    ctx.quadraticCurveTo(0, dy * 1.12 - 5, 48, dy - 15);
    ctx.lineTo(48, dy - 15 + h);
    ctx.quadraticCurveTo(0, dy * 1.12 - 5 + h, -48, dy - 15 + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(60,14,30,0.2)";
  ctx.beginPath();
  ctx.moveTo(-46, 4);
  ctx.quadraticCurveTo(0, 15, 46, 4);
  ctx.lineTo(46, 26);
  ctx.lineTo(-46, 26);
  ctx.closePath();
  ctx.fill();
}
const STRIPES = [
  [3, 2.6, "#f7ead0"],
  [9, 3.4, "#edb843"],
  [15.6, 2.6, "#f7ead0"],
  [21, 3.4, "#3f8f8a"],
  [27, 2.6, "#f7ead0"],
] as const;

/** The cloth in front of a sleeper, sinking away (`gone` 0..1) as they get out of it. */
function hammock(ctx: CanvasRenderingContext2D, gone: number) {
  if (gone >= 1) return;
  ctx.save();
  // What is left of it is what hangs below the sinking edge.
  ctx.beginPath();
  ctx.rect(-60, lerp(-16, 24, gone), 120, 60);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.quadraticCurveTo(19, -6, 44, -12);
  ctx.lineTo(44, 4);
  ctx.quadraticCurveTo(19, 22, -6, 4);
  ctx.closePath();
  ctx.clip();
  sling(ctx);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(-6, -13, 50, 5);
  ctx.restore();
}
