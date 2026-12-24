/**
 * The models of the inventory items (contracts lobby-inventory.ts), as plain canvas 2D. The same
 * routine draws an item wherever it shows: the floor prop (world-gadgets.ts), the golden duck at the
 * pond (easter-eggs.ts), the sprite or live frame in a hand and the panel's preview (world-items.ts).
 * Pure drawing: no state, no gradients (some tests draw on a stub context), nothing kept between
 * calls. The caller sets the origin and scale. Items are drawn in a 24-unit box centred on (0, 0).
 *
 * The look is the figure's cel style (figure-kit.ts): one flat bright colour per part, chunky
 * rounded volumes, no outlines or gloss, and a single hard-edged shade step on the side away from
 * the light, which sits at the upper left of the screen whichever way an item is turned.
 */

import { CEL_ALPHA, CEL_INK, lum } from "./figure-kit";
import { drawParadiseMark, MARK_RED } from "./paradise-mark";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const circle = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};
const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
};
const round = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  ctx.fill();
};
/** A filled polygon from `x0, y0, x1, y1, ...`. */
const poly = (ctx: Ctx, ...p: number[]) => {
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
  ctx.closePath();
  ctx.fill();
};
const line = (ctx: Ctx, width: number, color: string, ...p: number[]) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
  ctx.stroke();
};
const ring = (ctx: Ctx, x: number, y: number, r: number, width: number, color: string, from = 0, to = TAU) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
};

// ---------------------------------------------------------------------------------------------
// The cel shade
// ---------------------------------------------------------------------------------------------

/** A part's outline, added to the current path as its own subpath(s), without `beginPath`. */
export type Shape = (ctx: Ctx) => void;
export const C =
  (x: number, y: number, r: number): Shape =>
  (c) => {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, TAU);
  };
export const E =
  (x: number, y: number, rx: number, ry: number): Shape =>
  (c) => {
    c.moveTo(x + rx, y);
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
  };
export const RR =
  (x: number, y: number, w: number, h: number, r: number): Shape =>
  (c) =>
    c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
export const P =
  (...p: number[]): Shape =>
  (c) => {
    c.moveTo(p[0]!, p[1]!);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
    c.closePath();
  };

/** The shade over a light part (the figure's cel ink), and over a dark one, where that ink would lift it. */
const SHADE_INK = `rgba(${CEL_INK[0]},${CEL_INK[1]},${CEL_INK[2]},${CEL_ALPHA})`;
const DARK_INK = "rgba(0,0,0,0.32)";
const FAR = 1e4;

/** The way to the light (upper left on screen) in the current drawing units, `k` long. */
function toLight(ctx: Ctx, k: number): [number, number] {
  const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const det = m && typeof m.a === "number" ? m.a * m.d - m.b * m.c : 0;
  if (!m || !det) return [-k * 0.67, -k * 0.74];
  const lx = (m.d * -0.67 + m.c * 0.74) / det;
  const ly = (m.b * 0.67 - m.a * 0.74) / det;
  const len = Math.sqrt(lx * lx + ly * ly) || 1;
  return [(lx / len) * k, (ly / len) * k];
}

/**
 * One chunky volume made of `parts` (their union) in flat `fill`. `inside` paints its details
 * (stickers, faces, seams), and then the shade step goes over the lot: everything of the union that
 * a copy of it moved `k` toward the light no longer covers, a hard crescent on the far side. The
 * details take the shade too, so they sit on the volume rather than on top of it.
 */
export function cel(ctx: Ctx, parts: Shape | readonly Shape[], fill: string, k: number, inside?: () => void) {
  const list = typeof parts === "function" ? [parts] : parts;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const part of list) part(ctx);
  ctx.fill();
  inside?.();
  if (k <= 0) return;
  const [dx, dy] = toLight(ctx, k);
  ctx.save();
  ctx.beginPath();
  for (const part of list) part(ctx);
  ctx.clip();
  ctx.translate(dx, dy);
  // Outside every moved part: one clip per part, as clips intersect and an even-odd union would not.
  for (const part of list) {
    ctx.beginPath();
    ctx.rect(-FAR, -FAR, FAR * 2, FAR * 2);
    part(ctx);
    ctx.clip("evenodd");
  }
  ctx.fillStyle = lum(fill) < 0.22 ? DARK_INK : SHADE_INK;
  ctx.fillRect(-FAR, -FAR, FAR * 2, FAR * 2);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// The RC car: seen from above, nose toward +x, about 22 by 15 units
// ---------------------------------------------------------------------------------------------

export type CarPose = {
  /** -1..1, the front wheels' turn (and the body's lean away from it). */
  steer?: number;
  /** 0..1 of full speed. */
  speed?: number;
  /** How far the wheels have rolled, in units: moves the tread. */
  roll?: number;
  /** The head lights' cones on the floor (off for the still art, whose box would cut them). */
  beam?: boolean;
};

/** One knobby wheel seen from the side: `r` to the tips of its tread. */
function sideWheel(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = "#1d1e25";
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const q = i % 2 ? r * 0.88 : r;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    else ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
  ctx.fill();
  cel(ctx, C(x, y, r * 0.84), "#343641", r * 0.2);
  cel(ctx, C(x, y, r * 0.52), "#f4f6fa", r * 0.16, () => {
    ctx.fillStyle = "#4a4f5e";
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - 0.3;
      circle(ctx, x + Math.cos(a) * r * 0.33, y + Math.sin(a) * r * 0.33, r * 0.11);
    }
    ctx.fillStyle = "#ffc72c";
    circle(ctx, x, y, r * 0.13);
  });
  ctx.lineCap = "round";
  ring(ctx, x, y, r * 0.7, r * 0.08, "rgba(255,255,255,0.4)", Math.PI * 1.1, Math.PI * 1.45);
}
const CAR_SIDE: Shape = (c) => {
  c.moveTo(-9.8, -1.6);
  c.bezierCurveTo(-8.6, -3, -6.6, -3.2, -4.8, -3.2);
  c.lineTo(3, -3);
  c.bezierCurveTo(6.6, -2.4, 10.2, -0.6, 11.4, 1.8);
  c.lineTo(11.2, 3.8);
  c.lineTo(-9.6, 3.8);
  c.closePath();
};
/** The car in three quarter view, nose to the right: how it looks on a palm and on a shelf. */
export function paintCarShelf(ctx: Ctx) {
  ctx.save();
  ctx.scale(0.94, 0.94);
  ctx.translate(-0.1, 0.3);
  // Whip aerial with its flag.
  line(ctx, 0.5, "#3a3e4a", -6.6, -2.6, -8.6, -11.2);
  ctx.fillStyle = "#ff9a2e";
  poly(ctx, -8.6, -11.4, -4.6, -10, -8.2, -8.8);
  // The far side's wheels, the tub between, and the rear shock on its tower.
  sideWheel(ctx, -4.2, 3.2, 4);
  sideWheel(ctx, 8.8, 3.4, 3.6);
  cel(ctx, P(-9.4, 2.4, 11.4, 2.4, 10.4, 6, -8.6, 6), "#33363f", 0.9);
  // The wing on its struts.
  line(ctx, 0.8, "#33363f", -8.4, -2.4, -9.2, -5.4);
  line(ctx, 0.8, "#33363f", -6, -3, -6.6, -5.8);
  cel(ctx, P(-11.8, -6.6, -4.8, -7.4, -4.2, -5.8, -11.4, -4.8), "#2f323d", 0.8, () => {
    ctx.fillStyle = "#ff5a43";
    poly(ctx, -11.8, -6.6, -4.8, -7.4, -4.6, -6.8, -11.7, -6);
  });
  // The shell: cabin and glass, then the flank under one shade step.
  cel(ctx, P(-5.4, -2.8, -3.2, -7.2, 1.6, -7.4, 5.8, -2.4), "#ff6a50", 1, () => {
    ctx.fillStyle = "#26303f";
    poly(ctx, -4, -3, -2.5, -6.2, 0.2, -6.4, 0.4, -3);
    ctx.fillStyle = "#8fdcf5";
    poly(ctx, 1.3, -6.4, 2.1, -6.4, 4.9, -2.9, 1.5, -2.9);
    ctx.fillStyle = "#d9f5fd";
    poly(ctx, 1.4, -6.2, 2, -6.2, 3, -4.9, 1.6, -3.6);
  });
  cel(ctx, CAR_SIDE, "#ef4632", 1.6, () => {
    // Its lit top face, the cream flash down the side, the door's roundel.
    ctx.fillStyle = "#ff7a5e";
    ctx.beginPath();
    ctx.moveTo(-9.6, -1.6);
    ctx.bezierCurveTo(-8.6, -3, -6.6, -3.2, -4.8, -3.2);
    ctx.lineTo(3, -3);
    ctx.bezierCurveTo(6.6, -2.4, 10.2, -0.6, 11.2, 1.6);
    ctx.bezierCurveTo(8.6, -0.4, 5.6, -1.4, 2.6, -1.8);
    ctx.lineTo(-5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff4dc";
    poly(ctx, -9.7, 0.6, -2.8, 0.2, 9.6, 1.6, 10.6, 2.6, -9.6, 1.9);
    ctx.fillStyle = "#fffaf0";
    circle(ctx, 0.2, 1.2, 2.5);
    drawParadiseMark(ctx, 0.2, 1.1, 2.7, MARK_RED);
    ctx.fillStyle = "#fff3a8";
    oval(ctx, 10, 1.3, 0.9, 0.8, 0.4);
    ctx.fillStyle = "#1d1e25";
    oval(ctx, -6.4, 4.4, 4.9, 4.4);
    oval(ctx, 6.6, 4.6, 4.5, 4);
  });
  cel(ctx, RR(9.4, 3, 2.6, 1.8, 0.7), "#3a3e4a", 0.5);
  shock(ctx, -3.2, -0.6, -5.4, 3.6);
  sideWheel(ctx, -6.4, 6.2, 4.7);
  sideWheel(ctx, 6.6, 6.6, 4.3);
  ctx.restore();
}

/** Where the rear wheels sit, for the marks they leave. */
export const CAR_REAR = { x: -6.2, y: 5.6 };

function wheel(ctx: Ctx, x: number, y: number, turn: number, roll: number, speed: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  cel(ctx, RR(-3.4, -2.1, 6.8, 4.2, 1.4), "#2b2c35", 0.9, () => {
    // Two rows of knobs, staggered, crawl with the distance rolled and blur into the tyre at speed.
    ctx.fillStyle = `rgba(116,120,136,${0.95 - speed * 0.5})`;
    const offset = (((roll % 1.7) + 1.7) % 1.7) - 0.2;
    for (let tx = -3 + offset; tx < 2.8; tx += 1.7) {
      ctx.fillRect(tx, -1.9, 0.8, 1.6);
      if (tx + 0.85 < 2.9) ctx.fillRect(tx + 0.85, 0.3, 0.8, 1.6);
    }
  });
  // The hub's nut on the outside.
  ctx.fillStyle = "#dfe3ea";
  round(ctx, -1, y < 0 ? -2.7 : 1.9, 2, 0.8, 0.35);
  ctx.restore();
}
/** A coil-over from the chassis out to a wheel. */
function shock(ctx: Ctx, x: number, y: number, tx: number, ty: number) {
  line(ctx, 0.5, "#c7ced8", x, y, tx, ty);
  for (let i = 1; i < 5; i++) {
    const k = i / 5;
    const px = x + (tx - x) * k;
    const py = y + (ty - y) * k;
    line(ctx, 0.5, "#ffc72c", px - 0.8, py - 0.2, px + 0.8, py + 0.2);
  }
}

/** The RC car. The soft shadow under it is the caller's (it does not turn with the light). */
export function paintRcCar(ctx: Ctx, { steer = 0, speed = 0, roll = 0, beam = true }: CarPose = {}) {
  if (beam) {
    // Head light: two soft cones ahead.
    ctx.fillStyle = "rgba(255,232,150,0.16)";
    poly(ctx, 9, -3, 17, -7.5, 17, 1);
    poly(ctx, 9, 3, 17, -1, 17, 7.5);
    ctx.fillStyle = "rgba(255,240,180,0.28)";
    oval(ctx, 11.4, -3.4, 2.4, 1.6);
    oval(ctx, 11.4, 3.4, 2.4, 1.6);
  }

  // Axles, then the wheels: the front pair follows the steering.
  ctx.fillStyle = "#454955";
  ctx.fillRect(-7, -5.6, 1.3, 11.2);
  ctx.fillRect(5.6, -5.6, 1.3, 11.2);
  for (const side of [-1, 1] as const) {
    shock(ctx, -4.6, side * 3, -5.4, side * 5.4);
    shock(ctx, 4.2, side * 2.6, 5, side * 5.2);
  }
  const turn = steer * 0.5;
  wheel(ctx, CAR_REAR.x, -CAR_REAR.y, 0, roll, speed);
  wheel(ctx, CAR_REAR.x, CAR_REAR.y, 0, roll, speed);
  wheel(ctx, 6.2, -5.6, turn, roll, speed);
  wheel(ctx, 6.2, 5.6, turn, roll, speed);

  ctx.save();
  // The body leans out of the turn a little.
  ctx.translate(0, -steer * speed * 1.1);
  // Spoiler on two struts, under the shell's tail.
  ctx.fillStyle = "#3a3e4a";
  ctx.fillRect(-10.4, -2.8, 1.8, 0.9);
  ctx.fillRect(-10.4, 1.9, 1.8, 0.9);
  cel(ctx, RR(-12, -5.4, 2.8, 10.8, 1.2), "#2f323d", 0.9, () => {
    ctx.fillStyle = "#ff5a43";
    ctx.fillRect(-11.6, -5, 0.8, 10);
  });
  // One round red shell with its stripes and cockpit, shaded as a single volume.
  cel(ctx, P(-9.6, -4.6, 3, -4.8, 9.6, -3.2, 10.6, 0, 9.6, 3.2, 3, 4.8, -9.6, 4.6, -10.4, 0), "#ef4632", 1.7, () => {
    ctx.fillStyle = "#fff4dc";
    ctx.fillRect(-9.4, -0.9, 6.6, 0.7);
    ctx.fillRect(-9.4, 0.3, 6.6, 0.7);
    poly(ctx, 4.4, -0.9, 10.2, -0.6, 10.2, 0.6, 4.4, 1);
    // Cockpit: windshield raked toward the nose, roof, rear glass.
    ctx.fillStyle = "#2c3648";
    poly(ctx, -3.6, -3, 1.2, -3.2, 4.2, -2, 4.2, 2, 1.2, 3.2, -3.6, 3);
    ctx.fillStyle = "#9fe0f5";
    poly(ctx, 1.4, -2.7, 3.7, -1.7, 3.7, 1.7, 1.4, 2.7);
    ctx.fillStyle = "#6cb7dc";
    poly(ctx, -3.1, -2.3, -2.2, -2.5, -2.2, 2.5, -3.1, 2.3);
    ctx.fillStyle = "#ff6a50";
    round(ctx, -2.2, -2.6, 3.6, 5.2, 1.4);
    // The mark on the roof, and light along the shell's shoulder.
    drawParadiseMark(ctx, -0.4, 0, 2.6, "#fff4dc");
    line(ctx, 0.6, "rgba(255,255,255,0.55)", -8, -3.7, 2.4, -3.9, 7.4, -2.9);
    // Lamps: white-yellow at the nose, red at the tail.
    ctx.fillStyle = "#fff3b8";
    circle(ctx, 8.9, -2.5, 0.95);
    circle(ctx, 8.9, 2.5, 0.95);
    ctx.fillStyle = "#ff3b3b";
    ctx.fillRect(-10, -4, 1, 1.4);
    ctx.fillRect(-10, 2.6, 1, 1.4);
  });
  // Tail lamps glow brighter when braking or parked.
  ctx.fillStyle = `rgba(255,60,60,${0.45 - speed * 0.25})`;
  circle(ctx, -9.6, -3.4, 1.8);
  circle(ctx, -9.6, 3.4, 1.8);
  // Whip antenna, swaying back with speed.
  line(ctx, 0.45, "#3a3e4a", -6.5, 2.4, -9 - speed * 3, 6.5);
  ctx.fillStyle = "#ffd23f";
  circle(ctx, -9 - speed * 3, 6.5, 0.9);
  ctx.restore();
}

/**
 * Rubber left on the floor behind a moving car: `pose(back)` is the car `back` steps ago (null when
 * it had not set off), `scale` the car's drawing scale. The marks fade with age.
 */
export function paintTireMarks(
  ctx: Ctx,
  pose: (back: number) => { x: number; y: number; heading: number } | null,
  scale: number,
  steps = 10,
) {
  const rear = (p: { x: number; y: number; heading: number }, side: number) => {
    const c = Math.cos(p.heading);
    const s = Math.sin(p.heading);
    const x = CAR_REAR.x * scale;
    const y = CAR_REAR.y * scale * side;
    return [p.x + x * c - y * s, p.y + x * s + y * c] as const;
  };
  let from = pose(0);
  for (let i = 1; i <= steps && from; i++) {
    const to = pose(i);
    if (!to) return;
    for (const side of [-1, 1]) {
      const a = rear(from, side);
      const b = rear(to, side);
      line(ctx, 3 * scale, `rgba(25,22,26,${0.26 * (1 - i / (steps + 1))})`, a[0], a[1], b[0], b[1]);
    }
    from = to;
  }
}

// ---------------------------------------------------------------------------------------------
// The rubber duck (and its golden twin), facing right
// ---------------------------------------------------------------------------------------------

/** The toy's one moulding: a full chest, a dip of a back, the tail flicked up. */
const DUCK_BODY: Shape = (c) => {
  c.moveTo(-11.2, -3.4);
  c.bezierCurveTo(-9, -1.4, -6.4, -0.6, -3, -0.8);
  c.lineTo(5, -1.6);
  c.bezierCurveTo(9, -0.2, 10.4, 2.6, 9.4, 5.8);
  c.bezierCurveTo(8.2, 9.2, 4.2, 10.4, -0.8, 10.4);
  c.bezierCurveTo(-6.6, 10.4, -10, 7.4, -10.4, 2.8);
  c.bezierCurveTo(-10.6, 0.4, -10.4, -1.4, -11.2, -3.4);
  c.closePath();
};
const DUCK = [DUCK_BODY, C(3.2, -4.8, 5.9)];
const DUCK_WING: Shape = (c) => {
  c.moveTo(3.4, 2.2);
  c.bezierCurveTo(1, 7.6, -4, 8, -8.2, 2.4);
  c.quadraticCurveTo(-6.6, 3, -5.8, 2);
  c.quadraticCurveTo(-4.4, 2.6, -3.4, 1.2);
  c.quadraticCurveTo(-0.4, 0.4, 3.4, 2.2);
  c.closePath();
};
const BILL_TOP: Shape = (c) => {
  c.moveTo(7.6, -5);
  c.bezierCurveTo(9.4, -5.4, 10.4, -4.6, 12.2, -4.8);
  c.bezierCurveTo(12.6, -3.2, 10, -2.4, 7.4, -2.8);
  c.closePath();
};
const BILL_LOW: Shape = (c) => {
  c.moveTo(7.2, -3);
  c.bezierCurveTo(9.4, -2.4, 10.4, -2.7, 11.2, -3.2);
  c.bezierCurveTo(10.8, -1, 8.6, -0.8, 7, -1.6);
  c.closePath();
};

function duckFace(ctx: Ctx, white: string) {
  ctx.fillStyle = "#231d2a";
  oval(ctx, 5.2, -5.8, 1.25, 1.65);
  ctx.fillStyle = white;
  circle(ctx, 4.8, -6.5, 0.5);
}

export function paintDuck(ctx: Ctx, gold = false, squash = 0, glint = 0.85) {
  ctx.save();
  ctx.scale(1 + squash * 0.15, 1 - squash * 0.2);
  if (gold) goldDuck(ctx, glint);
  else {
    // Squeaky rubber: soft form, wet looking lights along the head and back.
    cel(ctx, DUCK, "#ffd23a", 2.3, () => {
      ctx.fillStyle = "#ffe272";
      oval(ctx, 1.4, -6.6, 3.8, 3, -0.4);
      oval(ctx, 5.6, 2.6, 2.6, 2, 0.5);
      // Where the head joins, and the seam of the mould underneath.
      ctx.strokeStyle = "#e9ac1c";
      ctx.lineWidth = 0.7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(3.2, -4.8, 6.1, 0.35, Math.PI * 0.72);
      ctx.moveTo(-8.4, 7.6);
      ctx.quadraticCurveTo(0, 10, 7.8, 7.8);
      ctx.stroke();
      ctx.fillStyle = "#ffa273";
      oval(ctx, 4, -2.8, 1.6, 0.9);
    });
    cel(ctx, DUCK_WING, "#ffb81a", 1.2);
    cel(ctx, BILL_LOW, "#e8611a", 0.5);
    cel(ctx, BILL_TOP, "#ff8a2a", 0.8);
    line(ctx, 0.8, "rgba(255,255,255,0.75)", 8.4, -4.5, 10, -4.3);
    duckFace(ctx, "#ffffff");
    ctx.lineCap = "round";
    ring(ctx, 3.2, -4.8, 4.5, 1, "rgba(255,255,255,0.9)", Math.PI * 1.12, Math.PI * 1.4);
    line(ctx, 0.9, "rgba(255,255,255,0.75)", -8.6, 0.8, -6.8, 0.9);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    circle(ctx, -0.2, -8.4, 0.5);
  }
  ctx.restore();
}

/** The golden one is cast metal: a mirrored horizon through it, feathers engraved, a crown for the top three. */
function goldDuck(ctx: Ctx, glint: number) {
  ctx.save();
  ctx.translate(0, 0.9);
  ctx.scale(0.94, 0.94);
  cel(ctx, P(0.4, -9.6, -0.6, -13.2, 1.9, -11.6, 3.4, -14, 4.9, -11.6, 7.4, -13.2, 6.4, -9.6), "#ffd95e", 0.8);
  ctx.fillStyle = "#e8413a";
  circle(ctx, 3.4, -11, 0.75);
  cel(ctx, DUCK, "#f0b429", 2.2, () => {
    // Polished gold shows the room: bright sky above, one dark floor line low round the belly.
    ctx.save();
    ctx.beginPath();
    for (const part of DUCK) part(ctx);
    ctx.clip();
    ctx.fillStyle = "#ffe48c";
    oval(ctx, 1.2, -7.6, 4.8, 2.4, -0.3);
    oval(ctx, 5.8, 1.6, 3.2, 1.7, 0.4);
    oval(ctx, -7.8, 0.6, 2.8, 1, 0.3);
    ctx.fillStyle = "#b87814";
    ctx.beginPath();
    ctx.moveTo(-11, 6);
    ctx.quadraticCurveTo(0, 9.4, 10.6, 5.6);
    ctx.lineTo(10.6, 6.8);
    ctx.quadraticCurveTo(0, 10.8, -11, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2.4, -2.2);
    ctx.quadraticCurveTo(3, 0.6, 9, -2.6);
    ctx.quadraticCurveTo(3.4, 2, -2.4, -2.2);
    ctx.fill();
    ctx.restore();
  });
  cel(ctx, DUCK_WING, "#ffcf4d", 1.1, () => {
    for (let i = 0; i < 3; i++) line(ctx, 0.45, "#c08218", -4.8 + i * 2.2, 3 - i * 0.2, -3.4 + i * 1.7, 5.2 - i * 0.4);
  });
  cel(ctx, BILL_LOW, "#c47d12", 0.5);
  cel(ctx, BILL_TOP, "#ffe08a", 0.8);
  duckFace(ctx, "#ffe9a6");
  ctx.lineCap = "round";
  ring(ctx, 3.2, -4.8, 4.5, 0.9, "rgba(255,255,255,0.95)", Math.PI * 1.12, Math.PI * 1.38);
  ctx.restore();
  ctx.fillStyle = `rgba(255,255,255,${glint})`;
  sparkle(ctx, -7.6, -1.4, 2.4);
  sparkle(ctx, 9, 6.6, 1.8);
}

/** A four-pointed star with hollow sides, in the current fill. */
function sparkle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// The shelf items
// ---------------------------------------------------------------------------------------------

/** A desk fan: a weighted foot with its buttons, a neck, the motor behind a wire cage; `spin` turns the blades. */
export function paintFan(ctx: Ctx, spin = 0, running = false) {
  cel(ctx, [E(0, 9.6, 7.2, 2.2), RR(-7.2, 8.8, 14.4, 0.9, 0.4)], "#8d98aa", 0.9, () => {
    ctx.fillStyle = "#b9c3d1";
    oval(ctx, 0, 8.8, 7, 1.7);
    ctx.fillStyle = running ? "#4fdc82" : "#f0553e";
    oval(ctx, 3.8, 8.9, 1, 0.6);
    ctx.fillStyle = "#5d6879";
    oval(ctx, 1.4, 9.3, 0.7, 0.42);
    oval(ctx, -0.6, 9.4, 0.7, 0.42);
  });
  cel(ctx, P(-1.2, 4.5, 1.2, 4.5, 1.8, 9.2, -1.8, 9.2), "#6c7687", 0.8);
  // The back of the cage and the motor housing show past the front ring.
  cel(ctx, C(1.3, -1.6, 8.9), "#8f9aac", 1);
  cel(ctx, C(0, -2, 9), "#e4e9f0", 1.5, () => {
    ctx.fillStyle = "#2c3546";
    circle(ctx, 0.3, -1.8, 7.9);
    ctx.fillStyle = "#3b475c";
    circle(ctx, -0.5, -2.6, 6.9);
    ctx.save();
    ctx.translate(0, -2);
    ctx.rotate(spin);
    // Four pitched blades: the edge that bites the air is lit, the far half falls away.
    for (let b = 0; b < 4; b++) {
      ctx.rotate(TAU / 4);
      ctx.fillStyle = running ? "rgba(74,160,214,0.75)" : "#3f9fd6";
      ctx.beginPath();
      ctx.moveTo(-0.6, 0);
      ctx.bezierCurveTo(-4.8, -2.4, -4.4, -6.4, -1.6, -7.3);
      ctx.bezierCurveTo(1.6, -7.6, 2.2, -5, 0.6, 0);
      ctx.fill();
      ctx.fillStyle = running ? "rgba(160,224,248,0.75)" : "#8edcf8";
      ctx.beginPath();
      ctx.moveTo(-0.6, 0);
      ctx.bezierCurveTo(-4.8, -2.4, -4.4, -6.4, -1.6, -7.3);
      ctx.bezierCurveTo(-1.4, -4.4, -1, -2, -0.6, 0);
      ctx.fill();
    }
    ctx.restore();
    // The front cage: wires bowed from the badge to the rim, held by two rings.
    ctx.strokeStyle = "rgba(233,238,245,0.72)";
    ctx.lineWidth = 0.42;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.moveTo(Math.cos(a) * 2, -2 + Math.sin(a) * 2);
      ctx.quadraticCurveTo(
        Math.cos(a + 0.22) * 5.4,
        -2 + Math.sin(a + 0.22) * 5.4,
        Math.cos(a) * 8,
        -2 + Math.sin(a) * 8,
      );
    }
    ctx.moveTo(5.4, -2);
    ctx.arc(0, -2, 5.4, 0, TAU);
    ctx.stroke();
  });
  cel(ctx, C(0, -2, 2.3), "#f0553e", 0.7, () => {
    ctx.fillStyle = "#ffd9cf";
    circle(ctx, 0, -2, 0.8);
  });
  ctx.lineCap = "round";
  ring(ctx, 0, -2, 8.4, 0.7, "rgba(255,255,255,0.95)", Math.PI * 1.1, Math.PI * 1.42);
}

/** A spiral sketch pad with a doodle and a pencil. */
export function paintPad(ctx: Ctx) {
  ctx.save();
  ctx.rotate(-0.09);
  paintPadSheet(ctx);
  ctx.save();
  ctx.translate(6, 3);
  ctx.rotate(-0.6);
  paintPencil(ctx);
  ctx.restore();
  ctx.restore();
}

/** The pad alone; `ink` 0..1 is how much of the doodle's line is drawn. */
export function paintPadSheet(ctx: Ctx, ink = 1) {
  // A card cover, the block of sheets on it (their edges show along the foot), the top sheet curling.
  cel(ctx, RR(-8.8, -9.8, 17.2, 20.6, 1.6), "#d9402f", 1);
  ctx.fillStyle = "#cfc6b2";
  round(ctx, -8, -8.8, 15.7, 18.9, 0.9);
  ctx.fillStyle = "#efe8d8";
  round(ctx, -8, -8.8, 15.5, 18.4, 0.9);
  ctx.fillStyle = "#fffdf6";
  ctx.beginPath();
  ctx.moveTo(-8, -8.8);
  ctx.lineTo(7.3, -8.8);
  ctx.lineTo(7.3, 5.6);
  ctx.quadraticCurveTo(6.6, 8.2, 3.6, 9);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 5; i++) line(ctx, 0.35, "rgba(70,120,190,0.3)", -6.6, -4.2 + i * 2.9, 6.2, -4.2 + i * 2.9);
  // The company letterhead.
  drawParadiseMark(ctx, 5, -5.7, 2.4, MARK_RED);
  // A sun over two hills, coloured in, then the line being drawn.
  ctx.fillStyle = "#ffc93a";
  circle(ctx, -3.4, -4, 1.9);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    line(
      ctx,
      0.5,
      "#f2a71b",
      -3.4 + Math.cos(a) * 2.5,
      -4 + Math.sin(a) * 2.5,
      -3.4 + Math.cos(a) * 3.3,
      -4 + Math.sin(a) * 3.3,
    );
  }
  ctx.fillStyle = "#8fd6a0";
  poly(ctx, -0.6, 5.2, 2.8, -0.2, 6.2, 5.2);
  ctx.fillStyle = "#4cb872";
  poly(ctx, -6.6, 5.2, -2.6, 0.4, 1.8, 5.2);
  ctx.strokeStyle = "#3a6fe0";
  ctx.lineWidth = 0.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i <= 36 * ink; i++) {
    const [x, y] = doodleAt(i / 36);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // The corner turned up: the sheet's shaded back.
  ctx.fillStyle = "#d8cfbd";
  ctx.beginPath();
  ctx.moveTo(7.3, 5.6);
  ctx.quadraticCurveTo(5, 5.2, 4.4, 6.2);
  ctx.quadraticCurveTo(4.6, 7.8, 3.6, 9);
  ctx.quadraticCurveTo(6.6, 8.2, 7.3, 5.6);
  ctx.fill();
  // Spiral binding: a punched hole and a wire through each.
  ctx.fillStyle = "#6d6152";
  for (let i = 0; i < 7; i++) circle(ctx, -6.3 + i * 2.05, -7.4, 0.5);
  for (let i = 0; i < 7; i++) {
    const x = -6.3 + i * 2.05;
    ctx.strokeStyle = "#7d8796";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(x + 0.2, -9.1, 0.75, 1.75, 0.12, Math.PI * 0.62, Math.PI * 2.35);
    ctx.stroke();
    line(ctx, 0.35, "#dfe5ec", x - 0.2, -10.4, x - 0.42, -9);
  }
}

/** The doodle's line, 0..1 along it: loops across the foot of the sheet (the pencil's tip follows it). */
export const doodleAt = (k: number): [number, number] => [
  -5.4 + k * 10.6 + Math.sin(k * TAU * 3) * 1.1,
  7.2 - Math.cos(k * TAU * 3) * 1.3,
];

/** A pencil, tip down at (0, 6.6). */
export function paintPencil(ctx: Ctx) {
  // Bare wood, scalloped where the paint starts, and the lead.
  ctx.fillStyle = "#f3cf9e";
  poly(ctx, -1.5, 3, 1.5, 3, 0, 6.4);
  ctx.fillStyle = "#d9a96f";
  poly(ctx, 0.5, 3, 1.5, 3, 0, 6.4);
  ctx.fillStyle = "#2f2f36";
  poly(ctx, -0.55, 5.2, 0.55, 5.2, 0, 6.6);
  // Three of its six sides.
  ctx.fillStyle = "#ffd84a";
  ctx.fillRect(-1.5, -7.2, 1, 10.5);
  ctx.fillStyle = "#ffc01f";
  ctx.fillRect(-0.6, -7.2, 1.3, 10.8);
  ctx.fillStyle = "#d9930f";
  ctx.fillRect(0.6, -7.2, 0.9, 10.5);
  cel(ctx, RR(-1.5, -10, 3, 2.4, 1), "#f58c98", 0.7);
  ctx.fillStyle = "#c3ccd8";
  ctx.fillRect(-1.6, -8.2, 3.2, 1.5);
  ctx.fillStyle = "#8b96a6";
  ctx.fillRect(-1.6, -7.8, 3.2, 0.3);
  ctx.fillRect(-1.6, -7.2, 3.2, 0.3);
}

// The folded dart: nose +x, wings along y (right wing +y), up +z, in the 24-unit box.
const DART = new Float64Array([
  // nose, keel's rear corner, wing roots, wing tips
  12.4, 0, 0, -9.6, 0, -6, -10.4, -1, 0.5, -10.4, 1, 0.5, -10.4, -8.8, 1.8, -10.4, 8.8, 1.8,
  // the trailing edges' bend, then where each wing's crease meets them
  -10.9, -5, 0.3, -10.9, 5, 0.3, -10.6, -4.8, 0.7, -10.6, 4.8, 0.7,
]);
/** Left keel side, right keel side, left wing, right wing: the corners of each, by index into `DART`. */
const FACETS = [
  [0, 2, 1],
  [0, 3, 1],
  [0, 2, 4],
  [0, 3, 5],
] as const;
/** Paper from the side in shade to the side in the light. */
const PAPER = Array.from({ length: 12 }, (_, i) => {
  const k = i / 11;
  const c = (from: number, to: number) => Math.round(from + (to - from) * k);
  return `rgb(${c(140, 255)},${c(156, 255)},${c(190, 255)})`;
});
const dart = new Float64Array(DART.length);
const facetOrder = [0, 1, 2, 3];
const facetDepth = new Float64Array(4);

/**
 * The paper plane as a real folded sheet seen from the lobby's camera, so it banks, climbs and turns
 * instead of being squashed. `yaw` is its heading on the floor (0 to the right, clockwise like the
 * canvas), `pitch` lifts the nose, `roll` lifts the wing on its right, `curl` bends the wing tips
 * up, `eye` is how far above it the camera looks from.
 */
export function paintDart(ctx: Ctx, yaw: number, pitch: number, roll: number, curl = 0, eye = 0.75) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const ce = Math.cos(eye);
  const se = Math.sin(eye);
  for (let i = 0; i < DART.length; i += 3) {
    const y0 = DART[i + 1]!;
    const z0 = DART[i + 2]! + curl * Math.max(0, Math.abs(y0) - 1) * 0.12;
    const y1 = y0 * cr - z0 * sr;
    const z1 = y0 * sr + z0 * cr;
    const x2 = DART[i]! * cp - z1 * sp;
    const z2 = DART[i]! * sp + z1 * cp;
    const y3 = x2 * sy + y1 * cy;
    dart[i] = x2 * cy - y1 * sy;
    // Screen y, and how near the camera.
    dart[i + 1] = y3 * se - z2 * ce;
    dart[i + 2] = y3 * ce + z2 * se;
  }
  for (let f = 0; f < 4; f++) {
    const [a, b, c] = FACETS[f]!;
    facetDepth[f] = dart[a * 3 + 2]! + dart[b * 3 + 2]! + dart[c * 3 + 2]!;
  }
  for (let i = 1; i < 4; i++)
    for (let j = i; j > 0 && facetDepth[facetOrder[j]!]! < facetDepth[facetOrder[j - 1]!]!; j--) {
      const keep = facetOrder[j]!;
      facetOrder[j] = facetOrder[j - 1]!;
      facetOrder[j - 1] = keep;
    }
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const f = facetOrder[i]!;
    const [a, b, c] = FACETS[f]!;
    const ax = dart[a * 3]!;
    const ay = dart[a * 3 + 1]!;
    const bx = dart[b * 3]!;
    const by = dart[b * 3 + 1]!;
    const tx = dart[c * 3]!;
    const ty = dart[c * 3 + 1]!;
    // The facet's normal, turned to face the camera, against the light at the upper left.
    const ux = bx - ax;
    const uy = by - ay;
    const uz = dart[b * 3 + 2]! - dart[a * 3 + 2]!;
    const vx = tx - ax;
    const vy = ty - ay;
    const vz = dart[c * 3 + 2]! - dart[a * 3 + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const lit = ((nx * -0.5 + ny * -0.6 + nz * 0.62) / (Math.hypot(nx, ny, nz) || 1)) * (nz < 0 ? -1 : 1);
    ctx.fillStyle = PAPER[Math.max(0, Math.min(11, Math.round((lit * 0.95 + 0.1) * 11)))]!;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    if (f < 2) ctx.lineTo(tx, ty);
    else ctx.quadraticCurveTo(dart[(f + 4) * 3]!, dart[(f + 4) * 3 + 1]!, tx, ty);
    ctx.closePath();
    ctx.fill();
    if (f < 2) continue;
    // The crease of the first fold, nose to trailing edge.
    ctx.strokeStyle = "rgba(96,112,150,0.34)";
    ctx.lineWidth = 0.32;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(dart[(f + 6) * 3]!, dart[(f + 6) * 3 + 1]!);
    ctx.stroke();
  }
}

export function paintPaperPlane(ctx: Ctx) {
  ctx.save();
  ctx.translate(0.3, 0);
  ctx.scale(0.94, 0.94);
  paintDart(ctx, -0.72, 0.02, 0.06, 0.6, 0.66);
  ctx.restore();
}

/** A fir in three tiers, snow on each. */
function globePine(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = "#6f4326";
  ctx.fillRect(x - 0.7, y, 1.4, 1.8);
  for (let i = 0; i < 3; i++) {
    const w = 3.6 - i * 0.85;
    const foot = y + 0.4 - i * 2.4;
    ctx.fillStyle = "#2a8f56";
    poly(ctx, x, foot - 3.6, x + w, foot, x - w, foot);
    ctx.fillStyle = "#1f7144";
    poly(ctx, x, foot - 3.6, x + w, foot, x + 0.6, foot);
    ctx.fillStyle = "#ffffff";
    poly(ctx, x, foot - 3.6, x + w * 0.42, foot - 2.1, x, foot - 1.6, x - w * 0.42, foot - 2.1);
  }
  ctx.fillStyle = "#ffd23f";
  sparkle(ctx, x, y - 8.4, 1.5);
}
/** A snow globe on a turned base. `loose` leaves the flakes out: item-moves.ts drops its own. */
export function paintSnowGlobe(ctx: Ctx, loose = false) {
  cel(ctx, [RR(-9, 8.8, 18, 2.6, 1), P(-6.8, 5, 6.8, 5, 8.2, 9.2, -8.2, 9.2)], "#9a5630", 1.3, () => {
    ctx.fillStyle = "#c27a48";
    ctx.fillRect(-9, 8.8, 18, 0.7);
    ctx.fillStyle = "#e8b53c";
    round(ctx, -3.4, 6.7, 6.8, 1.8, 0.5);
    ctx.fillStyle = "#a9761a";
    ctx.fillRect(-2.2, 7.4, 4.4, 0.4);
  });
  cel(ctx, C(0, -2, 9.2), "#cfeefb", 1.7, () => {
    ctx.fillStyle = "#8fcdee";
    circle(ctx, 0.2, -1.6, 8.3);
    ctx.fillStyle = "#b4e1f6";
    oval(ctx, -0.6, 0.6, 7.4, 4.6);
    // Far hills, then the snow it all stands in.
    ctx.fillStyle = "#e3f4fc";
    ctx.beginPath();
    ctx.moveTo(-8, 2.8);
    ctx.quadraticCurveTo(-4, -1, 0, 1.4);
    ctx.quadraticCurveTo(4.6, -1.6, 8, 2.4);
    ctx.lineTo(8, 4);
    ctx.lineTo(-8, 4);
    ctx.fill();
    globePine(ctx, -2.9, 2);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, -2, 8.8, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.quadraticCurveTo(-1, 1.9, 7.7, 2.4);
    ctx.fill();
    // The snowman: stick arms, buttons, a carrot, a scarf in the wind and a hat.
    line(ctx, 0.45, "#6f4326", 2.2, 0.6, 0.4, -1.1);
    line(ctx, 0.45, "#6f4326", 5.6, 0.6, 7.2, -0.8);
    cel(ctx, C(3.9, 2.4, 2.4), "#ffffff", 0.8);
    cel(ctx, C(3.9, -0.9, 1.7), "#ffffff", 0.5);
    ctx.fillStyle = "#ea3f34";
    round(ctx, 2.4, 0.2, 3.1, 0.85, 0.4);
    poly(ctx, 4.8, 0.6, 6.2, 2.6, 5.1, 2.9, 4.1, 0.9);
    ctx.fillStyle = "#2a2430";
    circle(ctx, 3.3, -1.2, 0.3);
    circle(ctx, 4.5, -1.2, 0.3);
    circle(ctx, 3.8, 2, 0.28);
    circle(ctx, 3.8, 3, 0.28);
    round(ctx, 2.4, -2.7, 3, 0.6, 0.3);
    ctx.fillRect(2.9, -4.4, 2, 1.8);
    ctx.fillStyle = "#ff8a2a";
    poly(ctx, 3.8, -1, 5.5, -0.5, 3.8, -0.3);
    if (loose) return;
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const r = 1.8 + ((i * 37) % 60) / 10;
      circle(ctx, Math.cos(a) * r, -2.4 + Math.sin(a) * r * 0.85, i % 3 ? 0.42 : 0.65);
    }
  });
  // Thick glass: a window of light, and its echo low on the far side.
  ctx.lineCap = "round";
  ring(ctx, 0, -2, 7.7, 1.3, "rgba(255,255,255,0.9)", Math.PI * 1.08, Math.PI * 1.34);
  ring(ctx, 0, -2, 7.9, 0.6, "rgba(255,255,255,0.6)", Math.PI * 0.08, Math.PI * 0.26);
  cel(ctx, RR(-6.9, 4.9, 13.8, 1.4, 0.6), "#e8b53c", 0.5);
}

const LOBE = (b: number): readonly [number, number] => {
  const a = (b / 3) * TAU - Math.PI / 2;
  return [Math.cos(a) * 6.6, Math.sin(a) * 6.6];
};
const SPINNER_LOBES = [LOBE(0), LOBE(1), LOBE(2)] as const;
/** The moulding, `r` off its edge all round: three lobes and the webs between them. */
const spinnerShape = (r: number): Shape[] => [C(0, 0, 5.6 - r), ...SPINNER_LOBES.map(([x, y]) => C(x, y, 4.8 - r))];
const SPINNER_EDGE = spinnerShape(0);
const SPINNER_TOP = spinnerShape(0.9);
/** A ball race: steel shell, dark groove, the balls in it, the bore. */
function bearing(ctx: Ctx, x: number, y: number, r: number, bore: string) {
  ctx.fillStyle = "#eef2f7";
  circle(ctx, x, y, r);
  ctx.fillStyle = "#39414f";
  circle(ctx, x + r * 0.05, y + r * 0.05, r * 0.8);
  ctx.fillStyle = "#c4ceda";
  for (let i = 0; i < 6; i++)
    circle(ctx, x + Math.cos((i / 6) * TAU) * r * 0.62, y + Math.sin((i / 6) * TAU) * r * 0.62, r * 0.2);
  circle(ctx, x, y, r * 0.46);
  ctx.fillStyle = bore;
  circle(ctx, x, y, r * 0.28);
}
/** A three-lobed spinner, ball races in its lobes and a cap to hold it by; `angle` turns it, `blur` 0..1 smears it. */
export function paintSpinner(ctx: Ctx, angle = 0, blur = 0) {
  ctx.save();
  if (blur > 0.05) {
    // What the eye keeps of it: a disc of its colour, the races drawn out into a bright ring.
    ctx.fillStyle = `rgba(70,140,240,${0.42 * blur})`;
    circle(ctx, 0, 0, 11.2);
    ring(ctx, 0, 0, 6.6, 3.2, `rgba(214,226,240,${0.6 * blur})`);
    ring(ctx, 0, 0, 10.4, 0.7, `rgba(180,214,255,${0.7 * blur})`);
  }
  const seen = ctx.globalAlpha;
  ctx.globalAlpha = seen * (1 - blur * 0.7);
  ctx.rotate(angle);
  // The light stays at the upper left as it spins (cel turns its shade back to the screen).
  cel(ctx, SPINNER_EDGE, "#1f5cc4", 0.9);
  cel(ctx, SPINNER_TOP, "#4193ff", 1.5, () => {
    for (const [x, y] of SPINNER_LOBES) bearing(ctx, x, y, 2.75, "#2b323f");
  });
  ctx.globalAlpha = seen;
  ctx.rotate(-angle);
  // The cap is held still between two fingers.
  cel(ctx, C(0, 0, 3.3), "#e6ebf2", 1, () => {
    ctx.fillStyle = "#ffbe3b";
    circle(ctx, 0, 0, 2.3);
    ctx.fillStyle = "#ffdc85";
    oval(ctx, -0.5, -0.6, 1.3, 1);
  });
  ctx.lineCap = "round";
  ring(ctx, 0, 0, 2.8, 0.5, "#ffffff", Math.PI * 1.05, Math.PI * 1.5);
  if (blur > 0.05) {
    ring(ctx, 0, 0, 8.8, 0.8, `rgba(255,255,255,${0.75 * blur})`, angle, angle + 1.5);
    ring(ctx, 0, 0, 8.8, 0.8, `rgba(255,255,255,${0.55 * blur})`, angle + Math.PI, angle + Math.PI + 1.2);
  }
  ctx.restore();
}

const YOYO_BACK = [E(3.2, 0, 6.4, 9), E(4.6, 0, 5.6, 7.8)];
const YOYO_FRONT = [E(-0.4, 0, 6.8, 9), E(-1.6, 0, 6.6, 8.6)];
const YOYO_TILT = -0.22;

/** The yo-yo in three quarter view, its face still blank: two rounded halves on an axle, string wound between. */
export function paintYoyoBare(ctx: Ctx) {
  ctx.save();
  ctx.rotate(YOYO_TILT);
  cel(ctx, YOYO_BACK, "#d9367c", 1.6);
  ctx.fillStyle = "#5a1a3c";
  oval(ctx, 1.9, 0, 6.7, 8.5);
  ctx.fillStyle = "#f3e9d0";
  oval(ctx, 1.7, 0, 6.2, 6.8);
  cel(ctx, YOYO_FRONT, "#f04e8f", 1.5, () => {
    ctx.fillStyle = "#ff7db0";
    oval(ctx, -2, 0, 5.5, 7.3);
  });
  ctx.restore();
}
/** What is printed on its face and turns by `angle`; it smears into rings as `blur` nears 1. */
export function paintYoyoPrint(ctx: Ctx, angle: number, blur: number) {
  ctx.save();
  ctx.rotate(YOYO_TILT);
  ctx.translate(-2, 0);
  ctx.scale(0.76, 1);
  ring(ctx, 0, 0, 6.3, 0.8, "#fff1c9");
  if (blur < 0.98) {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(255,226,120,${1 - blur})`;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const r = i % 2 ? 2.7 : 5.5;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.lineCap = "round";
  if (blur > 0.02) {
    ring(ctx, 0, 0, 3.9, 2.4, `rgba(255,226,120,${0.75 * blur})`);
    ring(ctx, 0, 0, 5, 0.6, `rgba(255,255,255,${0.8 * blur})`, angle, angle + 1.7);
    ring(ctx, 0, 0, 3.4, 0.6, `rgba(255,255,255,${0.6 * blur})`, angle + 3, angle + 4.4);
  }
  ctx.fillStyle = "#2a9da6";
  circle(ctx, 0.2, 0.2, 2.4);
  ctx.fillStyle = "#4fd9dd";
  circle(ctx, -0.2, -0.3, 1.9);
  // The gloss does not turn with it.
  ring(ctx, 0.6, 0, 7.6, 1.1, "rgba(255,255,255,0.8)", Math.PI * 1.08, Math.PI * 1.36);
  ctx.restore();
}

/** The yo-yo at rest with its string and finger loop. */
export function paintYoyo(ctx: Ctx, angle = 0) {
  ctx.strokeStyle = "#e6d6ae";
  ctx.lineCap = "round";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0.2, -4);
  ctx.bezierCurveTo(0, -8, 8.6, -4.6, 7.6, -8.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(6.8, -9.9, 1.9, 1.4, 0.5, 0, TAU);
  ctx.stroke();
  ctx.save();
  ctx.translate(-1.6, 2.6);
  ctx.scale(0.95, 0.95);
  paintYoyoBare(ctx);
  paintYoyoPrint(ctx, angle + 0.2, 0);
  ctx.restore();
}

/** Corner to corner with the sail bellied by the wind; `from`, `to` and the control between. */
const sail = (ctx: Ctx, fill: string, ...p: number[]) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(p[0]!, p[1]!);
  ctx.quadraticCurveTo(p[2]!, p[3]!, p[4]!, p[5]!);
  ctx.closePath();
  ctx.fill();
};
/** A diamond kite with bows on its tail; `wave` moves the tail. */
export function paintKite(ctx: Ctx, wave = 0) {
  // The tail runs out in a slow S, a paper bow at each knot.
  const tailX = (i: number) => Math.sin(wave + i * 1.1) * (0.8 + i * 0.35) - i * 1.9;
  const tailY = (i: number) => 5 + i * 1.65;
  ctx.strokeStyle = "#8a6b4a";
  ctx.lineWidth = 0.55;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-0.6, 5);
  for (let i = 0.25; i <= 4; i += 0.25) ctx.lineTo(tailX(i), tailY(i));
  ctx.stroke();
  for (const [i, near, far] of [
    [1.3, "#ffb92e", "#d98f12"],
    [2.6, "#3cb2e6", "#2387b8"],
    [3.9, "#f2553f", "#bf3527"],
  ] as const) {
    ctx.save();
    ctx.translate(tailX(i), tailY(i));
    ctx.rotate(Math.cos(wave + i * 1.1) * 0.5 - 0.2);
    ctx.fillStyle = near;
    poly(ctx, 0, 0, -2.5, -1.5, -2.2, 1.3);
    ctx.fillStyle = far;
    poly(ctx, 0, 0, 2.5, -1.3, 2.2, 1.5);
    ctx.fillStyle = "#fff4dc";
    circle(ctx, 0, 0, 0.5);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(1, -3);
  ctx.rotate(0.18);
  // Four panels of paper on two bamboo spars, each bellied by the wind; the two on the right turn from the light.
  sail(ctx, "#ff6a50", 0, -9, -4.8, -6.2, -8.4, -2);
  sail(ctx, "#ffbf3b", 0, -9, 4.8, -6.2, 8.4, -2);
  sail(ctx, "#4cc3f2", -8.4, -2, -4.6, 3.2, 0, 8.8);
  sail(ctx, "#36a866", 8.4, -2, 4.6, 3.2, 0, 8.8);
  // The fold each spar puts in them.
  ctx.fillStyle = "rgba(44,30,82,0.17)";
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.quadraticCurveTo(2.2, -5, 2, -2);
  ctx.quadraticCurveTo(2.2, 3, 0, 8.8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-8.4, -2);
  ctx.quadraticCurveTo(0, 0.4, 8.4, -2);
  ctx.closePath();
  ctx.fill();
  // A white disc with a bird on it, half over each panel.
  ctx.fillStyle = "#fffaf0";
  circle(ctx, 0, -2, 2.9);
  ctx.strokeStyle = "#2b3a55";
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-2, -2.6);
  ctx.quadraticCurveTo(-0.8, -3.6, 0, -1.7);
  ctx.quadraticCurveTo(0.8, -3.6, 2, -2.6);
  ctx.stroke();
  // Hem, and the spar ends.
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-7.4, -2.1);
  ctx.quadraticCurveTo(-4.4, -5.7, -0.2, -8);
  ctx.stroke();
  line(ctx, 0.7, "#7a5634", 0, -9.5, 0, -8.4);
  line(ctx, 0.7, "#7a5634", 0, 8, 0, 9.2);
  line(ctx, 0.7, "#7a5634", -8.9, -2, -7.8, -2);
  line(ctx, 0.7, "#7a5634", 7.8, -2, 8.9, -2);
  ctx.restore();
}

/** The magic 8-ball: its 8 up, or (`answer`) turned over to the little window, the die floating up in blue ink. */
export function paintEightBall(ctx: Ctx, answer = false) {
  ctx.fillStyle = "rgba(30,20,52,0.2)";
  oval(ctx, 0.6, 9.8, 7.6, 1.8);
  cel(ctx, C(0, 0, 10), "#23262f", 2.4, () => {
    ctx.fillStyle = "#343947";
    circle(ctx, -1.6, -1.8, 7.8);
    if (answer) {
      ctx.fillStyle = "#0c0e14";
      circle(ctx, 0.4, 0.6, 6.3);
      ctx.fillStyle = "#1a2a86";
      circle(ctx, 0.4, 0.6, 5.5);
      ctx.fillStyle = "#2f49c4";
      oval(ctx, 0.2, 1.6, 4.8, 4);
      // One face of the twenty-sided die, pressed to the glass.
      ctx.fillStyle = "#8ea6ff";
      poly(ctx, 0.4, -3.6, 4.9, 3.5, -4.1, 3.5);
      ctx.fillStyle = "#5f7df2";
      poly(ctx, 0.4, -2.8, 4.2, 3.1, -3.4, 3.1);
      line(ctx, 0.65, "#ffffff", -0.4, 0, 1.2, 0);
      line(ctx, 0.65, "#ffffff", -1.1, 1.2, 1.9, 1.2);
      line(ctx, 0.65, "#ffffff", -1.7, 2.3, 2.5, 2.3);
      ctx.lineCap = "round";
      ring(ctx, 0.4, 0.6, 4.7, 0.8, "rgba(255,255,255,0.75)", Math.PI * 1.1, Math.PI * 1.4);
    } else {
      // The disc wraps round the ball a little, so it sits on it.
      ctx.fillStyle = "#c9c6bd";
      oval(ctx, 1.3, -0.2, 5, 5.1, -0.2);
      ctx.fillStyle = "#fbfaf4";
      oval(ctx, 1, -0.5, 4.8, 4.95, -0.2);
      ring(ctx, 1, -2.2, 1.4, 1.1, "#1a1b22");
      ring(ctx, 1, 1.2, 1.75, 1.15, "#1a1b22");
    }
  });
  // Polished resin: a window of light, a point beside it, the floor's glow low down.
  ctx.lineCap = "round";
  ring(ctx, 0, 0, 7.9, 1.6, "rgba(255,255,255,0.88)", Math.PI * 1.1, Math.PI * 1.32);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  circle(ctx, -1.2, -7.9, 0.7);
  ring(ctx, 0, 0, 8.6, 0.6, "rgba(150,170,220,0.6)", Math.PI * 0.12, Math.PI * 0.36);
}

/** An origami crane facing right; `flap` -1..1 moves the wings. */
export function paintCrane(ctx: Ctx, flap = 0) {
  const tip = -11 + (1 - flap) * 3;
  // One square of paper: every plane folds off its neighbour, lit faces toward the upper left.
  ctx.fillStyle = "#b8375a";
  poly(ctx, -1.4, 3.2, 5.6, tip + 1.4, 4.8, 3.6);
  ctx.fillStyle = "#cf4a6c";
  poly(ctx, 1.4, 3.4, 5.6, tip + 1.4, 4.8, 3.6);
  // The tail: a long spike, creased down its length.
  ctx.fillStyle = "#ffb0c0";
  poly(ctx, -11.8, -7.8, -2.6, 2.2, -4.4, 3.6);
  ctx.fillStyle = "#e5627f";
  poly(ctx, -11.8, -7.8, -4.4, 3.6, -3.6, 6.2);
  // The neck, the same, and the head folded down from its end.
  ctx.fillStyle = "#ff9db1";
  poly(ctx, 8.4, -9, 2.6, 2.4, 4.6, 4);
  ctx.fillStyle = "#d9506f";
  poly(ctx, 8.4, -9, 4.6, 4, 3.4, 6.2);
  ctx.fillStyle = "#ffdbe3";
  poly(ctx, 8.4, -9, 12.2, -5.2, 8.1, -6.6);
  ctx.fillStyle = "#e5627f";
  poly(ctx, 12.2, -5.2, 8.1, -6.6, 7.9, -5.4);
  // The body, a kite folded along the keel.
  ctx.fillStyle = "#f27c97";
  poly(ctx, -4.8, 3, 0.2, 3, 0.2, 10);
  ctx.fillStyle = "#c13e60";
  poly(ctx, 0.2, 3, 5, 3, 0.2, 10);
  // The near wing: two planes either side of its middle crease, printed with gold.
  ctx.fillStyle = "#ffc9d5";
  ctx.beginPath();
  ctx.moveTo(-4.8, 3.2);
  ctx.quadraticCurveTo(-5.2, tip * 0.5, -3, tip);
  ctx.lineTo(0, 4.6);
  ctx.fill();
  ctx.fillStyle = "#ff9db1";
  ctx.beginPath();
  ctx.moveTo(-3, tip);
  ctx.quadraticCurveTo(1.6, tip * 0.36, 5, 3.2);
  ctx.lineTo(0, 4.6);
  ctx.fill();
  line(ctx, 0.3, "rgba(150,40,74,0.45)", -4.8, 3.2, 0, 4.6, 5, 3.2);
  ctx.fillStyle = "#f6c453";
  for (let i = 0; i < 3; i++) {
    const k = 0.24 + i * 0.22;
    circle(ctx, -3.3 + k * 1.1 - i * 0.12, 3 + (tip - 3) * k, 0.55 - i * 0.08);
    circle(ctx, 1.4 - k * 3.4, 3.4 + (tip - 3) * k * 0.92, 0.5 - i * 0.08);
  }
}

/** The wand alone: its handle ends at (0, 8), the ring is centred on (0, -6). */
export function paintWand(ctx: Ctx) {
  line(ctx, 1.4, "#e59a1d", 0, 7, 0, -2.6);
  cel(ctx, RR(-1.1, 2, 2.2, 6.4, 1), "#ffbf3d", 0.8);
  for (let i = 0; i < 3; i++) line(ctx, 0.4, "#c57f12", -0.7, 3.6 + i * 1.3, 0.7, 3.6 + i * 1.3);
  // The film across the ring, two colours of it.
  ctx.fillStyle = "rgba(170,225,255,0.45)";
  circle(ctx, 0, -6, 3.2);
  ctx.lineCap = "round";
  ring(ctx, 0, -6, 2, 0.8, "rgba(255,190,235,0.7)", Math.PI * 0.95, Math.PI * 1.6);
  ring(ctx, 0, -6, 3.4, 1.6, "#e59a1d");
  ring(ctx, -0.12, -6.15, 3.4, 1.05, "#ffc94f");
  ring(ctx, 0, -6, 3.5, 0.5, "rgba(255,255,255,0.85)", Math.PI * 1.1, Math.PI * 1.5);
}

/** The bottle alone, open, standing on (0, 5.5). */
export function paintBubbleBottle(ctx: Ctx) {
  ctx.save();
  ctx.translate(4.8, -5.5);
  bubbleBottle(ctx, true);
  ctx.restore();
}

/** A bubble bottle and wand with a bubble or two. */
export function paintBubbleWand(ctx: Ctx) {
  ctx.save();
  ctx.translate(2.6, 3.4);
  ctx.rotate(0.5);
  paintWand(ctx);
  ctx.restore();
  bubbleBottle(ctx, false);
  paintBubble(ctx, 0.6, -8.4, 2.5);
  paintBubble(ctx, 9.4, -9.4, 2);
  paintBubble(ctx, -4.4, -10, 1.2);
}

/** Clear plastic, the soap a third down, a label round it, and a ridged cap unless it is `open`. */
function bubbleBottle(ctx: Ctx, open: boolean) {
  cel(ctx, [RR(-9.2, 1, 8.8, 10.2, 2.2), P(-7, -0.6, -2.6, -0.6, -1.2, 2.4, -8.4, 2.4)], "#a9ecee", 1.5, () => {
    ctx.fillStyle = "#38c3cc";
    ctx.fillRect(-9.2, 2.2, 8.8, 9);
    ctx.fillStyle = "#7fe3e6";
    oval(ctx, -4.8, 2.2, 4.4, 0.7);
    ctx.fillStyle = "#fff8ea";
    ctx.fillRect(-9.2, 4.4, 8.8, 4.2);
    ctx.fillStyle = "#f04e8f";
    circle(ctx, -5.6, 6.6, 1.3);
    ctx.fillStyle = "#3a8aec";
    circle(ctx, -3.5, 5.8, 0.8);
    ctx.fillStyle = "#ffb92e";
    circle(ctx, -3.6, 7.6, 0.6);
  });
  line(ctx, 0.8, "rgba(255,255,255,0.85)", -8.1, 2.4, -8.1, 9.2);
  if (open) {
    ctx.fillStyle = "#2a9da6";
    oval(ctx, -4.8, -0.7, 2.3, 0.8);
    return;
  }
  cel(ctx, RR(-7.6, -3, 5.6, 3, 0.9), "#f04e8f", 0.8, () => {
    for (let i = 0; i < 4; i++) line(ctx, 0.35, "#b92f66", -6.5 + i * 1.15, -2.3, -6.5 + i * 1.15, -0.6);
  });
}

/** One soap bubble at (x, y): a pale film, a hard deeper crescent away from the light, one flat window. */
export function paintBubble(ctx: Ctx, x: number, y: number, r: number, alpha = 1) {
  ctx.fillStyle = `rgba(185,232,255,${0.35 * alpha})`;
  circle(ctx, x, y, r);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = `rgba(80,150,225,${0.55 * alpha})`;
  ctx.beginPath();
  ctx.rect(x - r * 2, y - r * 2, r * 4, r * 4);
  ctx.moveTo(x - r * 0.2 + r, y - r * 0.22);
  ctx.arc(x - r * 0.2, y - r * 0.22, r, 0, TAU);
  ctx.fill("evenodd");
  ctx.restore();
  ring(ctx, x, y, r * 0.66, r * 0.16, `rgba(255,255,255,${0.9 * alpha})`, Math.PI * 1.1, Math.PI * 1.42);
}

/** One motor: pod, hub, and a two-blade rotor in its blur. */
function rotor(ctx: Ctx, x: number, y: number, turn: number, k: number) {
  cel(ctx, RR(x - 1.1 * k, y - 0.4, 2.2 * k, 3, 0.8), "#e8ecf2", 0.6);
  ctx.fillStyle = "rgba(150,208,242,0.32)";
  oval(ctx, x, y - 0.3, 4.4 * k, 1.6 * k);
  ctx.strokeStyle = "rgba(215,238,252,0.55)";
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.ellipse(x, y - 0.3, 4.4 * k, 1.6 * k, 0, 0, TAU);
  ctx.stroke();
  const c = Math.cos(turn) * 4 * k;
  const s = Math.sin(turn) * 1.4 * k;
  line(ctx, 1.1 * k, "#2b303b", x - c, y - 0.3 - s, x + c, y - 0.3 + s);
  line(ctx, 0.4 * k, "#ff7a4d", x - c, y - 0.3 - s, x - c * 0.8, y - 0.3 - s * 0.8);
  line(ctx, 0.4 * k, "#ff7a4d", x + c, y - 0.3 + s, x + c * 0.8, y - 0.3 + s * 0.8);
  ctx.fillStyle = "#c3ccd8";
  oval(ctx, x, y - 0.6, 0.9 * k, 0.6 * k);
}
/** A little quadcopter; `spin` turns the rotors, `blink` lights the lamps. */
export function paintDrone(ctx: Ctx, spin = 0, blink = true) {
  // The far pair of arms, smaller; then the skids; the near pair goes over the body's shoulders.
  line(ctx, 1.9, "#7d8798", -7.6, -3.4, 0, 0, 7.6, -3.4);
  rotor(ctx, -7.6, -5, spin - 7.6, 0.86);
  rotor(ctx, 7.6, -5, -spin + 7.6, 0.86);
  line(ctx, 0.8, "#4d5566", -2.6, 4, -4.2, 8, -6.4, 8, -2.4, 8);
  line(ctx, 0.8, "#4d5566", 2.6, 4, 4.2, 8, 6.4, 8, 2.4, 8);
  line(ctx, 2.2, "#aab4c3", -6.6, 3.6, 0, 1, 6.6, 3.6);
  // The camera hangs under the nose in its cradle.
  cel(ctx, RR(-2.6, 2.6, 5.2, 4.2, 1.6), "#333946", 0.8, () => {
    ctx.fillStyle = "#11141b";
    circle(ctx, 0, 4.7, 1.7);
    ctx.fillStyle = "#4fb9ff";
    circle(ctx, 0, 4.7, 1.05);
    ctx.fillStyle = "#e6f7ff";
    circle(ctx, -0.4, 4.3, 0.4);
  });
  // The shell: a smooth canopy, a dark visor line, the company's mark.
  cel(ctx, RR(-5.2, -3.6, 10.4, 7, 3.4), "#f3f6fa", 1.5, () => {
    ctx.fillStyle = "#cfd7e2";
    ctx.beginPath();
    ctx.moveTo(-5.2, 0.8);
    ctx.quadraticCurveTo(0, 2.8, 5.2, 0.8);
    ctx.lineTo(5.2, 3.6);
    ctx.lineTo(-5.2, 3.6);
    ctx.fill();
    drawParadiseMark(ctx, 0, -1.2, 2.9, MARK_RED);
    ctx.fillStyle = blink ? "#56e38a" : "#2a6b45";
    oval(ctx, -3.6, 1.8, 0.9, 0.55);
    ctx.fillStyle = blink ? "#ff4b4b" : "#7a2a2a";
    oval(ctx, 3.6, 1.8, 0.9, 0.55);
  });
  line(ctx, 0.7, "#ffffff", -3.2, -2.9, -0.6, -3.1);
  rotor(ctx, -6.6, 3, -spin - 6.6, 1);
  rotor(ctx, 6.6, 3, spin + 6.6, 1);
}

const petShell =
  (g: number): Shape =>
  (c) => {
    c.moveTo(0, -9.2 - g);
    c.bezierCurveTo(6.4 + g, -9.2 - g, 9 + g, -2, 9 + g, 2);
    c.bezierCurveTo(9 + g, 8 + g, 4.6, 10.6 + g, 0, 10.6 + g);
    c.bezierCurveTo(-4.6, 10.6 + g, -9 - g, 8 + g, -9 - g, 2);
    c.bezierCurveTo(-9 - g, -2, -6.4 - g, -9.2 - g, 0, -9.2 - g);
    c.closePath();
  };
const PET_BACK = petShell(0.4);
const PET_FRONT = petShell(-0.7);
/** An egg-shaped pocket pet: its screen creature bobs, and grins when `happy`. */
export function paintPocketPet(ctx: Ctx, bob = 0, happy = false) {
  // Two links of its chain, then the shell: a darker back half, the seam, the glossy front.
  ring(ctx, 0.2, -11, 1.1, 0.7, "#8f9aa8");
  ring(ctx, 0, -9.8, 1.5, 0.9, "#c7d0db");
  cel(ctx, PET_BACK, "#6a3fc4", 1);
  cel(ctx, PET_FRONT, "#9a6bf0", 1.7, () => {
    ctx.fillStyle = "#b48dfb";
    oval(ctx, -2.8, -4.6, 5, 4, -0.5);
    // The printed frame round the glass, with its little hearts and stars.
    ctx.fillStyle = "#ffe08a";
    round(ctx, -7, -6, 14, 11.8, 3.4);
    ctx.fillStyle = "#3a2a66";
    round(ctx, -5.8, -5, 11.6, 9.8, 2.2);
    ctx.fillStyle = "#bfe8a2";
    round(ctx, -4.9, -4.2, 9.8, 8.2, 1.3);
    ctx.fillStyle = "#a5d488";
    ctx.fillRect(-4.9, 2.6, 9.8, 0.35);
    // The creature, in fat pixels.
    ctx.save();
    ctx.translate(0, bob);
    ctx.fillStyle = "#24412b";
    round(ctx, -3, -1.6, 6, 4.4, 1.6);
    ctx.fillRect(-2.9, -3, 1.4, 2);
    ctx.fillRect(1.5, -3, 1.4, 2);
    ctx.fillRect(2.8, 0.6, 1.2, 0.8);
    ctx.fillRect(3.4, -0.4, 0.8, 1.2);
    ctx.fillStyle = "#bfe8a2";
    if (happy) {
      line(ctx, 0.6, "#bfe8a2", -2, 0.3, -1.3, -0.4, -0.6, 0.3);
      line(ctx, 0.6, "#bfe8a2", 0.6, 0.3, 1.3, -0.4, 2, 0.3);
      ctx.fillRect(-0.9, 1.1, 1.8, 0.9);
    } else {
      ctx.fillRect(-1.9, -0.5, 0.9, 1.2);
      ctx.fillRect(1, -0.5, 0.9, 1.2);
      ctx.fillRect(-0.6, 1.3, 1.2, 0.5);
    }
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    poly(ctx, -4.4, -3.8, -1.6, -3.8, -4.4, -0.6);
    for (const [x, y, color] of [
      [-3.6, 7.4, "#ffd23f"],
      [0, 8.4, "#3cc9cf"],
      [3.6, 7.4, "#ff74ab"],
    ] as const) {
      ctx.fillStyle = "#5a33ab";
      circle(ctx, x + 0.15, y + 0.3, 1.45);
      cel(ctx, C(x, y, 1.25), color, 0.45);
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      circle(ctx, x - 0.4, y - 0.4, 0.3);
    }
  });
  line(ctx, 0.95, "rgba(255,255,255,0.85)", -5.6, -5.2, -3.4, -7.4);
}

/** A basketball. */
export function paintBall(ctx: Ctx, x: number, y: number, r: number, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  cel(ctx, C(0, 0, r), "#ee7624", r * 0.26, () => {
    ctx.fillStyle = "#ff9a45";
    circle(ctx, -r * 0.16, -r * 0.2, r * 0.74);
    const seam = "#6d2e0d";
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    // Seams as they wrap a ball turned a little: none of them quite straight.
    ctx.strokeStyle = seam;
    ctx.lineWidth = r * 0.12;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.12);
    ctx.quadraticCurveTo(0, -r * 0.3, r, r * 0.12);
    ctx.moveTo(-r * 0.12, -r);
    ctx.quadraticCurveTo(r * 0.3, 0, -r * 0.12, r);
    ctx.stroke();
    ring(ctx, -r * 1.2, 0, r * 0.98, r * 0.12, seam, -0.75, 0.75);
    ring(ctx, r * 1.3, 0, r * 0.98, r * 0.12, seam, Math.PI - 0.7, Math.PI + 0.7);
    ctx.restore();
  });
  ctx.restore();
  ctx.lineCap = "round";
  ring(ctx, x, y, r * 0.72, r * 0.14, "rgba(255,240,220,0.75)", Math.PI * 1.12, Math.PI * 1.36);
}

/** The desk hoop: weighted foot, bent pole, glass board, sprung rim and net. `ball` is where the ball is (null: none). */
export function paintHoop(ctx: Ctx, ball: { x: number; y: number; angle: number } | null = { x: -6, y: 7, angle: 0 }) {
  cel(ctx, [E(5, 10.4, 6, 1.5), RR(-1, 8.8, 12, 1.6, 0.7)], "#4f5869", 0.7, () => {
    ctx.fillStyle = "#6e788b";
    oval(ctx, 5, 8.9, 5.8, 1.2);
  });
  // The pole, lit down one side, with its padding.
  line(ctx, 2, "#7f8a9b", 6, 8.8, 8.8, 0.4, 7, -4.4);
  line(ctx, 0.6, "#c9d2de", 5.6, 8.4, 8.3, 0.4, 6.8, -3.6);
  line(ctx, 2.7, "#e8513e", 6.3, 7.6, 7.4, 4.4);
  // The board: a red frame round glass, a slab with an edge to it.
  cel(ctx, RR(-1.4, -11.6, 12, 9.8, 1.2), "#b93427", 0.7);
  cel(ctx, RR(-2.4, -11.8, 12, 9.6, 1.2), "#f0604b", 0.7);
  ctx.fillStyle = "#e4f3fb";
  round(ctx, -1.5, -10.9, 10.2, 7.8, 0.6);
  ctx.fillStyle = "#ffffff";
  poly(ctx, -1.2, -7.4, -1.2, -10.6, 2.6, -10.6);
  poly(ctx, 4.2, -10.6, 5.4, -10.6, -0.2, -5, -1.2, -5.2);
  drawParadiseMark(ctx, 7, -9.3, 1.9, MARK_RED);
  ctx.strokeStyle = "#e8513e";
  ctx.lineWidth = 0.75;
  ctx.strokeRect(0.6, -8.2, 5, 4);
  // The bracket and its two springs.
  ctx.fillStyle = "#c9421d";
  ctx.fillRect(1.6, -4.2, 3, 1.6);
  // Back of the rim, the net in diamonds, then the front of the rim over it.
  ctx.strokeStyle = "#c4481a";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(2.4, -3.4, 5.2, 1.5, 0, Math.PI, TAU);
  ctx.stroke();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 0.95;
  netPath(ctx);
  ctx.strokeStyle = "#9aa6b6";
  ctx.lineWidth = 0.45;
  netPath(ctx);
  ctx.strokeStyle = "#ff6a1f";
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(2.4, -3.4, 5.2, 1.5, 0, 0, Math.PI);
  ctx.stroke();
  line(ctx, 0.4, "#ffc39c", -1.6, -2.5, 1.2, -2.1);
  if (ball) paintBall(ctx, ball.x, ball.y, 3.8, ball.angle);
}
/** Cords crossing as they run down to a narrower hem. */
function netPath(ctx: Ctx) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const top = -2.5 + i * 1.96;
    for (const way of [-1, 1] as const) {
      ctx.moveTo(top, -2.4);
      const mid = Math.max(-1.7, Math.min(6.5, 2.4 + (top - 2.4) * 0.8 + way * 0.9));
      ctx.lineTo(mid, -0.2);
      ctx.lineTo(Math.max(-0.7, Math.min(5.5, 2.4 + (top - 2.4) * 0.62)), 2.2);
    }
  }
  ctx.moveTo(-0.7, 2.6);
  ctx.quadraticCurveTo(2.4, 3.6, 5.5, 2.6);
  ctx.stroke();
}
