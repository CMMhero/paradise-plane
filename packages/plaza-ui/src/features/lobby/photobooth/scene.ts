import {
  PHOTO_MAX_BYTES,
  type LobbyAvatar,
  type PhotoConfig,
  type PhotoExpression,
  type PhotoPose,
  type PhotoSticker,
} from "@plaza/contracts";
import { HEAD_R, headY } from "../figure-draw";
import { drawPosedFigure, heart } from "./draw-figure";
import { captionColour, drawBackdrop, drawCellEdge, drawFrame, filterRect, rng } from "./looks";
import { planLayout, placeFigures, type Rect } from "./layout";

type Ctx = CanvasRenderingContext2D;

/** One person in one shot: who they are and how they pose then. */
export type ScenePerson = {
  sub: string;
  name: string;
  avatar: LobbyAvatar;
  initials: string;
  pose: PhotoPose;
  expression: PhotoExpression;
};

export type Scene = {
  config: PhotoConfig;
  /** One list of people per shot (one for single and wide, four for strips). */
  shots: ScenePerson[][];
  /**
   * The animation clock of each shot (its shutter's time), so a hop is frozen where the shutter
   * caught it. A missing entry uses the `now` passed to `composeScene` (the live preview).
   */
  shotTimes?: (number | null)[];
  /** Live preview only: cells still to be taken, drawn as their empty backdrop under a veil. */
  pending?: readonly number[];
  takenAt: Date;
  roomName: string;
};

/**
 * Draws one shot into `cell`: backdrop, the group (back row first), stickers, then the film.
 * `now` is the animation clock (a jump's hop); a saved photo passes the shutter's time.
 * `filterSeed` keeps the grain the same between preview and file.
 */
export function drawShot(
  ctx: Ctx,
  cell: Rect,
  people: readonly ScenePerson[],
  config: PhotoConfig,
  now: number,
  seed: number,
  date: Date,
): void {
  drawBackdrop(ctx, cell, config.backdrop, seed, date);
  const { scale, people: placed } = placeFigures(cell, people.length);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cell.x, cell.y, cell.w, cell.h);
  ctx.clip();
  for (const spot of placed) {
    const person = people[spot.index]!;
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.scale(scale, scale);
    const posed = drawPosedFigure(
      ctx,
      {
        avatar: person.avatar,
        initials: person.initials,
        key: person.sub,
        pose: person.pose,
        expression: person.expression,
        row: spot.row,
        towards: spot.towards,
      },
      now,
    );
    const top = headY(posed.seated, 0) + posed.pose.crouch - posed.lift;
    drawHeadStickers(ctx, config.stickers, top, spot.index);
    ctx.restore();
    if (config.stickers.includes("speech") && config.bubble.trim() !== "" && spot.index === 0)
      drawBubble(ctx, config.bubble.trim(), spot.x, spot.y + (top - HEAD_R * 1.2) * scale, scale, cell);
  }
  ctx.restore();
  drawAirStickers(ctx, cell, config.stickers, seed);
  // Filter last, over everything drawn in this cell.
  // The film works on device pixels: the cell as the current transform (the preview's scale) puts it.
  const m = ctx.getTransform();
  filterRect(
    ctx,
    {
      x: Math.round(cell.x * m.a + m.e),
      y: Math.round(cell.y * m.d + m.f),
      w: Math.round(cell.w * m.a),
      h: Math.round(cell.h * m.d),
    },
    config.filter,
    seed,
  );
}

/** A party hat, a crown or sunglasses on a head `headTop` units above the feet (drawn in figure space). */
function drawHeadStickers(ctx: Ctx, stickers: readonly PhotoSticker[], headCentre: number, index: number) {
  const top = headCentre - HEAD_R;
  if (stickers.includes("partyhat") && !stickers.includes("crown")) {
    ctx.fillStyle = index % 2 === 0 ? "#ff5d8f" : "#38b6ff";
    ctx.beginPath();
    ctx.moveTo(-HEAD_R * 0.5, top + 2);
    ctx.lineTo(HEAD_R * 0.5, top + 2);
    ctx.lineTo(0, top - HEAD_R * 1.25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffd84a";
    ctx.beginPath();
    ctx.arc(0, top - HEAD_R * 1.25, HEAD_R * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  if (stickers.includes("crown")) {
    ctx.fillStyle = "#f6c945";
    ctx.beginPath();
    ctx.moveTo(-HEAD_R * 0.6, top + 3);
    ctx.lineTo(-HEAD_R * 0.62, top - HEAD_R * 0.6);
    ctx.lineTo(-HEAD_R * 0.3, top - HEAD_R * 0.25);
    ctx.lineTo(0, top - HEAD_R * 0.75);
    ctx.lineTo(HEAD_R * 0.3, top - HEAD_R * 0.25);
    ctx.lineTo(HEAD_R * 0.62, top - HEAD_R * 0.6);
    ctx.lineTo(HEAD_R * 0.6, top + 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e63946";
    ctx.beginPath();
    ctx.arc(0, top - HEAD_R * 0.1, HEAD_R * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (stickers.includes("sunglasses")) {
    const w = HEAD_R * 0.62;
    ctx.fillStyle = "#14161c";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(side * HEAD_R * 0.42 - w / 2, headCentre - HEAD_R * 0.26, w, HEAD_R * 0.42, HEAD_R * 0.14);
      ctx.fill();
    }
    ctx.fillRect(-HEAD_R * 0.14, headCentre - HEAD_R * 0.16, HEAD_R * 0.28, HEAD_R * 0.09);
  }
}

/** Confetti and hearts floating over the whole cell. */
function drawAirStickers(ctx: Ctx, cell: Rect, stickers: readonly PhotoSticker[], seed: number) {
  const rand = rng(seed * 977 + 11);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cell.x, cell.y, cell.w, cell.h);
  ctx.clip();
  if (stickers.includes("confetti")) {
    const colours = ["#ff5d8f", "#ffc300", "#38b6ff", "#7ae582", "#b388ff"];
    for (let i = 0; i < 70; i++) {
      ctx.save();
      ctx.translate(cell.x + rand() * cell.w, cell.y + rand() * cell.h * 0.8);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = colours[i % colours.length]!;
      ctx.fillRect(-cell.w * 0.011, -cell.w * 0.005, cell.w * 0.022, cell.w * 0.01);
      ctx.restore();
    }
  }
  if (stickers.includes("hearts")) {
    ctx.fillStyle = "#ff4d6d";
    for (let i = 0; i < 14; i++) {
      ctx.globalAlpha = 0.5 + rand() * 0.5;
      heart(ctx, cell.x + rand() * cell.w, cell.y + rand() * cell.h * 0.7, cell.w * (0.012 + rand() * 0.016));
    }
  }
  ctx.restore();
}

function drawBubble(ctx: Ctx, text: string, x: number, y: number, scale: number, cell: Rect) {
  const size = Math.max(18, Math.round(scale * 4.2));
  ctx.save();
  ctx.font = `800 ${size}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = Math.min(cell.w * 0.8, ctx.measureText(text).width + size * 1.4);
  const height = size * 1.9;
  const bx = Math.min(cell.x + cell.w - width / 2 - 8, Math.max(cell.x + width / 2 + 8, x));
  const by = Math.max(cell.y + height / 2 + 8, y - height * 0.7);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#1b1b1f";
  ctx.lineWidth = Math.max(3, size * 0.1);
  ctx.beginPath();
  ctx.roundRect(bx - width / 2, by - height / 2, width, height, height / 2.4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - size * 0.3, by + height / 2 - 2);
  ctx.lineTo(x, by + height / 2 + size * 0.8);
  ctx.lineTo(x + size * 0.35, by + height / 2 - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1b1b1f";
  ctx.fillText(text, bx, by, width - size * 0.6);
  ctx.restore();
}

/** The caption: the room, the date, the names. Fits the line by dropping names, then by shrinking. */
export function captionLines(scene: Pick<Scene, "roomName" | "takenAt" | "shots">): [string, string] {
  const date = scene.takenAt.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
  const time = scene.takenAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const names = [...new Set(scene.shots.flat().map((p) => p.name))];
  return [`Paradise Plaza · ${scene.roomName} · ${date} ${time}`, names.join(" · ")];
}

function drawCaption(ctx: Ctx, box: Rect, scene: Scene) {
  const [title, names] = captionLines(scene);
  ctx.save();
  ctx.fillStyle = captionColour(scene.config.frame);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fit = (text: string, size: number, weight: number) => {
    let px = size;
    do {
      ctx.font = `${weight} ${px}px ui-sans-serif, system-ui, sans-serif`;
      px -= 2;
    } while (ctx.measureText(text).width > box.w - 24 && px > 14);
    return text;
  };
  ctx.fillText(fit(title, 34, 700), box.x + box.w / 2, box.y + box.h * 0.33, box.w - 24);
  ctx.globalAlpha = 0.85;
  ctx.fillText(fit(names, 28, 500), box.x + box.w / 2, box.y + box.h * 0.72, box.w - 24);
  ctx.restore();
}

/**
 * Draws the whole sheet at 1080 px wide on `ctx` (identity transform, no pixel-ratio scaling, so the
 * file is the same on every screen): the frame, each shot in its cell, the caption.
 */
export function composeScene(ctx: Ctx, scene: Scene, now: number, scale = 1): { width: number; height: number } {
  const plan = planLayout(scene.config.layout, scene.config.frame);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, plan.width, plan.height);
  drawFrame(ctx, plan.width, plan.height, scene.config.frame, scene.takenAt);
  plan.cells.forEach((cell, i) => {
    const waiting = scene.pending?.includes(i) ?? false;
    const people = waiting ? [] : (scene.shots[Math.min(i, scene.shots.length - 1)] ?? []);
    drawShot(ctx, cell, people, scene.config, scene.shotTimes?.[i] ?? now, i + 1, scene.takenAt);
    if (waiting) {
      ctx.fillStyle = "rgba(20, 20, 26, 0.55)";
      ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
    }
    drawCellEdge(ctx, cell, scene.config.frame);
  });
  drawCaption(ctx, plan.caption, scene);
  ctx.restore();
  return { width: plan.width, height: plan.height };
}

/** What `encodePhoto` tries, in order: the smallest change that fits `PHOTO_MAX_BYTES`. */
export const ENCODE_PLAN = [
  { mime: "image/png", quality: undefined, scale: 1 },
  { mime: "image/webp", quality: 0.92, scale: 1 },
  { mime: "image/webp", quality: 0.8, scale: 1 },
  { mime: "image/webp", quality: 0.7, scale: 0.85 },
  { mime: "image/webp", quality: 0.6, scale: 0.7 },
] as const;

/** Whether an encoded blob may be saved. */
export const fitsCap = (bytes: number): boolean => bytes > 0 && bytes <= PHOTO_MAX_BYTES;

const toBlob = (canvas: HTMLCanvasElement, mime: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

/**
 * Composes `scene` offscreen and encodes it: PNG when it fits the size cap, else WebP at falling
 * quality and finally smaller, so the sheet always ends up under `PHOTO_MAX_BYTES`. The blob's
 * type is what the browser really produced (a browser without WebP falls back to PNG and the
 * smaller sizes). Null when the canvas cannot be read back.
 */
export async function encodePhoto(scene: Scene, now: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  const plan = planLayout(scene.config.layout, scene.config.frame);
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  composeScene(ctx, scene, now);
  let last: Blob | null = null;
  for (const step of ENCODE_PLAN) {
    let source = canvas;
    if (step.scale !== 1) {
      source = document.createElement("canvas");
      source.width = Math.round(plan.width * step.scale);
      source.height = Math.round(plan.height * step.scale);
      source.getContext("2d")?.drawImage(canvas, 0, 0, source.width, source.height);
    }
    const blob = await toBlob(source, step.mime, step.quality).catch(() => null);
    if (!blob) continue;
    if (blob.type !== "image/png" && blob.type !== "image/webp") continue;
    last = blob;
    if (fitsCap(blob.size)) return blob;
  }
  return last !== null && fitsCap(last.size) ? last : null;
}
