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
  type RackRunToday,
  type Rect,
  type Warehouse,
} from "@plaza/contracts";
import {
  box,
  canvasOf,
  castShadow,
  drawForks,
  drawGoods,
  drawSprite,
  drawTag,
  drawTruck,
  loadSheet,
  sheetReady,
  type TruckLook,
} from "./art";
import { wrap } from "./drive";
import type { Session, SessionEvent } from "./session";

/**
 * Draws a shift: the floor and the racks from one painted layer, then what moves. Bins are repainted
 * on that layer only when their goods change, so a frame costs one big copy and a few small ones.
 */

type Ctx = CanvasRenderingContext2D;
/** The walls around the floor. */
export const WALL = 24;
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
/** What a slow device gives up first: pixels, not frames. */
const QUALITY = [1, 0.75, 0.58] as const;
const SLOW_S = 0.022;
/** On an upright phone the floor stands on its end, dock at the top, so all of it fits at a size to tap. */
const UPRIGHT = -Math.PI / 2;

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

/** Draws at (x, y) so that it reads level on the screen, also when the floor stands on its end. */
function level(ctx: Ctx, x: number, y: number, turned: boolean, draw: () => void) {
  ctx.save();
  ctx.translate(x, y);
  if (turned) ctx.rotate(UPRIGHT);
  draw();
  ctx.restore();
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
    shelf(ctx, bay, scale);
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
function shelf(ctx: Ctx, bay: Bay, scale: number) {
  const { x, y, w, h } = bay.rect;
  ctx.fillStyle = "rgba(24,33,44,0.26)";
  ctx.fillRect(x, y, w, h);
  if (bay.zone !== "rack") return;
  // Faint, so the goods below stay easy to tell apart.
  ctx.globalAlpha = 0.32;
  drawSprite(ctx, "deck", bay.at.x, bay.at.y, scale);
  ctx.globalAlpha = 1;
}
/** The levels from `from` up and the steel around them. */
function cellAbove(ctx: Ctx, bay: Bay, bins: Bins, from: number, scale: number) {
  const { x, y, w, h } = bay.rect;
  for (let level = from; level <= bay.levels; level++) {
    // The deck of the first level painted here came with the levels below it.
    if (level > from) shelf(ctx, bay, scale);
    const goods = bins.get(binCode(bay, level));
    if (goods) cellGoods(ctx, bay, goods, level, scale);
  }
  // The steel round it is above everything in it.
  ctx.save();
  ctx.translate(bay.at.x, bay.at.y);
  if (bay.zone === "cantilever") ctx.rotate(bay.h);
  const drawn = drawSprite(ctx, bay.zone === "cantilever" ? "arms" : "frame", 0, 0, scale);
  ctx.restore();
  if (!drawn) {
    ctx.strokeStyle = "#e8661c";
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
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
function paintFloor(ctx: Ctx, warehouse: Warehouse, today: RackRunToday, turned: boolean) {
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
  // Lane arrows. Upright, the rack signs take their place.
  for (const [x, y, dir] of [
    [360, 146, 1],
    [660, 146, 1],
    [660, 494, -1],
    [360, 494, -1],
  ] as const) {
    if (turned) break;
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
      level(ctx, cx, rect.y + rect.h / 2, turned, () =>
        text(
          ctx,
          out ? `OUT ${bay.index + 1}` : `Q-${bay.index + 1}`,
          0,
          0,
          turned ? 13 : 15,
          out ? "#1d5a3e" : "#7d2418",
        ),
      );
      continue;
    }
    const step = outOf(bay);
    if (bay.zone === "cantilever") {
      const x = step.x < 0 ? rect.x - 27 : rect.x + rect.w + 27;
      const y = rect.y + rect.h / 2;
      level(ctx, x, y, turned, () => {
        text(ctx, today.signs.slots[bay.index]!, 0, -8, turned ? 24 : 18, "#23303d", 800);
        text(ctx, bay.code, 0, 11, turned ? 15 : 10.5, "#4b5a69", 700);
      });
      continue;
    }
    const y = step.y > 0 ? rect.y + rect.h : rect.y;
    // Upright there is room for the size only; the levels panel names the bay.
    if (turned)
      level(ctx, cx, y + step.y * 19, true, () => text(ctx, today.signs.bays[bay.index]!, 0, 0, 20, "#23303d", 800));
    else {
      text(ctx, today.signs.bays[bay.index]!, cx - 15, y + step.y * 15, 17, "#23303d", 800);
      text(ctx, bay.code, cx + 17, y + step.y * 15, 10.5, "#4b5a69", 700);
    }
    ctx.fillStyle = "#e9b824";
    ctx.fillRect(rect.x + 2, y + step.y * (turned ? 38 : 29) - 1, rect.w - 4, 2);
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
      sign(ctx, "E", "PIPE, LONG GOODS", colour, turned ? 20 : 13);
      ctx.restore();
      return;
    }
    const y = [RACK_DEPTH + 43, 262 - 43, 378 + 43, FLOOR_H - RACK_DEPTH - 43][i]!;
    if (turned) {
      // Upright, a sign reaches from its rack into the aisle, level with the screen; the rack across has its own further on.
      const [front, out] = [
        [RACK_DEPTH, 1],
        [262, -1],
        [378, 1],
        [FLOOR_H - RACK_DEPTH, -1],
      ][i] as [number, 1 | -1];
      level(ctx, X(out > 0 ? 350 : 670), front + out * 42, true, () => tallSign(ctx, rack, name, colour, out));
      return;
    }
    for (const x of [270 + 120, 270 + 360]) {
      ctx.save();
      ctx.translate(X(x), y);
      sign(ctx, rack, name, colour, 13);
      ctx.restore();
    }
  });
  sign2(ctx, X(176), RACK_DEPTH + 15, "SHIPPING", "#1d5a3e", turned ? 18 : 13);
  sign2(ctx, X(176), FLOOR_H - RACK_DEPTH - 15, "QUALITY HOLD", "#9a2f20", turned ? 18 : 13);

  for (const c of warehouse.columns) {
    box(ctx, c.x, c.y, c.w, c.h, 2, "#8f9aa6");
    hatch(ctx, c, "#e9b824", "#2b3036", 4);
    ctx.fillStyle = "#b9c2cb";
    ctx.fillRect(c.x + 4, c.y + 4, c.w - 8, 2);
  }
}

/** A rack's floor sign: its letter on a coloured square and what it holds. */
function sign(ctx: Ctx, letter: string, name: string, colour: string, size: number) {
  const k = size / 13;
  ctx.scale(k, k);
  ctx.font = `800 13px ${FONT}`;
  const w = Math.min(224, ctx.measureText(name).width);
  const left = -(w + 26) / 2;
  box(ctx, left - 4, -10.5, w + 34, 21, 4, "rgba(255,255,255,0.9)");
  box(ctx, left - 4, -10.5, 21, 21, 4, colour);
  text(ctx, letter, left + 6.5, 0.8, 14, "#ffffff", 800);
  ctx.textAlign = "left";
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = "#1f2933";
  ctx.fillText(name, left + 23, 0.8, 224);
}
/** The same on an upright floor: the letter by the rack, the words in short lines beside it. `out` 1 grows to the left. */
function tallSign(ctx: Ctx, letter: string, name: string, colour: string, out: 1 | -1) {
  ctx.font = `800 18px ${FONT}`;
  const lines: string[] = [];
  for (const word of name.split(" ")) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && ctx.measureText(longer).width <= 118) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  const w = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 14;
  const h = Math.max(30, lines.length * 20 + 8);
  box(ctx, out > 0 ? -w - 28 : 0, -h / 2, w + 28, h, 5, "rgba(255,255,255,0.9)");
  box(ctx, out > 0 ? -28 : 0, -h / 2, 28, h, 5, colour);
  text(ctx, letter, out > 0 ? -14 : 14, 1, 21, "#ffffff", 800);
  lines.forEach((line, i) =>
    text(ctx, line, out > 0 ? -28 - w / 2 : 28 + w / 2, (i - (lines.length - 1) / 2) * 20 + 1, 18, "#1f2933", 800),
  );
}
const sign2 = (ctx: Ctx, x: number, y: number, name: string, colour: string, size: number) =>
  text(ctx, name, x, y, size, colour, 800);

type Spark = { x: number; y: number; vx: number; vy: number; at: number; life: number; size: number; colour: string };
type Ring = { x: number; y: number; at: number; colour: string; mark: "ok" | "no" };

/** Whether a box this size shows the floor on its end. */
export const standsUp = (width: number, height: number) => height > width * 1.05;

export type Scene = {
  /** Fits the canvas to its box, in CSS pixels. */
  resize: (width: number, height: number) => void;
  draw: (now: number, dt: number, between: number) => void;
  event: (event: SessionEvent, now: number) => void;
};

const NO_BINS: Bins = new Map();

export function createScene(canvas: HTMLCanvasElement, session: Session, still: () => boolean): Scene {
  const ctx = canvas.getContext("2d")!;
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
  let turned = false;
  let tagSize = 1;
  let gaze = 0;
  let beam = 0;
  /** The shoulder the driver looks over. */
  let side = 1;
  const sparks: Spark[] = [];
  const rings: Ring[] = [];

  /** Floor units to pixels, the walls included. */
  function place(on: Ctx) {
    const edge = WALL * scale;
    if (turned) on.setTransform(0, scale, -scale, 0, canvas.width - edge, edge);
    else on.setTransform(scale, 0, 0, scale, edge, edge);
  }

  function repaint() {
    const [next, nextCtx] = canvasOf(canvas.width, canvas.height);
    place(nextCtx);
    layer = next;
    layerCtx = nextCtx;
    paintFloor(nextCtx, session.warehouse, session.today, turned);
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
    turned = standsUp(w, h);
    // Tags keep a readable size on a small floor.
    tagSize = Math.max(1, Math.min(2, (10.5 * dpr * ((turned ? FLOOR_H : FLOOR_W) + WALL * 2)) / (9 * canvas.width)));
    scale = canvas.width / ((turned ? FLOOR_H : FLOOR_W) + WALL * 2);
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

  function draw(now: number, dt: number, between: number) {
    keepPace(dt);
    if (!layer) return;
    if (painted !== session.bins) repaintChanged();
    const { truck, last, carrying, inside } = session;
    const quiet = still();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    place(ctx);

    // Between two steps of the truck, so any frame rate is smooth.
    const x = last.x + (truck.x - last.x) * between;
    const y = last.y + (truck.y - last.y) * between;
    const h = last.h + wrap(truck.h - last.h) * between;
    const reversing = truck.v < -4;

    // Empty forks slide under whatever stands on the floor.
    const under = !carrying && !inside;
    if (under) {
      ctx.save();
      ctx.globalAlpha = session.shown;
      ctx.translate(x, y);
      ctx.rotate(h);
      drawForks(ctx, truck.tilt, scale);
      ctx.restore();
    }
    // Floor goods and deliveries waiting on their pads.
    for (const bay of session.warehouse.bays) {
      const goods = bay.levels === 1 ? session.bins.get(bay.code) : undefined;
      if (goods) standing(goods, bay.at, bay.h, null, bay.zone === "quality");
    }
    const taking = session.doing?.load;
    for (const pad of session.waiting)
      standing(
        pad.load,
        pad.at,
        pad.h,
        pad.load.id,
        pad.load.hold !== null,
        pad.load.id === taking ? session.lifting : 0,
      );

    ctx.globalAlpha = session.shown;
    // The spot light trucks throw on the floor behind them when they back up.
    beam += ((reversing ? 1 : 0) - beam) * (1 - Math.exp(-dt * 12));
    if (beam > 0.02) {
      ctx.globalAlpha = 0.5 * beam * session.shown;
      ctx.fillStyle = "#3f8cff";
      ctx.beginPath();
      ctx.ellipse(x - Math.cos(h) * 118, y - Math.sin(h) * 118, 10, 7, h, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = session.shown;
    }

    const level = inside?.level ?? 0;
    if (inside) cellBelow(ctx, inside.bay, session.bins, level, scale);

    // The truck: shadow, forks, load, body.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    if (!inside && carrying) {
      const long = carrying.kind === "pipe";
      castShadow(
        ctx,
        h,
        4 + truck.mast * 9,
        FORK_REACH - (long ? 16 : 22),
        long ? -62 : -22,
        long ? 32 : 44,
        long ? 124 : 44,
      );
    }
    castShadow(ctx, h, 7, -62, -18, 78, 36);
    if (!under) drawForks(ctx, truck.tilt, scale);
    if (carrying) {
      ctx.save();
      // Tilted back, the load leans on the guard; braking and bends push it a little, on a spring.
      ctx.translate(FORK_REACH - truck.tilt * 1.6 + (quiet ? 0 : truck.lean * 0.5), quiet ? 0 : truck.roll * 0.6);
      if (!quiet) ctx.rotate(truck.roll * 0.009);
      const up = 1 + truck.mast * 0.03;
      ctx.scale(up, up);
      drawGoods(ctx, carrying, scale);
      ctx.restore();
    }
    ctx.restore();
    if (inside) cellAbove(ctx, inside.bay, session.bins, level, scale);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    if (reversing && Math.abs(truck.steer) > 0.05) side = truck.steer > 0 ? -1 : 1;
    const glance = reversing ? Math.PI * 0.82 * side : truck.steer * 0.55;
    gaze += (glance - gaze) * (1 - Math.exp(-dt * 9));
    drawTruck(ctx, truck, {
      t: now / 1000,
      still: quiet,
      reversing,
      braking: truck.braking,
      gaze,
      scale,
    } satisfies TruckLook);
    if (carrying) {
      ctx.translate(FORK_REACH, 0);
      ctx.rotate(-h + (turned ? UPRIGHT : 0));
      drawTag(ctx, carrying.hold ? "HOLD" : carrying.id, carrying.hold !== null, tagSize);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    drawEffects(now, dt);
  }

  function standing(goods: RackRunGoods, at: Point, h: number, tag: string | null, hold: boolean, up = 0) {
    ctx.save();
    ctx.translate(at.x, at.y);
    const long = goods.kind === "pipe";
    ctx.fillStyle = "rgba(16,24,36,0.24)";
    ctx.fillRect((long ? -16 : -22) + 3 + up * 2, (long ? -62 : -22) + 4 + up * 2, long ? 32 : 44, long ? 124 : 44);
    ctx.rotate(h);
    drawGoods(ctx, goods, scale);
    ctx.rotate(-h + (turned ? UPRIGHT : 0));
    if (tag || hold) drawTag(ctx, hold ? "HOLD" : tag!, hold, tagSize);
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
      ctx.save();
      ctx.translate(ring.x, y);
      if (turned) ctx.rotate(UPRIGHT);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      if (ring.mark === "ok") {
        ctx.moveTo(-7 * pop, pop);
        ctx.lineTo(-2 * pop, 6 * pop);
        ctx.lineTo(7 * pop, -6 * pop);
      } else {
        ctx.moveTo(-5.5 * pop, -5.5 * pop);
        ctx.lineTo(5.5 * pop, 5.5 * pop);
        ctx.moveTo(5.5 * pop, -5.5 * pop);
        ctx.lineTo(-5.5 * pop, 5.5 * pop);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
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
    if (still() || happened.type !== "set") return;
    const n = 7;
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

  if (!sheetReady()) void loadSheet().then(() => layer && repaint());

  return { resize, draw, event };
}

/** Today's rack letters in the colours of their floor signs. */
export const rackColour = (rack: string) => RACK_COLOURS[rack] ?? "#59636f";
