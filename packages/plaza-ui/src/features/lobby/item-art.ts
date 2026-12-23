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

/** Where the rear wheels sit, for the marks they leave. */
export const CAR_REAR = { x: -6.2, y: 5.6 };

function wheel(ctx: Ctx, x: number, y: number, turn: number, roll: number, speed: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  cel(ctx, RR(-3.2, -1.9, 6.4, 3.8, 1.5), "#33343e", 0.9, () => {
    // Tread blocks crawl with the distance rolled, and blur into the tyre at speed.
    ctx.fillStyle = `rgba(120,124,138,${0.9 - speed * 0.5})`;
    const offset = (((roll % 1.6) + 1.6) % 1.6) - 0.2;
    for (let tx = -2.8 + offset; tx < 2.6; tx += 1.6) ctx.fillRect(tx, -1.9, 0.6, 3.8);
    ctx.fillStyle = "#dfe3ea";
    round(ctx, -1.2, -0.55, 2.4, 1.1, 0.55);
  });
  ctx.restore();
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
  ctx.fillRect(-7, -5.6, 1.6, 11.2);
  ctx.fillRect(5.4, -5.6, 1.6, 11.2);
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
    ctx.fillStyle = "#ff5a43";
    round(ctx, -2.2, -2.6, 3.6, 5.2, 1.4);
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

const DUCK = [P(-10.8, -2.8, -4.8, 0.2, -7.6, 4.8), E(-0.8, 3.6, 9.6, 6.4), C(3, -3.8, 5.8)];

export function paintDuck(ctx: Ctx, gold = false, squash = 0, glint = 0.85) {
  const c = gold ? { base: "#f2b52a", wing: "#dc9a16" } : { base: "#ffd53a", wing: "#f6b91e" };
  ctx.save();
  ctx.scale(1 + squash * 0.15, 1 - squash * 0.2);
  // Tail, body and head as one chunky toy, with its wing, beak and face on it.
  cel(ctx, DUCK, c.base, 2.3, () => {
    ctx.fillStyle = c.wing;
    ctx.beginPath();
    ctx.moveTo(-6.4, 2.6);
    ctx.quadraticCurveTo(-1, 0.2, 3.4, 3.2);
    ctx.quadraticCurveTo(0, 8.4, -6.4, 2.6);
    ctx.fill();
    // Beak: two lips, the lower one deeper.
    ctx.fillStyle = "#f26a1f";
    oval(ctx, 8.6, -1.9, 2.7, 1.25, 0.12);
    ctx.fillStyle = "#ff9a2e";
    oval(ctx, 8.8, -3.1, 3.4, 1.5, -0.05);
    // A plain dark oval eye and a flat rosy cheek.
    ctx.fillStyle = "#2a2430";
    oval(ctx, 4.9, -5.2, 1.15, 1.5);
    ctx.fillStyle = gold ? "#f59a4a" : "#ffa36e";
    oval(ctx, 3.8, -2.4, 1.5, 0.95);
  });
  if (gold) {
    ctx.fillStyle = `rgba(255,255,255,${glint})`;
    for (const [x, y, r] of [
      [-7.5, -5, 2.4],
      [8.5, 6.5, 1.8],
      [-2, 6, 1.2],
    ] as const)
      poly(
        ctx,
        x,
        y - r,
        x + r * 0.25,
        y - r * 0.25,
        x + r,
        y,
        x + r * 0.25,
        y + r * 0.25,
        x,
        y + r,
        x - r * 0.25,
        y + r * 0.25,
        x - r,
        y,
        x - r * 0.25,
        y - r * 0.25,
      );
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// The shelf items
// ---------------------------------------------------------------------------------------------

/** A clip-on desk fan: heavy base, neck, caged head; `spin` turns the blades. */
export function paintFan(ctx: Ctx, spin = 0, running = false) {
  cel(ctx, E(0, 9.6, 7, 2.4), "#8b95a5", 1, () => {
    ctx.fillStyle = running ? "#5ee08a" : "#f0553e";
    circle(ctx, 3.6, 9.2, 0.8);
  });
  cel(ctx, RR(-1.3, 4.5, 2.6, 5, 1.2), "#6c7687", 0.8);
  cel(ctx, C(0, -2, 9), "#dce2ea", 1.8, () => {
    ctx.fillStyle = "#3d4859";
    circle(ctx, 0, -2, 7.9);
    ctx.save();
    ctx.translate(0, -2);
    ctx.rotate(spin);
    ctx.fillStyle = running ? "rgba(122,205,240,0.75)" : "#74caf0";
    for (let b = 0; b < 3; b++) {
      ctx.rotate(TAU / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-4.6, -3.4, -2, -7);
      ctx.quadraticCurveTo(2.8, -7.4, 0, 0);
      ctx.fill();
    }
    ctx.restore();
    // The cage: an inner ring and spokes, in the rim's own pale grey.
    ring(ctx, 0, -2, 5, 0.5, "rgba(220,226,234,0.45)");
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      line(ctx, 0.45, "rgba(220,226,234,0.45)", 0, -2, Math.cos(a) * 7.9, -2 + Math.sin(a) * 7.9);
    }
  });
  cel(ctx, C(0, -2, 2.1), "#f0553e", 0.7);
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
  // The cover's rim shows lit at the top and left, in shade at the right and bottom.
  cel(ctx, RR(-8.6, -10, 16.4, 20.4, 2.2), "#e8513e", 1.3);
  ctx.fillStyle = "#fffaf0";
  round(ctx, -8, -8.6, 15.2, 18.2, 1.2);
  for (let i = 0; i < 5; i++) line(ctx, 0.45, "rgba(70,120,190,0.28)", -6.6, -4.6 + i * 3.1, 5.8, -4.6 + i * 3.1);
  // A sun and a hill, then the line being drawn.
  ring(ctx, -3.4, -4.4, 1.9, 0.9, "#f6ad1d");
  line(ctx, 1, "#3fae62", -6, 6.4, -2.6, 1.6, 0, 4.4, 2.6, 0.4, 5.6, 6.4);
  ctx.strokeStyle = "#3a6fe0";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let i = 0; i <= 24 * ink; i++) {
    const [x, y] = doodleAt(i / 24);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Spiral binding.
  for (let i = 0; i < 6; i++) ring(ctx, -5.6 + i * 2.3, -8.8, 1.1, 0.8, "#9aa2ae", Math.PI * 0.6, Math.PI * 2.4);
}

/** The doodle's line, 0..1 along it: loops across the foot of the sheet (the pencil's tip follows it). */
export const doodleAt = (k: number): [number, number] => [
  -5.4 + k * 10.6 + Math.sin(k * TAU * 3) * 1.1,
  7.2 - Math.cos(k * TAU * 3) * 1.3,
];

/** A pencil, tip down at (0, 6.6). */
export function paintPencil(ctx: Ctx) {
  ctx.fillStyle = "#f3cf9e";
  poly(ctx, -1.4, 3.5, 1.4, 3.5, 0, 6.4);
  ctx.fillStyle = "#2f2f36";
  poly(ctx, -0.5, 5.4, 0.5, 5.4, 0, 6.6);
  cel(ctx, RR(-1.4, -8, 2.8, 11.5, 0.7), "#ffc72c", 1);
  cel(ctx, RR(-1.4, -9.6, 2.8, 2.4, 1.1), "#f58c98", 0.8);
}

export function paintPaperPlane(ctx: Ctx) {
  ctx.save();
  ctx.scale(0.92, 0.92);
  ctx.rotate(-0.32);
  // Folded paper is already flat facets: a lit upper wing, the rest a step or two down.
  ctx.fillStyle = "#c3cde0";
  poly(ctx, 11, 0, -10, 8, -5.5, 1.2);
  ctx.fillStyle = "#ffffff";
  poly(ctx, 11, 0, -10, -8, -5.5, -0.6);
  ctx.fillStyle = "#e6ecf5";
  poly(ctx, 11, 0, -5.5, -0.6, -5.5, 1.2);
  ctx.fillStyle = "#9aa9c3";
  poly(ctx, 11, 0, -5.5, 1.2, -7.4, 4.4);
  line(ctx, 0.7, "#f0553e", -6.4, -4.6, -1.4, -2.8);
  ctx.restore();
}

/** A snow globe on a wooden plinth. `loose` leaves the flakes out: item-moves.ts drops its own. */
export function paintSnowGlobe(ctx: Ctx, loose = false) {
  cel(ctx, P(-7.6, 5, 7.6, 5, 9, 11, -9, 11), "#9a5f36", 1.4, () => {
    ctx.fillStyle = "#f2c75a";
    ctx.fillRect(-4, 7.6, 8, 1.6);
  });
  cel(ctx, C(0, -2, 9.2), "#d3effb", 2.2, () => {
    ctx.fillStyle = "#a3d9f2";
    oval(ctx, 0, -1, 8.2, 7.2);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, -2, 8.8, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.quadraticCurveTo(0, 1.6, 7.7, 2.3);
    ctx.fill();
    // A little pine with a star, and a snowman.
    ctx.fillStyle = "#7a4a2a";
    ctx.fillRect(-3.4, 2, 1.4, 2.4);
    ctx.fillStyle = "#2f9e5f";
    poly(ctx, -2.7, -7, 0.6, -2.4, -6, -2.4);
    poly(ctx, -2.7, -4.6, 1.4, 2.4, -6.8, 2.4);
    ctx.fillStyle = "#ffd23f";
    circle(ctx, -2.7, -7.2, 0.9);
    ctx.fillStyle = "#fff";
    circle(ctx, 3.6, 2, 2.4);
    circle(ctx, 3.6, -1.3, 1.6);
    ctx.fillStyle = "#f0553e";
    ctx.fillRect(2.2, 0, 2.8, 0.8);
    ctx.fillStyle = "#2a2430";
    circle(ctx, 3.1, -1.6, 0.32);
    circle(ctx, 4.2, -1.6, 0.32);
    if (loose) return;
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const r = 1.6 + ((i * 37) % 62) / 10;
      circle(ctx, Math.cos(a) * r, -2 + Math.sin(a) * r * 0.85, i % 3 ? 0.55 : 0.8);
    }
  });
}

/** A three-lobed spinner with steel bearings; `angle` turns it, `blur` 0..1 smears it. */
export function paintSpinner(ctx: Ctx, angle = 0, blur = 0) {
  ctx.save();
  if (blur > 0.05) {
    ctx.fillStyle = `rgba(80,160,240,${0.3 * blur})`;
    circle(ctx, 0, 0, 10.6);
  }
  ctx.rotate(angle);
  const lobe = (b: number) => {
    const a = (b / 3) * TAU - Math.PI / 2;
    return [Math.cos(a) * 6.4, Math.sin(a) * 6.4] as const;
  };
  const parts = [C(0, 0, 5.4), ...[0, 1, 2].map((b) => C(...lobe(b), 4.6))];
  // The light stays at the upper left as it spins (cel turns its shade back to the screen).
  cel(ctx, parts, "#3a8aec", 2, () => {
    for (let b = 0; b < 3; b++) {
      const [x, y] = lobe(b);
      ctx.fillStyle = "#d9e0e8";
      circle(ctx, x, y, 2.4);
      ctx.fillStyle = "#4f5666";
      circle(ctx, x, y, 1);
    }
    ctx.fillStyle = "#eef1f5";
    circle(ctx, 0, 0, 2.8);
    ctx.fillStyle = "#f8b738";
    circle(ctx, 0, 0, 1.6);
  });
  ctx.restore();
}

/** A yo-yo, seen face on; `angle` spins it. The string is the caller's. */
export function paintYoyo(ctx: Ctx, angle = 0) {
  cel(ctx, C(0, 0.3, 9.2), "#f04e8f", 2.2, () => {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = "#ffe08a";
    for (let i = 0; i < 3; i++) {
      ctx.rotate(TAU / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(6, -1, 4.6, -5);
      ctx.quadraticCurveTo(2, -2.4, 0, 0);
      ctx.fill();
    }
    ctx.restore();
    cel(ctx, C(0, 0, 2.6), "#3cc9cf", 0.8);
  });
}

/** A diamond kite with bows on its tail; `wave` moves the tail. */
export function paintKite(ctx: Ctx, wave = 0) {
  const tail = (i: number) => [Math.sin(wave + i * 1.3) * 2.2 - i * 1.7, 5 + i * 1.7] as const;
  ctx.strokeStyle = "#6b5442";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(0, 5);
  for (let i = 1; i <= 4; i++) ctx.lineTo(...tail(i));
  ctx.stroke();
  for (const [i, color] of [
    [1.6, "#ffb92e"],
    [3.4, "#3cb2e6"],
  ] as const) {
    const [x, y] = tail(i);
    ctx.fillStyle = color;
    poly(ctx, x, y, x - 2.6, y - 1.6, x - 2.6, y + 1.6);
    poly(ctx, x, y, x + 2.6, y - 1.6, x + 2.6, y + 1.6);
  }
  ctx.save();
  ctx.translate(1, -3);
  ctx.rotate(0.18);
  // Four flat sails; the two on the right, away from the light, a step deeper.
  ctx.fillStyle = "#f2553f";
  poly(ctx, 0, -9, -8, -2, 0, -2);
  ctx.fillStyle = "#f0a823";
  poly(ctx, 0, -9, 8, -2, 0, -2);
  ctx.fillStyle = "#3cb2e6";
  poly(ctx, -8, -2, 0, 8.6, 0, -2);
  ctx.fillStyle = "#2f9a58";
  poly(ctx, 8, -2, 0, 8.6, 0, -2);
  line(ctx, 0.6, "#7a5634", 0, -9, 0, 8.6);
  line(ctx, 0.6, "#7a5634", -8, -2, 8, -2);
  ctx.restore();
}

/** The magic 8-ball: its 8 up, or (`answer`) turned over to the little blue window. */
export function paintEightBall(ctx: Ctx, answer = false) {
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  oval(ctx, 0.6, 9.6, 7.6, 1.8);
  cel(ctx, C(0, 0, 10), "#2c303c", 2.4, () => {
    if (answer) {
      ctx.fillStyle = "#121a3c";
      circle(ctx, 0.4, 0.6, 5.4);
      ctx.fillStyle = "#4a70f2";
      poly(ctx, 0.4, -3.4, 4.6, 3, -3.8, 3);
      ctx.fillStyle = "#e2eaff";
      ctx.fillRect(-1.2, 0, 3.2, 0.7);
      ctx.fillRect(-1.8, 1.5, 4.4, 0.7);
    } else {
      ctx.fillStyle = "#f8f7f0";
      circle(ctx, 1, -0.6, 4.8);
      ring(ctx, 1, -2.2, 1.45, 1.05, "#1c1d24");
      ring(ctx, 1, 1.2, 1.8, 1.05, "#1c1d24");
    }
  });
}

/** An origami crane facing right; `flap` -1..1 moves the wings. */
export function paintCrane(ctx: Ctx, flap = 0) {
  const tip = -10.5 + (1 - flap) * 3;
  // Folded facets, no edge lines: lit faces toward the upper left, the far wing deepest.
  ctx.fillStyle = "#c2405f";
  poly(ctx, -1, 3, 5.5, tip + 1, 4.5, 3.5);
  ctx.fillStyle = "#ff93a8";
  poly(ctx, -11.6, -7.5, -3, 2, -4.6, 5.4);
  ctx.fillStyle = "#f06684";
  poly(ctx, 3, 2, 8.6, -8, 6.6, 4.6);
  ctx.fillStyle = "#ffd6df";
  poly(ctx, 8.6, -8, 12, -4.6, 7.9, -5.6);
  ctx.fillStyle = "#d24a6a";
  poly(ctx, -5, 3.5, 7, 3.5, 1, 9.5);
  ctx.fillStyle = "#f06684";
  poly(ctx, -5, 3.5, 1, 3.5, 1, 9.5);
  ctx.fillStyle = "#ffc6d2";
  poly(ctx, -4, 3.5, -3.4, tip, 3.8, 3.5);
  ctx.fillStyle = "#ff93a8";
  poly(ctx, -3.4, tip, 3.8, 3.5, 0, 3.5);
}

/** The wand alone: its handle ends at (0, 8), the ring is centred on (0, -6). */
export function paintWand(ctx: Ctx) {
  line(ctx, 1.7, "#f8b738", 0, 8, 0, -2.6);
  ring(ctx, 0, -6, 3.4, 1.6, "#f8b738");
}

/** The bottle alone, standing on (0, 5.5). */
export function paintBubbleBottle(ctx: Ctx) {
  ctx.save();
  ctx.translate(4.8, -5.5);
  bubbleBottle(ctx);
  ctx.restore();
}

/** A bubble bottle and wand with a bubble or two. */
export function paintBubbleWand(ctx: Ctx) {
  bubbleBottle(ctx);
  line(ctx, 1.5, "#f8b738", -1, 9, 4, -1);
  ring(ctx, 5.4, -4, 3.4, 1.5, "#f8b738");
  paintBubble(ctx, 4.6, -10, 2);
  paintBubble(ctx, 9.6, -7.4, 2.4);
  paintBubble(ctx, -1.4, -8.6, 1.3);
}

function bubbleBottle(ctx: Ctx) {
  cel(ctx, RR(-9, 0, 8.4, 11, 2.2), "#3cc9cf", 1.6, () => {
    ctx.fillStyle = "#fff6e6";
    ctx.fillRect(-9, 3.6, 8.4, 3.8);
    ctx.fillStyle = "#f04e8f";
    circle(ctx, -4.8, 5.5, 1.3);
  });
  cel(ctx, RR(-7.4, -2.6, 5.2, 3.2, 1), "#f04e8f", 0.8);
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

/** A little quadcopter; `spin` turns the rotors, `blink` lights the belly lamp. */
export function paintDrone(ctx: Ctx, spin = 0, blink = true) {
  line(ctx, 1.7, "#5a6271", -8, -3, 0, 1, 8, -3);
  line(ctx, 1.7, "#4a515f", -6, 4.4, 0, 1, 6, 4.4);
  for (const [x, y, s] of [
    [-8, -4.4, 1],
    [8, -4.4, -1],
    [-6, 3.2, -1],
    [6, 3.2, 1],
  ] as const) {
    ctx.fillStyle = "rgba(140,200,240,0.35)";
    oval(ctx, x, y, 4, 1.5);
    const a = spin * s + x;
    line(
      ctx,
      0.9,
      "#2a2e38",
      x - Math.cos(a) * 3.8,
      y - Math.sin(a) * 1.3,
      x + Math.cos(a) * 3.8,
      y + Math.sin(a) * 1.3,
    );
    cel(ctx, RR(x - 0.9, y - 0.2, 1.8, 2.2, 0.8), "#d3d8e0", 0.5);
  }
  cel(ctx, RR(-4.6, -3, 9.2, 7.4, 3.5), "#e6eaf0", 1.6, () => {
    ctx.fillStyle = "#1e222c";
    circle(ctx, 0, 1.8, 2.1);
    ctx.fillStyle = "#5fc8ff";
    circle(ctx, 0, 1.8, 1.1);
    ctx.fillStyle = blink ? "#ff4b4b" : "#7a2a2a";
    circle(ctx, 3, -0.4, 0.7);
    ctx.fillStyle = blink ? "#56e38a" : "#2a6b45";
    circle(ctx, -3, -0.4, 0.7);
  });
  line(ctx, 0.8, "#5a6271", -2.6, 4, -4.2, 7.4, -6, 7.4);
  line(ctx, 0.8, "#5a6271", 2.6, 4, 4.2, 7.4, 6, 7.4);
}

/** An egg-shaped pocket pet: its screen creature bobs, and grins when `happy`. */
export function paintPocketPet(ctx: Ctx, bob = 0, happy = false) {
  ring(ctx, 0, -10, 1.6, 0.9, "#a3acb6");
  const egg: Shape = (c) => {
    const g = 0.3;
    c.moveTo(0, -9.2 - g);
    c.bezierCurveTo(6.4 + g, -9.2 - g, 9 + g, -2, 9 + g, 2);
    c.bezierCurveTo(9 + g, 8 + g, 4.6, 10.6 + g, 0, 10.6 + g);
    c.bezierCurveTo(-4.6, 10.6 + g, -9 - g, 8 + g, -9 - g, 2);
    c.bezierCurveTo(-9 - g, -2, -6.4 - g, -9.2 - g, 0, -9.2 - g);
    c.closePath();
  };
  cel(ctx, egg, "#9467e6", 2.2, () => {
    ctx.fillStyle = "#3f2d70";
    round(ctx, -6, -5.4, 12, 10.6, 2.6);
    ctx.fillStyle = "#c8eeaa";
    round(ctx, -4.9, -4.4, 9.8, 8.6, 1.4);
    // The creature.
    ctx.save();
    ctx.translate(0, bob);
    ctx.fillStyle = "#2b4630";
    round(ctx, -3, -1.6, 6, 4.8, 2.2);
    poly(ctx, -2.8, -0.4, -2.6, -3.4, -0.8, -1.4);
    poly(ctx, 2.8, -0.4, 2.6, -3.4, 0.8, -1.4);
    ctx.fillStyle = "#c8eeaa";
    if (happy) {
      line(ctx, 0.6, "#c8eeaa", -2, 0.4, -1.3, -0.3, -0.6, 0.4);
      line(ctx, 0.6, "#c8eeaa", 0.6, 0.4, 1.3, -0.3, 2, 0.4);
      ctx.fillRect(-0.9, 1.4, 1.8, 0.9);
    } else {
      ctx.fillRect(-1.8, -0.3, 0.9, 1.1);
      ctx.fillRect(0.9, -0.3, 0.9, 1.1);
      ctx.fillRect(-0.5, 1.6, 1, 0.5);
    }
    ctx.restore();
    for (const [x, y, color] of [
      [-3.6, 7.2, "#ffd23f"],
      [0, 8.2, "#3cc9cf"],
      [3.6, 7.2, "#ff74ab"],
    ] as const)
      cel(ctx, C(x, y, 1.3), color, 0.45);
  });
}

/** A basketball. */
export function paintBall(ctx: Ctx, x: number, y: number, r: number, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  cel(ctx, C(0, 0, r), "#f5832b", r * 0.26, () => {
    const seam = "#7a3510";
    line(ctx, r * 0.12, seam, -r, 0, r, 0);
    line(ctx, r * 0.12, seam, 0, -r, 0, r);
    ring(ctx, -r * 1.25, 0, r, r * 0.12, seam, -0.65, 0.65);
    ring(ctx, r * 1.25, 0, r, r * 0.12, seam, Math.PI - 0.65, Math.PI + 0.65);
  });
  ctx.restore();
}

/** The desk hoop: stand, backboard, rim and net. `ball` is where the ball is (null: none). */
export function paintHoop(ctx: Ctx, ball: { x: number; y: number; angle: number } | null = { x: -6, y: 7, angle: 0 }) {
  cel(ctx, E(5, 10.2, 5.6, 1.7), "#5c6576", 0.8);
  line(ctx, 1.6, "#8b95a5", 6, 10, 8.6, 0, 6.6, -4);
  cel(ctx, RR(-2.4, -11.4, 12.4, 9.4, 1.4), "#e8513e", 1.1);
  ctx.fillStyle = "#fffcf5";
  round(ctx, -1.6, -10.6, 10.8, 7.8, 0.9);
  ctx.strokeStyle = "#e8513e";
  ctx.lineWidth = 0.7;
  ctx.strokeRect(1, -8.4, 5.4, 4.2);
  // Net under the rim.
  for (let i = 0; i <= 4; i++) line(ctx, 0.45, "#a9b2bf", -2.6 + i * 2.5, -3.4, -0.9 + i * 1.65, 2.6);
  line(ctx, 0.45, "#a9b2bf", -1.8, -0.6, 6.6, -0.6);
  ctx.strokeStyle = "#ff6a1f";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(2.4, -3.6, 5.2, 1.5, 0, 0, TAU);
  ctx.stroke();
  if (ball) paintBall(ctx, ball.x, ball.y, 3.8, ball.angle);
}
