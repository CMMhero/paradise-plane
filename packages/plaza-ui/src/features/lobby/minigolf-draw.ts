import type { LobbyRoomDef, RoomObject } from "@plaza/contracts";
import { canvasFont } from "./lobby-font";
import {
  BALL_R,
  CUP_R,
  GOLF_HOLES,
  guidePath,
  pointAlong,
  powerLabel,
  RAIL_WIDTH,
  TICK_UNITS,
  windmillAngle,
  type GolfHole,
  type GuidePath,
  type Rect,
  type Vec,
} from "./minigolf";
import { ghostsAt, golfGame, golfView, type GolfPose } from "./minigolf-game";
import { shade, type Paint, type PathPen } from "./room-art-kit";
import { playFrame, readPlay } from "./world-play";
import { NO_BESTS, type GolfBests } from "./minigolf";

/**
 * The mini golf course's art. `paintMinigolf` is the still part, painted once into the garden's
 * layer (it is the putter rack's painter in room-art-props.ts, so seasonal decor sees its
 * footprint): the turf with mowing stripes, rounded rails, bumpers, sand, water, cups, the
 * windmill's house, the rack, the scorecard board, the bench's mat and the ball return.
 * `drawMinigolf` is what moves, every frame: flags, the windmill's blades, the balls, the aim guide.
 */

const TURF = "#4fb24a";
const TURF_LIGHT = "#5cc257";
const RAIL = "#f4efe4";
const RAIL_DARK = "#b8ab92";
const WOOD = "#b07b4f";
const WOOD_DARK = "#7a5434";
const PLATFORM = { x: 1588, y: 78, w: 480, h: 828 } as const;

const tracePoly = (c: PathPen, poly: readonly Vec[]) => {
  poly.forEach((v, i) => (i === 0 ? c.moveTo(v.x, v.y) : c.lineTo(v.x, v.y)));
  c.closePath();
};

const boundsOf = (poly: readonly Vec[]): Rect => {
  const xs = poly.map((v) => v.x);
  const ys = poly.map((v) => v.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

function paintHole(p: Paint, hole: GolfHole) {
  const box = boundsOf(hole.outline);
  if (!p.rich) {
    p(box.x, box.y, box.w, box.h, TURF);
    return;
  }
  // Turf with mowing stripes across the line of play, a soft rim of shade along the rails.
  p.shape(box, { v: [TURF_LIGHT, TURF, shade(TURF, -0.06)] }, (c) => tracePoly(c, hole.outline), 3);
  p.clip(
    (c) => tracePoly(c, hole.outline),
    () => {
      for (let x = box.x; x < box.x + box.w; x += 36) p.rect(x, box.y, 18, box.h, "rgba(255,255,255,0.06)");
      p.grain(box.x, box.y, box.w, box.h, 0.07);
    },
  );
  for (const sand of hole.sand) {
    p.box(sand.x, sand.y, sand.w, sand.h, { v: ["#f1deae", "#e4c98c", "#d3b475"] }, sand.h / 2);
    p.clip(
      (c) => c.roundRect(sand.x, sand.y, sand.w, sand.h, sand.h / 2),
      () => p.grain(sand.x, sand.y, sand.w, sand.h, 0.18),
    );
    p.stroke("rgba(160,120,60,0.35)", 1, (c) => {
      for (let i = 1; i < 4; i++) {
        c.moveTo(sand.x + 14, sand.y + (sand.h * i) / 4);
        c.quadraticCurveTo(
          sand.x + sand.w / 2,
          sand.y + (sand.h * i) / 4 + 4,
          sand.x + sand.w - 14,
          sand.y + (sand.h * i) / 4,
        );
      }
    });
  }
  for (const water of hole.water) {
    p.box(water.x - 3, water.y - 3, water.w + 6, water.h + 6, "#8f8a80", water.h / 2 + 3);
    p.box(water.x, water.y, water.w, water.h, { v: ["#6cc0ea", "#3d8fc6", "#2d6f9f"] }, water.h / 2);
    p.ellipse(water.x + water.w * 0.35, water.y + water.h * 0.3, water.w * 0.22, 3, "rgba(255,255,255,0.3)");
  }
  // Rails: a shadow under, the white rail, a bright top edge.
  p.stroke("rgba(20,40,20,0.28)", 8, (c) =>
    tracePoly(
      c,
      hole.outline.map((v) => ({ x: v.x + 1.5, y: v.y + 2.5 })),
    ),
  );
  // The dark rail is RAIL_WIDTH wide, so its inner edge is exactly where the ball bounces.
  p.stroke(RAIL_DARK, RAIL_WIDTH, (c) => tracePoly(c, hole.outline));
  p.stroke(RAIL, 4.5, (c) => tracePoly(c, hole.outline));
  for (const bumper of hole.bumpers) {
    p.contact(bumper.x + 1, bumper.y + 3, bumper.r + 3, bumper.r * 0.6, 0.35);
    p.ellipse(bumper.x, bumper.y, bumper.r, bumper.r, { v: ["#f2675a", "#d23b2e", "#a82a20"] });
    p.ellipse(bumper.x, bumper.y, bumper.r * 0.55, bumper.r * 0.55, "#f7efe2");
    p.ellipse(
      bumper.x - bumper.r * 0.35,
      bumper.y - bumper.r * 0.4,
      bumper.r * 0.3,
      bumper.r * 0.18,
      "rgba(255,255,255,0.6)",
    );
  }
  // Tee mat and cup.
  p.box(hole.tee.x - 14, hole.tee.y - 10, 28, 20, { v: ["#3d8f3a", "#2f7a2e"] }, 4);
  p.ellipse(hole.tee.x, hole.tee.y, 2.2, 2.2, "#f4efe4");
  // The cup is a true circle of CUP_R: the ball drops when its centre is inside it. The pale lip
  // is drawn inside that radius, so the dark hole itself is exactly the physical one.
  p.ellipse(hole.cup.x, hole.cup.y, CUP_R, CUP_R, "rgba(255,255,255,0.55)");
  p.ellipse(hole.cup.x, hole.cup.y, CUP_R - 1, CUP_R - 1, { v: ["#0d1410", "#26332a"] });
  const mill = hole.windmill;
  if (mill) paintWindmillHouse(p, mill.house, mill.gate.ay, mill.gate.by);
}

function paintWindmillHouse(p: Paint, house: Rect, y0: number, y1: number) {
  const { x, y, w, h } = house;
  p.box(x, y, w, h, { h: ["#e9d7b8", "#d8c09a", "#b99d73"] }, 4, 10);
  // Roof: a pitched cap seen from above, with tiles.
  p.box(x - 4, y - 6, w + 8, h * 0.55, { v: ["#c0503f", "#9d3a2d"] }, 5);
  p.stroke("rgba(0,0,0,0.18)", 1, (c) => {
    for (let ty = y + 2; ty < y - 6 + h * 0.55; ty += 8) {
      c.moveTo(x - 2, ty);
      c.lineTo(x + w + 2, ty);
    }
  });
  // The tunnel's dark mouth on both faces.
  p.box(x - 1, y0, 7, y1 - y0, "#2a2320", 2);
  p.box(x + w - 6, y0, 7, y1 - y0, "#2a2320", 2);
  p.rect(x + 6, y0, w - 12, y1 - y0, "rgba(40,30,25,0.55)");
  p.ellipse(x + w * 0.7, y + h * 0.8, 5, 6, "#8ad0f0");
}

function paintRack(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, WOOD);
    return;
  }
  p.contact(x + w / 2, y + h + 2, w * 0.6, 6, 0.3);
  p.box(x, y + h - 14, w, 14, { v: [WOOD, WOOD_DARK] }, 3, 4);
  p.box(x + 2, y, 6, h - 10, { h: [WOOD_DARK, WOOD] }, 2);
  p.box(x + w - 8, y, 6, h - 10, { h: [WOOD_DARK, WOOD] }, 2);
  p.box(x, y + 6, w, 6, { v: [WOOD, WOOD_DARK] }, 2);
  // Putters hanging from the bar, heads down.
  const colours = ["#e5533d", "#3c64b1", "#f2c94c", "#3fb68b"];
  colours.forEach((colour, i) => {
    const px = x + 12 + i * 7;
    p.stroke("#9aa3ab", 1.6, (c) => {
      c.moveTo(px, y + 8);
      c.lineTo(px, y + h - 20);
    });
    p.box(px - 1.5, y + 7, 3, 6, colour, 1);
    p.box(px - 2, y + h - 21, 6, 3, "#5f6870", 1);
  });
  // A tray of balls.
  p.box(x + 6, y + h - 12, w - 12, 8, "#e9e4d8", 3);
  ["#ffffff", "#f2c94c", "#e879a8", "#38a3d8", "#ffffff"].forEach((colour, i) =>
    p.ellipse(x + 11 + i * 5.6, y + h - 8, 2.4, 2.4, colour),
  );
}

function paintBoard(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#f4f1ea");
    return;
  }
  p.box(x + w / 2 - 3, y + h - 6, 6, 18, WOOD_DARK, 2);
  p.box(x, y, w, h, { v: [WOOD, WOOD_DARK] }, 4, 8);
  p.box(x + 4, y + 4, w - 8, h - 8, "#2f5d3a", 3);
  p.contact(x + w / 2, y + h + 12, 14, 4, 0.3);
}

/** The still course: every hole, the platform under it and the clubhouse corner. Painted with the room. */
export function paintMinigolf(p: Paint, rack: RoomObject) {
  const { x, y, w, h } = PLATFORM;
  if (p.rich) {
    p.box(x, y, w, h, { v: ["#6f9a54", "#5d8746"] }, 10, 3);
    p.grain(x, y, w, h, 0.06);
  } else p(x, y, w, h, "#5d8746");
  for (const hole of GOLF_HOLES) paintHole(p, hole);
  if (p.rich) {
    // The ball return: a pipe from the last cup along the bottom edge to the rack's tray.
    const last = GOLF_HOLES[GOLF_HOLES.length - 1]!.cup;
    p.stroke("rgba(0,0,0,0.18)", 7, (c) => {
      c.moveTo(last.x + 2, 900);
      c.lineTo(1582, 900);
      c.quadraticCurveTo(1566, 900, 1566, 880);
      c.lineTo(1566, rack.y + rack.h + 6);
    });
    p.stroke("#9aa3ab", 5, (c) => {
      c.moveTo(last.x, 897);
      c.lineTo(1580, 897);
      c.quadraticCurveTo(1563, 897, 1563, 878);
      c.lineTo(1563, rack.y + rack.h + 4);
    });
    p.stroke("rgba(255,255,255,0.45)", 1.2, (c) => {
      c.moveTo(last.x, 895.5);
      c.lineTo(1580, 895.5);
    });
    // The dog-leg's pocket: a little rock garden with shrubs and a sign.
    p.box(1626, 398, 254, 152, { v: ["#d9cfb6", "#c9bd9f"] }, 18);
    p.clip(
      (c) => c.roundRect(1626, 398, 254, 152, 18),
      () => p.grain(1626, 398, 254, 152, 0.2),
    );
    for (const [rx, ry, r] of [
      [1676, 430, 16],
      [1700, 446, 10],
      [1842, 500, 18],
      [1816, 514, 9],
      [1760, 470, 7],
    ] as const) {
      p.contact(rx + 2, ry + r * 0.6, r * 1.1, r * 0.4, 0.3);
      p.ellipse(rx, ry, r, r * 0.75, { v: ["#b8b3a8", "#8f8a80", "#77726a"] });
      p.ellipse(rx - r * 0.3, ry - r * 0.3, r * 0.35, r * 0.18, "rgba(255,255,255,0.35)");
    }
    for (const [bx, by] of [
      [1850, 430],
      [1650, 520],
      [1780, 410],
    ] as const) {
      p.contact(bx, by + 10, 18, 5, 0.3);
      for (const [ox, oy, r] of [
        [-8, 2, 10],
        [8, 2, 10],
        [0, -5, 12],
      ] as const)
        p.ellipse(bx + ox, by + oy, r, r * 0.85, { v: ["#5fb070", "#3f8f5a", "#2f7a4a"] });
      p.ellipse(bx - 3, by - 9, 4, 2, "rgba(255,255,255,0.2)");
    }
    p.box(1748, 516, 8, 26, WOOD_DARK, 2);
    p.box(1722, 494, 60, 26, { v: [WOOD, WOOD_DARK] }, 5, 4);
    p.box(1726, 498, 52, 18, "#f4efe4", 3);
    // A gravel path to the first tees and a mat under the bench.
    p.box(1484, 600, 96, 130, "rgba(214,205,180,0.55)", 12);
  }
  paintRack(p, rack);
}

/** The scorecard board's still art (its numbers are drawn live). */
export const paintGolfBoard = paintBoard;

// ---------------------------------------------------------------------------------------------
// What moves
// ---------------------------------------------------------------------------------------------

const reduced = () => playFrame()?.reducedMotion ?? false;

function drawFlag(ctx: CanvasRenderingContext2D, hole: GolfHole, now: number, font: string) {
  const { x, y } = hole.cup;
  const top = y - 34;
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 1, y);
  ctx.lineTo(x + 9, y + 3);
  ctx.stroke();
  ctx.strokeStyle = "#e9e4d8";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, top);
  ctx.stroke();
  // The flag flutters: its free edge waves on a sine, the cloth shaded where it folds.
  const t = reduced() ? 0 : now / 260 + hole.index;
  const wave = (k: number) => Math.sin(t + k * 3) * 2.4 * k;
  ctx.fillStyle = "#e5533d";
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.quadraticCurveTo(x + 8, top + wave(0.5) - 1, x + 17, top + 6 + wave(1));
  ctx.quadraticCurveTo(x + 8, top + 12 + wave(0.5), x, top + 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.beginPath();
  ctx.moveTo(x + 8, top + 2 + wave(0.5));
  ctx.lineTo(x + 17, top + 6 + wave(1));
  ctx.lineTo(x + 8, top + 11 + wave(0.5));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = canvasFont(font, 8, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(hole.index + 1), x + 6.5, top + 6.5 + wave(0.4));
}

function drawBlades(ctx: CanvasRenderingContext2D, hole: GolfHole, now: number) {
  const mill = hole.windmill;
  if (!mill) return;
  const angle = windmillAngle(now, reduced());
  const { hub, blade } = mill;
  ctx.save();
  ctx.translate(hub.x, hub.y);
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.rotate(angle + (k * Math.PI) / 2);
    // Shadow on the turf, then the sail: a frame with lattice.
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(4, 2, blade, 9);
    ctx.fillStyle = "#7a5434";
    ctx.fillRect(0, -1.5, blade, 3);
    ctx.fillStyle = "rgba(244,239,228,0.92)";
    ctx.fillRect(10, -1.5, blade - 12, 8);
    ctx.strokeStyle = "#7a5434";
    ctx.lineWidth = 0.8;
    for (let i = 14; i < blade; i += 7) {
      ctx.beginPath();
      ctx.moveTo(i, -1.5);
      ctx.lineTo(i, 6.5);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle = "#5a3d24";
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath();
  ctx.arc(-1.2, -1.2, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A shiny ball with a soft shadow and a highlight; `ghost` tints it pale and see-through. */
export function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1, ghost = false) {
  if (scale <= 0) return;
  const r = BALL_R * scale;
  ctx.globalAlpha = ghost ? 0.6 : 1;
  ctx.fillStyle = "rgba(10,30,10,0.3)";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.3, y + r * 0.5, r * 1.05, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.55, ghost ? "#d9e8ff" : "#f4f4f0");
  g.addColorStop(1, ghost ? "#8aa6d6" : "#b9bdc2");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(x - r * 0.38, y - r * 0.42, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

const guideMemo: { key: string; path: GuidePath | null } = { key: "", path: null };

/**
 * The aim line, in world units (so it is the same length at any zoom or pixel ratio). It is as long
 * as the ball would roll on flat turf at this power (`shotRange`); with the beginner guide on, it
 * follows the real roll through the first bounce. Ticks every `TICK_UNITS`, the readout at the end
 * ("68%", or MAX at full power), and a faint ghost of the full-power range so the end is readable.
 */
function drawGuide(
  ctx: CanvasRenderingContext2D,
  hole: GolfHole,
  ball: Vec,
  angle: number,
  power: number,
  assist: boolean,
  now: number,
) {
  const scale = playFrame()?.scale ?? 1;
  const font = playFrame()?.font ?? "sans-serif";
  const u = 1 / scale;
  if (power <= 0) {
    // Nothing pulled yet: a short pointer for the direction only.
    const tipX = ball.x + Math.cos(angle) * 22;
    const tipY = ball.y + Math.sin(angle) * 22;
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.setLineDash([0.1, 5]);
    ctx.beginPath();
    ctx.moveTo(ball.x + Math.cos(angle) * 8, ball.y + Math.sin(angle) * 8);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  const key = `${hole.index}|${ball.x}|${ball.y}|${angle}|${power}|${assist}`;
  if (guideMemo.key !== key) {
    guideMemo.key = key;
    guideMemo.path = guidePath(hole, ball, angle, power, assist);
  }
  const path = guideMemo.path!;
  const max = power >= 1;
  const hue = max ? 0 : 120 - power * 120;
  const colour = `hsl(${hue}, 80%, 55%)`;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // The line itself, dotted.
  ctx.strokeStyle = `hsla(${hue}, 85%, 96%, 0.95)`;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([0.1, 5]);
  ctx.lineDashOffset = reduced() ? 0 : -now / 40;
  ctx.beginPath();
  path.points.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  // Ticks every TICK_UNITS of distance along the line.
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.4;
  for (let d = TICK_UNITS; d < path.length - 3; d += TICK_UNITS) {
    const t = pointAlong(path, d);
    if (!t) break;
    const major = Math.round(d / TICK_UNITS) % 5 === 0;
    const half = major ? 4.5 : 3;
    ctx.beginPath();
    ctx.moveTo(t.x - t.dy * half, t.y + t.dx * half);
    ctx.lineTo(t.x + t.dy * half, t.y - t.dx * half);
    ctx.stroke();
  }
  // The end: an arrow head where the ball would come to rest (or where the guide stops).
  const last = path.points[path.points.length - 1]!;
  const before = path.points[path.points.length - 2] ?? ball;
  const headAngle = Math.atan2(last.y - before.y, last.x - before.x);
  ctx.fillStyle = colour;
  ctx.save();
  ctx.translate(last.x, last.y);
  ctx.rotate(headAngle);
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3, -4);
  ctx.lineTo(-3, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // A marker where the first bounce lands.
  if (path.bounce !== null) {
    const b = path.points[path.bounce]!;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  // A ring round the ball that fills with power, full (and red) at MAX.
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL_R + 3.5, -Math.PI / 2, -Math.PI / 2 + Math.min(1, power) * Math.PI * 2);
  ctx.stroke();
  // The readout, by the arrow head, sized in screen terms.
  const size = 11 * u;
  ctx.font = canvasFont(font, size, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = powerLabel(power);
  const w = ctx.measureText(text).width + size;
  const tx = last.x + Math.cos(headAngle) * (w / 2 + 6 * u);
  const ty = last.y + Math.sin(headAngle) * (size + 4 * u);
  ctx.fillStyle = max ? "rgba(190,30,30,0.9)" : "rgba(22,24,32,0.72)";
  ctx.beginPath();
  ctx.roundRect(tx - w / 2, ty - size * 0.8, w, size * 1.6, size * 0.8);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(text, tx, ty);
}

/**
 * Everything on the course that moves, every frame in the garden (world-draw.ts `drawObjects`),
 * before people, so they stand in front. Not an object handler: those are skipped off camera,
 * and a ball rolls wherever the camera is.
 */
export function drawMinigolf(ctx: CanvasRenderingContext2D, room: Pick<LobbyRoomDef, "objects">, now: number) {
  if (!room.objects.some((object) => object.bind === "minigolf")) return;
  const frame = playFrame();
  const font = frame?.font ?? "sans-serif";
  for (const hole of GOLF_HOLES) drawBlades(ctx, hole, now);
  for (const hole of GOLF_HOLES) drawFlag(ctx, hole, now, font);
  ctx.fillStyle = "#2f5d3a";
  ctx.font = canvasFont(font, 9, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("MINI GOLF", 1752, 507.5);

  const scale = frame?.scale ?? 1;
  for (const { ghost, pos } of ghostsAt(now)) {
    if (ghost.e === "sink" || ghost.e === "done") continue;
    drawBall(ctx, pos.x, pos.y, 1, true);
    const size = 10 / scale;
    ctx.font = canvasFont(font, size, 600);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(ghost.name).width + size;
    ctx.fillStyle = "rgba(22,24,32,0.6)";
    ctx.beginPath();
    ctx.roundRect(pos.x - w / 2, pos.y - 8 - size * 1.5, w, size * 1.5, size * 0.75);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(ghost.name, pos.x, pos.y - 8 - size * 0.7);
  }

  const game = golfGame();
  if (!game || game.step === "done") return;
  if (game.step === "sink") {
    // The drop: the ball shrinks and darkens into the cup.
    const k = reduced() ? 1 : Math.min(1, (now - game.stepAt) / 380);
    drawBall(ctx, game.ball.x, game.ball.y, 1 - k * 0.75);
    return;
  }
  if (game.step === "result" && game.popup?.tone !== "out") return;
  if (game.step === "aim") {
    const view = golfView();
    drawGuide(ctx, GOLF_HOLES[game.hole]!, game.ball, game.aim, view?.power ?? 0, view?.assist ?? true, now);
  }
  drawBall(ctx, game.ball.x, game.ball.y);
}

/** The putter in someone's hands, drawn over their figure (origin at their feet). */
export function drawPutter(ctx: CanvasRenderingContext2D, pose: GolfPose) {
  const { grip, head, angle } = pose;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(grip.x, grip.y);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();
  ctx.strokeStyle = "#c8ced3";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(grip.x, grip.y);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();
  ctx.fillStyle = "#2b2b33";
  ctx.beginPath();
  ctx.arc(grip.x, grip.y, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // The head: a small blade across the line of play.
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(angle + Math.PI / 2);
  ctx.fillStyle = "#5f6870";
  ctx.beginPath();
  ctx.roundRect(-5, -1.8, 10, 3.6, 1.4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.fillRect(-4, -1.4, 8, 1);
  ctx.restore();
}

/** The scorecard board's live numbers: your bests per hole and for the round. */
export function drawGolfBoard(ctx: CanvasRenderingContext2D, o: RoomObject) {
  const bests = readPlay<GolfBests>("golfBests", NO_BESTS);
  const font = playFrame()?.font ?? "sans-serif";
  ctx.fillStyle = "#f4efe4";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = canvasFont(font, 7, 800);
  ctx.fillText("MINI GOLF", o.x + o.w / 2, o.y + 12);
  ctx.font = canvasFont(font, 6, 600);
  GOLF_HOLES.forEach((hole, i) => {
    const y = o.y + 24 + i * 10;
    ctx.textAlign = "left";
    ctx.fillText(`${i + 1}  par ${hole.par}`, o.x + 9, y);
    ctx.textAlign = "right";
    ctx.fillText(String(bests.holes[i] ?? "–"), o.x + o.w - 9, y);
  });
  ctx.textAlign = "left";
  ctx.fillStyle = "#f2c94c";
  ctx.fillText("Best", o.x + 9, o.y + o.h - 10);
  ctx.textAlign = "right";
  ctx.fillText(String(bests.round ?? "–"), o.x + o.w - 9, o.y + o.h - 10);
}
