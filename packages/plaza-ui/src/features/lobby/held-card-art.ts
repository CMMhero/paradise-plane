import type { CardDef, Finish } from "@plaza/contracts";
import { cardArtUrl } from "../../components/cards/card-art";
import { RARITY_INFO } from "../../components/cards/card-model";
import { onCanvasReset } from "./canvas-reset";

/**
 * The Paradise TCG card as a small thing in the lobby (held in a hand, held up large over the head).
 *
 * Three pieces, none of which draw anything per frame that could be kept:
 * - `ArtCache`: the card pictures (webp from `/api/public/cards/art/:file`), at most `ART_MAX` kept,
 *   least recently used out first. A picture that is still coming is `null` (the face shows a coloured
 *   placeholder); one that failed is retried after `RETRY_MS`; nothing here throws.
 * - `FaceCache`: each card face (and the back) painted once into a small offscreen canvas, kept by card,
 *   finish and side, at most `FACE_MAX`. A face painted before its picture arrived paints again once it has.
 * - `sheenOf` and `drawCardSheen`: the finish as a time-based shimmer over the cached face. The face
 *   already carries what never moves (the plate colour, a heat or radiograph tint); the shimmer is one
 *   small cached sprite slid across it, clipped to the card, at a rate set by the clock and not the frame.
 */

/** Pixels across and down a painted face: 63:88 like the real card, drawn at up to about 6x zoom. */
export const FACE_W = 126;
export const FACE_H = 176;
/** A card's width over its height. */
export const CARD_RATIO = FACE_W / FACE_H;

export const ART_MAX = 40;
export const FACE_MAX = 48;
/** A picture that failed is asked for again after this long. */
export const RETRY_MS = 20_000;

type ArtState = { image: CanvasImageSource | null; failedAt: number };
type ArtLoader = (url: string, done: (image: CanvasImageSource | null) => void) => void;

const browserLoader: ArtLoader = (url, done) => {
  try {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = url;
  } catch {
    done(null);
  }
};

/** Card pictures by file, bounded. */
export class ArtCache {
  private readonly kept = new Map<string, ArtState>();
  private readonly loading = new Set<string>();
  private readonly max: number;
  private readonly load: ArtLoader;
  private readonly urlOf: (file: string) => string;
  constructor(max = ART_MAX, load: ArtLoader = browserLoader, urlOf: (file: string) => string = cardArtUrl) {
    this.max = max;
    this.load = load;
    this.urlOf = urlOf;
  }

  get size(): number {
    return this.kept.size;
  }

  /** The picture of `file` when it has loaded, else null (and it starts loading, or tries again after a failure). */
  get(file: string, now = Date.now()): CanvasImageSource | null {
    const state = this.kept.get(file);
    if (state?.image) {
      // Most recently used goes last, so the first key is the one to drop.
      this.kept.delete(file);
      this.kept.set(file, state);
      return state.image;
    }
    if (!this.loading.has(file) && (!state || now - state.failedAt >= RETRY_MS)) this.start(file, now);
    return null;
  }

  private start(file: string, now: number): void {
    this.loading.add(file);
    let url: string;
    try {
      url = this.urlOf(file);
    } catch {
      this.loading.delete(file);
      this.remember(file, { image: null, failedAt: now });
      return;
    }
    this.load(url, (image) => {
      this.loading.delete(file);
      this.remember(file, { image, failedAt: image ? 0 : Date.now() });
    });
  }

  private remember(file: string, state: ArtState): void {
    this.kept.delete(file);
    this.kept.set(file, state);
    while (this.kept.size > this.max) {
      const oldest = this.kept.keys().next().value;
      if (oldest === undefined) break;
      this.kept.delete(oldest);
    }
  }

  clear(): void {
    this.kept.clear();
    this.loading.clear();
  }
}

export const cardArt = new ArtCache();

// ---------------------------------------------------------------------------------------------
// The face
// ---------------------------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;

type Plate = { top: string; bottom: string; ink: string; soft: string };
const LIGHT: Plate = { top: "#f6f2e8", bottom: "#e4ddcb", ink: "#1b1d24", soft: "#6b6f7a" };
const PLATES: Partial<Record<Finish, Plate>> = {
  rainbow: { top: "#1b1f2b", bottom: "#0c0e15", ink: "#f2f4f8", soft: "#9aa3b5" },
  heat: { top: "#16243a", bottom: "#0a0f1c", ink: "#f2f7ff", soft: "#b4c2da" },
  xray: { top: "#0e1a22", bottom: "#05090d", ink: "#eaf7ff", soft: "#9fbccb" },
};
const plateOf = (finish: Finish): Plate => PLATES[finish] ?? LIGHT;

const FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", system-ui, sans-serif';

const rr = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

/** The picture over a window, cropped to fill it (like `object-fit: cover`). */
function coverImage(ctx: Ctx, image: CanvasImageSource, x: number, y: number, w: number, h: number) {
  const iw = (image as { width?: number }).width || w;
  const ih = (image as { height?: number }).height || h;
  const k = Math.max(w / iw, h / ih);
  const sw = w / k;
  const sh = h / k;
  ctx.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

/** A placeholder for a picture that has not come: the rarity's colour, lit from one corner, with the collection's first letter. */
function placeholder(ctx: Ctx, card: CardDef, colour: string, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, colour);
  g.addColorStop(1, "#1d2230");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `800 ${Math.round(h * 0.5)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(card.name.charAt(0).toUpperCase(), x + w / 2, y + h / 2 + h * 0.04);
}

/** The finish's tint on the picture, drawn once into the face. Standard, foil, holo and special stay as printed. */
function tintArt(ctx: Ctx, finish: Finish, x: number, y: number, w: number, h: number) {
  if (finish === "xray") {
    ctx.globalCompositeOperation = "color";
    ctx.fillStyle = "#4fb7d8";
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = "difference";
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = "color";
    ctx.fillStyle = "#5fc8ee";
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = "source-over";
  } else if (finish === "heat") {
    const g = ctx.createRadialGradient(x + w / 2, y + h * 0.45, 2, x + w / 2, y + h * 0.45, w * 0.75);
    g.addColorStop(0, "rgba(232,195,106,0.55)");
    g.addColorStop(0.35, "rgba(150,60,190,0.45)");
    g.addColorStop(0.65, "rgba(47,100,220,0.45)");
    g.addColorStop(1, "rgba(11,20,48,0.7)");
    ctx.globalCompositeOperation = "color";
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = "source-over";
  }
}

/** The card's front, painted once: the rarity frame, a name band, the picture, a type line and moves, the foot. */
export function paintCardFace(
  ctx: Ctx,
  card: CardDef,
  finish: Finish,
  art: CanvasImageSource | null,
  w = FACE_W,
  h = FACE_H,
): void {
  const info = RARITY_INFO[card.rarity];
  const plate = plateOf(finish);
  const edge = Math.round(w * 0.05);
  ctx.save();
  // The frame, in the rarity's colour, lit from the top.
  const frame = ctx.createLinearGradient(0, 0, w, h);
  frame.addColorStop(0, info.color);
  frame.addColorStop(0.5, "rgba(255,255,255,0.55)");
  frame.addColorStop(1, info.color);
  rr(ctx, 0, 0, w, h, w * 0.085);
  ctx.fillStyle = info.color;
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = frame;
  ctx.fill();
  ctx.globalAlpha = 1;
  // The plate.
  const body = ctx.createLinearGradient(0, edge, 0, h - edge);
  body.addColorStop(0, plate.top);
  body.addColorStop(1, plate.bottom);
  rr(ctx, edge, edge, w - edge * 2, h - edge * 2, w * 0.06);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.clip();

  const inner = w - edge * 2;
  const x0 = edge + inner * 0.05;
  const span = inner * 0.9;
  // Special editions are full art: the picture runs under everything.
  const full = finish === "special";
  const artTop = edge + (full ? 0 : h * 0.145);
  const artH = full ? h - edge * 2 : span / 1.42;
  const artX = full ? edge : x0;
  const artW = full ? inner : span;
  ctx.save();
  rr(ctx, artX, artTop, artW, artH, full ? 0 : w * 0.03);
  ctx.clip();
  if (art) {
    try {
      coverImage(ctx, art, artX, artTop, artW, artH);
      tintArt(ctx, finish, artX, artTop, artW, artH);
    } catch {
      placeholder(ctx, card, info.color, artX, artTop, artW, artH);
    }
  } else placeholder(ctx, card, info.color, artX, artTop, artW, artH);
  ctx.restore();

  // The name band over the top (a dark strip on a full-art card so it reads on the picture).
  const bandY = edge + h * 0.016;
  const bandH = h * 0.108;
  rr(ctx, x0 - inner * 0.02, bandY, span + inner * 0.04, bandH, w * 0.03);
  ctx.fillStyle = full ? "rgba(10,12,18,0.72)" : "rgba(0,0,0,0.07)";
  ctx.fill();
  ctx.fillStyle = full ? "#fff" : plate.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const stat = card.stat.value;
  ctx.font = `800 ${Math.round(h * 0.074)}px ${FONT}`;
  const statW = ctx.measureText(stat).width;
  let size = h * 0.082;
  ctx.font = `800 ${size}px ${FONT}`;
  const room = span - statW - inner * 0.06;
  const width = ctx.measureText(card.name).width;
  if (width > room) {
    size = Math.max(h * 0.048, size * (room / width));
    ctx.font = `800 ${size}px ${FONT}`;
  }
  ctx.fillText(card.name, x0, bandY + bandH / 2 + 1, room + inner * 0.02);
  ctx.textAlign = "right";
  ctx.font = `800 ${Math.round(h * 0.074)}px ${FONT}`;
  ctx.fillStyle = full ? "#ffe9a6" : finish === "heat" || finish === "xray" ? "#e8c36a" : plate.ink;
  ctx.fillText(stat, x0 + span, bandY + bandH / 2 + 1);

  if (!full) {
    // The type line and the two moves, as the bars they are at this size.
    const typeY = artTop + artH + h * 0.03;
    rr(ctx, x0, typeY, span, h * 0.06, w * 0.02);
    ctx.fillStyle = "rgba(120,126,140,0.2)";
    ctx.fill();
    ctx.fillStyle = plate.soft;
    ctx.textAlign = "left";
    ctx.font = `600 ${Math.round(h * 0.045)}px ${FONT}`;
    ctx.fillText(card.typeLine, x0 + w * 0.02, typeY + h * 0.032, span - w * 0.04);
    for (let i = 0; i < 2; i++) {
      const y = typeY + h * 0.085 + i * h * 0.062;
      ctx.fillStyle = info.color;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(x0 + w * 0.025, y + h * 0.018, h * 0.017, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = plate.soft;
      rr(ctx, x0 + w * 0.07, y + h * 0.006, span * (i === 0 ? 0.6 : 0.5), h * 0.02, h * 0.01);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // The foot: the rarity's mark.
  ctx.fillStyle = full ? "#fff" : info.color;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${Math.round(h * 0.052)}px ${FONT}`;
  ctx.fillText(info.glyph, x0 + span, h - edge - h * 0.022);
  ctx.restore();
}

/** The card's back: the rarity's edge round a dark navy plate with the house diamond. */
export function paintCardBack(ctx: Ctx, card: CardDef, w = FACE_W, h = FACE_H): void {
  const info = RARITY_INFO[card.rarity];
  const edge = Math.round(w * 0.05);
  ctx.save();
  rr(ctx, 0, 0, w, h, w * 0.085);
  ctx.fillStyle = info.color;
  ctx.fill();
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#26355c");
  g.addColorStop(1, "#111a33");
  rr(ctx, edge, edge, w - edge * 2, h - edge * 2, w * 0.06);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 1;
  for (let i = -h; i < w + h; i += w * 0.12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.stroke();
  }
  ctx.translate(w / 2, h * 0.46);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  const d = w * 0.2;
  ctx.fillRect(-d, -d, d * 2, d * 2);
  ctx.fillStyle = "#26355c";
  ctx.fillRect(-d * 0.62, -d * 0.62, d * 1.24, d * 1.24);
  ctx.fillStyle = info.color;
  ctx.fillRect(-d * 0.3, -d * 0.3, d * 0.6, d * 0.6);
  ctx.rotate(-Math.PI / 4);
  ctx.translate(-w / 2, -h * 0.46);
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${Math.round(h * 0.062)}px ${FONT}`;
  ctx.fillText("PARADISE", w / 2, h * 0.78);
  ctx.restore();
}

export type Side = "front" | "back";
type Made = { canvas: HTMLCanvasElement; hadArt: boolean };
type Maker = () => HTMLCanvasElement | null;

const browserMaker: Maker = () => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = FACE_W;
  canvas.height = FACE_H;
  return canvas;
};

/** Painted faces, bounded; the least recently used is dropped first. */
export class FaceCache {
  private readonly kept = new Map<string, Made>();
  private readonly art: ArtCache;
  private readonly max: number;
  private readonly make: Maker;
  constructor(art: ArtCache = cardArt, max = FACE_MAX, make: Maker = browserMaker) {
    this.art = art;
    this.max = max;
    this.make = make;
  }

  get size(): number {
    return this.kept.size;
  }

  /**
   * The painted face of `card` in `finish`, or null where there is no canvas to paint on (the caller draws a plain card).
   * `times` its usual size, for a close zoom. A front painted before its picture came is painted again once it is here.
   */
  face(card: CardDef, finish: Finish, side: Side, now = Date.now(), times = 1): HTMLCanvasElement | null {
    const key = `${card.id}|${finish}|${side}|${times}`;
    const kept = this.kept.get(key);
    const image = side === "front" ? this.art.get(card.art, now) : null;
    if (kept && (side === "back" || kept.hadArt || !image)) {
      this.kept.delete(key);
      this.kept.set(key, kept);
      return kept.canvas;
    }
    try {
      const canvas = kept?.canvas ?? this.make();
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return null;
      if (times !== 1 && !kept) {
        canvas.width = FACE_W * times;
        canvas.height = FACE_H * times;
      }
      ctx.setTransform?.(times, 0, 0, times, 0, 0);
      ctx.clearRect(0, 0, FACE_W, FACE_H);
      if (side === "front") paintCardFace(ctx, card, finish, image);
      else paintCardBack(ctx, card);
      this.kept.delete(key);
      this.kept.set(key, { canvas, hadArt: image !== null });
      while (this.kept.size > this.max) {
        const oldest = this.kept.keys().next().value;
        if (oldest === undefined) break;
        this.kept.delete(oldest);
      }
      return canvas;
    } catch {
      return null;
    }
  }

  clear(): void {
    this.kept.clear();
  }
}

export const cardFaces = new FaceCache();
onCanvasReset(() => cardFaces.clear());

// ---------------------------------------------------------------------------------------------
// The finish: a shimmer over the face, from the clock
// ---------------------------------------------------------------------------------------------

export type SheenKind = "sweep" | "holo" | "gold" | "rainbow" | "heat" | "scan";
export type Sheen = {
  kind: SheenKind;
  /** 0..1 across the card (a band's place, or a phase). */ at: number;
  alpha: number;
};

const CYCLE_MS: Record<Finish, number> = {
  standard: 0,
  foil: 3_400,
  holo: 3_000,
  special: 3_800,
  rainbow: 4_600,
  heat: 2_600,
  xray: 3_200,
};
const KIND: Partial<Record<Finish, SheenKind>> = {
  foil: "sweep",
  holo: "holo",
  special: "gold",
  rainbow: "rainbow",
  heat: "heat",
  xray: "scan",
};

/** The shimmer of `finish` at `ms` on the clock, or null for a plain print. Held still, half lit, under reduced motion. */
export function sheenOf(finish: Finish, ms: number, reduced: boolean, phase = 0): Sheen | null {
  const kind = KIND[finish];
  if (!kind) return null;
  const cycle = CYCLE_MS[finish];
  const t = ((((ms + phase * cycle) % cycle) + cycle) % cycle) / cycle;
  if (reduced) return { kind, at: 0.5, alpha: kind === "rainbow" || kind === "heat" ? 0.22 : 0.3 };
  switch (kind) {
    case "sweep":
    case "holo":
    case "gold": {
      // A band crosses in the first 60% of the cycle and rests the rest, easing in and out of it.
      const run = Math.min(1, t / 0.6);
      const eased = run * run * (3 - 2 * run);
      const edge = Math.sin(Math.PI * run);
      return { kind, at: eased, alpha: (kind === "holo" ? 0.5 : 0.62) * edge };
    }
    case "scan":
      return { kind, at: t, alpha: 0.5 * Math.sin(Math.PI * t) + 0.08 };
    case "heat":
      return { kind, at: t, alpha: 0.16 + 0.12 * Math.sin(t * Math.PI * 2) };
    default:
      return { kind, at: t, alpha: 0.26 };
  }
}

const SPRITE = 64;
const sprites = new Map<SheenKind, HTMLCanvasElement | null>();
onCanvasReset(() => sprites.clear());

function spriteOf(kind: SheenKind): HTMLCanvasElement | null {
  const kept = sprites.get(kind);
  if (kept !== undefined) return kept;
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (typeof document !== "undefined") {
      canvas = document.createElement("canvas");
      canvas.width = canvas.height = SPRITE;
      const ctx = canvas.getContext("2d");
      if (ctx) paintSprite(ctx, kind);
      else canvas = null;
    }
  } catch {
    canvas = null;
  }
  sprites.set(kind, canvas);
  return canvas;
}

function paintSprite(ctx: Ctx, kind: SheenKind): void {
  const s = SPRITE;
  if (kind === "rainbow" || kind === "holo") {
    // Left to right, first colour equal to the last: the sprite tiles with no seam when it slides.
    const g = ctx.createLinearGradient(0, 0, kind === "rainbow" ? s : s, kind === "rainbow" ? 0 : s);
    const stops = ["#ff2a6d", "#ffcf3a", "#3affb0", "#3ac8ff", "#b13aff", "#ff2a6d"];
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    if (kind === "holo") {
      // A soft bright core down the middle: a band, not a wash.
      const m = ctx.createLinearGradient(0, 0, s, 0);
      m.addColorStop(0, "rgba(0,0,0,1)");
      m.addColorStop(0.5, "rgba(0,0,0,0)");
      m.addColorStop(1, "rgba(0,0,0,1)");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = m;
      ctx.fillRect(0, 0, s, s);
      ctx.globalCompositeOperation = "source-over";
    }
    return;
  }
  if (kind === "heat") {
    const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,214,120,1)");
    g.addColorStop(0.4, "rgba(210,90,200,0.8)");
    g.addColorStop(0.75, "rgba(60,130,255,0.6)");
    g.addColorStop(1, "rgba(47,214,195,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return;
  }
  // A band (sweep, gold, scan): bright in the middle, clear at both edges.
  const g = ctx.createLinearGradient(0, 0, s, 0);
  const tone = kind === "gold" ? "255,226,140" : kind === "scan" ? "190,240,255" : "255,255,255";
  g.addColorStop(0, `rgba(${tone},0)`);
  g.addColorStop(0.5, `rgba(${tone},1)`);
  g.addColorStop(1, `rgba(${tone},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
}

/** Lays `sheen` over a card drawn at the origin, `w` by `h` units, inside its rounded corners. */
export function drawCardSheen(ctx: Ctx, sheen: Sheen, w: number, h: number): void {
  const sprite = spriteOf(sheen.kind);
  if (!sprite || sheen.alpha <= 0.01) return;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, w * 0.085);
  ctx.clip();
  ctx.globalCompositeOperation = sheen.kind === "heat" || sheen.kind === "rainbow" ? "lighter" : "screen";
  ctx.globalAlpha = Math.min(1, sheen.alpha);
  switch (sheen.kind) {
    case "scan": {
      // A tall thin light travelling across the card.
      const bw = w * 0.34;
      ctx.drawImage(sprite, -w / 2 - bw + (w + bw * 2) * sheen.at, -h / 2, bw, h);
      break;
    }
    case "heat": {
      // The glow drifts round the card on a slow loop.
      const a = sheen.at * Math.PI * 2;
      const d = w * 1.1;
      ctx.drawImage(sprite, Math.cos(a) * w * 0.22 - d / 2, Math.sin(a) * h * 0.16 - d / 2, d, d);
      break;
    }
    case "rainbow": {
      // Colours slide along a slant, two copies side by side so the loop never shows an edge.
      const d = Math.max(w, h) * 1.7;
      const shift = sheen.at * d - d / 2;
      ctx.rotate(0.5);
      ctx.drawImage(sprite, shift - d, -d, d, d * 2);
      ctx.drawImage(sprite, shift, -d, d, d * 2);
      break;
    }
    default: {
      // A slanted band crossing from the top left to the bottom right.
      const bw = w * 0.5;
      ctx.rotate(0.35);
      const run = Math.hypot(w, h) * 0.7;
      ctx.drawImage(sprite, -run + sheen.at * run * 2 - bw / 2, -h, bw, h * 2);
    }
  }
  ctx.restore();
}

/** For tests. */
export const resetCardArt = (): void => {
  cardArt.clear();
  cardFaces.clear();
  sprites.clear();
};
