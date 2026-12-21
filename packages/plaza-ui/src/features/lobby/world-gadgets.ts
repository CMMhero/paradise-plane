import type { RoomObject } from "@plaza/contracts";
import {
  blurSteps,
  breathe,
  clamp01,
  coast,
  cradle,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  flutter,
  lavaBlob,
  noise1,
  pendulum,
  smoothDamp,
  snowFlake,
  spinState,
  spring,
  stepSpin,
  stepSpring,
  sway,
  type Blob,
  type Flake,
  type Spin,
  type Spring,
} from "./procedural";
import { playFrame, sinceUse, switched } from "./world-play";

/**
 * The live, procedurally animated parts of the props (their still art is room-art-props.ts):
 * world-props.ts hands these to the object handlers. Motion comes from the clock and the shared
 * state the frame already has (switches, uses, this browser's play state); nothing new travels.
 * A prop with inertia (the fan spinning up, a flag springing, the vane swinging round) keeps a
 * small state object per object id, made once and stepped by the frame's own time step. Nothing
 * here allocates per frame. Under reduced motion decorative motion stops, but every state change
 * still shows (a fan that is on shows its blades blurred and its light lit).
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const reduced = () => playFrame()?.reducedMotion ?? false;
/** Decorative time in seconds, frozen under reduced motion. */
const clock = (now: number) => (reduced() ? 0 : now / 1000);

type Gadget = { spin: Spin; a: Spring; b: Spring; last: number; mark: number };
const gadgets = new Map<string, Gadget>();

/** The state kept for one object, and the seconds since it was last drawn (0 on the first frame). */
function gadget(id: string, now: number): { g: Gadget; dt: number } {
  let g = gadgets.get(id);
  if (!g) {
    g = { spin: spinState(), a: spring(0), b: spring(0), last: now, mark: -Infinity };
    gadgets.set(id, g);
  }
  const dt = Math.min(0.1, Math.max(0, (now - g.last) / 1000));
  g.last = now;
  return { g, dt };
}

/** For tests. */
export const resetGadgets = () => gadgets.clear();

const circle = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};
const round = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  ctx.fill();
};

// ---------------------------------------------------------------------------------------------
// The desk fan
// ---------------------------------------------------------------------------------------------

const FAN_TOP = 34; // rad/s at full speed (about 5 turns a second)

/** How hard a fan blows, 0..1: its rotor's speed over full speed (1 under reduced motion while on). */
export function fanPower(id: string): number {
  const g = gadgets.get(id);
  if (!g) return 0;
  return clamp01(g.spin.speed / FAN_TOP);
}

/** The desk fan: spins up and coasts down with inertia, blurs at speed, and slowly oscillates. */
export function drawFan(ctx: Ctx, o: RoomObject, now: number) {
  const on = switched(o.id, now);
  const { g, dt } = gadget(o.id, now);
  const still = reduced();
  if (still) {
    g.spin.speed = on ? FAN_TOP : 0;
  } else stepSpin(g.spin, on, FAN_TOP, 1.1, 0.55, 1.6, dt);
  const power = g.spin.speed / FAN_TOP;
  // The head turns slowly side to side while it runs, eased to rest when it stops.
  smoothDamp(g.a, on && !still ? Math.sin(now / 2600) * 0.5 : 0, 0.8, dt);
  const turn = g.a.x;
  const cx = o.x + o.w / 2 + turn * 1.5;
  const cy = o.y + o.h * 0.38;
  const r = o.w * 0.48;
  const squash = Math.cos(turn * 0.9);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(squash, 1);
  // The motor housing behind the blades.
  ctx.fillStyle = "#9aa3ab";
  circle(ctx, 0, 0, r * 0.42);
  // The blades: solid when slow, a translucent disc and ghosts at speed.
  const blur = still ? (on ? 1 : 0) : clamp01((power - 0.25) / 0.6);
  if (blur > 0) {
    ctx.fillStyle = `rgba(214,226,236,${0.45 * blur})`;
    circle(ctx, 0, 0, r * 0.9);
  }
  const steps = still ? 1 : blurSteps(g.spin.speed, Math.max(dt, 1 / 60), 3, 3);
  const sweep = g.spin.speed * Math.max(dt, 1 / 60);
  ctx.fillStyle = "#eef2f5";
  ctx.globalAlpha = (1 - blur * 0.75) / Math.sqrt(steps);
  for (let s = 0; s < steps; s++) {
    const base = g.spin.angle - (sweep * s) / steps;
    for (let i = 0; i < 3; i++) {
      const a = base + (i * TAU) / 3;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.42, r * 0.2, a, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Hub with a highlight, and the cage.
  ctx.fillStyle = "#5f6870";
  circle(ctx, 0, 0, r * 0.2);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  circle(ctx, -r * 0.06, -r * 0.07, r * 0.07);
  ctx.strokeStyle = "rgba(95,104,112,0.9)";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = "rgba(95,104,112,0.35)";
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.arc(0, 0, r * 0.6, 0, TAU);
  ctx.stroke();
  ctx.restore();
  // The power light on the foot.
  ctx.fillStyle = on ? "#3fe08e" : "#3a3f46";
  circle(ctx, o.x + o.w / 2 + 3, o.y + o.h - 2.4, 0.7);
  // A breeze: soft streaks drifting off, as strong as the fan is fast.
  if (!still && power > 0.05) {
    ctx.strokeStyle = `rgba(255,255,255,${0.45 * power})`;
    ctx.lineWidth = 0.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const k = (((now / (700 - power * 300) + i / 3) % 1) + 1) % 1;
      const sx = cx + r + k * 24 * power;
      const sy = cy - 4 + i * 4 + Math.sin(k * 6 + i) * 1.2;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 5 * (1 - k) + 1.5, sy);
    }
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// Switches and gym kit
// ---------------------------------------------------------------------------------------------

/** The rocker snaps over with a little spring and its indicator glows when the lights are on. */
export function drawLightSwitch(ctx: Ctx, o: RoomObject, now: number) {
  const off = switched(o.id, now);
  const { g, dt } = gadget(o.id, now);
  if (reduced()) g.a.x = off ? 1 : 0;
  else stepSpring(g.a, off ? 1 : 0, 900, 30, dt);
  const k = g.a.x;
  const x = o.x + o.w / 2 - 2.5;
  const top = o.y + 4;
  const h = o.h - 8;
  ctx.fillStyle = "#f4efe2";
  round(ctx, x, top, 5, h, 1.5);
  // The pressed half sits in shadow.
  ctx.fillStyle = "rgba(60,50,30,0.22)";
  const press = top + (k < 0.5 ? h / 2 : 0);
  round(ctx, x, press + (k - Math.round(k)) * 2, 5, h / 2, 1.5);
  ctx.fillStyle = off ? "#7a8188" : "#f2c94c";
  ctx.globalAlpha = 0.5 + 0.5 * (1 - clamp01(k));
  circle(ctx, o.x + o.w / 2, o.y + 2.2, 0.8);
  ctx.globalAlpha = 1;
}

/** Treadmill: the belt ribs run while in use and coast to a stop; the console lights. */
export function drawTreadmill(ctx: Ctx, o: RoomObject, now: number, running: boolean) {
  const { g, dt } = gadget(o.id, now);
  if (reduced()) g.spin.speed = 0;
  else stepSpin(g.spin, running, 60, 0.6, 1.2, 8, dt);
  g.b.x += g.spin.speed * dt;
  const shift = ((g.b.x % 10) + 10) % 10;
  ctx.save();
  ctx.beginPath();
  ctx.rect(o.x + 10, o.y + 18, o.w - 20, o.h - 26);
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  for (let y = o.y + 8 + shift; y < o.y + o.h - 8; y += 10) ctx.fillRect(o.x + 10, y, o.w - 20, 1.4);
  ctx.restore();
  ctx.fillStyle = running ? "#3fe08e" : "rgba(63,224,142,0.25)";
  ctx.globalAlpha = running ? 0.7 + 0.3 * breathe(now / 1000, 1.2) : 1;
  ctx.fillRect(o.x + o.w / 2 - 8, o.y + 4, 16, 3);
  ctx.globalAlpha = 1;
}

/** The punching bag: a chain and a heavy bag on a damped pendulum, kicked on each punch. */
export function drawPunchbag(ctx: Ctx, o: RoomObject, now: number, running: boolean) {
  const { g, dt } = gadget(o.id, now);
  const t = now / 1000;
  if (reduced()) g.a.x = 0;
  else {
    // Punches land about twice a second while in use: each one kicks the swing.
    const beat = Math.floor(t * 2.1);
    if (running && beat !== g.mark) {
      g.mark = beat;
      g.a.v += 1.4 * (beat % 2 ? 1 : 0.7);
    }
    stepSpring(g.a, sway(t, 3, 0.02, 5), 9, 1.1, dt);
  }
  const angle = g.a.x;
  const px = o.x + o.w / 2;
  const py = o.y;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);
  ctx.strokeStyle = "#8d959c";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) ctx.ellipse(0, 2 + i * 3, 0.9, 1.6, 0, 0, TAU);
  ctx.stroke();
  const w = o.w;
  ctx.fillStyle = "#a0161f";
  round(ctx, -w / 2, 12, w, 58, w / 2.4);
  ctx.fillStyle = "#c81e2c";
  round(ctx, -w / 2 + 2, 13, w - 6, 56, w / 2.6);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  round(ctx, -w / 2 + 4, 16, 4, 48, 2);
  ctx.fillStyle = "#1b1b1f";
  ctx.fillRect(-w / 2, 20, w, 3);
  ctx.fillRect(-w / 2, 60, w, 3);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Games tables
// ---------------------------------------------------------------------------------------------

/** A ping-pong rally: the ball arcs across the net with a shadow on the table, bouncing each side. */
export function drawPingpong(ctx: Ctx, o: RoomObject, now: number, running: boolean) {
  if (!running) return;
  const t = clock(now) / 0.9;
  const leg = Math.floor(t);
  const k = t - leg;
  const ltr = leg % 2 === 0;
  const from = o.x + 10;
  const to = o.x + o.w - 10;
  const x = ltr ? from + (to - from) * k : to - (to - from) * k;
  const lane = o.y + o.h / 2 + noise1(leg * 0.7, 4) * o.h * 0.3;
  // Two hops per crossing: off the paddle, down on the far half.
  const hop = Math.abs(Math.sin(k * Math.PI * 1.5 + 0.2)) * 12 * (1 - k * 0.3);
  ctx.fillStyle = "rgba(10,40,25,0.35)";
  ctx.beginPath();
  ctx.ellipse(x, lane + 1, 2.4, 1.1, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#fffdf4";
  circle(ctx, x, lane - hop, 2.2);
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  circle(ctx, x - 0.6, lane - hop - 0.6, 0.7);
}

/** Foosball: rods slide and the little players kick (spring back) while a game runs. */
export function drawFoosball(ctx: Ctx, o: RoomObject, now: number, running: boolean) {
  const t = running ? clock(now) : 0;
  for (let i = 0; i < 4; i++) {
    const rx = o.x + 16 + i * ((o.w - 32) / 3);
    const slide = running ? noise1(t * 1.6 + i * 3.3, 8) * 7 : 0;
    const kick = running ? Math.max(0, Math.sin(t * 5 + i * 1.9)) ** 6 : 0;
    ctx.fillStyle = "#c4cad0";
    ctx.fillRect(rx, o.y + 1, 1.6, o.h - 2);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillRect(rx + 0.3, o.y + 1, 0.5, o.h - 2);
    ctx.fillStyle = i % 2 ? "#3c64b1" : "#c81e2c";
    for (let j = 0; j < 3; j++) {
      const py = o.y + 12 + j * 14 + slide;
      round(ctx, rx - 2.2 + (i % 2 ? -kick : kick) * 2.5, py, 6, 5, 2);
    }
  }
  if (running) {
    const bx = o.x + o.w / 2 + noise1(t * 0.9, 2) * o.w * 0.36;
    const by = o.y + o.h / 2 + noise1(t * 1.1, 5) * 9;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    circle(ctx, bx + 0.8, by + 0.9, 1.6);
    ctx.fillStyle = "#ffffff";
    circle(ctx, bx, by, 1.6);
  }
}

// ---------------------------------------------------------------------------------------------
// Lounge gadgets
// ---------------------------------------------------------------------------------------------

const JUKE = ["#ff6b6b", "#ffd166", "#06d6a0", "#4cc9f0", "#b388ff"];

/**
 * The jukebox: bubbling colour lights round the arch and a record turning in the window. `paused`
 * (it paused the radio): the lights sit dim and still and the record stops.
 */
export function drawJukebox(ctx: Ctx, o: RoomObject, now: number, paused = false) {
  const t = paused ? 0 : clock(now);
  const cx = o.x + o.w / 2;
  const cy = o.y + o.w / 2;
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    const glow = paused ? 0.3 : 0.45 + 0.55 * breathe(t, 2.4, i * 0.6);
    ctx.globalAlpha = glow;
    ctx.fillStyle = JUKE[i % JUKE.length]!;
    circle(ctx, cx + Math.cos(a) * (o.w / 2 - 1.5), cy + Math.sin(a) * (o.w / 2 - 1.5), 1.4);
  }
  ctx.globalAlpha = 1;
  // The record in the window: grooves and a label going round.
  const rx = cx;
  const ry = o.y + 22;
  ctx.fillStyle = "#1b1b1f";
  ctx.beginPath();
  ctx.ellipse(rx, ry, 9, 4.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#e5533d";
  ctx.beginPath();
  ctx.ellipse(rx, ry, 3, 1.5, 0, 0, TAU);
  ctx.fill();
  const a = t * 3.5;
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(rx + Math.cos(a) * 6, ry + Math.sin(a) * 3, 1.6, 0.6, a, 0, TAU);
  ctx.fill();
}

/** The dart flies in from the thrower's side, sticks, and its flight wobbles to rest. */
export function drawDart(ctx: Ctx, o: RoomObject, hit: { dx: number; dy: number; at: number } | null, now: number) {
  if (!hit) return;
  const age = now - hit.at;
  if (age > 6_000 || age < 0) return;
  const flight = 220;
  const tx = o.x + o.w / 2 + hit.dx;
  const ty = o.y + o.h / 2 + hit.dy;
  const still = reduced();
  if (!still && age < flight) {
    const k = easeOutCubic(age / flight);
    const sx = tx + 40;
    const sy = ty + 60;
    const x = sx + (tx - sx) * k;
    const y = sy + (ty - sy) * k - Math.sin(k * Math.PI) * 10;
    ctx.fillStyle = "#2b2b33";
    circle(ctx, x, y, 1.2);
    return;
  }
  const settle = still ? 0 : pendulum((age - flight) / 1000, 0.5, 0.18, 0.35);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  circle(ctx, tx + 0.6, ty + 0.6, 1);
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(0.6 + settle);
  ctx.fillStyle = "#c4cad0";
  ctx.fillRect(0, -0.4, 5, 0.8);
  ctx.fillStyle = "#2b2b33";
  ctx.fillRect(4.6, -0.6, 2, 1.2);
  ctx.fillStyle = "#f2d06b";
  ctx.beginPath();
  ctx.moveTo(6.4, 0);
  ctx.lineTo(9, -2);
  ctx.lineTo(9, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Photo booth: the flash, the curtain swaying a little after someone steps in. */
export function drawPhotoBooth(ctx: Ctx, o: RoomObject, now: number) {
  // Same split as the painter (room-art-props.ts): backdrop at the left, the cabinet at the right.
  const bw = Math.round(o.w * 0.62);
  const bx = o.x + bw + 8;
  const cw = o.w - bw - 8;
  const since = sinceUse(o.id, now);
  if (since < 320) {
    ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - easeOutCubic(since / 320))})`;
    ctx.beginPath();
    ctx.ellipse(bx + cw * 0.82, o.y + 25, 30, 26, 0, 0, TAU);
    ctx.fill();
  }
  const swing = reduced() ? 0 : pendulum(since / 1000, 2.5, 1.6, 1.2) + sway(now / 1000, 2, 0.4, 6);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  const cur = cw * 0.62;
  for (let i = 1; i < 5; i++) ctx.fillRect(bx + 6 + (i * cur) / 5 + swing * (i / 5), o.y + 17, 1, o.h - 24);
}

export const CUBE = ["#f4f1ea", "#c81e2c", "#2563eb", "#f59e0b", "#16a34a", "#f2d06b"];

/**
 * The Rubik's cube from above: nine stickers on a rounded black body. A twist turns one face a
 * quarter turn with an ease-in-out, settling with a tiny overshoot; `colours` are the nine stickers
 * after it.
 */
export function drawCube(ctx: Ctx, o: RoomObject, colours: (i: number) => string, now: number) {
  const since = sinceUse(o.id, now);
  const k = reduced() || since >= 420 ? 1 : easeOutBack(easeInOutCubic(since / 420), 1.2);
  const angle = (1 - k) * (Math.PI / 2);
  ctx.save();
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  round(ctx, -6.4, -5.4, 14, 14, 3);
  ctx.fillStyle = "#1b1b1f";
  round(ctx, -7, -7, 14, 14, 3);
  // The top row turns as one layer; the rest of the face waits.
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 3);
    ctx.save();
    if (row === 0 && angle !== 0) {
      ctx.translate(0, -4.2);
      ctx.rotate(angle);
      ctx.translate(0, 4.2);
    }
    ctx.fillStyle = colours(i);
    round(ctx, -6 + (i % 3) * 4.2, -6 + row * 4.2, 3.6, 3.6, 0.9);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  round(ctx, -6, -6, 12, 2, 1);
  ctx.restore();
}

/**
 * Where the RC car is on its rounded loop at lap fraction `k`: corners are quarter circles, so it
 * turns smoothly, and `heading` follows the road.
 */
export function rcCarAt(o: RoomObject, k: number): { x: number; y: number; heading: number } {
  const x0 = o.x + 13;
  const y0 = o.y + 13;
  const w = o.w - 26;
  const h = o.h - 26;
  const r = Math.min(11, w / 2, h / 2);
  const straightX = w - 2 * r;
  const straightY = h - 2 * r;
  const arc = (Math.PI / 2) * r;
  const perimeter = 2 * (straightX + straightY) + 4 * arc;
  let d = (((k % 1) + 1) % 1) * perimeter;
  const corner = (cx: number, cy: number, start: number, s: number) => {
    const a = start + s / r;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, heading: a + Math.PI / 2 };
  };
  if (d < straightX) return { x: x0 + r + d, y: y0, heading: 0 };
  d -= straightX;
  if (d < arc) return corner(x0 + w - r, y0 + r, -Math.PI / 2, d);
  d -= arc;
  if (d < straightY) return { x: x0 + w, y: y0 + r + d, heading: Math.PI / 2 };
  d -= straightY;
  if (d < arc) return corner(x0 + w - r, y0 + h - r, 0, d);
  d -= arc;
  if (d < straightX) return { x: x0 + w - r - d, y: y0 + h, heading: Math.PI };
  d -= straightX;
  if (d < arc) return corner(x0 + r, y0 + h - r, Math.PI / 2, d);
  d -= arc;
  if (d < straightY) return { x: x0, y: y0 + h - r - d, heading: -Math.PI / 2 };
  d -= straightY;
  return corner(x0 + r, y0 + r, Math.PI, d);
}

export const RC_MS = 6_000;

/**
 * The RC car: it pulls away, drives two laps at speed and brakes to a stop (eased over the whole
 * run), its body leaning into the corners and its front wheels steering into them.
 */
export function drawRcCar(ctx: Ctx, o: RoomObject, now: number) {
  const since = sinceUse(o.id, now);
  const driving = since < RC_MS && !reduced();
  const k = driving ? easeInOutCubic(since / RC_MS) * 2 : 0;
  const car = rcCarAt(o, k);
  const ahead = rcCarAt(o, k + 0.02);
  let steer = ahead.heading - car.heading;
  steer = Math.atan2(Math.sin(steer), Math.cos(steer));
  const speed = driving ? Math.sin((since / RC_MS) * Math.PI) : 0;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(car.x + 1, car.y + 2, 7, 4.2, car.heading, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Wheels: the front pair turns with the road; tread marks blur with speed.
  for (const [wx, wy, front] of [
    [-4.2, -4, false],
    [4.2, -4, true],
    [-4.2, 4, false],
    [4.2, 4, true],
  ] as const) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(clamp01(Math.abs(steer) * 6) * Math.sign(steer) * 0.45);
    ctx.fillStyle = "#1b1b1f";
    round(ctx, -1.8, -1, 3.6, 2, 0.8);
    ctx.fillStyle = `rgba(160,160,170,${0.6 - speed * 0.5})`;
    ctx.fillRect(-0.3 + ((now / 30) % 2) * (speed > 0.1 ? 1 : 0) - 0.5, -1, 0.6, 2);
    ctx.restore();
  }
  // Body leans out of the turn a little.
  ctx.translate(0, -steer * 4 * speed);
  ctx.fillStyle = "#c63a2c";
  round(ctx, -6, -3.4, 12, 6.8, 2.6);
  ctx.fillStyle = "#ef6a52";
  round(ctx, -5.4, -3, 10.8, 3.2, 2);
  ctx.fillStyle = "#9fd3e8";
  round(ctx, -1, -2.4, 4, 4.8, 1.2);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillRect(-0.4, -2, 1.2, 1.6);
  ctx.fillStyle = "#ffe08a";
  circle(ctx, 5.6, -2, 0.6);
  circle(ctx, 5.6, 2, 0.6);
  ctx.restore();
}

/** The desk globe: flicked, it spins fast and slows under friction; idle, it turns very slowly. */
const globeSpin = spinState();

export function drawGlobe(ctx: Ctx, o: RoomObject, now: number) {
  const since = sinceUse(o.id, now) / 1000;
  const idle = clock(now) * 0.15;
  const spin = reduced() ? 0 : coast(globeSpin, since, 14, 0.35, 1.2).angle;
  const turn = idle + spin;
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2 - 3;
  const r = 7;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = "#3d84bb";
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = "#5bb06f";
  // Continents slide across, foreshortened toward the rim.
  for (let i = 0; i < 4; i++) {
    const lon = (turn * 0.5 + i * 1.6) % TAU;
    const s = Math.sin(lon);
    if (Math.cos(lon) < -0.2) continue;
    ctx.beginPath();
    ctx.ellipse(cx + s * r * 0.8, cy - 3 + i * 2.2, 2.6 * Math.max(0.25, Math.cos(lon)), 1.6, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,30,0.25)";
  ctx.beginPath();
  ctx.arc(cx + r * 0.5, cy + r * 0.4, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  circle(ctx, cx - 2.5, cy - 2.5, 1.8);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Hallway and cafe
// ---------------------------------------------------------------------------------------------

/** The mailbox flag springs up (with a little overshoot) or swings down. No gradients: tests draw it on a stub. */
export function drawMailFlag(ctx: Ctx, o: RoomObject, up: boolean, now: number) {
  const { g, dt } = gadget(`${o.id}:flag`, now);
  if (reduced() || dt === 0) g.a.x = up ? 1 : 0;
  else stepSpring(g.a, up ? 1 : 0, 220, 11, dt);
  const k = g.a.x;
  if (k < 0.02 && !up) return;
  const px = o.x + o.w + 1;
  const py = o.y + 16;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-Math.PI / 2 + (1 - k) * (Math.PI / 2));
  ctx.fillStyle = "#c9a227";
  ctx.fillRect(-0.8, -12, 1.6, 12);
  ctx.fillStyle = "#f2d06b";
  ctx.beginPath();
  ctx.roundRect(0.8, -12, 6, 4, 1);
  ctx.fill();
  ctx.restore();
}

/** A coin drops into the piggy's slot, squashing the piggy a touch as it lands. */
export function drawCoin(ctx: Ctx, o: RoomObject, now: number) {
  const since = sinceUse(o.id, now);
  if (since >= 700) return;
  const k = since / 450;
  const x = o.x + o.w / 2 - 1;
  if (k < 1) {
    const y = o.y - 14 + 14 * (k * k);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.abs(Math.cos(k * 9)) * 0.8 + 0.2, 1);
    ctx.fillStyle = "#e9b824";
    circle(ctx, 0, 0, 2.6);
    ctx.fillStyle = "#ffe08a";
    circle(ctx, -0.5, -0.5, 1.4);
    ctx.restore();
  } else {
    ctx.fillStyle = `rgba(255,236,150,${0.6 * (1 - (since - 450) / 250)})`;
    circle(ctx, x, o.y + 2, 3 + (since - 450) / 60);
  }
}

// ---------------------------------------------------------------------------------------------
// Garden
// ---------------------------------------------------------------------------------------------

/** The vane swings to where the wind points on a damped spring, overshooting gusts a little. */
export function drawVane(ctx: Ctx, o: RoomObject, target: number, now: number) {
  const { g, dt } = gadget(o.id, now);
  // Unwrap so it turns the short way.
  let goal = target;
  while (goal - g.a.x > Math.PI) goal -= TAU;
  while (goal - g.a.x < -Math.PI) goal += TAU;
  if (reduced() || dt === 0) g.a.x = goal;
  else stepSpring(g.a, goal + noise1(now / 1400, 5) * 0.12, 18, 3.2, dt);
  const cx = o.x + o.w / 2;
  const cy = o.y + 14;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.55);
  ctx.rotate(g.a.x);
  ctx.fillStyle = "#2b2b33";
  ctx.fillRect(-0.8, -13, 1.6, 20);
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(-4, -11);
  ctx.lineTo(4, -11);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1, 5);
  ctx.lineTo(-6, 11);
  ctx.lineTo(6, 11);
  ctx.lineTo(1, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The rubber duck bobs on the water, drifts, and spins with a wobble when squeezed. */
export function drawDuck(ctx: Ctx, o: RoomObject, now: number) {
  const t = clock(now);
  const since = sinceUse(o.id, now);
  const bob = Math.sin(t * 1.7) * 1 + noise1(t * 0.6, 3) * 0.5;
  const x = o.x + 4 + noise1(t / 9, 7) * 10;
  const squeeze = since < 500 ? Math.sin((since / 500) * Math.PI) : 0;
  const spin = since < 900 && !reduced() ? easeInOutCubic(since / 900) * TAU : 0;
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(x + 6, o.y + 12, 9 + Math.sin(t * 2) * 0.8, 2.5, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(x + 6, o.y + 8 + bob);
  ctx.rotate(Math.sin(spin) * 0.25 + noise1(t, 9) * 0.06);
  ctx.scale(1 + squeeze * 0.15, 1 - squeeze * 0.2);
  ctx.fillStyle = "#f2c230";
  ctx.beginPath();
  ctx.ellipse(0, 1, 6.5, 3.8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f7d64d";
  circle(ctx, 3.5, -3, 3.2);
  ctx.fillStyle = "#f08a24";
  ctx.beginPath();
  ctx.ellipse(7, -2.6, 2, 1, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1b1b1f";
  circle(ctx, 4.4, -3.8, 0.6);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  circle(ctx, 2, -4.5, 1);
  ctx.restore();
}

/** Herbs in the planter: leafy stems that grow per stage, sway, droop when wilted, and flower. */
export function drawHerbs(ctx: Ctx, o: RoomObject, stage: number, wilted: boolean, now: number) {
  const t = clock(now);
  const base = o.y + o.h * 0.4;
  for (let i = 0; i < 3; i++) {
    const px = o.x + 22 + i * 38;
    const height = 6 + stage * 5 + (i === 1 ? 3 : 0);
    const lean = wilted ? 0.7 : sway(t, i, 0.08, 3.2);
    const tipX = px + Math.sin(lean) * height;
    const tipY = base - Math.cos(lean) * height * (wilted ? 0.7 : 1);
    ctx.strokeStyle = wilted ? "#8a7a3a" : "#3f8f5a";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px, base);
    ctx.quadraticCurveTo(px, (base + tipY) / 2, tipX, tipY);
    ctx.stroke();
    ctx.fillStyle = wilted ? "#a8954a" : "#4fa66b";
    for (let l = 0; l < 2 + Math.min(stage, 3); l++) {
      const k = (l + 1) / (3 + Math.min(stage, 3));
      const lx = px + (tipX - px) * k;
      const ly = base + (tipY - base) * k;
      const side = l % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(lx + side * 3, ly + (wilted ? 2 : 0), 3, 1.5, side * (wilted ? 1.1 : 0.5) + lean, 0, TAU);
      ctx.fill();
    }
    if (stage >= 4 && !wilted) {
      ctx.fillStyle = i === 1 ? "#f2d06b" : "#e879a8";
      for (let f = 0; f < 5; f++)
        circle(ctx, tipX + Math.cos((f * TAU) / 5) * 1.6, tipY + Math.sin((f * TAU) / 5) * 1.6, 1.1);
      ctx.fillStyle = "#fff6c4";
      circle(ctx, tipX, tipY, 0.8);
    }
  }
}

/** The office fern: arching fronds of little leaflets that sway, perk up when talked to, rustle in the fan. */
export function drawFern(ctx: Ctx, o: RoomObject, now: number, wind: number) {
  const t = clock(now);
  const happy = sinceUse(o.id, now) < 1_400 && !reduced() ? Math.sin((sinceUse(o.id, now) / 1400) * Math.PI) : 0;
  const cx = o.x + o.w / 2;
  const by = o.y + o.h - 24;
  const FRONDS = 7;
  for (let f = 0; f < FRONDS; f++) {
    const spread = (f / (FRONDS - 1) - 0.5) * 2.4;
    const len = 30 + ((f * 7) % 5) * 3;
    const angle = spread + sway(t, f, 0.06 + wind * 0.12, 3.5) + flutter(t, f, wind) * 0.15 - happy * spread * 0.2;
    ctx.fillStyle = f % 2 ? "#3f8f5a" : "#2f7d4a";
    ctx.beginPath();
    for (let s = 1; s <= 7; s++) {
      const k = s / 7;
      // Fronds arch out and droop toward the tip.
      const bend = angle * (0.6 + k * 0.5);
      const x = cx + Math.sin(bend) * len * k;
      const y = by - Math.cos(bend) * len * k + k * k * 10;
      const size = 3.4 * (1 - k * 0.6);
      // One leaflet pair as a single rotated ellipse across the frond; one fill per frond.
      ctx.moveTo(x + Math.cos(bend) * size, y + Math.sin(bend) * size);
      ctx.ellipse(x, y, size, size * 0.5, bend, 0, TAU);
    }
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------------------------
// Desk gadgets
// ---------------------------------------------------------------------------------------------

const blob: Blob = { x: 0, y: 0, r: 0 };
const blobs = new Float32Array(9);

/** The lava lamp: wax blobs rise, merge and fall inside a glowing tapered glass. */
export function drawLavaLamp(ctx: Ctx, o: RoomObject, now: number) {
  const t = clock(now);
  const cx = o.x + o.w / 2;
  const top = o.y + 2.4;
  const bottom = o.y + o.h - 6;
  const h = bottom - top;
  // Glow on the desk.
  ctx.fillStyle = "rgba(255,120,90,0.14)";
  ctx.beginPath();
  ctx.ellipse(cx, bottom + 2, 9, 4, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 2, top);
  ctx.lineTo(cx + 2, top);
  ctx.lineTo(cx + 3.6, bottom);
  ctx.lineTo(cx - 3.6, bottom);
  ctx.closePath();
  ctx.fillStyle = "#5a2a5e";
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = "rgba(255,150,120,0.18)";
  ctx.fillRect(cx - 4, bottom - h * 0.4, 8, h * 0.4);
  ctx.fillStyle = "#ff7a59";
  for (let i = 0; i < 3; i++) {
    lavaBlob(blob, i, t, 1);
    const x = cx + (blob.x - 0.5) * 5;
    const y = top + blob.y * h;
    const r = blob.r * 7;
    blobs[i * 3] = x;
    blobs[i * 3 + 1] = y;
    blobs[i * 3 + 2] = r;
    ctx.beginPath();
    // Stretched as it moves: taller than wide.
    ctx.ellipse(x, y, r, r * 1.25, 0, 0, TAU);
    ctx.fill();
  }
  // A neck where two blobs are close, so they merge rather than overlap.
  for (let i = 0; i < 3; i++)
    for (let j = i + 1; j < 3; j++) {
      const dx = blobs[j * 3]! - blobs[i * 3]!;
      const dy = blobs[j * 3 + 1]! - blobs[i * 3 + 1]!;
      const reach = (blobs[i * 3 + 2]! + blobs[j * 3 + 2]!) * 1.5;
      if (dx * dx + dy * dy > reach * reach) continue;
      const w = Math.min(blobs[i * 3 + 2]!, blobs[j * 3 + 2]!) * 0.9;
      ctx.lineWidth = w;
      ctx.strokeStyle = "#ff7a59";
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(blobs[i * 3]!, blobs[i * 3 + 1]!);
      ctx.lineTo(blobs[j * 3]!, blobs[j * 3 + 1]!);
      ctx.stroke();
    }
  ctx.fillStyle = "rgba(255,230,210,0.35)";
  ctx.fillRect(cx - 2.6, top, 1, h);
  ctx.restore();
}

const balls = new Float32Array(5);

/** Newton's cradle: the end balls take turns, energy passing through the row and dying away. */
export function drawNewton(ctx: Ctx, o: RoomObject, now: number) {
  const since = sinceUse(o.id, now) / 1000;
  cradle(balls, reduced() ? 0 : since, 0.7, 0.75, 7);
  const n = balls.length;
  const spacing = (o.w - 5) / n;
  const pivotY = o.y + 1;
  const len = o.h - 8;
  for (let i = 0; i < n; i++) {
    const px = o.x + 2.5 + spacing * (i + 0.5);
    const a = balls[i]!;
    const bx = px + Math.sin(a) * len;
    const by = pivotY + Math.cos(a) * len;
    ctx.strokeStyle = "rgba(200,206,212,0.9)";
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(px - 0.8, pivotY);
    ctx.lineTo(bx, by);
    ctx.lineTo(px + 0.8, pivotY);
    ctx.stroke();
    ctx.fillStyle = "#8d959c";
    circle(ctx, bx, by, spacing * 0.48);
    ctx.fillStyle = "#e3e7ea";
    circle(ctx, bx - 0.3, by - 0.3, spacing * 0.34);
    ctx.fillStyle = "#ffffff";
    circle(ctx, bx - 0.5, by - 0.6, spacing * 0.12);
  }
}

const spinner = spinState();

/** The fidget spinner: flicked to speed, it coasts and slows by friction; blurred while fast. */
export function drawSpinner(ctx: Ctx, o: RoomObject, now: number) {
  const since = sinceUse(o.id, now) / 1000;
  if (reduced()) {
    spinner.angle = 0.3;
    spinner.speed = 0;
  } else coast(spinner, since, 60, 0.3, 2.5);
  const angle = spinner.angle + 0.3;
  const blur = clamp01(spinner.speed / 30);
  ctx.save();
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
  if (blur > 0.05) {
    ctx.fillStyle = `rgba(56,163,216,${0.35 * blur})`;
    circle(ctx, 0, 0, 6.8);
  }
  ctx.rotate(angle);
  ctx.globalAlpha = 1 - blur * 0.7;
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3;
    ctx.fillStyle = "#2a8cc4";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - 0.5) * 3, Math.sin(a - 0.5) * 3);
    ctx.lineTo(Math.cos(a) * 4.5, Math.sin(a) * 4.5);
    ctx.lineTo(Math.cos(a + 0.5) * 3, Math.sin(a + 0.5) * 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#38a3d8";
    circle(ctx, Math.cos(a) * 4.5, Math.sin(a) * 4.5, 2.2);
    ctx.fillStyle = "#c4cad0";
    circle(ctx, Math.cos(a) * 4.5, Math.sin(a) * 4.5, 1.1);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#1b1f27";
  circle(ctx, 0, 0, 1.8);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  circle(ctx, -0.5, -0.5, 0.6);
  ctx.restore();
}

const flake: Flake = { x: 0, y: 0, settled: 0 };

/** The snow globe: shaken, flakes swirl up and drift down to settle; settled snow stays on the floor. */
export function drawSnowGlobe(ctx: Ctx, o: RoomObject, now: number) {
  const since = sinceUse(o.id, now) / 1000;
  const t = reduced() ? 60 : since;
  const cx = o.x + o.w / 2;
  const cy = o.y + (o.h - 5) / 2 + 0.5;
  const r = Math.min(o.w / 2 - 1, (o.h - 5) / 2);
  if (t > 20) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.3, 0, TAU);
  ctx.clip();
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 14; i++) {
    snowFlake(flake, i, t, 2);
    if (flake.settled >= 1) continue;
    ctx.globalAlpha = 0.9 - flake.settled * 0.5;
    circle(ctx, cx - r + flake.x * r * 2, cy - r + flake.y * r * 2, 0.45);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * The radio: the dial glows, EQ bars move with eased levels, a note floats up now and then.
 * `paused`: the dial dims, the bars freeze where they were and the note sits faint and still.
 */
export function drawRadio(ctx: Ctx, o: RoomObject, on: boolean, now: number, paused = false) {
  const { g, dt } = gadget(o.id, now);
  smoothDamp(g.a, on ? (paused ? 0.55 : 1) : 0, 0.25, reduced() ? 1 : dt);
  const level = g.a.x;
  // `mark` holds the clock the bars froze at while paused.
  if (!paused) g.mark = -Infinity;
  else if (g.mark === -Infinity) g.mark = clock(now);
  if (level < 0.02) return;
  const t = paused ? g.mark : clock(now);
  ctx.globalAlpha = level;
  ctx.fillStyle = "rgba(255,226,140,0.5)";
  ctx.fillRect(o.x + o.w * 0.58, o.y + 6.5, o.w * 0.34, 3.2);
  ctx.fillStyle = "#3fe08e";
  for (let i = 0; i < 3; i++) {
    const h = reduced() ? 2.5 : 1 + (0.5 + 0.5 * noise1(t * 4 + i * 5, 11)) * 4;
    ctx.fillRect(o.x + o.w * 0.6 + i * 1.8, o.y + o.h - 2.5 - h, 1.2, h);
  }
  if (paused) {
    ctx.globalAlpha = level * 0.4;
    ctx.fillStyle = "#f2d06b";
    ctx.font = "6px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♪", o.x + o.w / 2, o.y - 3);
  } else if (!reduced()) {
    const k = (t / 2.4) % 1;
    ctx.globalAlpha = level * Math.sin(k * Math.PI);
    ctx.fillStyle = "#f2d06b";
    ctx.font = "6px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♪", o.x + o.w / 2 + Math.sin(k * 6) * 2.5, o.y - 2 - k * 10);
  }
  ctx.globalAlpha = 1;
}

/** The mini plant: a few round leaves that lift in the light and droop, eased, in the dark. */
export function drawMiniPlant(ctx: Ctx, o: RoomObject, dark: boolean, now: number) {
  const { g, dt } = gadget(o.id, now);
  if (reduced() || dt === 0) g.a.x = dark ? 1 : 0;
  else smoothDamp(g.a, dark ? 1 : 0, 1.6, dt);
  const droop = g.a.x;
  const t = clock(now);
  const cx = o.x + o.w / 2;
  const by = o.y + o.h - 7.5;
  ctx.fillStyle = droop > 0.5 ? "#6f8f4a" : "#4fa66b";
  for (let i = 0; i < 5; i++) {
    const spread = (i / 4 - 0.5) * 1.8;
    const a = spread * (1 + droop * 0.9) + sway(t, i, 0.05, 4);
    const len = 6 + (i % 2) * 2 - droop * 1.5;
    const x = cx + Math.sin(a) * len;
    const y = by - Math.cos(a) * len + droop * 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 2.4, 1.5, a, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  circle(ctx, cx - 1, by - 6 + droop * 3, 1);
}

/** A standby LED that breathes (the keyboard's power light, the TV's). */
export function drawLed(ctx: Ctx, x: number, y: number, colour: string, now: number, seed = 0) {
  ctx.fillStyle = colour;
  ctx.globalAlpha = reduced() ? 0.9 : 0.35 + 0.65 * breathe(now / 1000, 3.2, seed);
  circle(ctx, x, y, 0.8);
  ctx.globalAlpha = 1;
}
