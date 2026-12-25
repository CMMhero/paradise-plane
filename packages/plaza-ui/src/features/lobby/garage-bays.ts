import { FLIP_BACK, GARAGE_BAYS, leftOn, type RoomObject } from "@plaza/contracts";
import { celShadow } from "./cel";
import {
  chargeAt,
  LANCE_SPAN,
  LIFT_PRESS,
  LIFT_TRAVEL_MS,
  lanceAt,
  liftAt,
  PLUG,
  UNPLUG,
  WASH,
  washAt,
  type Washing,
} from "./garage-beats";
import { heldHands } from "./item-rig";
import { burst, clack, click, thud, tone, whoosh } from "./item-sound";
import { canvasFont, FALLBACK_FONT } from "./lobby-font";
import { ranFor } from "./machine-beats";
import { clamp01, easeOutCubic, hash1, lerp, smoothstep } from "./procedural";
import { CHARGER, LIFT, WASHER } from "./room-art-garage";
import type { Box, Paint } from "./room-art-kit";
import { registerStation, type Session, type Station } from "./stations";
import { CAR, carShape, CHARGE_PORT, placed, type CarLook, type CarShape } from "./vehicle-art";
import { drawCar, putSprite, spriteScale, vehicleSprite } from "./vehicles-draw";
import { mine, playCues, reach, useOf, type Cue } from "./world-machines";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";
import { over as overObject, playFrame, say } from "./world-play";

/**
 * The live side of the garage's working corners (contracts lobby-garage.ts): the electric car and its
 * cable, the car being washed, the lift and the car on it. Everything is worked out from the shared
 * use (garage-beats.ts), like the pretend machines (world-machines.ts): the same for everyone, joined
 * halfway by whoever walks in, nothing stored. Cars, dirt, foam and shine are sprites
 * (vehicles-draw.ts); a frame copies those and adds a few strokes. Still art: room-art-garage.ts.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
const TAU = Math.PI * 2;
const { charge, wash, lift } = GARAGE_BAYS;
const still = () => playFrame()?.reducedMotion ?? false;

/** What stands in each bay. */
const ELECTRIC: CarLook = { shape: "hatch", colour: "#e9f3f2", roof: "#2b2f36", electric: true };
const WASHED: CarLook = { shape: "sedan", colour: "#cf3036" };
const RAISED: CarLook = { shape: "hatch", colour: "#2f6fb5" };

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
};
const slot = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
};
/** A cable or hose hanging between two points: a dark line and a light one along its top. */
function hose(ctx: Ctx, a: Point, b: Point, sag: number, width: number, dark: string, pale: string) {
  const mx = (a.x + b.x) / 2;
  const my = Math.max(a.y, b.y) + sag;
  ctx.lineCap = "round";
  for (const [colour, w, dy] of [
    [dark, width, 0],
    [pale, width * 0.34, -width * 0.2],
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y + dy);
    ctx.quadraticCurveTo(mx, my + dy, b.x, b.y + dy);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// The charger
// ---------------------------------------------------------------------------------------------

const from = (at: Point, d: Point): Point => ({ x: at.x + d.x, y: at.y + d.y });
const HOLSTER = from(charge.post, CHARGER.holster);
const HOSE = from(charge.post, CHARGER.hose);
const PORT = from(charge.car, CHARGE_PORT);
/** Off its holster the plug swings out to the front on its way over. */
const OUT = { x: (HOLSTER.x + PORT.x) / 2, y: 378 };
const plugged: Point = { x: 0, y: 0 };
/** Where the plug is `k` of the way from its holster to the car. */
export function plugAt(k: number): Point {
  const u = 1 - k;
  plugged.x = u * u * HOLSTER.x + 2 * u * k * OUT.x + k * k * PORT.x;
  plugged.y = u * u * HOLSTER.y + 2 * u * k * OUT.y + k * k * PORT.y;
  return plugged;
}

const spark: Cue[1] = (loud) => {
  tone(loud, 520, 0.14, { to: 780, type: "triangle", vol: 0.1 });
  tone(loud, 1_040, 0.24, { type: "triangle", vol: 0.09, delay: 0.13 });
};
const plugCues: readonly Cue[] = [
  [PLUG.take, (loud) => click(loud, 0.8)],
  [PLUG.over + 60, (loud) => clack(loud, 0.6)],
  [PLUG.in, (loud) => thud(loud, 0.7)],
  [PLUG.on, spark],
  [PLUG.on + 60, (_l, o, _by, now) => say("Charging", overObject(o), 2_200, now)],
];
const unplugCues: readonly Cue[] = [
  [UNPLUG.grab, (loud) => tone(loud, 780, 0.18, { to: 420, type: "triangle", vol: 0.09 })],
  [UNPLUG.out, (loud) => clack(loud, 0.7)],
  [UNPLUG.home, (loud) => click(loud, 1)],
];

let percentAt = -1;
let percent = "";
const drawCharger: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  ctx.imageSmoothingEnabled = true;
  const use = useOf(o);
  if (use && use.until > now)
    playCues(o, use, ranFor(o.kind, use, now), use.choice === FLIP_BACK ? unplugCues : plugCues, now);
  const { plug, on, level } = chargeAt(use, now);
  const calm = still();
  const pulse = calm ? 1 : 0.72 + 0.28 * Math.sin(now / 420);
  const { x, y } = charge.car;
  celShadow(ctx, x, y - 1, CAR.hatch.half + 10, 11, 0.24, 40);
  ctx.save();
  ctx.translate(x, y);
  drawCar(ctx, ELECTRIC, 1);
  if (on > 0) {
    // Its nose light breathes while it fills.
    ctx.globalAlpha = on * (0.35 + 0.5 * pulse);
    slot(ctx, CAR.hatch.half - 18, -35.8, 16, 3.4, 1.7, "#63f0c0");
    ctx.globalAlpha = 0.14 * on * pulse;
    oval(ctx, CAR.hatch.half - 9, -34, 15, 9, "#63f0c0");
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // The charger's screen and light bar.
  const s = from(charge.post, CHARGER.screen);
  const b = from(charge.post, CHARGER.bar);
  slot(ctx, b.x, b.y, CHARGER.bar.w, CHARGER.bar.h, 1.5, on > 0.5 ? "#4fe08f" : "#63d2f7");
  if (on > 0.5 && !calm) {
    const run = (((now / 1_500) % 1) + 1) % 1;
    slot(ctx, b.x + run * (CHARGER.bar.w - 5), b.y, 5, CHARGER.bar.h, 1.5, "#e2ffee");
  }
  const cells = 4;
  const lit = on > 0 ? level * cells : 0;
  for (let i = 0; i < cells; i++) {
    const k = clamp01(lit - i);
    ctx.globalAlpha = k <= 0 ? 0.25 : k < 1 && !calm ? 0.45 + 0.55 * pulse : 1;
    slot(ctx, s.x + 1.6 + i * 3.3, s.y + 7.4, 2.7, 3.2, 0.6, on > 0 ? "#4fe08f" : "#63d2f7");
  }
  ctx.globalAlpha = 1;
  const full = Math.round(level * 100);
  if (full !== percentAt) {
    percentAt = full;
    percent = `${full}%`;
  }
  ctx.font = canvasFont(playFrame()?.font ?? FALLBACK_FONT, 5.4, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = on > 0 ? "#d8ffe9" : "#bfe9f8";
  ctx.fillText(on > 0 ? percent : "Plug in", s.x + CHARGER.screen.w / 2, s.y + 3.9, CHARGER.screen.w - 1);
  drawCable(ctx, plug);
};

/** The cable and its plug. */
function drawCable(ctx: Ctx, k: number) {
  const at = plugAt(k);
  hose(ctx, HOSE, at, lerp(9, 17, k), 3.4, "#1f2329", "#4d5661");
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(lerp(1.45, 0.06, smoothstep(k * 1.6)));
  slot(ctx, -9, -2.6, 9, 5.2, 2, "#2b3038");
  slot(ctx, -8, -2, 7, 1.7, 0.8, "#59636e");
  slot(ctx, -1, -3.2, 4, 6.4, 1.6, "#39a98f");
  ctx.restore();
}

/** Close in front of the bumper: the arm reaches the socket from there. */
const CABLE_Y = 404;
const cable: Station = {
  spots: () => [{ x: HOLSTER.x - 13, y: CABLE_Y }],
  mountMs: 460,
  leaveMs: 320,
  tagBelow: true,
  pose(p, s, _rig, b) {
    const run = mine(s, b.now);
    if (!run) return;
    const back = run.use.choice === FLIP_BACK;
    const { ms } = run;
    const k = back
      ? 1 - smoothstep(clamp01((ms - UNPLUG.out) / (UNPLUG.home - UNPLUG.out)))
      : smoothstep(clamp01((ms - PLUG.take) / (PLUG.over - PLUG.take)));
    const at = plugAt(k);
    p.facing = "up";
    p.walks = true;
    p.x = at.x - 13;
    p.y = CABLE_Y;
    // Up on the toes for the car's socket.
    if (!b.still) p.lift = 3 * k;
    const grab = back ? UNPLUG.grab : PLUG.take;
    const done = back ? UNPLUG.home : PLUG.in;
    // Pushing it home, and a tug to get it out.
    const push = back ? 0 : Math.sin(clamp01((ms - PLUG.over) / (PLUG.in - PLUG.over)) * Math.PI) * 2.4;
    const x = at.x - 5 + push;
    const y = at.y + 2;
    reach(
      p,
      [
        { t: 120, x: 0, y: 0, rest: true },
        { t: grab, x, y },
        { t: done + 140, x, y },
        { t: done + 620, x: 0, y: 0, rest: true },
      ],
      ms,
    );
  },
  ends: (use) => (use.choice === FLIP_BACK ? UNPLUG.home : PLUG.in) + 700,
};

// ---------------------------------------------------------------------------------------------
// The wash
// ---------------------------------------------------------------------------------------------

const REST_AT = from(wash.washer, WASHER.rest);
const WASH_HOSE = from(wash.washer, WASHER.hose);
const { half: LONG, top: HIGH } = CAR.sedan;
const SKIN: Box = { x: -LONG - 6, y: -HIGH - 9, w: LONG * 2 + 12, h: HIGH + 12 };

/** Splashes low down and dust over the rest, inside the car's outline. */
function paintDirt(p: Paint, shape: CarShape) {
  p.clip(carShape(shape), () => {
    p.rect(-LONG, -HIGH, LONG * 2, HIGH, "rgba(150,122,84,0.26)");
    for (let i = 0; i < 26; i++) {
      const x = -LONG + (i + hash1(i, 3)) * ((LONG * 2) / 26);
      p.ellipse(x, -15, 6 + hash1(i, 5) * 5, 5 + hash1(i, 7) * 9, "#8a6d45");
      p.ellipse(x + 3, -15, 4 + hash1(i, 9) * 4, 3 + hash1(i, 11) * 6, "#6f5534");
    }
    for (let i = 0; i < 34; i++)
      p.ellipse(
        -LONG + hash1(i, 13) * LONG * 2,
        -22 - hash1(i, 15) * 24,
        0.9 + hash1(i, 17) * 1.7,
        0.8 + hash1(i, 19) * 1.2,
        i % 3 ? "#8a6d45" : "#a58a60",
      );
  });
}
/** A thick coat of foam, a little proud of the car, dripping off its sides. */
function paintFoam(p: Paint) {
  const blob = (i: number, y: number, r: number, colour: string) =>
    p.ellipse(-LONG + 5 + hash1(i, 23) * (LONG * 2 - 10), y, r, r * 0.92, colour);
  p.clip(carShape("sedan"), () => {
    p.rect(-LONG, -HIGH, LONG * 2, HIGH - 12, "#e3eef6");
    for (let i = 0; i < 90; i++) blob(i, -18 - hash1(i, 29) * 46, 4 + hash1(i, 31) * 5, i % 3 ? "#f7fbfe" : "#d3e3ef");
  });
  // Lumps along the roof line and bonnet, runs down the sides.
  for (let i = 0; i <= 40; i++) {
    const x = -LONG + 4 + (i / 40) * (LONG * 2 - 8);
    p.ellipse(x, roofLine(x) + 1.4, 4.6 + hash1(i, 37) * 2.4, 3.8 + hash1(i, 41) * 1.8, "#d3e3ef");
    p.ellipse(x - 0.8, roofLine(x) + 0.2, 4 + hash1(i, 37) * 2.2, 3.2 + hash1(i, 41) * 1.6, "#ffffff");
  }
  for (let i = 0; i < 13; i++) {
    const x = -LONG + 12 + i * 14.4;
    p.box(x, -24, 5, 7 + hash1(i, 43) * 9, "#f7fbfe", 2.4);
  }
}
/** The top of the sedan's outline at `x`, near enough for foam. */
const ROOF = [
  [-97, -36],
  [-88, -45],
  [-68, -48],
  [-50, -58],
  [-32, -66],
  [-8, -68.4],
  [13, -66.6],
  [28, -60],
  [47, -48.6],
  [74, -44],
  [88, -38],
  [97, -28],
] as const;
export function roofLine(x: number): number {
  for (let i = 1; i < ROOF.length; i++) {
    const [bx, by] = ROOF[i]!;
    if (x > bx) continue;
    const [ax, ay] = ROOF[i - 1]!;
    return lerp(ay, by, clamp01((x - ax) / (bx - ax)));
  }
  return ROOF.at(-1)![1];
}
/** What a clean car has over a dull one: the sky along its roof and shoulder, bands across its doors. */
function paintShine(p: Paint) {
  const band = (x: number, w: number, a: number) =>
    p.shape({ x: x - 24, y: -HIGH, w: w + 48, h: HIGH }, `rgba(255,255,255,${a})`, (c) => {
      c.moveTo(x + 18, -HIGH);
      c.lineTo(x + 18 + w, -HIGH);
      c.lineTo(x - 14 + w, -12);
      c.lineTo(x - 14, -12);
      c.closePath();
    });
  p.clip(carShape("sedan"), () => {
    band(-76, 11, 0.4);
    band(-59, 4, 0.36);
    band(20, 15, 0.4);
    band(41, 4.5, 0.36);
    p.stroke("rgba(255,255,255,0.85)", 1.8, (c) => {
      c.moveTo(-90, -42.4);
      c.lineTo(-64, -45);
      c.moveTo(-40, -61);
      c.quadraticCurveTo(-10, -66.4, 12, -63.6);
      c.moveTo(52, -45);
      c.quadraticCurveTo(76, -42, 88, -35);
    });
    p.stroke("rgba(255,255,255,0.7)", 1.4, (c) => {
      c.moveTo(-92, -31);
      c.lineTo(90, -29);
    });
  });
}

/** Copies the part of the car's overlay `key` that lies `a`..`b` along it (0 tail .. 1 nose). */
function overlay(ctx: Ctx, key: string, paint: (p: Paint) => void, scale: number, a: number, b: number, alpha: number) {
  if (b - a <= 0.001 || alpha <= 0.01) return;
  const s = vehicleSprite(key, SKIN, scale, 1, paint);
  if (!s) return;
  ctx.globalAlpha = alpha;
  if (a <= 0 && b >= 1) putSprite(ctx, s);
  else {
    ctx.save();
    ctx.beginPath();
    ctx.rect(s.x + s.w * a, s.y, s.w * (b - a), s.h);
    ctx.clip();
    putSprite(ctx, s);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
const alongSkin = (k: number) => SKIN.x + SKIN.w * k;

const STARS = [
  [-70, -47],
  [-24, -66],
  [31, -57],
  [78, -42],
  [-3, -32],
] as const;
function star(ctx: Ctx, x: number, y: number, r: number) {
  if (r < 0.3) return;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r * 0.72, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r * 0.72, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

const washCues: readonly Cue[] = [
  [WASH.take, (loud) => clack(loud, 0.6)],
  [WASH.foam, (loud) => burst(loud, 900, (WASH.foamed - WASH.foam) / 1000, 0.07, { to: 1_300, q: 0.7 })],
  [WASH.foamed + 220, (loud) => click(loud, 0.8)],
  [WASH.rinse, (loud) => burst(loud, 2_600, (WASH.rinsed - WASH.rinse) / 1000, 0.09, { to: 3_100, q: 0.5 })],
  [WASH.shine, (loud) => whoosh(loud, 0.5)],
  [
    WASH.shine + 420,
    (loud) => {
      for (const [i, f] of [1_320, 1_760, 2_640].entries())
        tone(loud, f, 0.22, { type: "triangle", vol: 0.07, delay: i * 0.09 });
    },
  ],
  [WASH.shine + 480, (_l, o, _by, now) => say("Good as new", overObject(o), 2_400, now)],
  [WASH.put, (loud) => clack(loud, 0.8)],
];

/** Suds and water on the floor, running to the drain. */
function wetFloor(ctx: Ctx, w: Washing, now: number, calm: boolean) {
  if (w.wet <= 0) return;
  const { x, y } = wash.car;
  ctx.globalAlpha = 0.5 * w.wet;
  oval(ctx, x - 6, y + 4, 92 * (0.7 + 0.3 * w.wet), 9.5, "#a9d8ee");
  oval(ctx, x + 40, y + 9, 38 * w.wet, 4.4, "#a9d8ee");
  ctx.globalAlpha = 0.55 * w.wet;
  oval(ctx, x - 40, y + 1.6, 26, 2, "#e4f6fd");
  if (w.ms !== null) {
    const suds = w.ms > WASH.foam + 500 && w.ms < WASH.rinsed + 900;
    if (suds)
      for (let i = 0; i < 12; i++) {
        const u = calm ? hash1(i, 3) : (((now / 2_400 + hash1(i, 3)) % 1) + 1) % 1;
        const fx = x - 84 + i * 15;
        ctx.globalAlpha = 0.9 * Math.sin(u * Math.PI);
        oval(ctx, fx + Math.sin(i * 2) * 4, y + 1 + u * 9, 4 - u * 2, 2.3 - u, "#ffffff");
      }
  }
  ctx.globalAlpha = 1;
}

const drawWash: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  ctx.imageSmoothingEnabled = true;
  const use = useOf(o);
  const w = washAt(use, now);
  if (use && w.ms !== null) playCues(o, use, w.ms, washCues, now);
  const calm = still();
  const { x, y } = wash.car;
  wetFloor(ctx, w, now, calm);
  celShadow(ctx, x, y - 1, LONG + 10, 11, 0.24, 40);
  ctx.save();
  ctx.translate(x, y);
  drawCar(ctx, WASHED, 1, 0, 0, (scale) => {
    overlay(ctx, "dirt", (p) => paintDirt(p, "sedan"), scale, w.dirtFrom, 1, w.dirt);
    overlay(ctx, "shine", paintShine, scale, 0, 1, w.shine);
    overlay(ctx, "foam", paintFoam, scale, 0, w.foam, 1);
    // The foam's edge is a heap, not a cut.
    if (w.foam > 0.02 && w.foam < 0.99) {
      const ex = alongSkin(w.foam);
      const top = roofLine(ex);
      for (let i = 0; i < 7; i++) {
        const fy = lerp(top, -18, i / 6);
        oval(ctx, ex + Math.sin(i * 2.1) * 2.4, fy, 5.4, 5, i % 2 ? "#ffffff" : "#e3eef6");
      }
    }
  });
  if (w.shine > 0) {
    const ms = w.ms;
    // One gleam runs over it as it comes clean, then it twinkles.
    ctx.fillStyle = "#ffffff";
    for (const [i, [sx, sy]] of STARS.entries()) {
      const beat = calm ? 0.6 : Math.max(0, Math.sin(now / 640 + i * 1.9)) ** 6;
      const first = ms !== null ? Math.sin(clamp01((ms - WASH.shine - i * 170) / 760) * Math.PI) * 1.5 : 0;
      star(ctx, sx, sy, 8 * w.shine * Math.max(beat, first));
    }
  }
  ctx.restore();
  // The lance rests on the washer unless someone has it (`washing` draws it in their hand).
  if (w.ms === null || w.ms < WASH.take || w.ms > WASH.put) {
    washHose(ctx, REST_AT.x, REST_AT.y);
    drawLance(ctx, REST_AT.x, REST_AT.y, 1.1, 0, null, now);
  }
};

const grip: Point = { x: 0, y: 0 };
/** The hose from the washer to the lance's grip at (`x`, `y`). */
function washHose(ctx: Ctx, x: number, y: number) {
  grip.x = x;
  grip.y = y + 3;
  hose(ctx, WASH_HOSE, grip, 14, 3, "#1f2329", "#4d5661");
}
/** The lance held at (`x`, `y`), turned by `turn`. */
function drawLance(ctx: Ctx, x: number, y: number, turn: number, flow: 0 | 1 | 2, hit: Point | null, now: number) {
  const c = Math.cos(turn);
  const s = -Math.sin(turn);
  const tip = 21;
  if (flow && hit) jet(ctx, x + c * tip, y + s * tip, hit, flow, now);
  ctx.lineCap = "round";
  for (const [colour, w, d] of [
    ["#23272d", 4, 9],
    ["#8b949d", 2, tip],
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x - c * 3, y - s * 3);
    ctx.lineTo(x + c * d, y + s * d);
    ctx.stroke();
  }
  oval(ctx, x + c * tip, y + s * tip, 1.9, 1.9, "#e9b824");
}

/** The fan of foam or water from the lance's tip to where it lands, and the spray off the car. */
function jet(ctx: Ctx, x: number, y: number, hit: Point, flow: 1 | 2, now: number) {
  const calm = still();
  const wide = flow === 1 ? 11 : 9;
  ctx.fillStyle = flow === 1 ? "rgba(255,255,255,0.72)" : "rgba(176,224,246,0.6)";
  ctx.beginPath();
  ctx.moveTo(x - 1, y);
  ctx.lineTo(hit.x - wide * 0.6, hit.y - wide);
  ctx.lineTo(hit.x + wide * 0.6, hit.y + wide);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(hit.x, hit.y - wide * 0.3);
  ctx.moveTo(x, y);
  ctx.lineTo(hit.x + 1.6, hit.y + wide * 0.5);
  ctx.stroke();
  const n = flow === 1 ? 9 : 14;
  for (let i = 0; i < n; i++) {
    const u = calm ? hash1(i, 5) : (((now / 420 + hash1(i, 5)) % 1) + 1) % 1;
    const a = -Math.PI * (0.08 + 0.84 * hash1(i, 7));
    const far = (flow === 1 ? 14 : 25) * (0.5 + 0.5 * hash1(i, 9)) * easeOutCubic(u);
    ctx.globalAlpha = 1 - u;
    oval(
      ctx,
      hit.x + Math.cos(a) * far,
      hit.y + Math.sin(a) * far + u * u * 14,
      flow === 1 ? 2.8 - u : 1.7 - u * 0.7,
      flow === 1 ? 2.5 - u : 1.9 - u * 0.7,
      flow === 1 ? "#ffffff" : i % 3 ? "#bfe6f7" : "#ffffff",
    );
  }
  ctx.globalAlpha = 1;
}

/** Where the lance's stream lands on the car, in the room. */
const hitAt: Point = { x: 0, y: 0 };
function landing(at: number, now: number): Point {
  const x = alongSkin(clamp01(at));
  // It works up and down the side as it goes along.
  const k = still() ? 0.5 : 0.5 + 0.5 * Math.sin(now / 210);
  hitAt.x = wash.car.x + x;
  hitAt.y = wash.car.y + lerp(roofLine(x) + 6, -32, k);
  return hitAt;
}

const WASH_Y = 716;
/** Where they stand with the stream `at` along the car: two steps behind it, so the head is clear of it. */
const washerX = (at: number) => lerp(LANCE_SPAN[0], LANCE_SPAN[1], at);
const left: Point = { x: 0, y: 0 };
const right: Point = { x: 14, y: -25 };
/** ms into their wash while the lance is in their hand, else null. */
function lanceMs(s: Session, now: number): number | null {
  const ms = mine(s, now)?.ms ?? -1;
  return ms < WASH.take || ms > WASH.put ? null : ms;
}
const washing: Station = {
  spots: () => [{ x: REST_AT.x - 13, y: WASH_Y }],
  mountMs: 460,
  leaveMs: 320,
  tagBelow: true,
  pose(p, s, _rig, b) {
    const run = mine(s, b.now);
    if (!run) return;
    const { ms } = run;
    const { at } = lanceAt(ms);
    const start = REST_AT.x - 13;
    const go = smoothstep(clamp01((ms - WASH.take) / (WASH.foam - WASH.take)));
    const home = smoothstep(clamp01((ms - WASH.shine - 700) / (WASH.put - WASH.shine - 800)));
    p.facing = "up";
    p.walks = true;
    p.x = lerp(lerp(start, washerX(at), go), start, home);
    p.y = WASH_Y;
    const x = p.x + 14;
    const y = WASH_Y - 25;
    reach(
      p,
      [
        { t: 100, x: 0, y: 0, rest: true },
        { t: WASH.take, x: REST_AT.x, y: REST_AT.y },
        { t: WASH.foam, x, y },
        { t: WASH.put - 500, x, y },
        { t: WASH.put, x: REST_AT.x, y: REST_AT.y },
        { t: WASH.put + 460, x: 0, y: 0, rest: true },
      ],
      ms,
    );
  },
  // The hose trails behind them, to where the hand was a frame ago.
  under(ctx, s, _rig, b) {
    if (lanceMs(s, b.now) !== null) washHose(ctx, s.pose.x + right.x, s.pose.y - s.pose.lift + right.y);
  },
  over(ctx, s, _rig, b) {
    const ms = lanceMs(s, b.now);
    if (ms === null) return;
    const { at, flow } = lanceAt(ms);
    heldHands(left, right);
    const x = s.pose.x + right.x;
    const y = s.pose.y - s.pose.lift + right.y;
    const hit = landing(at, b.now);
    const aim = Math.atan2(y - hit.y, hit.x - x);
    const lower = Math.min(1, Math.min(ms - WASH.take, WASH.put - ms) / 420);
    drawLance(ctx, x, y, lerp(1.1, aim, lower), flow, hit, b.now);
  },
  ends: () => WASH.put + 700,
};

// ---------------------------------------------------------------------------------------------
// The lift
// ---------------------------------------------------------------------------------------------

const motor =
  (up: boolean): Cue[1] =>
  (loud) => {
    const secs = LIFT_TRAVEL_MS / 1000;
    tone(loud, up ? 74 : 92, secs, { to: up ? 96 : 66, type: "sawtooth", vol: 0.035 });
    burst(loud, 240, secs, 0.05, { q: 1.2, to: up ? 300 : 200 });
  };
const upCues: readonly Cue[] = [
  [LIFT_PRESS - 60, (loud) => click(loud, 1)],
  [LIFT_PRESS, motor(true)],
  [LIFT_PRESS + LIFT_TRAVEL_MS, (loud) => clack(loud, 1)],
];
const downCues: readonly Cue[] = [
  [LIFT_PRESS - 60, (loud) => click(loud, 1)],
  [LIFT_PRESS, motor(false)],
  [LIFT_PRESS + LIFT_TRAVEL_MS, (loud) => thud(loud, 1)],
];

/** The platform the car stands on, its striped edge and end ramps. */
function paintDeck(p: Paint) {
  const { half, deck } = LIFT;
  const red = "#d5423a";
  const at = placed(p, 0, 0);
  at.box(-half, 0, half * 2, deck, "#8f2b28", 2);
  at.box(-half, 0, half * 2 - 3, deck - 2.4, red, 2);
  at.box(-half, 0, half * 2, 3, "#ee7a70", [2, 2, 0, 0]);
  for (let i = 0; i < 6; i++) at.box(-half + 2 + i * 5.4, 4, 2.8, 3.2, i % 2 ? "#24272d" : "#e9b824");
  for (let i = 0; i < 6; i++) at.box(half - 33 + i * 5.4, 4, 2.8, 3.2, i % 2 ? "#24272d" : "#e9b824");
  // Rubber blocks under the sills.
  for (const x of [-34, 26]) at.box(x, -11, 11, 11.6, "#23262c", 1.6);
}
const DECK: Box = { x: -LIFT.half - 2, y: -12, w: LIFT.half * 2 + 4, h: LIFT.deck + 14 };

/** The crossed arms from the base up to the platform. */
function scissors(ctx: Ctx, x: number, base: number, deck: number) {
  const tall = base - deck;
  if (tall < 2) return;
  // Two pairs side by side; the higher, the steeper and the closer their feet.
  const reachX = Math.sqrt(Math.max(1, 84 ** 2 - tall ** 2)) / 2;
  ctx.lineCap = "round";
  for (const cx of [x - 47, x + 47])
    for (const [colour, w, d] of [
      ["#6f2523", 6.4, 0.8],
      ["#e0574d", 3.6, -0.6],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(cx - reachX, base + d);
      ctx.lineTo(cx + reachX, deck + d);
      ctx.moveTo(cx + reachX, base + d);
      ctx.lineTo(cx - reachX, deck + d);
      ctx.stroke();
      if (colour === "#e0574d") oval(ctx, cx, (base + deck) / 2, 3.2, 3.2, "#2b2f36");
    }
  // The ram between them.
  ctx.strokeStyle = "#59636e";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 5, base);
  ctx.lineTo(x + 3, (base + deck) / 2);
  ctx.stroke();
  ctx.strokeStyle = "#dbe2e7";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 3, (base + deck) / 2);
  ctx.lineTo(x + 10, deck + 2);
  ctx.stroke();
}

const drawLift: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  ctx.imageSmoothingEnabled = true;
  const use = useOf(o);
  if (use && use.until > now)
    playCues(o, use, ranFor(o.kind, use, now), use.choice === FLIP_BACK ? downCues : upCues, now);
  const calm = still();
  const { up: k, moving } = liftAt(use, now);
  // Reduced motion: up or down, nothing between.
  const up = calm ? Math.round(k) : k;
  const { x, y } = lift.car;
  const base = y - 6;
  const deck = base - LIFT.deck - up * LIFT.rise;
  // Higher up, its shadow is wider and paler.
  celShadow(ctx, x, y - 2, LIFT.half + 8 + up * 10, 10 + up * 3, 0.26 - up * 0.1, 40, up * LIFT.rise);
  scissors(ctx, x, base, deck + LIFT.deck);
  ctx.save();
  ctx.translate(x, deck);
  putSprite(ctx, vehicleSprite("lift-deck", DECK, spriteScale(ctx), 1, paintDeck));
  drawCar(ctx, RAISED, 1);
  ctx.restore();
  // The post's lamps: green while up, the beacon turning while it moves.
  const b = from(lift.post, LIFT.beacon);
  const flash = moving && !calm ? Math.max(0, Math.sin(now / 90)) : moving ? 1 : 0;
  slot(ctx, b.x - 3.6, b.y - 3, 7.2, 6.4, 3, flash > 0.3 ? "#ffb52e" : "#a5682a");
  if (flash > 0.05) {
    ctx.globalAlpha = 0.2 * flash;
    oval(ctx, b.x, b.y, 13, 11, "#ffbe3c");
    ctx.globalAlpha = 1;
  }
  const button = from(lift.post, LIFT.button);
  if (k > 0.5) oval(ctx, button.x, button.y - 3, 1.7, 1.7, "#b9ffd2");
};

const raising: Station = {
  spots: () => [{ x: lift.post.x - 15, y: 700 }],
  mountMs: 420,
  leaveMs: 320,
  tagBelow: true,
  pose(p, s, _rig, b) {
    const run = mine(s, b.now);
    if (!run) return;
    const back = run.use.choice === FLIP_BACK;
    const button = from(lift.post, LIFT.button);
    const y = button.y + (back ? 4.4 : -3) + 2;
    p.facing = "up";
    // The finger stays on it all the way: let go and it would stop.
    const done = LIFT_PRESS + LIFT_TRAVEL_MS;
    reach(
      p,
      [
        { t: 80, x: 0, y: 0, rest: true },
        { t: LIFT_PRESS - 60, x: button.x, y: y + 1.4 },
        { t: LIFT_PRESS, x: button.x, y },
        { t: done, x: button.x, y },
        { t: done + 420, x: 0, y: 0, rest: true },
      ],
      run.ms,
    );
  },
  ends: () => LIFT_PRESS + LIFT_TRAVEL_MS + 460,
};

export function registerGarageHandlers(register: typeof registerObjectHandler) {
  registerStation("evcharger:", cable);
  registerStation("carwash:", washing);
  registerStation("carlift:", raising);
  const verb = (on: string, off: string) => (o: RoomObject) =>
    leftOn(o.kind, useOf(o) ?? undefined, playFrame()?.now ?? Date.now()) ? off : on;
  register("evcharger", { draw: drawCharger, verb: verb("Plug in the car", "Unplug the car") });
  register("carwash", { draw: drawWash });
  register("carlift", { draw: drawLift, verb: verb("Raise the car", "Lower the car") });
}
