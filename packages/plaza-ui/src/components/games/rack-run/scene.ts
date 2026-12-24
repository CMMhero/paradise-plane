import {
  BAY_W,
  binCode,
  FLOOR_H,
  FLOOR_W,
  FORK_REACH,
  RACK_DEPTH,
  type Bay,
  type Point,
  type RackRunGoods,
  type Rect,
} from "@plaza/contracts";
import { box, canvasOf, castShadow, drawForks, drawGoods, drawTag, drawTruck, type TruckLook } from "./art";
import { wrap } from "./drive";
import type { Session, SessionEvent } from "./session";

/**
 * Draws a shift: the floor and the racks from one painted layer, then what moves. Bins are repainted
 * on that layer only when their goods change, so a frame costs one big copy and a few small ones.
 */

type Ctx = CanvasRenderingContext2D;
/** The walls around the floor. */
const WALL = 24;
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
/** What a slow device gives up first: pixels, not frames. */
const QUALITY = [1, 0.75, 0.58] as const;
const SLOW_S = 0.022;
/** On a small screen the view follows the truck at this scale instead of shrinking the signs. */
const MIN_SCALE = 0.74;

const RACK_COLOURS: Record<string, string> = { A: "#2f6fb5", B: "#2f8f63", C: "#b5531f", D: "#6d4fb0", E: "#b08210" };

function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  weight = 700,
  align: CanvasTextAlign = "center",
) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = fill;
  ctx.fillText(value, x, y);
}

/** Where the front (the side the truck comes from) of a bay is: the unit step out of it. */
const outOf = (bay: Bay): Point => ({ x: -Math.round(Math.cos(bay.h)), y: -Math.round(Math.sin(bay.h)) });

type Bins = ReadonlyMap<string, RackRunGoods>;

/** The dark inside of a rack bay and the goods on the levels below `under`. */
function cellBelow(ctx: Ctx, bay: Bay, bins: Bins, under: number, scale: number) {
  const { rect } = bay;
  ctx.fillStyle = "#3a4550";
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(rect.x, rect.y, rect.w, 7);
  for (let level = 1; level < under; level++) {
    const goods = bins.get(binCode(bay, level));
    if (goods) cellGoods(ctx, bay, goods, level, scale);
    shelf(ctx, bay);
  }
}
function cellGoods(ctx: Ctx, bay: Bay, goods: RackRunGoods, level: number, scale: number) {
  ctx.save();
  ctx.translate(bay.at.x, bay.at.y);
  ctx.fillStyle = "rgba(5,10,16,0.3)";
  const long = goods.kind === "pipe";
  const turned = Math.abs(Math.sin(bay.h)) > 0.5;
  const [w, h] = long ? [32, 124] : [44, 44];
  ctx.fillRect(-(turned ? h : w) / 2 + 2, -(turned ? w : h) / 2 + 2 + level, turned ? h : w, turned ? w : h);
  ctx.rotate(bay.h);
  drawGoods(ctx, goods, scale);
  ctx.restore();
}
/** Wire decking seen from above: what is under it goes darker. */
function shelf(ctx: Ctx, bay: Bay) {
  const { x, y, w, h } = bay.rect;
  ctx.fillStyle = "rgba(30,40,52,0.24)";
  ctx.fillRect(x, y, w, h);
}
/** The levels from `from` up and the steel around them. */
function cellAbove(ctx: Ctx, bay: Bay, bins: Bins, from: number, scale: number) {
  const { x, y, w, h } = bay.rect;
  for (let level = from; level <= bay.levels; level++) {
    // The deck of the first level painted here came with the levels below it.
    if (level > from) shelf(ctx, bay);
    const goods = bins.get(binCode(bay, level));
    if (goods) cellGoods(ctx, bay, goods, level, scale);
  }
  const out = outOf(bay);
  if (bay.zone === "cantilever") {
    // The column line at the back and the arms reaching out.
    const back = out.x < 0 ? x + w - 7 : x;
    ctx.fillStyle = "#27507f";
    ctx.fillRect(back, y, 7, h);
    ctx.fillStyle = "#3a6ea8";
    ctx.fillRect(back, y, 2, h);
    for (const at of [0.16, 0.39, 0.61, 0.84]) {
      box(ctx, x + 2, y + h * at - 2, w - 4, 4, 1.5, "#e8762d");
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.fillRect(x + 3, y + h * at - 2, w - 6, 1);
      box(ctx, out.x < 0 ? x + 1 : x + w - 5, y + h * at - 3.4, 4, 6.8, 1, "#c65a17");
    }
    ctx.fillStyle = "rgba(10,16,24,0.55)";
    ctx.fillRect(x, y + h - 1, w, 2);
    return;
  }
  // Orange beams front and back, blue uprights at the sides.
  for (const [by, front] of [
    [y, out.y < 0],
    [y + h - 4.5, out.y > 0],
  ] as const) {
    ctx.fillStyle = front ? "#f07f2e" : "#c4601c";
    ctx.fillRect(x, by, w, 4.5);
    ctx.fillStyle = "rgba(255,255,255,0.38)";
    ctx.fillRect(x, by, w, 1.1);
    ctx.fillStyle = "rgba(60,20,0,0.35)";
    ctx.fillRect(x, by + 3.7, w, 0.8);
  }
  for (const ux of [x, x + w - 3]) {
    ctx.fillStyle = "#27507f";
    ctx.fillRect(ux, y, 3, h);
    ctx.fillStyle = "#4a7fbb";
    ctx.fillRect(ux, y, 1, h);
  }
}

function hatch(ctx: Ctx, r: Rect, a: string, b: string, band = 5) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.rect(r.x + band, r.y + band, r.w - band * 2, r.h - band * 2);
  ctx.clip("evenodd");
  ctx.fillStyle = a;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = b;
  for (let d = -r.h; d < r.w; d += 14) {
    ctx.beginPath();
    ctx.moveTo(r.x + d, r.y + r.h);
    ctx.lineTo(r.x + d + 7, r.y + r.h);
    ctx.lineTo(r.x + d + 7 + r.h, r.y);
    ctx.lineTo(r.x + d + r.h, r.y);
    ctx.fill();
  }
  ctx.restore();
}

/** The floor, walls, doors, markings and signs: painted once per size. */
function paintFloor(ctx: Ctx, session: Session) {
  const { warehouse, today } = session;
  const flip = today.floor.flip;
  const X = (x: number) => (flip ? FLOOR_W - x : x);

  // Walls.
  ctx.fillStyle = "#59636f";
  ctx.fillRect(-WALL, -WALL, FLOOR_W + WALL * 2, FLOOR_H + WALL * 2);
  ctx.fillStyle = "#6d7885";
  ctx.fillRect(-WALL, -WALL, FLOOR_W + WALL * 2, 6);
  ctx.fillStyle = "rgba(0,0,0,0.1)";
  for (let x = -WALL; x < FLOOR_W + WALL; x += 12) ctx.fillRect(x, -WALL, 5, WALL);
  for (let x = -WALL; x < FLOOR_W + WALL; x += 12) ctx.fillRect(x, FLOOR_H, 5, WALL);

  // Sealed concrete in big slabs, lighter under the lamps.
  ctx.fillStyle = "#cfd4d8";
  ctx.fillRect(0, 0, FLOOR_W, FLOOR_H);
  for (let i = 0; i < 260; i++) {
    const x = (i * 197.3) % FLOOR_W;
    const y = (i * 89.7 + (i % 7) * 31) % FLOOR_H;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.18)" : "rgba(60,72,86,0.045)";
    ctx.fillRect(x, y, 6 + (i % 5) * 5, 2 + (i % 3));
  }
  ctx.strokeStyle = "rgba(70,84,98,0.16)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 125; x < FLOOR_W; x += 125) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_H);
  }
  for (let y = 128; y < FLOOR_H; y += 128) {
    ctx.moveTo(0, y);
    ctx.lineTo(FLOOR_W, y);
  }
  ctx.stroke();

  // Green driving lanes with yellow edges round the middle racks.
  const lane = (r: Rect) => {
    const x = flip ? FLOOR_W - r.x - r.w : r.x;
    ctx.fillRect(x, r.y, r.w, r.h);
  };
  ctx.fillStyle = "#a9c8bd";
  lane({ x: 118, y: 116, w: 776, h: 92 });
  lane({ x: 118, y: 432, w: 776, h: 92 });
  lane({ x: 118, y: 208, w: 98, h: 224 });
  lane({ x: 802, y: 208, w: 92, h: 224 });
  if (today.floor.gap !== null) lane({ x: 270 + (today.floor.gap - 1) * BAY_W + 8, y: 208, w: BAY_W - 16, h: 224 });
  ctx.strokeStyle = "#e9b824";
  ctx.lineWidth = 3;
  ctx.strokeRect(X(118) - (flip ? 776 : 0), 116, 776, 408);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  // Lane arrows.
  for (const [x, y, dir] of [
    [360, 146, 1],
    [660, 146, 1],
    [660, 494, -1],
    [360, 494, -1],
  ] as const) {
    const at = X(x);
    const d = (flip ? -1 : 1) * dir;
    ctx.beginPath();
    ctx.moveTo(at + 16 * d, y);
    ctx.lineTo(at + 4 * d, y - 7);
    ctx.lineTo(at + 4 * d, y - 2.4);
    ctx.lineTo(at - 16 * d, y - 2.4);
    ctx.lineTo(at - 16 * d, y + 2.4);
    ctx.lineTo(at + 4 * d, y + 2.4);
    ctx.lineTo(at + 4 * d, y + 7);
    ctx.fill();
  }

  // Lamp light on the floor.
  for (const x of [170, 510, 850])
    for (const y of [160, 480]) {
      const glow = ctx.createRadialGradient(x, y, 10, x, y, 190);
      glow.addColorStop(0, "rgba(255,250,232,0.42)");
      glow.addColorStop(1, "rgba(255,250,232,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 190, y - 190, 380, 380);
    }

  // The dock wall: three doors with a trailer behind each, bumpers and a yellow line.
  const wall = flip ? FLOOR_W : -WALL;
  for (const y of [140, 320, 500]) {
    ctx.fillStyle = "#2b3138";
    ctx.fillRect(wall, y - 52, WALL, 104);
    ctx.fillStyle = "#8a6a45";
    ctx.fillRect(flip ? wall + 5 : wall, y - 42, WALL - 5, 84);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    for (let i = -36; i < 42; i += 12) ctx.fillRect(flip ? wall + 5 : wall, y + i, WALL - 5, 1.4);
    for (const s of [-50, 42]) box(ctx, flip ? wall - 3 : wall + WALL - 5, y + s, 8, 9, 1.5, "#15181c");
    ctx.fillStyle = "#9aa5b0";
    ctx.fillRect(flip ? wall : wall + WALL - 3, y - 42, 3, 84);
  }
  hatch(ctx, { x: flip ? FLOOR_W - 92 : 4, y: 74, w: 88, h: FLOOR_H - 148 }, "#e9b824", "#2b3036", 4);
  ctx.save();
  ctx.translate(X(103), FLOOR_H / 2);
  ctx.rotate(-Math.PI / 2);
  text(ctx, "INBOUND", 0, 0, 14, "#6b5510", 800);
  ctx.restore();

  // Shadows the racks throw on the floor, then the signs on it.
  ctx.fillStyle = "rgba(24,34,48,0.2)";
  for (const { rect } of warehouse.racks) ctx.fillRect(rect.x + 5, rect.y + 7, rect.w, rect.h);
  for (const c of warehouse.columns) ctx.fillRect(c.x + 5, c.y + 6, c.w, c.h);

  for (const bay of warehouse.bays) {
    const { rect } = bay;
    const cx = rect.x + rect.w / 2;
    if (bay.zone === "out" || bay.zone === "quality") {
      const out = bay.zone === "out";
      ctx.fillStyle = out ? "#7fb893" : "#efd98a";
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      hatch(ctx, rect, out ? "#2f8f63" : "#c8432f", out ? "#e8f4ec" : "#ffffff", 5);
      text(
        ctx,
        out ? `OUT ${bay.index + 1}` : `Q-${bay.index + 1}`,
        cx,
        rect.y + rect.h / 2,
        15,
        out ? "#1d5a3e" : "#7d2418",
      );
      continue;
    }
    const step = outOf(bay);
    if (bay.zone === "cantilever") {
      const x = step.x < 0 ? rect.x - 27 : rect.x + rect.w + 27;
      const y = rect.y + rect.h / 2;
      text(ctx, today.signs.slots[bay.index]!, x, y - 7, 18, "#23303d", 800);
      text(ctx, bay.code, x, y + 10, 10.5, "#4b5a69", 700);
      continue;
    }
    const y = step.y > 0 ? rect.y + rect.h : rect.y;
    text(ctx, today.signs.bays[bay.index]!, cx - 15, y + step.y * 15, 17, "#23303d", 800);
    text(ctx, bay.code, cx + 17, y + step.y * 15, 10.5, "#4b5a69", 700);
    ctx.fillStyle = "#e9b824";
    ctx.fillRect(rect.x + 2, y + step.y * 29 - 1, rect.w - 4, 2);
  }
  const names = [...today.signs.racks, "Pipe"];
  "ABCDE".split("").forEach((rack, i) => {
    const colour = RACK_COLOURS[rack]!;
    const name = names[i]!.toUpperCase();
    if (rack === "E") {
      const x = X(FLOOR_W - RACK_DEPTH - 60);
      ctx.save();
      ctx.translate(x, FLOOR_H / 2);
      ctx.rotate(-Math.PI / 2);
      sign(ctx, "E", "PIPE, LONG GOODS", colour);
      ctx.restore();
      return;
    }
    const y = [RACK_DEPTH + 43, 262 - 43, 378 + 43, FLOOR_H - RACK_DEPTH - 43][i]!;
    for (const x of [270 + 120, 270 + 360]) {
      ctx.save();
      ctx.translate(X(x), y);
      sign(ctx, rack, name, colour);
      ctx.restore();
    }
  });
  sign2(ctx, X(176), RACK_DEPTH + 15, "SHIPPING", "#1d5a3e");
  sign2(ctx, X(176), FLOOR_H - RACK_DEPTH - 15, "QUALITY HOLD", "#9a2f20");

  for (const c of warehouse.columns) {
    box(ctx, c.x, c.y, c.w, c.h, 2, "#8f9aa6");
    hatch(ctx, c, "#e9b824", "#2b3036", 4);
    ctx.fillStyle = "#b9c2cb";
    ctx.fillRect(c.x + 4, c.y + 4, c.w - 8, 2);
  }
}

/** A rack's floor sign: its letter on a coloured square and what it holds. */
function sign(ctx: Ctx, letter: string, name: string, colour: string) {
  ctx.font = `800 13px ${FONT}`;
  const w = Math.min(204, ctx.measureText(name).width);
  const left = -(w + 26) / 2;
  box(ctx, left - 4, -10.5, w + 34, 21, 4, "rgba(255,255,255,0.9)");
  box(ctx, left - 4, -10.5, 21, 21, 4, colour);
  text(ctx, letter, left + 6.5, 0.8, 14, "#ffffff", 800);
  ctx.textAlign = "left";
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = "#1f2933";
  ctx.fillText(name, left + 23, 0.8, 204);
}
const sign2 = (ctx: Ctx, x: number, y: number, name: string, colour: string) => text(ctx, name, x, y, 13, colour, 800);

type Spark = { x: number; y: number; vx: number; vy: number; at: number; life: number; size: number; colour: string };
type Ring = { x: number; y: number; at: number; colour: string; mark: "ok" | "no" };

export type Scene = {
  /** Fits the canvas to its box, in CSS pixels. */
  resize: (width: number, height: number) => void;
  draw: (now: number, dt: number, between: number, look: { braking: boolean }) => void;
  event: (event: SessionEvent, now: number) => void;
};

const NO_BINS: Bins = new Map();

export function createScene(
  canvas: HTMLCanvasElement,
  map: HTMLCanvasElement,
  session: Session,
  still: () => boolean,
): Scene {
  const ctx = canvas.getContext("2d")!;
  const mapCtx = map.getContext("2d")!;
  let layer: HTMLCanvasElement | null = null;
  let layerCtx: Ctx | null = null;
  let painted: Bins = NO_BINS;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let quality = 0;
  let pace = 1 / 60;
  let sinceChange = 0;
  /** Device pixels a floor unit. */
  let scale = 1;
  let whole = true;
  const camera = { x: session.truck.x, y: session.truck.y, set: false };
  let shake = 0;
  let ready = 0;
  let gaze = 0;
  const sparks: Spark[] = [];
  const rings: Ring[] = [];

  function repaint() {
    const [next, nextCtx] = canvasOf((FLOOR_W + WALL * 2) * scale, (FLOOR_H + WALL * 2) * scale);
    nextCtx.setTransform(scale, 0, 0, scale, WALL * scale, WALL * scale);
    layer = next;
    layerCtx = nextCtx;
    paintFloor(nextCtx, session);
    for (const bay of session.warehouse.bays) if (bay.levels > 1) paintCell(bay);
    painted = session.bins;
  }
  function paintCell(bay: Bay) {
    cellBelow(layerCtx!, bay, session.bins, 1, scale);
    cellAbove(layerCtx!, bay, session.bins, 1, scale);
  }
  function repaintChanged() {
    const { bins, warehouse } = session;
    for (const bay of warehouse.bays) {
      if (bay.levels === 1) continue;
      for (let level = 1; level <= bay.levels; level++) {
        const bin = binCode(bay, level);
        if (painted.has(bin) !== bins.has(bin)) {
          paintCell(bay);
          break;
        }
      }
    }
    painted = bins;
  }

  function resize(w: number, h: number) {
    if (w < 2 || h < 2) return;
    width = w;
    height = h;
    const screen = Math.min(2, window.devicePixelRatio || 1);
    // Never under one pixel a CSS pixel: the signs have to stay readable.
    dpr = Math.max(Math.min(1, screen), screen * QUALITY[quality]!);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const fit = Math.min(w / (FLOOR_W + WALL * 2), h / (FLOOR_H + WALL * 2));
    whole = fit >= 0.56;
    map.hidden = whole;
    const next = (whole ? fit : MIN_SCALE) * dpr;
    camera.set = false;
    if (next === scale && layer) return;
    scale = next;
    repaint();
  }

  /** A device that keeps missing frames draws fewer pixels from then on. Looks back over about a second. */
  function keepPace(dt: number) {
    pace += (Math.min(dt, 0.05) - pace) * 0.03;
    sinceChange += dt;
    if (pace < SLOW_S || sinceChange < 2 || quality >= QUALITY.length - 1) return;
    quality++;
    sinceChange = 0;
    pace = 1 / 60;
    resize(width, height);
  }

  function moveCamera(dt: number) {
    const { truck } = session;
    const viewW = (width * dpr) / scale;
    const viewH = (height * dpr) / scale;
    const lookAhead = still() ? 0 : 70;
    const clampAxis = (at: number, view: number, size: number) =>
      view >= size + WALL * 2 ? size / 2 : Math.max(view / 2 - WALL, Math.min(size + WALL - view / 2, at));
    const x = clampAxis(truck.x + Math.cos(truck.h) * lookAhead, viewW, FLOOR_W);
    const y = clampAxis(truck.y + Math.sin(truck.h) * lookAhead, viewH, FLOOR_H);
    const k = camera.set ? 1 - Math.exp(-dt * 4.5) : 1;
    camera.x += (x - camera.x) * k;
    camera.y += (y - camera.y) * k;
    camera.set = true;
    return { left: camera.x - viewW / 2, top: camera.y - viewH / 2, viewW, viewH };
  }

  /** Corner brackets round what the forks are lined up with. */
  function brackets(r: Rect, grow: number, colour: string, alpha: number) {
    const x = r.x - grow;
    const y = r.y - grow;
    const w = r.w + grow * 2;
    const h = r.h + grow * 2;
    const c = 12;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y + c);
    ctx.lineTo(x, y);
    ctx.lineTo(x + c, y);
    ctx.moveTo(x + w - c, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + c);
    ctx.moveTo(x + w, y + h - c);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - c, y + h);
    ctx.moveTo(x + c, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const targetRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  function rectOfTarget(): Rect | null {
    const at = session.op?.target ?? session.target;
    if (!at) return null;
    if (at.bay) return at.bay.rect;
    const long = at.load?.kind === "pipe";
    targetRect.w = long ? 32 : 44;
    targetRect.h = long ? 124 : 44;
    targetRect.x = at.stop.at.x - targetRect.w / 2;
    targetRect.y = at.stop.at.y - targetRect.h / 2;
    return targetRect;
  }

  function draw(now: number, dt: number, between: number, look: { braking: boolean }) {
    keepPace(dt);
    if (!layer) return;
    if (painted !== session.bins) repaintChanged();
    const { truck, last, op, carrying } = session;
    const quiet = still();
    const view = moveCamera(dt);
    shake = Math.max(0, shake - dt * 5);
    const jolt = quiet ? 0 : shake * shake * 4;
    const ox = view.left + Math.sin(now * 0.09) * jolt;
    const oy = view.top + Math.cos(now * 0.11) * jolt;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#59636f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(layer, Math.round((-WALL - ox) * scale), Math.round((-WALL - oy) * scale));
    ctx.setTransform(scale, 0, 0, scale, Math.round(-ox * scale), Math.round(-oy * scale));

    // Between two steps of the truck, so any frame rate is smooth.
    const x = last.x + (truck.x - last.x) * between;
    const y = last.y + (truck.y - last.y) * between;
    const h = last.h + wrap(truck.h - last.h) * between;
    const reversing = truck.v < -6;

    // Floor goods and deliveries waiting on their pads.
    for (const bay of session.warehouse.bays) {
      const goods = bay.levels === 1 ? session.bins.get(bay.code) : undefined;
      if (goods) standing(goods, bay.at, bay.h, null, bay.zone === "quality");
    }
    const lifting = op?.kind === "pick" && op.phase === "work" ? op.work : 0;
    for (const pad of session.waiting)
      standing(pad.load, pad.at, pad.h, pad.load.id, pad.load.hold !== null, op?.load === pad.load.id ? lifting : 0);

    // The spot light trucks throw on the floor behind them when they back up.
    if (reversing) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#3f8cff";
      ctx.beginPath();
      ctx.ellipse(x - Math.cos(h) * 118, y - Math.sin(h) * 118, 10, 7, h, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    const aim = rectOfTarget();
    const close = session.op ? 0 : session.target?.ready ? 1 : session.target ? 0.35 : 0;
    ready += (close - ready) * (1 - Math.exp(-dt * 14));
    const inRack = op && op.target.bay && op.target.bay.levels > 1 ? op.target.bay : null;
    const level = inRack && op?.bin ? Number(op.bin.slice(-1)) : 0;
    if (inRack) cellBelow(ctx, inRack, session.bins, level, scale);

    // The truck: shadow, forks, load, body.
    const loadUp = truck.mast + (op?.phase === "work" && op.kind === "place" ? -op.work * 0.12 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    if (!inRack && carrying) {
      const long = carrying.kind === "pipe";
      castShadow(
        ctx,
        h,
        5 + loadUp * 9,
        FORK_REACH - (long ? 16 : 22),
        long ? -62 : -22,
        long ? 32 : 44,
        long ? 124 : 44,
      );
    }
    castShadow(ctx, h, 6, -54, -17, 72, 34);
    drawForks(ctx);
    if (carrying) {
      ctx.save();
      ctx.translate(FORK_REACH + (quiet ? 0 : truck.lean * 0.5), quiet ? 0 : truck.roll * 0.6);
      if (!quiet) ctx.rotate(truck.roll * 0.009);
      const up = 1 + loadUp * 0.03;
      ctx.scale(up, up);
      drawGoods(ctx, carrying, scale);
      ctx.restore();
    }
    ctx.restore();
    if (inRack) cellAbove(ctx, inRack, session.bins, level, scale);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    const glance = reversing ? Math.PI * 0.82 * (truck.steer > 0 ? -1 : 1) : truck.steer * 0.5;
    gaze += (glance - gaze) * (1 - Math.exp(-dt * 9));
    drawTruck(ctx, truck, { t: now / 1000, still: quiet, reversing, braking: look.braking, gaze } satisfies TruckLook);
    if (carrying) {
      ctx.translate(FORK_REACH, 0);
      ctx.rotate(-h);
      drawTag(ctx, carrying.hold ? "HOLD" : carrying.id, carrying.hold !== null);
    }
    ctx.restore();

    if (aim && ready > 0.02) {
      const pulse = quiet || !session.target?.ready ? 0 : (Math.sin(now / 170) + 1) * 1.4;
      brackets(aim, 5 + pulse, session.target?.ready ? "#17b26a" : "#ffffff", ready);
    }
    drawEffects(now, dt);
    if (!whole) drawMap(view);
  }

  function standing(goods: RackRunGoods, at: Point, h: number, tag: string | null, hold: boolean, up = 0) {
    ctx.save();
    ctx.translate(at.x, at.y);
    const long = goods.kind === "pipe";
    ctx.fillStyle = "rgba(16,24,36,0.24)";
    ctx.fillRect((long ? -16 : -22) + 3 + up * 2, (long ? -62 : -22) + 4 + up * 2, long ? 32 : 44, long ? 124 : 44);
    ctx.rotate(h);
    drawGoods(ctx, goods, scale);
    ctx.rotate(-h);
    if (tag || hold) drawTag(ctx, hold ? "HOLD" : tag!, hold);
    ctx.restore();
  }

  function drawEffects(now: number, dt: number) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!;
      // The frame can be a moment older than the event.
      const age = Math.max(0, now - s.at) / s.life;
      if (age >= 1) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - dt * 3;
      s.vy *= 1 - dt * 3;
      ctx.globalAlpha = (1 - age) * 0.7;
      ctx.fillStyle = s.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.6 + age), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i]!;
      const age = Math.max(0, now - ring.at) / 1100;
      if (age >= 1) {
        rings.splice(i, 1);
        continue;
      }
      const pop = still() ? 1 : 1 - (1 - Math.min(1, age * 5)) ** 3;
      const y = ring.y - (still() ? 0 : age * 16);
      ctx.globalAlpha = Math.min(1, (1 - age) * 2.5);
      ctx.fillStyle = ring.colour;
      ctx.beginPath();
      ctx.arc(ring.x, y, 17 * pop, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      if (ring.mark === "ok") {
        ctx.moveTo(ring.x - 7 * pop, y + pop);
        ctx.lineTo(ring.x - 2 * pop, y + 6 * pop);
        ctx.lineTo(ring.x + 7 * pop, y - 6 * pop);
      } else {
        ctx.moveTo(ring.x - 5.5 * pop, y - 5.5 * pop);
        ctx.lineTo(ring.x + 5.5 * pop, y + 5.5 * pop);
        ctx.moveTo(ring.x + 5.5 * pop, y - 5.5 * pop);
        ctx.lineTo(ring.x - 5.5 * pop, y + 5.5 * pop);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The whole floor in small, beside the view, when the view only shows part of it. */
  function drawMap(view: { left: number; top: number; viewW: number; viewH: number }) {
    const k = map.width / (FLOOR_W + 60);
    mapCtx.setTransform(k, 0, 0, k, 30 * k, 30 * k);
    mapCtx.fillStyle = "#1c232b";
    mapCtx.fillRect(-30, -30, FLOOR_W + 60, FLOOR_H + 60);
    for (const { rack, rect } of session.warehouse.racks) {
      mapCtx.fillStyle = RACK_COLOURS[rack]!;
      mapCtx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    for (const bay of session.warehouse.bays) {
      if (bay.levels > 1) continue;
      mapCtx.fillStyle = bay.zone === "out" ? "#4bb583" : "#e0604c";
      mapCtx.fillRect(bay.rect.x, bay.rect.y, bay.rect.w - 6, bay.rect.h);
    }
    mapCtx.fillStyle = "#f5c518";
    for (const pad of session.waiting) mapCtx.fillRect(pad.at.x - 28, pad.at.y - 28, 56, 56);
    mapCtx.strokeStyle = "rgba(255,255,255,0.7)";
    mapCtx.lineWidth = 10;
    const x = Math.max(0, view.left);
    const y = Math.max(0, view.top);
    mapCtx.strokeRect(
      x,
      y,
      Math.min(FLOOR_W, view.left + view.viewW) - x,
      Math.min(FLOOR_H, view.top + view.viewH) - y,
    );
    const { truck } = session;
    mapCtx.translate(truck.x, truck.y);
    mapCtx.rotate(truck.h);
    mapCtx.fillStyle = "#ffffff";
    mapCtx.beginPath();
    mapCtx.moveTo(48, 0);
    mapCtx.lineTo(-34, 30);
    mapCtx.lineTo(-34, -30);
    mapCtx.fill();
  }

  function event(happened: SessionEvent, now: number) {
    if (happened.type === "right" || happened.type === "wrong")
      rings.push({
        x: happened.at.x,
        y: happened.at.y,
        at: now,
        colour: happened.type === "right" ? "#12934f" : "#d13a2a",
        mark: happened.type === "right" ? "ok" : "no",
      });
    if (happened.type === "knock") shake = Math.max(shake, 0.4 + happened.hard * 0.6);
    if (still() || (happened.type !== "knock" && happened.type !== "set")) return;
    const n = happened.type === "knock" ? 9 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + now;
      const speed = 40 + (i % 3) * 22;
      sparks.push({
        x: happened.at.x + Math.cos(a) * 20,
        y: happened.at.y + Math.sin(a) * 20,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        at: now,
        life: 420 + (i % 4) * 90,
        size: 3 + (i % 3),
        colour: "#b4aa9a",
      });
    }
  }

  return { resize, draw, event };
}

/** Today's rack letters in the colours of their floor signs. */
export const rackColour = (rack: string) => RACK_COLOURS[rack] ?? "#59636f";
