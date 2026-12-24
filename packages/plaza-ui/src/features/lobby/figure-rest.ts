import { AVATAR_RADIUS } from "@plaza/contracts";
import type { FigureAnim } from "./figure-anim";
import { drawContactShadow, drawFigure, figureSeed, restPose, type FigurePose } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import { livingTarget, outlined } from "./interact-outline";
import type { DrawPerson, Scene } from "./lobby-draw";
import { clamp01, lerp, smoothstep } from "./procedural";
import { beddingOf } from "./room-art-world";

/**
 * Someone in a bed or hammock, and on their way in or out of it. `anim.lie` (figure-anim.ts) runs
 * 0 → 1 as they lie down and back as they get up, and everything here follows it, so nothing pops:
 *
 * - The figure slides between where they stand and the pillow, sits up (the seated body) for the
 *   first half of getting up and stands for the second, with the head moving smoothly between the
 *   two heights (`FigurePose.sit`).
 * - The blanket folds back toward the foot of the bed as they get up and is pulled up as they lie
 *   down. While tucked in it is drawn over them; once they are half out, under them, so someone
 *   stepping off the bed is never covered by it.
 * - In a hammock they tip over from standing to lying across it (head to the left); its cloth fades
 *   in over them the same way.
 * - The Zzz, the ring under your feet and the sleepy face fade with it.
 *
 * Drawn about the bed's seat (`anim.rest`), not the person's position: someone walking off a bed
 * stays in it until the server stands them up, then glides out.
 */

const R = AVATAR_RADIUS;
/** The pillow: where a sleeper's feet origin sits, above the bed's seat point. */
const PILLOW_DY = -12;
const HAMMOCK_DX = -18;
const HAMMOCK_DY = -2;

const shown: FigurePose = restPose();

/** Draws someone resting or getting in or out of a bed or hammock. False (nothing drawn) otherwise. */
export function drawResting(
  ctx: CanvasRenderingContext2D,
  scene: Pick<Scene, "now" | "reducedMotion" | "font" | "photos" | "accent"> & Partial<Pick<Scene, "interact" | "dpr">>,
  drawn: Pick<DrawPerson, "entry" | "isYou" | "facing">,
  anim: Pick<FigureAnim, "lie" | "rest" | "pose" | "x" | "y">,
): boolean {
  const rest = anim.rest;
  if (!rest || !(anim.lie > 0)) return false;
  const { now, reducedMotion } = scene;
  const person = drawn.entry.person;
  const t = reducedMotion ? 0 : now;
  const e = smoothstep(anim.lie);
  const tucked = e >= 0.5;
  // Sits up over the first half of getting up, stands over the second.
  Object.assign(shown, anim.pose);
  shown.sit = clamp01(e * 2);
  if (tucked) shown.stride = 0;
  const figure = {
    avatar: person.avatar,
    initials: person.initials,
    photo: person.photo,
    facing: tucked ? ("down" as const) : drawn.facing,
    seated: tucked,
    walking: false,
    now,
    reducedMotion,
    font: scene.font,
    photos: scene.photos,
    seed: figureSeed(person.sub),
    lying: rest.kind === "hammock" && e > 0.05,
    petApart: true,
    mood: e > 0.7 ? ("sleep" as const) : null,
    pose: shown,
  };
  // Pointed at by someone else: the sleeper's own edge is lit, never the bed's.
  const { interact } = scene;
  const lit = interact?.pointed && livingTarget(interact.target).sub === person.sub;
  const sleeper = () =>
    lit ? outlined(ctx, scene.accent, scene.dpr ?? 1, R * 5, (c) => drawFigure(c, figure)) : drawFigure(ctx, figure);
  // Out of bed: their own contact shadow, fading in as they stand.
  if (e < 1) {
    ctx.save();
    ctx.globalAlpha *= 1 - e;
    ctx.translate(lerp(anim.x, rest.x, e), lerp(anim.y, rest.y, e));
    drawContactShadow(ctx);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(rest.x, rest.y);
  if (rest.kind === "bed") {
    const cover = clamp01((e - 0.25) / 0.75);
    if (!tucked) blanket(ctx, rest.index, cover);
    ctx.save();
    ctx.translate(lerp(anim.x - rest.x, 0, e), lerp(anim.y - rest.y, PILLOW_DY, e));
    sleeper();
    ctx.restore();
    if (tucked) blanket(ctx, rest.index, cover);
  } else {
    // A hammock sways; the sleeper tips over to lie across it, head to the left.
    ctx.rotate(Math.sin(t / 900) * 0.04 * e);
    if (!tucked) hammock(ctx, e);
    ctx.save();
    ctx.translate(lerp(anim.x - rest.x, HAMMOCK_DX, e), lerp(anim.y - rest.y, HAMMOCK_DY, e));
    ctx.rotate((-Math.PI / 2) * e);
    sleeper();
    ctx.restore();
    if (tucked) hammock(ctx, e);
  }
  // Your ring under your feet fades in as you get up; the bed itself is never marked, you are in it.
  if (drawn.isYou && e < 1) {
    ctx.save();
    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha *= 1 - e;
    ctx.beginPath();
    ctx.ellipse(
      lerp(anim.x - rest.x, 0, e),
      lerp(anim.y - rest.y, 0, e) + R * 0.75,
      R * 1.05,
      R * 0.4,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }
  // Zzz.
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const base = ctx.globalAlpha;
  for (let i = 0; i < 3; i++) {
    const phase = reducedMotion ? i / 3 : (((t / 1400 + i / 3) % 1) + 1) % 1;
    ctx.globalAlpha = base * (reducedMotion ? 0.9 : 1 - phase) * clamp01((e - 0.6) / 0.4);
    if (ctx.globalAlpha <= 0) continue;
    ctx.font = canvasFont(scene.font, R * (0.45 + phase * 0.4), 700);
    ctx.fillText("z", 12 + phase * 14, -26 - phase * 24);
  }
  ctx.globalAlpha = base;
  ctx.restore();
  return true;
}

/** The blanket, `cover` 1 pulled up to the pillow, folding back toward the foot of the bed as it drops. */
function blanket(ctx: CanvasRenderingContext2D, index: number, cover: number) {
  if (cover <= 0) return;
  const fold = (1 - cover) * 40;
  const top = PILLOW_DY + 4 + fold;
  const h = 52 - fold;
  const colour = beddingOf(index);
  // A soft shadow where it lies on the mattress, then the cloth with rounded corners.
  ctx.fillStyle = "rgba(20,12,30,0.16)";
  ctx.beginPath();
  ctx.roundRect(-28, top + 2.5, 56, h, 6);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(-28, top, 56, h, [4, 4, 7, 7]);
  ctx.fill();
  // Light on the top edge and a darker fall at the foot.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.roundRect(-26, top + 1, 52, Math.max(2, h * 0.3), 4);
  ctx.fill();
  ctx.fillStyle = "rgba(20,12,30,0.12)";
  ctx.beginPath();
  ctx.roundRect(-28, top + h * 0.72, 56, h * 0.28, [0, 0, 7, 7]);
  ctx.fill();
  // The turned-down hem and two quilting lines.
  ctx.fillStyle = "#f4f1ea";
  ctx.beginPath();
  ctx.roundRect(-28, top, 56, 6.5, 3.5);
  ctx.fill();
  ctx.fillStyle = "rgba(20,12,30,0.1)";
  ctx.fillRect(-27, top + 6.5, 54, 1);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 0.8;
  for (const k of [0.45, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(-24, top + h * k);
    ctx.quadraticCurveTo(0, top + h * k + 1.6, 24, top + h * k);
    ctx.stroke();
  }
}

/** The hammock's cloth over a sleeper, fading in as they settle: a sling that sags in the middle. */
function hammock(ctx: CanvasRenderingContext2D, e: number) {
  const k = clamp01((e - 0.25) / 0.75);
  if (k <= 0) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * k;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.quadraticCurveTo(19, -6, 44, -12);
  ctx.lineTo(44, 4);
  ctx.quadraticCurveTo(19, 22, -6, 4);
  ctx.closePath();
  ctx.fillStyle = "#e5533d";
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = "#e9b824";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-6, -9 + i * 6.5);
    ctx.quadraticCurveTo(19, -3 + i * 6.5 + 3, 44, -9 + i * 6.5);
    ctx.lineTo(44, -6 + i * 6.5);
    ctx.quadraticCurveTo(19, i * 6.5 + 6, -6, -6 + i * 6.5);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(-6, -13, 50, 5);
  ctx.fillStyle = "rgba(20,12,30,0.16)";
  ctx.fillRect(-6, 8, 50, 14);
  ctx.restore();
  ctx.globalAlpha = base;
}
