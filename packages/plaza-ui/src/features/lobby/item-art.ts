/**
 * The models of the inventory items (contracts lobby-inventory.ts), as plain canvas 2D. The same
 * routine draws an item wherever it shows: the floor prop (world-gadgets.ts), the golden duck at the
 * pond (easter-eggs.ts), the sprite or live frame in a hand and the panel's preview (world-items.ts).
 * Pure drawing: no imports, no state, no gradients (some tests draw on a stub context), nothing kept
 * between calls. The caller sets the origin and scale. Items are drawn in a 24-unit box centred on
 * (0, 0).
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = "rgba(20,22,30,0.55)";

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
  ctx.fillStyle = "#14151a";
  round(ctx, -3.2, -1.9, 6.4, 3.8, 1.3);
  // Tread blocks crawl with the distance rolled, and blur into the tyre at speed.
  ctx.fillStyle = `rgba(150,154,166,${0.85 - speed * 0.45})`;
  const offset = (((roll % 1.6) + 1.6) % 1.6) - 0.2;
  for (let tx = -2.8 + offset; tx < 2.6; tx += 1.6) ctx.fillRect(tx, -1.9, 0.6, 3.8);
  ctx.fillStyle = "#c9ced6";
  round(ctx, -1.2, -0.55, 2.4, 1.1, 0.5);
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
  ctx.fillStyle = "#3a3d46";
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
  // Shell: dark underside, red sides, a lit top that sits toward the light.
  ctx.fillStyle = "#8f1f17";
  poly(ctx, -9.6, -4.6, 3, -4.8, 9.6, -3.2, 10.6, 0, 9.6, 3.2, 3, 4.8, -9.6, 4.6, -10.4, 0);
  ctx.fillStyle = "#d8382b";
  poly(ctx, -9, -4, 3, -4.2, 9, -2.8, 9.9, 0, 9, 2.8, 3, 4.2, -9, 4, -9.7, 0);
  ctx.fillStyle = "#f4614a";
  poly(ctx, -8.4, -3.4, 2.8, -3.6, 8.4, -2.2, 8.8, -0.4, -8.8, -0.4);
  // Racing stripe.
  ctx.fillStyle = "#fbf6e8";
  ctx.fillRect(-8.8, -0.9, 6, 0.7);
  ctx.fillRect(-8.8, 0.3, 6, 0.7);
  poly(ctx, 4.4, -0.9, 9.6, -0.6, 9.6, 0.6, 4.4, 1);
  // Cockpit: windshield raked toward the nose, roof, rear glass.
  ctx.fillStyle = "#1d2733";
  poly(ctx, -3.6, -3, 1.2, -3.2, 4.2, -2, 4.2, 2, 1.2, 3.2, -3.6, 3);
  ctx.fillStyle = "#8fd3ee";
  poly(ctx, 1.4, -2.7, 3.7, -1.7, 3.7, 1.7, 1.4, 2.7);
  ctx.fillStyle = "#5a9fc4";
  poly(ctx, -3.1, -2.3, -2.2, -2.5, -2.2, 2.5, -3.1, 2.3);
  ctx.fillStyle = "#e14a39";
  round(ctx, -2.2, -2.6, 3.6, 5.2, 1.2);
  ctx.fillStyle = "#ff8a70";
  round(ctx, -1.8, -2.3, 2.8, 1.8, 0.9);
  line(ctx, 0.6, "rgba(255,255,255,0.85)", 2.1, -2, 3.2, -1.2);
  // Spoiler on two struts.
  ctx.fillStyle = "#2a2d36";
  ctx.fillRect(-10.4, -2.8, 1.8, 0.9);
  ctx.fillRect(-10.4, 1.9, 1.8, 0.9);
  ctx.fillStyle = "#1b1d24";
  round(ctx, -12, -5.4, 2.8, 10.8, 1);
  ctx.fillStyle = "#f4614a";
  ctx.fillRect(-11.6, -5, 0.8, 10);
  // Lamps: white-yellow at the nose, red at the tail (brighter when braking or parked).
  ctx.fillStyle = "#fff3b8";
  circle(ctx, 8.9, -2.5, 0.95);
  circle(ctx, 8.9, 2.5, 0.95);
  ctx.fillStyle = `rgba(255,60,60,${0.45 - speed * 0.25})`;
  circle(ctx, -9.6, -3.4, 1.8);
  circle(ctx, -9.6, 3.4, 1.8);
  ctx.fillStyle = "#ff3b3b";
  ctx.fillRect(-10, -4, 1, 1.4);
  ctx.fillRect(-10, 2.6, 1, 1.4);
  // Whip antenna, swaying back with speed.
  line(ctx, 0.45, "#2a2d36", -6.5, 2.4, -9 - speed * 3, 6.5);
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

export function paintDuck(ctx: Ctx, gold = false, squash = 0, glint = 0.85) {
  const c = gold
    ? { edge: "#8a5a06", base: "#e2a51c", light: "#ffd75a", wing: "#c8890f", shine: "#fff4bd" }
    : { edge: "#a87508", base: "#f7c92a", light: "#ffe566", wing: "#eeb41c", shine: "#fff7c2" };
  ctx.save();
  ctx.scale(1 + squash * 0.15, 1 - squash * 0.2);
  // Outline, then body and head with the tail flicked up.
  ctx.fillStyle = c.edge;
  poly(ctx, -11.2, -3.2, -5, 0, -8, 5);
  oval(ctx, -0.8, 3.6, 9.9, 6.7);
  circle(ctx, 3, -3.8, 6.1);
  ctx.fillStyle = c.base;
  poly(ctx, -10.2, -2, -4.5, 0.4, -7, 4.4);
  oval(ctx, -0.8, 3.6, 9.2, 6);
  circle(ctx, 3, -3.8, 5.4);
  // Light on the back and crown.
  ctx.fillStyle = c.light;
  oval(ctx, -1.2, 2, 7.6, 3.6, -0.06);
  circle(ctx, 2.6, -4.8, 4.2);
  // Wing.
  ctx.fillStyle = c.wing;
  ctx.beginPath();
  ctx.moveTo(-6.4, 2.6);
  ctx.quadraticCurveTo(-1, 0.2, 3.4, 3.2);
  ctx.quadraticCurveTo(0, 8.4, -6.4, 2.6);
  ctx.fill();
  line(ctx, 0.5, c.shine, -4.8, 2.5, -0.8, 1.9, 2, 3);
  // Beak: two lips, the lower one darker.
  ctx.fillStyle = "#e8641b";
  oval(ctx, 8.6, -1.9, 2.7, 1.2, 0.12);
  ctx.fillStyle = "#ff9a2e";
  oval(ctx, 8.8, -3.1, 3.4, 1.45, -0.05);
  // Eye with its spark, and a rosy cheek.
  ctx.fillStyle = "#1b1b1f";
  circle(ctx, 4.8, -5.3, 1.35);
  ctx.fillStyle = "#fff";
  circle(ctx, 5.2, -5.8, 0.48);
  ctx.fillStyle = "rgba(255,110,80,0.35)";
  oval(ctx, 3.6, -2.5, 1.5, 0.9);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  oval(ctx, 0.9, -6.9, 1.7, 1, -0.5);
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
  ctx.fillStyle = "#3f4753";
  oval(ctx, 0, 10, 7, 2.2);
  ctx.fillStyle = "#77818f";
  oval(ctx, 0, 9.2, 7, 2);
  ctx.fillStyle = running ? "#5ee08a" : "#e5533d";
  circle(ctx, 3.6, 9.2, 0.8);
  ctx.fillStyle = "#566070";
  round(ctx, -1.3, 4.5, 2.6, 5, 1);
  ctx.fillStyle = "#c4ccd5";
  circle(ctx, 0, -2, 9);
  ctx.fillStyle = "#35404e";
  circle(ctx, 0, -2, 8.1);
  ctx.save();
  ctx.translate(0, -2);
  ctx.rotate(spin);
  for (let b = 0; b < 3; b++) {
    ctx.rotate(TAU / 3);
    ctx.fillStyle = running ? "rgba(122,205,240,0.75)" : "#6ec3ea";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-4.6, -3.4, -2, -7);
    ctx.quadraticCurveTo(2.8, -7.4, 0, 0);
    ctx.fill();
  }
  ctx.restore();
  // The cage: a rim, an inner ring and spokes.
  ring(ctx, 0, -2, 8.6, 1, "#8d97a4");
  ring(ctx, 0, -2, 5, 0.45, "rgba(235,240,246,0.5)");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    line(ctx, 0.4, "rgba(235,240,246,0.45)", 0, -2, Math.cos(a) * 8.2, -2 + Math.sin(a) * 8.2);
  }
  ctx.fillStyle = "#e5533d";
  circle(ctx, 0, -2, 2);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  circle(ctx, -0.6, -2.6, 0.7);
  ring(ctx, 0, -2, 7.4, 0.8, "rgba(255,255,255,0.45)", Math.PI * 1.05, Math.PI * 1.45);
}

/** A spiral sketch pad with a doodle and a pencil; `t` draws the line. */
export function paintPad(ctx: Ctx, t = 0) {
  ctx.save();
  ctx.rotate(-0.09);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  round(ctx, -7.6, -8.6, 16.4, 20, 2);
  ctx.fillStyle = "#c8473a";
  round(ctx, -8.6, -10, 16.4, 20.4, 2);
  ctx.fillStyle = "#fdfbf2";
  round(ctx, -8, -8.6, 15.2, 18.2, 1);
  for (let i = 0; i < 5; i++) line(ctx, 0.45, "rgba(70,110,170,0.3)", -6.6, -4.6 + i * 3.1, 5.8, -4.6 + i * 3.1);
  // A sun and a hill, then the line being drawn.
  ring(ctx, -3.4, -4.4, 1.9, 0.9, "#f2a81d");
  line(ctx, 1, "#3f9a5a", -6, 6.4, -2.6, 1.6, 0, 4.4, 2.6, 0.4, 5.6, 6.4);
  const wiggle = t > 0 ? Math.sin(t * TAU * 6) * 2 : 0;
  ctx.strokeStyle = "#2f62c9";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-5, 8);
  ctx.bezierCurveTo(-2, 4 + wiggle, 1, 11, 5, 7 - wiggle);
  ctx.stroke();
  // Spiral binding.
  for (let i = 0; i < 6; i++) ring(ctx, -5.6 + i * 2.3, -8.8, 1.1, 0.7, "#8a929e", Math.PI * 0.6, Math.PI * 2.4);
  // Pencil across the corner.
  ctx.save();
  ctx.translate(6 + wiggle * 0.4, 3);
  ctx.rotate(-0.6);
  ctx.fillStyle = "#f4bd2a";
  round(ctx, -1.4, -8, 2.8, 11.5, 0.6);
  ctx.fillStyle = "#ffd964";
  ctx.fillRect(-0.9, -7.6, 0.8, 11);
  ctx.fillStyle = "#ef7f8a";
  round(ctx, -1.4, -9.6, 2.8, 2.2, 1);
  ctx.fillStyle = "#e7c49a";
  poly(ctx, -1.4, 3.5, 1.4, 3.5, 0, 6.4);
  ctx.fillStyle = "#2b2b31";
  poly(ctx, -0.5, 5.4, 0.5, 5.4, 0, 6.6);
  ctx.restore();
  ctx.restore();
}

export function paintPaperPlane(ctx: Ctx) {
  ctx.save();
  ctx.scale(0.92, 0.92);
  ctx.rotate(-0.32);
  ctx.fillStyle = "#b9c6da";
  poly(ctx, 11, 0, -10, 8, -5.5, 1.2);
  ctx.fillStyle = "#ffffff";
  poly(ctx, 11, 0, -10, -8, -5.5, -0.6);
  ctx.fillStyle = "#dde5f0";
  poly(ctx, 11, 0, -5.5, -0.6, -5.5, 1.2);
  ctx.fillStyle = "#8d9cb6";
  poly(ctx, 11, 0, -5.5, 1.2, -7.4, 4.4);
  line(ctx, 0.5, INK, -10, -8, 11, 0, -10, 8);
  line(ctx, 0.5, "rgba(60,70,90,0.35)", -5.5, -0.6, 11, 0);
  line(ctx, 0.6, "#e5533d", -6.4, -4.6, -1.4, -2.8);
  ctx.restore();
}

/** A snow globe on a wooden plinth; `t` through a shake sends the flakes round. */
export function paintSnowGlobe(ctx: Ctx, t = 0) {
  ctx.fillStyle = "#5c341c";
  poly(ctx, -7.6, 5, 7.6, 5, 9, 11, -9, 11);
  ctx.fillStyle = "#8a5430";
  poly(ctx, -7, 5.6, 7, 5.6, 7.6, 8, -7.6, 8);
  ctx.fillStyle = "#e3b84f";
  ctx.fillRect(-4, 8.4, 8, 1.6);
  ctx.fillStyle = "#cfeaf8";
  circle(ctx, 0, -2, 9.2);
  ctx.fillStyle = "#8ec8e8";
  oval(ctx, 0, -1, 8.2, 7.2);
  ctx.fillStyle = "#f4faff";
  ctx.beginPath();
  ctx.arc(0, -2, 8.8, 0.16 * Math.PI, 0.84 * Math.PI);
  ctx.quadraticCurveTo(0, 1.6, 7.7, 2.3);
  ctx.fill();
  // A little pine with a star, and a snowman.
  ctx.fillStyle = "#6b4226";
  ctx.fillRect(-3.4, 2, 1.4, 2.4);
  ctx.fillStyle = "#1f6b43";
  poly(ctx, -2.7, -7, 0.6, -2.4, -6, -2.4);
  ctx.fillStyle = "#2c8a55";
  poly(ctx, -2.7, -4.6, 1.4, 2.4, -6.8, 2.4);
  ctx.fillStyle = "#ffd23f";
  circle(ctx, -2.7, -7.2, 0.9);
  ctx.fillStyle = "#fff";
  circle(ctx, 3.6, 2, 2.4);
  circle(ctx, 3.6, -1.3, 1.6);
  ctx.fillStyle = "#e5533d";
  ctx.fillRect(2.2, 0, 2.8, 0.8);
  ctx.fillStyle = "#1b1b1f";
  circle(ctx, 3.1, -1.6, 0.32);
  circle(ctx, 4.2, -1.6, 0.32);
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 14; i++) {
    // A fixed scatter; shaken, each flake circles and falls back.
    const a = i * 2.4 + (t > 0 ? Math.sin(t * Math.PI) * (3 + (i % 3)) : 0);
    const r = 1.6 + ((i * 37) % 62) / 10;
    const fall = t > 0 ? ((t * 2 + i / 14) % 1) * 3 : 0;
    circle(ctx, Math.cos(a) * r, -2 + Math.sin(a) * r * 0.85 + fall * (1 - r / 9), i % 3 ? 0.55 : 0.8);
  }
  ring(ctx, 0, -2, 9.2, 0.7, "rgba(70,120,160,0.7)");
  ring(ctx, 0, -2, 7, 1.3, "rgba(255,255,255,0.75)", Math.PI * 1.08, Math.PI * 1.42);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  circle(ctx, -6.2, 0.2, 0.8);
}

/** A three-lobed spinner with steel bearings; `angle` turns it, `blur` 0..1 smears it. */
export function paintSpinner(ctx: Ctx, angle = 0, blur = 0) {
  ctx.save();
  if (blur > 0.05) {
    ctx.fillStyle = `rgba(80,160,240,${0.3 * blur})`;
    circle(ctx, 0, 0, 10.6);
  }
  ctx.rotate(angle);
  const lobes = (grow: number, color: string) => {
    ctx.fillStyle = color;
    circle(ctx, 0, 0, 5 + grow);
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * TAU - Math.PI / 2;
      circle(ctx, Math.cos(a) * 6.4, Math.sin(a) * 6.4, 4.2 + grow);
    }
  };
  lobes(0.7, "#1d4586");
  lobes(0, "#2f7ad9");
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * TAU - Math.PI / 2;
    const x = Math.cos(a) * 6.4;
    const y = Math.sin(a) * 6.4;
    ring(ctx, x, y, 3, 1, "#6aa9f0");
    ctx.fillStyle = "#cfd6de";
    circle(ctx, x, y, 2.3);
    ctx.fillStyle = "#4a5160";
    circle(ctx, x, y, 1);
  }
  ctx.fillStyle = "#e3e8ee";
  circle(ctx, 0, 0, 2.8);
  ctx.fillStyle = "#f2b134";
  circle(ctx, 0, 0, 1.6);
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  circle(ctx, -0.8, -0.8, 0.6);
}

/** A yo-yo, seen face on; `angle` spins it. The string is the caller's. */
export function paintYoyo(ctx: Ctx, angle = 0) {
  ctx.fillStyle = "#7c1d4e";
  circle(ctx, 0, 0.6, 9.4);
  ctx.fillStyle = "#e0407f";
  circle(ctx, 0, 0, 9);
  ctx.fillStyle = "#f66aa3";
  circle(ctx, -0.8, -0.9, 7.2);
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
  ctx.fillStyle = "#35c2c9";
  circle(ctx, 0, 0, 2.6);
  ctx.fillStyle = "#fff";
  circle(ctx, -0.7, -0.7, 0.8);
  ring(ctx, 0, 0, 7.6, 1.2, "rgba(255,255,255,0.6)", Math.PI * 1.05, Math.PI * 1.45);
}

/** A diamond kite with bows on its tail; `wave` moves the tail. */
export function paintKite(ctx: Ctx, wave = 0) {
  const tail = (i: number) => [Math.sin(wave + i * 1.3) * 2.2 - i * 1.7, 5 + i * 1.7] as const;
  ctx.strokeStyle = "#5a4636";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(0, 5);
  for (let i = 1; i <= 4; i++) ctx.lineTo(...tail(i));
  ctx.stroke();
  for (const [i, color] of [
    [1.6, "#f2b134"],
    [3.4, "#35a7d8"],
  ] as const) {
    const [x, y] = tail(i);
    ctx.fillStyle = color;
    poly(ctx, x, y, x - 2.6, y - 1.6, x - 2.6, y + 1.6);
    poly(ctx, x, y, x + 2.6, y - 1.6, x + 2.6, y + 1.6);
  }
  ctx.save();
  ctx.translate(1, -3);
  ctx.rotate(0.18);
  ctx.fillStyle = "#e5533d";
  poly(ctx, 0, -9, -8, -2, 0, -2);
  ctx.fillStyle = "#f2b134";
  poly(ctx, 0, -9, 8, -2, 0, -2);
  ctx.fillStyle = "#35a7d8";
  poly(ctx, -8, -2, 0, 8.6, 0, -2);
  ctx.fillStyle = "#3f9a5a";
  poly(ctx, 8, -2, 0, 8.6, 0, -2);
  line(ctx, 0.6, "#6b4a2a", 0, -9, 0, 8.6);
  line(ctx, 0.6, "#6b4a2a", -8, -2, 8, -2);
  line(ctx, 0.6, INK, 0, -9, 8, -2, 0, 8.6, -8, -2, 0, -9);
  line(ctx, 0.9, "rgba(255,255,255,0.6)", -5.6, -2.8, -1.4, -6.6);
  ctx.restore();
}

/** The magic 8-ball: its 8 up, or (`answer`) turned over to the little blue window. */
export function paintEightBall(ctx: Ctx, answer = false) {
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  oval(ctx, 0.6, 9.6, 7.6, 1.8);
  ctx.fillStyle = "#08090d";
  circle(ctx, 0, 0, 10);
  ctx.fillStyle = "#23262f";
  circle(ctx, -0.8, -1, 8.6);
  ctx.fillStyle = "#31353f";
  circle(ctx, -2, -2.6, 5.4);
  if (answer) {
    ctx.fillStyle = "#0b1030";
    circle(ctx, 0.4, 0.6, 5.4);
    ctx.fillStyle = "#3f63e0";
    poly(ctx, 0.4, -3.4, 4.6, 3, -3.8, 3);
    ctx.fillStyle = "#dfe8ff";
    ctx.fillRect(-1.2, 0, 3.2, 0.7);
    ctx.fillRect(-1.8, 1.5, 4.4, 0.7);
  } else {
    ctx.fillStyle = "#f7f7f2";
    circle(ctx, 1, -0.6, 4.8);
    ring(ctx, 1, -2.2, 1.45, 1.05, "#14151a");
    ring(ctx, 1, 1.2, 1.8, 1.05, "#14151a");
  }
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  oval(ctx, -4.6, -5.2, 2.2, 1.2, -0.75);
  ring(ctx, 0, 0, 8.6, 0.8, "rgba(150,170,220,0.4)", Math.PI * 0.1, Math.PI * 0.6);
}

/** An origami crane facing right; `flap` -1..1 moves the wings. */
export function paintCrane(ctx: Ctx, flap = 0) {
  const tip = -10.5 + (1 - flap) * 3;
  const edge = "rgba(110,20,45,0.75)";
  // Far wing first, then the tail and neck as two long thin spikes, the body, and the near wing.
  ctx.fillStyle = "#b23a57";
  poly(ctx, -1, 3, 5.5, tip + 1, 4.5, 3.5);
  ctx.fillStyle = "#f48aa0";
  poly(ctx, -11.6, -7.5, -3, 2, -4.6, 5.4);
  ctx.fillStyle = "#e8607c";
  poly(ctx, 3, 2, 8.6, -8, 6.6, 4.6);
  ctx.fillStyle = "#ffd3dc";
  poly(ctx, 8.6, -8, 12, -4.6, 7.9, -5.6);
  ctx.fillStyle = "#c74362";
  poly(ctx, -5, 3.5, 7, 3.5, 1, 9.5);
  ctx.fillStyle = "#e8607c";
  poly(ctx, -5, 3.5, 1, 3.5, 1, 9.5);
  ctx.fillStyle = "#ffc2cf";
  poly(ctx, -4, 3.5, -3.4, tip, 3.8, 3.5);
  ctx.fillStyle = "#f48aa0";
  poly(ctx, -3.4, tip, 3.8, 3.5, 0, 3.5);
  line(ctx, 0.55, edge, -11.6, -7.5, -3, 2);
  line(ctx, 0.55, edge, -11.6, -7.5, -4.6, 5.4, 1, 9.5, 6.6, 4.6, 8.6, -8, 12, -4.6, 7.9, -5.6);
  line(ctx, 0.55, edge, -4, 3.5, -3.4, tip, 3.8, 3.5, -4, 3.5);
}

/** A bubble bottle and wand with a bubble or two. */
export function paintBubbleWand(ctx: Ctx) {
  ctx.fillStyle = "#1f8f9a";
  round(ctx, -9, 0, 8.4, 11, 2);
  ctx.fillStyle = "#35c2c9";
  round(ctx, -8.4, 0.4, 7.2, 10, 1.6);
  ctx.fillStyle = "#fbf6e8";
  ctx.fillRect(-8.4, 3.6, 7.2, 3.8);
  ctx.fillStyle = "#e0407f";
  circle(ctx, -4.8, 5.5, 1.3);
  ctx.fillStyle = "#e0407f";
  round(ctx, -7.4, -2.6, 5.2, 3.2, 0.8);
  line(ctx, 1.5, "#f2b134", -1, 9, 4, -1);
  ring(ctx, 5.4, -4, 3.4, 1.5, "#f2b134");
  paintBubble(ctx, 4.6, -10, 2);
  paintBubble(ctx, 9.6, -7.4, 2.4);
  paintBubble(ctx, -1.4, -8.6, 1.3);
}

/** One soap bubble at (x, y). */
export function paintBubble(ctx: Ctx, x: number, y: number, r: number, alpha = 1) {
  ctx.fillStyle = `rgba(170,225,255,${0.3 * alpha})`;
  circle(ctx, x, y, r);
  ring(ctx, x, y, r, 0.55, `rgba(70,150,210,${0.9 * alpha})`);
  ring(ctx, x, y, r * 0.7, 0.45, `rgba(232,110,200,${0.7 * alpha})`, 0.1, 1.5);
  ctx.fillStyle = `rgba(255,255,255,${0.95 * alpha})`;
  circle(ctx, x - r * 0.4, y - r * 0.4, r * 0.2);
}

/** A little quadcopter; `spin` turns the rotors, `blink` lights the belly lamp. */
export function paintDrone(ctx: Ctx, spin = 0, blink = true) {
  line(ctx, 1.6, "#4a5160", -8, -3, 0, 1, 8, -3);
  line(ctx, 1.6, "#3a404d", -6, 4.4, 0, 1, 6, 4.4);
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
      "#20242d",
      x - Math.cos(a) * 3.8,
      y - Math.sin(a) * 1.3,
      x + Math.cos(a) * 3.8,
      y + Math.sin(a) * 1.3,
    );
    ctx.fillStyle = "#c9ced6";
    round(ctx, x - 0.9, y - 0.2, 1.8, 2.2, 0.7);
  }
  ctx.fillStyle = "#c7cdd6";
  round(ctx, -4.6, -3, 9.2, 7.4, 3.4);
  ctx.fillStyle = "#eef1f5";
  round(ctx, -3.8, -2.7, 7.6, 3.6, 1.8);
  ctx.fillStyle = "#14171f";
  circle(ctx, 0, 1.8, 2.1);
  ctx.fillStyle = "#5fc8ff";
  circle(ctx, 0, 1.8, 1.1);
  ctx.fillStyle = "#fff";
  circle(ctx, -0.4, 1.4, 0.4);
  ctx.fillStyle = blink ? "#ff4b4b" : "#7a2a2a";
  circle(ctx, 3, -0.4, 0.7);
  ctx.fillStyle = blink ? "#56e38a" : "#2a6b45";
  circle(ctx, -3, -0.4, 0.7);
  line(ctx, 0.7, "#4a5160", -2.6, 4, -4.2, 7.4, -6, 7.4);
  line(ctx, 0.7, "#4a5160", 2.6, 4, 4.2, 7.4, 6, 7.4);
}

/** An egg-shaped pocket pet: its screen creature bobs, and grins when `happy`. */
export function paintPocketPet(ctx: Ctx, bob = 0, happy = false) {
  ring(ctx, 0, -10, 1.6, 0.8, "#9aa3ad");
  const egg = (grow: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -9.2 - grow);
    ctx.bezierCurveTo(6.4 + grow, -9.2 - grow, 9 + grow, -2, 9 + grow, 2);
    ctx.bezierCurveTo(9 + grow, 8 + grow, 4.6, 10.6 + grow, 0, 10.6 + grow);
    ctx.bezierCurveTo(-4.6, 10.6 + grow, -9 - grow, 8 + grow, -9 - grow, 2);
    ctx.bezierCurveTo(-9 - grow, -2, -6.4 - grow, -9.2 - grow, 0, -9.2 - grow);
    ctx.fill();
  };
  egg(0.6, "#4a2f8a");
  egg(0, "#8b63d9");
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  oval(ctx, -5, -4.4, 1.6, 3, 0.5);
  ctx.fillStyle = "#3b2a66";
  round(ctx, -6, -5.4, 12, 10.6, 2.4);
  ctx.fillStyle = "#c3e8a8";
  round(ctx, -4.9, -4.4, 9.8, 8.6, 1.2);
  // The creature.
  ctx.save();
  ctx.translate(0, bob);
  ctx.fillStyle = "#27402a";
  round(ctx, -3, -1.6, 6, 4.8, 2.2);
  poly(ctx, -2.8, -0.4, -2.6, -3.4, -0.8, -1.4);
  poly(ctx, 2.8, -0.4, 2.6, -3.4, 0.8, -1.4);
  ctx.fillStyle = "#c3e8a8";
  if (happy) {
    line(ctx, 0.6, "#c3e8a8", -2, 0.4, -1.3, -0.3, -0.6, 0.4);
    line(ctx, 0.6, "#c3e8a8", 0.6, 0.4, 1.3, -0.3, 2, 0.4);
    ctx.fillRect(-0.9, 1.4, 1.8, 0.9);
  } else {
    ctx.fillRect(-1.8, -0.3, 0.9, 1.1);
    ctx.fillRect(0.9, -0.3, 0.9, 1.1);
    ctx.fillRect(-0.5, 1.6, 1, 0.5);
  }
  ctx.restore();
  for (const [x, y, color] of [
    [-3.6, 7.2, "#ffd23f"],
    [0, 8.2, "#35c2c9"],
    [3.6, 7.2, "#f66aa3"],
  ] as const) {
    ctx.fillStyle = "#4a2f8a";
    circle(ctx, x, y + 0.3, 1.35);
    ctx.fillStyle = color;
    circle(ctx, x, y, 1.15);
  }
}

/** A basketball. */
export function paintBall(ctx: Ctx, x: number, y: number, r: number, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#a9480f";
  circle(ctx, 0, 0, r);
  ctx.fillStyle = "#ee7a24";
  circle(ctx, -r * 0.08, -r * 0.08, r * 0.86);
  const seam = "#4a2008";
  line(ctx, r * 0.13, seam, -r, 0, r, 0);
  line(ctx, r * 0.13, seam, 0, -r, 0, r);
  ring(ctx, -r * 1.25, 0, r, r * 0.13, seam, -0.65, 0.65);
  ring(ctx, r * 1.25, 0, r, r * 0.13, seam, Math.PI - 0.65, Math.PI + 0.65);
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  circle(ctx, x - r * 0.4, y - r * 0.45, r * 0.22);
}

/** The desk hoop: stand, backboard, rim and net. `ball` is where the ball is (null: none). */
export function paintHoop(ctx: Ctx, ball: { x: number; y: number; angle: number } | null = { x: -6, y: 7, angle: 0 }) {
  ctx.fillStyle = "#3f4753";
  oval(ctx, 5, 10.2, 5.6, 1.6);
  line(ctx, 1.5, "#77818f", 6, 10, 8.6, 0, 6.6, -4);
  ctx.fillStyle = "#c8473a";
  round(ctx, -2.4, -11.4, 12.4, 9.4, 1.2);
  ctx.fillStyle = "#fbfaf4";
  round(ctx, -1.6, -10.6, 10.8, 7.8, 0.8);
  ctx.strokeStyle = "#c8473a";
  ctx.lineWidth = 0.7;
  ctx.strokeRect(1, -8.4, 5.4, 4.2);
  // Net under the rim.
  for (let i = 0; i <= 4; i++) line(ctx, 0.4, "#8d97a4", -2.6 + i * 2.5, -3.4, -0.9 + i * 1.65, 2.6);
  line(ctx, 0.4, "#8d97a4", -1.8, -0.6, 6.6, -0.6);
  ctx.strokeStyle = "#f2641b";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(2.4, -3.6, 5.2, 1.5, 0, 0, TAU);
  ctx.stroke();
  if (ball) paintBall(ctx, ball.x, ball.y, 3.8, ball.angle);
}
