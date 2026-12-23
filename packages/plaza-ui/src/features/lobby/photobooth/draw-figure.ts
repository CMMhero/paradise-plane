import type { LobbyAvatar, PhotoExpression, PhotoPose } from "@plaza/contracts";
import type { PhotoCache } from "../photo-cache";
import { blinkOf, drawContactShadow, drawFigure, FEET_Y, figureSeed, HEAD_R, headY } from "../figure-draw";
import { FALLBACK_FONT } from "../lobby-font";
import { figurePoseOf, type PosedFigure } from "./poses";

type Ctx = CanvasRenderingContext2D;

/** No profile pictures: another origin's image would stop the canvas from being saved. */
const NO_PHOTOS: PhotoCache = { get: () => null };

export type PosedLook = {
  avatar: LobbyAvatar;
  initials: string;
  /** A stable key (the person's sub) for the figure's own phase of breath and blink. */
  key: string;
  pose: PhotoPose;
  expression: PhotoExpression;
  /** 0 standing at the back, 1 crouching in front. */
  row: 0 | 1;
  /** The side of the neighbour a leaning figure rests on. */
  towards: -1 | 1;
};

/**
 * A moment with the eyes open: `now`, or the nearest earlier time the figure is not mid-blink, so a
 * photo never catches a blink.
 */
export function openEyesAt(now: number, seed: number): number {
  for (let k = 0; k < 12; k++) {
    const t = now - k * 40;
    if (blinkOf(t, seed) < 0.05) return t;
  }
  return now;
}

/**
 * Draws one posed person with their feet at the current origin, using the lobby's own
 * `drawFigure` with the pose as data (poses.ts). `now` drives the hop of a jump and the breath;
 * eyes are always open. With the shadow flag the contact shadow goes under the feet first.
 */
export function drawPosedFigure(ctx: Ctx, look: PosedLook, now: number, shadow = true): PosedFigure {
  const seed = figureSeed(look.key);
  const posed = figurePoseOf(look.pose, look.expression, look.row, look.towards, now);
  // A photo shows the plain face: a `photo` face needs a cross-origin picture, which taints the canvas.
  const avatar: LobbyAvatar = look.avatar.face === "photo" ? { ...look.avatar, face: "initials" } : look.avatar;
  if (shadow) drawContactShadow(ctx, posed.lift);
  ctx.save();
  ctx.translate(0, -posed.lift);
  drawFigure(ctx, {
    avatar,
    initials: look.initials,
    photo: null,
    facing: "down",
    seated: posed.seated,
    walking: false,
    now: openEyesAt(now, seed),
    reducedMotion: false,
    font: FALLBACK_FONT,
    photos: NO_PHOTOS,
    seed,
    lean: posed.lean,
    mood: posed.mood,
    pose: posed.pose,
    keepHeld: true,
  });
  drawFaceOverlay(ctx, posed);
  ctx.restore();
  return posed;
}

/** Sunglasses, a winking eye, a tongue, and the heart between heart-hands: drawn over the face. */
function drawFaceOverlay(ctx: Ctx, posed: PosedFigure) {
  if (!posed.overlay && !posed.heart) return;
  ctx.save();
  // The figure leans about its feet; the face leans with it.
  ctx.translate(0, FEET_Y);
  ctx.rotate(posed.lean);
  ctx.translate(0, -FEET_Y);
  const cy = headY(posed.seated, 0) + posed.pose.crouch;
  if (posed.overlay === "shades") {
    const w = HEAD_R * 0.62;
    ctx.fillStyle = "#14161c";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(side * HEAD_R * 0.42 - w / 2, cy - HEAD_R * 0.26, w, HEAD_R * 0.42, HEAD_R * 0.14);
      ctx.fill();
    }
    ctx.fillRect(-HEAD_R * 0.14, cy - HEAD_R * 0.16, HEAD_R * 0.28, HEAD_R * 0.09);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(-HEAD_R * 0.62, cy - HEAD_R * 0.22, HEAD_R * 0.18, HEAD_R * 0.08);
    ctx.fillRect(HEAD_R * 0.22, cy - HEAD_R * 0.22, HEAD_R * 0.18, HEAD_R * 0.08);
  } else if (posed.overlay === "wink") {
    // A thick closed-eye curve over the right eye, and a little sparkle beside it.
    ctx.strokeStyle = "#1b1b1f";
    ctx.lineWidth = HEAD_R * 0.11;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(HEAD_R * 0.42, cy - HEAD_R * 0.04, HEAD_R * 0.16, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = "#ffd84a";
    star(ctx, HEAD_R * 0.9, cy - HEAD_R * 0.5, HEAD_R * 0.16);
  } else if (posed.overlay === "tongue") {
    ctx.fillStyle = "#ff6f91";
    ctx.beginPath();
    ctx.ellipse(HEAD_R * 0.08, cy + HEAD_R * 0.5, HEAD_R * 0.13, HEAD_R * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(120,20,50,0.6)";
    ctx.lineWidth = HEAD_R * 0.03;
    ctx.beginPath();
    ctx.moveTo(HEAD_R * 0.08, cy + HEAD_R * 0.42);
    ctx.lineTo(HEAD_R * 0.08, cy + HEAD_R * 0.62);
    ctx.stroke();
  }
  if (posed.heart) {
    ctx.fillStyle = "#ff4d6d";
    heart(ctx, 0, -9.8, 4.2);
  }
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 === 0 ? r : r * 0.35;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
}

/** A heart `s` units wide centred on (x, y). */
export function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.45);
  ctx.bezierCurveTo(x - s * 1.1, y - s * 0.2, x - s * 0.5, y - s * 0.9, x, y - s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y - s * 0.9, x + s * 1.1, y - s * 0.2, x, y + s * 0.45);
  ctx.fill();
}
