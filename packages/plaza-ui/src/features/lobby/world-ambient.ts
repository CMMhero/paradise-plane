import type { LobbyRoomDef, LobbyRoomId, OfficeWeather, RoomObject } from "@plaza/contracts";
import { hashSeed, rand } from "./pets";
import { fanPower } from "./world-gadgets";
import { celShade } from "./cel";
import { CURTAINS, windowsOf } from "./room-art";
import { FIRE_BED, FIREBOX } from "./room-art-kit";
import { OUTDOOR } from "./room-art-world";
import { skyAt, skyHour } from "./sky";
import { cloudCover, currentWeather, fogAmount, FLASH_PEAK, lightningLevel, rainAmount, windLean } from "./weather";
import { switched } from "./world-play";
import { onCanvasReset } from "./canvas-reset";

/**
 * The room's ambient life, drawn every frame over the still art: dust in the window light, plant
 * leaves swaying (more when someone walks past or the fan blows), steam from cups, the lounge fire
 * with its sparks, arcade screens, LEDs, the pond's shimmer, papers in the fan's wind, and the
 * weather (rain on the windows and the garden, puddle ripples, fog, cloud shadows, lightning, a wet
 * entrance floor) plus a faint wash in the office sky's colour (sky.ts: office time, Asia/Jakarta).
 *
 * Cheap by construction: every moving thing is a closed function of the clock (nothing to step,
 * nothing allocated per frame), soft shapes are sprites painted once, every particle kind has a
 * cap, and anything outside the camera's rect is skipped. With reduced motion the decorative motion
 * stops (motes, steam, sparks, ripples and lightning are not drawn, rain and fog hold still); the
 * weather and the time of day still show.
 */

type Ctx = CanvasRenderingContext2D;
type Pt = readonly [number, number];
type View = { x0: number; y0: number; x1: number; y1: number };

const TAU = Math.PI * 2;
const SEED = hashSeed("plaza-ambient");

/** Caps per frame. */
export const MAX_MOTES = 40;
export const MAX_RAIN = 160;
export const MAX_RIPPLES = 14;
export const MAX_SPARKS = 8;
export const MAX_STEAM = 6;
const MOTES_PER_WINDOW = 8;

// ---------------------------------------------------------------------------------------------
// Where things are (mirrors the still art in room-art.ts / room-art-world.ts)

/** Potted plants (`plant` in room-art-kit.ts): leaves sway over their canopy. */
const PLANTS: Partial<Record<LobbyRoomId, readonly Pt[]>> = {
  // The reception lobby (v2.35): the plant by the garage door and the one on the coffee table.
  hallway: [
    [1550, 300],
    [1336, 434],
  ],
  lounge: [
    [64, 112],
    [470, 112],
    [860, 112],
    [1236, 112],
    [60, 790],
    [1236, 600],
  ],
  library: [
    [900, 110],
    [1070, 110],
    [40, 720],
    [1070, 720],
  ],
  cafe: [
    [980, 110],
    [40, 690],
    [980, 690],
  ],
  pantry: [
    [60, 600],
    [900, 600],
  ],
  rest: [
    [60, 700],
    [1080, 160],
  ],
  office: [[1000, 860]],
  training: [[1220, 780]],
  warehouse: [[1540, 200]],
};

/** Cups that steam: the lounge's coffee table, the cafe counter and tables. */
const STEAM: Partial<Record<LobbyRoomId, readonly Pt[]>> = {
  lounge: [[267, 301]],
  cafe: [
    [139, 89],
    [619, 171],
    [839, 291],
    [619, 411],
    [839, 411],
  ],
};

/** The lounge fireplace: flames stand on y, between x0 and x1, clipped to the firebox opening (room-art-kit.ts). */
const FIRE: Partial<Record<LobbyRoomId, { x0: number; x1: number; y: number; clip: typeof FIREBOX }>> = {
  lounge: { ...FIRE_BED, clip: FIREBOX },
};

/** The lounge's arcade cabinets: screen centres. */
const ARCADE: Partial<Record<LobbyRoomId, readonly number[]>> = { lounge: [960, 1024, 1088, 1152] };

/** The garden pond (room-art-world.ts `pond`) and the flower beds' grass. */
const POND = { cx: 760, cy: 490, rx: 140, ry: 58 };
const GRASS = { x0: 410, x1: 1030, y: 772, rows: [772, 896] as const };

// ---------------------------------------------------------------------------------------------
// Sprites, painted once (null without a DOM, as in tests: callers fall back to flat shapes)

let sprites: {
  dot: HTMLCanvasElement;
  flame: HTMLCanvasElement;
  glow: HTMLCanvasElement;
  blot: HTMLCanvasElement;
} | null = null;
let spritesTried = false;
// A GPU reset wipes them blank (canvas-reset.ts): make them again on the next frame.
onCanvasReset(() => {
  sprites = null;
  spritesTried = false;
});

function canvas(w: number, h: number, paint: (g: Ctx) => void): HTMLCanvasElement | null {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) return null;
  paint(g);
  return c;
}

/**
 * A round sprite in hard rings (the cel look: no falloff blur). Each stop's colour fills out to
 * the next stop's radius; the last stop is the edge.
 */
function radialSprite(size: number, stops: readonly (readonly [number, string])[]) {
  return canvas(size, size, (g) => {
    const r = size / 2;
    for (let i = 0; i < stops.length - 1; i++) {
      const outer = stops[i + 1]![0];
      g.fillStyle = stops[i]![1];
      g.beginPath();
      g.arc(r, r, r * outer, 0, Math.PI * 2);
      // Rings from the inside out would cover each other: punch the inner one out.
      if (i > 0) g.arc(r, r, r * stops[i]![0], 0, Math.PI * 2, true);
      g.fill();
    }
  });
}

function getSprites() {
  if (spritesTried) return sprites;
  spritesTried = true;
  if (typeof document === "undefined") return null;
  const dot = radialSprite(16, [
    [0, "rgba(255,255,255,1)"],
    [0.45, "rgba(255,255,255,0.4)"],
    [0.8, "rgba(255,255,255,0)"],
  ]);
  const glow = radialSprite(64, [
    [0, "rgba(255,170,70,0.6)"],
    [0.4, "rgba(255,120,40,0.25)"],
    [0.85, "rgba(255,100,30,0)"],
  ]);
  const blot = radialSprite(64, [
    [0, "rgba(0,0,0,0.8)"],
    [0.7, "rgba(0,0,0,0)"],
  ]);
  // One flame tongue: an orange teardrop with a hard gold core, no blend.
  const flame = canvas(16, 32, (g) => {
    const tongue = (inset: number, colour: string) => {
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(1 + inset, 32);
      g.quadraticCurveTo(inset * 0.6, 14 + inset, 8, inset * 2.2);
      g.quadraticCurveTo(16 - inset * 0.6, 14 + inset, 15 - inset, 32);
      g.closePath();
      g.fill();
    };
    tongue(0, "rgba(236,86,28,0.85)");
    tongue(3.2, "rgba(255,170,60,0.95)");
    tongue(5.4, "rgba(255,236,160,1)");
  });
  sprites = dot && flame && glow && blot ? { dot, flame, glow, blot } : null;
  return sprites;
}

/** For tests: forget the sprites and per-room state. */
export function resetAmbient(): void {
  sprites = null;
  spritesTried = false;
  rustle.clear();
  lastRustleAt = 0;
  wash.minute = -1;
}

// ---------------------------------------------------------------------------------------------
// Pure motion maths (tested)

const frac = (v: number) => v - Math.floor(v);

/**
 * A plant leaf's sway angle in radians at `t` ms: a slow breeze of its own (seeded), a quick
 * shiver while `rustle` (0..1, someone brushed past), and a steady lean with the wind outdoors, whose
 * gusts come at phase `along` (give neighbours close ones and a gust rolls over them as a wave).
 */
export function swayAngle(t: number, seed: number, rustle: number, wind: number, along = seed): number {
  const breeze = Math.sin(t / 1300 + seed) * 0.05 + Math.sin(t / 2900 + seed * 1.7) * 0.03;
  const shiver = rustle * rustle * 0.22 * Math.sin(t / 75 + seed);
  const gust = wind * (0.18 + 0.1 * Math.sin(t / 700 + along) + 0.05 * Math.sin(t / 310 + along * 1.6));
  return breeze + shiver + gust;
}

/** How many rain streaks to draw for a rain amount (0..1), capped. */
export const rainCount = (rain: number): number => Math.min(MAX_RAIN, Math.round(rain * MAX_RAIN));

/** How many dust motes a room with `windows` sunny windows shows, capped. */
export const moteCount = (windows: number, cover: number): number =>
  cover >= 0.85 ? 0 : Math.min(MAX_MOTES, windows * MOTES_PER_WINDOW);

/** Spark `i` of the fire at `now`: where it is relative to the fire's centre and how alive (0..1). */
export function sparkAt(i: number, now: number, out: { x: number; y: number; life: number }) {
  const period = 1600 + rand(SEED, i, 3) * 1000;
  const k = frac((now + rand(SEED, i, 4) * period) / period);
  // A new spark each cycle, starting somewhere along the logs.
  const cycle = Math.floor((now + rand(SEED, i, 4) * period) / period);
  const start = (rand(SEED, cycle * 31 + i, 5) - 0.5) * 40;
  out.x = start + Math.sin(k * 9 + i) * 3 + k * (rand(SEED, cycle, 6) - 0.5) * 14;
  out.y = -k * 46;
  out.life = 1 - k;
  return out;
}

/** What the ambient layer draws for a room in this weather; `still` is reduced motion. */
export type AmbientPlan = {
  motes: boolean;
  steam: boolean;
  sparks: boolean;
  ripples: boolean;
  lightning: boolean;
  rainMoves: boolean;
  rain: number;
  fog: number;
  cover: number;
  outdoor: boolean;
};
const plan: AmbientPlan = {
  motes: false,
  steam: false,
  sparks: false,
  ripples: false,
  lightning: false,
  rainMoves: false,
  rain: 0,
  fog: 0,
  cover: 0,
  outdoor: false,
};

export function ambientPlan(
  roomId: LobbyRoomId,
  w: OfficeWeather,
  still: boolean,
  out: AmbientPlan = plan,
): AmbientPlan {
  out.outdoor = OUTDOOR.has(roomId);
  out.rain = rainAmount(w);
  out.fog = fogAmount(w);
  out.cover = cloudCover(w);
  out.motes = !still && out.cover < 0.85;
  out.steam = !still;
  out.sparks = !still;
  out.ripples = !still;
  out.lightning = !still && w.kind === "storm";
  out.rainMoves = !still;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Frame state

const view: View = { x0: 0, y0: 0, x1: 0, y1: 0 };
const inView = (x: number, y: number, m: number) =>
  x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;
/** Per room, each plant's rustle (0..1), eased. */
const rustle = new Map<LobbyRoomId, Float32Array>();
let lastRustleAt = 0;
const spark = { x: 0, y: 0, life: 0 };

type AmbientScene = {
  room: LobbyRoomDef;
  now: number;
  reducedMotion: boolean;
  camera: { x: number; y: number; scale: number };
  view: { width: number; height: number };
  people: readonly { pos: { x: number; y: number }; walking: boolean }[];
};

// ---------------------------------------------------------------------------------------------
// Pieces

function drawWindowsWeather(ctx: Ctx, room: LobbyRoomDef, now: number, p: AmbientPlan, flash: number) {
  if (p.outdoor || (p.rain <= 0 && flash <= 0)) return;
  const wins = windowsOf(room);
  if (wins.length === 0) return;
  const blinds = room.objects.find((object) => object.bind === "blinds");
  if (blinds && switched(blinds.id, now)) return;
  const lean = windLean(currentWeather());
  const t = p.rainMoves ? now : 0;
  for (let i = 0; i < wins.length; i++) {
    const win = wins[i]!;
    if (!inView(win.x + win.w / 2, win.y + win.h / 2, win.w)) continue;
    const gx = win.x + 4;
    const gy = win.y + 4;
    const gw = win.w - 8;
    const gh = win.h - 8;
    // The sky behind is greyed by sky.ts; a flash flares the glass white.
    if (flash > 0) {
      ctx.fillStyle = "#eef3ff";
      ctx.globalAlpha = flash * 0.7;
      ctx.fillRect(gx, gy, gw, gh);
    }
    ctx.globalAlpha = 1;
    if (p.rain <= 0) continue;
    // Streaks slanting with the wind, falling past the glass; a few drops sliding down it.
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx, gy, gw, gh);
    ctx.clip();
    ctx.strokeStyle = "rgba(225,235,250,0.55)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    const n = 4 + Math.round(p.rain * 10);
    for (let k = 0; k < n; k++) {
      const speed = 0.35 + rand(SEED, k, 11) * 0.25;
      const y = gy + frac(rand(SEED, k + i * 17, 12) + (t * speed) / 1000 / (gh / 60)) * (gh + 10) - 6;
      const x = gx + rand(SEED, k + i * 13, 13) * (gw + 10) - 5 - (y - gy) * lean * 0.6;
      ctx.moveTo(x, y);
      ctx.lineTo(x - lean * 3, y + 5);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(235,242,255,0.7)";
    for (let k = 0; k < 3; k++) {
      const y = gy + frac(rand(SEED, k + i * 5, 14) + t / (5200 + k * 900)) * gh;
      ctx.fillRect(gx + 4 + rand(SEED, k + i * 7, 15) * (gw - 8), y, 1, 1.6);
    }
    ctx.restore();
  }
}

function drawMotes(ctx: Ctx, room: LobbyRoomDef, now: number, p: AmbientPlan) {
  if (!p.motes || p.outdoor) return;
  const blinds = room.objects.find((object) => object.bind === "blinds");
  if (blinds && switched(blinds.id, now)) return;
  const wins = windowsOf(room);
  const n = moteCount(wins.length, p.cover);
  if (n === 0) return;
  const s = getSprites();
  const floor = room.walk.minY - 26;
  const strength = 1 - p.cover;
  ctx.fillStyle = "#fff4d6";
  for (let m = 0; m < n; m++) {
    const win = wins[m % wins.length]!;
    const k = Math.floor(m / wins.length);
    const seed = m * 7 + 3;
    // Drift slowly down through the shaft and loop; wander sideways a little.
    const v = frac(rand(SEED, seed, 21) + now / (26_000 + rand(SEED, seed, 22) * 14_000));
    const u = (k + 0.5) / MOTES_PER_WINDOW + Math.sin(now / 3100 + seed) * 0.06;
    const y = floor - 24 + v * 150;
    const x = win.x + 4 + u * (win.w - 8) + Math.max(0, y - floor) * 0.35;
    if (!inView(x, y, 8)) continue;
    const twinkle = 0.35 + 0.35 * Math.sin(now / 900 + seed * 2.3);
    ctx.globalAlpha = twinkle * strength * Math.sin(v * Math.PI);
    const r = 1.2 + rand(SEED, seed, 23) * 1.4;
    if (s) ctx.drawImage(s.dot, x - r * 1.5, y - r * 1.5, r * 3, r * 3);
    else ctx.fillRect(x - r / 2, y - r / 2, r, r);
  }
  ctx.globalAlpha = 1;
}

function drawPlants(ctx: Ctx, scene: AmbientScene, fanOn: RoomObject | null, thunder: number) {
  const spots = PLANTS[scene.room.id];
  if (!spots) return;
  const { now, reducedMotion: still } = scene;
  let r = rustle.get(scene.room.id);
  if (!r || r.length !== spots.length) {
    r = new Float32Array(spots.length);
    rustle.set(scene.room.id, r);
  }
  const dt = Math.min(250, Math.max(0, now - lastRustleAt));
  for (let i = 0; i < spots.length; i++) {
    const [x, y] = spots[i]!;
    let brushed = false;
    for (let j = 0; j < scene.people.length && !brushed; j++) {
      const person = scene.people[j]!;
      if (!person.walking) continue;
      const dx = person.pos.x - x;
      const dy = person.pos.y - y;
      brushed = dx * dx + dy * dy < 46 * 46;
    }
    const blown = fanOn !== null && Math.abs(fanOn.x - x) < 140 && Math.abs(fanOn.y - y) < 140;
    const blow = blown && fanOn ? 0.35 * Math.max(0.2, fanPower(fanOn.id)) : 0;
    // Pushed aside in a moment, then it swings itself quiet.
    const least = blow || thunder * 0.4;
    r[i] = brushed
      ? Math.min(1, r[i]! + dt / 140)
      : r[i]! > least
        ? Math.max(least, r[i]! - dt / 1400)
        : Math.min(least, r[i]! + dt / 400);
    if (!inView(x, y, 40)) continue;
    const t = still ? 0 : now;
    const seed = i * 1.9 + 0.7;
    // Three leaves over the canopy, rooted at its heart.
    for (let k = 0; k < 3; k++) {
      const base = (k - 1) * 0.65;
      const more = 1 + k * 0.25;
      const angle = base + (still ? 0 : swayAngle(t, seed + k, r[i]!, 0) * more);
      // The middle of a leaf leads and its tip comes after, so it bends instead of turning stiffly.
      const lag = still ? 0 : (swayAngle(t - 130, seed + k, r[i]!, 0) * more - (angle - base)) * 9;
      const len = 13 + ((i + k * 3) % 4) * 1.5;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const rx = x + (k - 1) * 4;
      const ry = y - 12;
      const tx = rx + sin * len + cos * lag;
      const ty = ry - cos * len + sin * lag;
      const nx = cos * len * 0.3;
      const ny = sin * len * 0.3;
      ctx.fillStyle = k === 1 ? "#5cb878" : k === 0 ? "#3f8f5a" : "#4fa66b";
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo((rx + tx) / 2 + nx, (ry + ty) / 2 + ny, tx, ty);
      ctx.quadraticCurveTo((rx + tx) / 2 - nx, (ry + ty) / 2 - ny, rx, ry);
      ctx.fill();
    }
  }
  lastRustleAt = now;
}

function drawGrass(ctx: Ctx, now: number, still: boolean, wind: number, people: AmbientScene["people"]) {
  ctx.strokeStyle = "rgba(62,128,74,0.85)";
  ctx.lineWidth = 1.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const rowY of GRASS.rows) {
    for (let x = GRASS.x0; x < GRASS.x1; x += 26) {
      if (!inView(x, rowY, 20)) continue;
      const seed = x * 0.37 + rowY;
      let angle = still ? wind * 0.2 : swayAngle(now, seed, 0, wind, -x / 70);
      // Blades lean away from whoever stands among them.
      for (let i = 0; i < people.length; i++) {
        const dx = x - people[i]!.pos.x;
        const dy = rowY - people[i]!.pos.y - 8;
        const d = dx * dx + dy * dy;
        if (d < 900) angle += (dx >= 0 ? 0.8 : -0.8) * (1 - d / 900) ** 2;
      }
      const len = 7 + (x % 3) * 2;
      ctx.moveTo(x, rowY);
      ctx.quadraticCurveTo(
        x + angle * len * 0.4,
        rowY - len * 0.6,
        x + Math.sin(angle) * len,
        rowY - Math.cos(angle) * len,
      );
      ctx.moveTo(x + 4, rowY);
      ctx.quadraticCurveTo(
        x + 4 + angle * len * 0.3,
        rowY - len * 0.5,
        x + 4 + Math.sin(angle * 1.2) * len * 0.8,
        rowY - len * 0.8,
      );
    }
  }
  ctx.stroke();
}

function puff(ctx: Ctx, x: number, y: number, size: number) {
  const s = getSprites();
  if (s) ctx.drawImage(s.dot, x - size / 2, y - size / 2, size, size);
  else ctx.fillRect(x - size / 4, y - size / 4, size / 2, size / 2);
}

/** Soft rising steam over (x, y): three puffs that swell, wobble and fade. Exported for world-draw.ts. */
export function drawSteam(ctx: Ctx, x: number, y: number, now: number, strength: number) {
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 3; i++) {
    const k = frac(now / 1800 + i / 3 + x * 0.013);
    ctx.globalAlpha = Math.sin(k * Math.PI) * 0.45 * strength;
    puff(ctx, x + Math.sin(now / 520 + i * 2.1 + k * 4) * (1.5 + k * 3), y - k * 20, 5 + k * 9);
  }
  ctx.globalAlpha = 1;
}

function drawCups(ctx: Ctx, room: LobbyRoomDef, now: number, p: AmbientPlan) {
  const spots = STEAM[room.id];
  if (!spots || !p.steam) return;
  for (let i = 0; i < spots.length && i < MAX_STEAM; i++) {
    const [x, y] = spots[i]!;
    if (inView(x, y, 30)) drawSteam(ctx, x, y, now, 0.8);
  }
}

function drawFire(ctx: Ctx, room: LobbyRoomDef, now: number, p: AmbientPlan) {
  const fire = FIRE[room.id];
  if (!fire || !inView((fire.x0 + fire.x1) / 2, fire.y, 80)) return;
  const s = getSprites();
  const t = p.sparks ? now : 0;
  const cx = (fire.x0 + fire.x1) / 2;
  ctx.save();
  // Nothing of the fire shows outside the firebox: sparks rise into the flue and vanish.
  ctx.beginPath();
  ctx.rect(fire.clip.x, fire.clip.y, fire.clip.w, fire.clip.h);
  ctx.clip();
  // Additive blending is the slow path of a CPU canvas: only the small glow uses it.
  const flicker = 0.75 + 0.25 * Math.sin(t / 90) * Math.sin(t / 137 + 1);
  if (s) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.3 * flicker;
    ctx.drawImage(s.glow, cx - 60, fire.y - 50, 120, 80);
    ctx.globalCompositeOperation = "source-over";
  }
  const tongues = 6;
  for (let i = 0; i < tongues; i++) {
    const fx = fire.x0 + ((i + 0.5) / tongues) * (fire.x1 - fire.x0) + Math.sin(t / 300 + i) * 1.5;
    const h = 18 + Math.sin(t / 110 + i * 1.7) * 4 + Math.sin(t / 65 + i) * 2.5 + (i % 2 ? 0 : 4);
    const w = 11 + (i % 3);
    ctx.globalAlpha = 0.85;
    if (s) ctx.drawImage(s.flame, fx - w / 2, fire.y - h, w, h);
    else {
      ctx.fillStyle = i % 2 ? "#ffb347" : "#ffd166";
      ctx.beginPath();
      ctx.moveTo(fx - w / 2, fire.y);
      ctx.quadraticCurveTo(fx - w / 2, fire.y - h * 0.5, fx, fire.y - h);
      ctx.quadraticCurveTo(fx + w / 2, fire.y - h * 0.5, fx + w / 2, fire.y);
      ctx.fill();
    }
  }
  if (p.sparks) {
    ctx.fillStyle = "#ffc46b";
    for (let i = 0; i < MAX_SPARKS; i++) {
      sparkAt(i, now, spark);
      ctx.globalAlpha = spark.life;
      ctx.fillRect(cx + spark.x, fire.y - 8 + spark.y, 1.3, 1.3);
    }
  }
  ctx.restore();
}

/** A playable object (the arcade cabinet) draws its own screen. */
function coveredByObject(room: LobbyRoomDef, x: number, y: number): boolean {
  for (let i = 0; i < room.objects.length; i++) {
    const o = room.objects[i]!;
    if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return true;
  }
  return false;
}

const MARQUEE = ["#ff5a7a", "#ffb347", "#ffd166", "#7ee0a0", "#7ee0ff", "#9d8cff"];
const ARCADE_BG = ["#0b2a3a", "#1b0b3a", "#0b3a1e", "#3a0b25"];

function drawArcade(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean) {
  const xs = ARCADE[room.id];
  if (!xs) return;
  const t = still ? 0 : now / 1000;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    if (!inView(x, 127, 30) || coveredByObject(room, x, 127)) continue;
    ctx.fillStyle = ARCADE_BG[i]!;
    ctx.fillRect(x - 16, 114, 32, 26);
    if (i % 2 === 0) {
      // Invaders marching over a ship.
      for (let row = 0; row < 2; row++) {
        ctx.fillStyle = row ? "#ffd166" : "#7ee0ff";
        for (let c = 0; c < 4; c++)
          ctx.fillRect(x - 12 + c * 6 + Math.sin(t * 2 + i) * 3, 117 + row * 5 + (Math.floor(t * 2) % 2), 4, 3);
      }
      ctx.fillStyle = "#ff5a7a";
      ctx.fillRect(x - 2 + Math.sin(t * 3 + i) * 10, 135, 5, 2.5);
    } else {
      // Pong.
      const by = 127 + Math.sin(t * 3.7 + i) * 9;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + Math.sin(t * 2.4 + i) * 13 - 1, by - 1, 2.4, 2.4);
      ctx.fillRect(x - 14, by - 4 + Math.sin(t * 2) * 2, 2, 8);
      ctx.fillRect(x + 12, by - 4 - Math.sin(t * 2) * 2, 2, 8);
    }
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    for (let l = 0; l < 13; l++) ctx.fillRect(x - 16, 114 + l * 2, 32, 0.7);
    ctx.fillStyle = MARQUEE[(Math.floor(t * 1.5) + i) % MARQUEE.length]!;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x - 18, 104, 36, 3);
    ctx.globalAlpha = 1;
  }
}

/** A status LED on each glass screen: a slow green breath, now and then an amber blink. */
function drawLeds(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean) {
  for (let i = 0; i < room.objects.length; i++) {
    const o = room.objects[i]!;
    if (o.kind !== "screen" || (o.variant && o.variant !== "wall" && o.variant !== "monitor")) continue;
    if (!inView(o.x + o.w, o.y + o.h, 10)) continue;
    const phase = still ? 0 : now / 1000 + i * 1.3;
    // The colour changes while the light is out: it dips, comes up amber, dips and is green again.
    const at = frac(phase / 4);
    const blink = !still && at > 0.92;
    const out = still ? 1 : Math.min(1, Math.min(Math.abs(at - 0.92), at < 0.5 ? at : 1 - at) / 0.02);
    ctx.fillStyle = blink ? "#ffb347" : "#46e08a";
    ctx.globalAlpha = still ? 0.9 : (0.55 + 0.4 * Math.sin(phase * 2)) * (0.1 + 0.9 * out);
    ctx.fillRect(o.x + o.w - 7, o.y + o.h - 6, 2, 2);
  }
  ctx.globalAlpha = 1;
}

/** Papers on the desk lift and a ribbon streams off the fan while it blows. */
function drawFanWind(ctx: Ctx, fan: RoomObject, now: number, still: boolean) {
  if (!inView(fan.x, fan.y, 40)) return;
  const t = still ? 0 : now;
  const rx = fan.x + fan.w;
  const ry = fan.y + fan.h * 0.35;
  ctx.strokeStyle = "#e5533d";
  ctx.lineWidth = 1.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  for (let k = 1; k <= 4; k++)
    ctx.lineTo(
      rx + k * 3.5 * (still ? 1 : fanPower(fan.id)),
      ry + k * (1 - (still ? 1 : fanPower(fan.id))) * 1.5 + Math.sin(t / 45 - k * 1.2) * k * 0.6,
    );
  ctx.stroke();
  // A sheet beside the fan, its far edge fluttering.
  const px = fan.x + fan.w + 6;
  const py = fan.y + fan.h - 2;
  const power = still ? 1 : fanPower(fan.id);
  const lift = power * (2.5 + Math.sin(t / 70) * 1.5 + Math.sin(t / 37) * 0.8);
  ctx.fillStyle = "#f6f3ec";
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + 6, py + 1);
  ctx.lineTo(px + 13, py - lift);
  ctx.lineTo(px + 7, py - 1 - lift);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 0.5;
  ctx.stroke();
}

function drawPond(ctx: Ctx, now: number, p: AmbientPlan) {
  if (!inView(POND.cx, POND.cy, POND.rx + 20)) return;
  // Light glinting on the water: short streaks drifting across, dimmer under cloud.
  if (p.ripples) {
    ctx.fillStyle = "#e9f6ff";
    for (let i = 0; i < 7; i++) {
      const k = frac(rand(SEED, i, 31) + now / (14_000 + i * 2100));
      const x = POND.cx - POND.rx * 0.8 + k * POND.rx * 1.6;
      const y = POND.cy + (rand(SEED, i, 32) - 0.5) * POND.ry * 1.4 + Math.sin(now / 1200 + i) * 2;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.45 * (1 - p.cover * 0.8);
      ctx.fillRect(x, y, 6 + (i % 3) * 3, 1);
    }
    ctx.globalAlpha = 1;
  }
  if (p.rain <= 0 || !p.ripples) return;
  // Rain rings on the pond and the paths.
  const n = Math.min(MAX_RIPPLES, Math.round(4 + p.rain * 10));
  ctx.strokeStyle = "#dceefa";
  ctx.lineWidth = 0.8;
  for (let i = 0; i < n; i++) {
    const period = 900 + rand(SEED, i, 41) * 700;
    const cycle = Math.floor((now + rand(SEED, i, 42) * period) / period);
    const k = frac((now + rand(SEED, i, 42) * period) / period);
    const a = rand(SEED, cycle * 13 + i, 43) * TAU;
    const d = Math.sqrt(rand(SEED, cycle * 7 + i, 44));
    const x = POND.cx + Math.cos(a) * POND.rx * 0.9 * d;
    const y = POND.cy + Math.sin(a) * POND.ry * 0.9 * d;
    ctx.globalAlpha = (1 - k) * 0.7;
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + k * 7, 0.5 + k * 3, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawCloudShadows(ctx: Ctx, room: LobbyRoomDef, now: number, p: AmbientPlan, still: boolean) {
  // Broken cloud casts drifting shadows; full overcast is one even grey (the tint does that).
  const strength = 0.05 + p.cover * (1 - p.cover) * 0.5;
  if (p.cover <= 0.02 || p.cover > 0.92) return;
  const s = getSprites();
  if (!s) return;
  const speed = 6 + windLean(currentWeather()) * 30;
  const span = room.size.width + 600;
  ctx.globalAlpha = strength;
  for (let i = 0; i < 3; i++) {
    const x = ((rand(SEED, i, 51) * span + (still ? 0 : (now / 1000) * speed)) % span) - 300;
    const y = room.size.height * (0.2 + i * 0.3) + Math.sin(now / 20_000 + i) * 30;
    if (!inView(x, y, 300)) continue;
    ctx.drawImage(s.blot, x - 220, y - 110, 440, 220);
  }
  ctx.globalAlpha = 1;
}

/** A wet sheen on the floor inside the entrance (and the garden door) while it rains. */
function drawWetFloor(ctx: Ctx, room: LobbyRoomDef, now: number, p: AmbientPlan) {
  if (p.rain <= 0 || p.outdoor) return;
  let x = -1;
  let w = 0;
  let y = 0;
  if (room.id === "hallway") {
    x = room.spawn.x - 20;
    w = room.spawn.w + 40;
    y = room.size.height - 70;
  } else {
    const door = room.doors.find((d) => d.to === "garden");
    if (!door) return;
    x = door.x - 20;
    w = door.w + 40;
    y = room.size.height - 70;
  }
  if (!inView(x + w / 2, y, w)) return;
  ctx.fillStyle = "#cfe3f2";
  ctx.globalAlpha = 0.1 + p.rain * 0.12;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 30, w / 2, 26, 0, 0, TAU);
  ctx.fill();
  // Reflections: soft vertical streaks that shimmer.
  for (let i = 0; i < 6; i++) {
    const sx = x + 14 + (i / 6) * (w - 28);
    ctx.globalAlpha = (0.12 + 0.08 * Math.sin(now / 700 + i * 1.7)) * p.rain;
    ctx.fillRect(sx, y + 12, 2, 30);
  }
  ctx.globalAlpha = 1;
}

/** Rain falling across the visible part of the garden, slanting with the wind. */
function drawRain(ctx: Ctx, now: number, p: AmbientPlan) {
  const n = rainCount(p.rain);
  if (n === 0) return;
  const lean = windLean(currentWeather());
  const w = view.x1 - view.x0;
  const h = view.y1 - view.y0 + 40;
  const t = p.rainMoves ? now : 0;
  ctx.strokeStyle = "rgba(215,228,248,0.6)";
  ctx.lineWidth = 0.9;
  ctx.lineCap = "round";
  ctx.beginPath();
  const len = 9 + p.rain * 6;
  for (let i = 0; i < n; i++) {
    const speed = 0.55 + rand(SEED, i, 61) * 0.35;
    const y = view.y0 - 20 + frac(rand(SEED, i, 62) + (t * speed) / 1000 / (h / 500)) * h;
    const x = view.x0 + frac(rand(SEED, i, 63) - (t / 1000) * lean * speed * 0.25) * w;
    ctx.moveTo(x, y);
    ctx.lineTo(x - lean * len * 0.6, y + len);
  }
  ctx.stroke();
}

function drawFog(ctx: Ctx, room: LobbyRoomDef, now: number, p: AmbientPlan) {
  if (p.fog <= 0) return;
  ctx.fillStyle = "#dfe5ea";
  ctx.globalAlpha = p.fog * 0.35;
  ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  const s = getSprites();
  if (s) {
    // Banks of mist drifting slowly, the white drawn from the soft dot.
    ctx.globalAlpha = p.fog * 0.3;
    const span = room.size.width + 800;
    for (let i = 0; i < 3; i++) {
      const x = ((rand(SEED, i, 71) * span + (p.rainMoves ? now / 90 : 0)) % span) - 400;
      const y = room.size.height * (0.25 + i * 0.27);
      if (inView(x, y, 400)) ctx.drawImage(s.dot, x - 400, y - 90, 800, 180);
    }
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// Entry points

/** Before people: window weather, motes, plants, steam, fire, screens, the pond, puddles, papers. */
export function drawAmbientBelow(ctx: Ctx, scene: AmbientScene) {
  const { room, now, reducedMotion: still, camera } = scene;
  // The camera's rect, clipped to the room (rain and washes stop at its walls).
  view.x0 = Math.max(0, camera.x);
  view.y0 = Math.max(0, camera.y);
  view.x1 = Math.min(room.size.width, camera.x + scene.view.width / camera.scale);
  view.y1 = Math.min(room.size.height, camera.y + scene.view.height / camera.scale);
  const w = currentWeather();
  const p = ambientPlan(room.id, w, still);
  const thunder = p.lightning ? lightningLevel(now - 1600, w, still) : 0;
  let fanOn: RoomObject | null = null;
  for (let i = 0; i < room.objects.length; i++) {
    const o = room.objects[i]!;
    // The fan blows as hard as its rotor turns: it builds up and dies down (world-gadgets.ts).
    if (o.bind === "fan" && (fanPower(o.id) > 0.05 || (still && switched(o.id, now)))) fanOn = o;
  }
  if (p.outdoor) {
    drawCloudShadows(ctx, room, now, p, still);
    drawPond(ctx, now, p);
    drawGrass(ctx, now, still, windLean(w), scene.people);
  }
  drawWetFloor(ctx, room, now, p);
  drawMotes(ctx, room, now, p);
  drawPlants(ctx, scene, fanOn, thunder);
  if (fanOn) drawFanWind(ctx, fanOn, now, still);
  drawCups(ctx, room, now, p);
  drawFire(ctx, room, now, p);
  drawArcade(ctx, room, now, still);
  drawLeds(ctx, room, now, still);
}

/**
 * Rain streaking the window glass and a lightning flare on it. After the window sky (world-fx.ts
 * `drawSunlight`), so it shows over the sky; nothing behind shut blinds.
 */
export function drawWindowWeather(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean) {
  const w = currentWeather();
  const p = ambientPlan(room.id, w, still);
  drawWindowsWeather(ctx, room, now, p, p.lightning ? lightningLevel(now, w, still) : 0);
  drawCurtains(ctx, room, still ? 0 : now, windLean(w));
}

/** Folds across a curtain, as shares of its width. */
const FOLDS = [0.28, 0.52, 0.76] as const;
/** The edges of a curtain's two sides at the rod, the tie and the hem, from its corner (room-art.ts `windowFrame`). */
const CLOTH = {
  left: { inner: [18, 11, 13], outer: [-1, 1, -3] },
  right: { inner: [0, 4, 5], outer: [19, 9, 19] },
} as const;

/**
 * The curtains by the windows, over the still ones of the room art: held at the rod, gathered at the
 * tie, the hem swinging a little behind in the draught (more on a windy day).
 */
function drawCurtains(ctx: Ctx, room: LobbyRoomDef, t: number, wind: number) {
  const colour = CURTAINS[room.id];
  if (!colour) return;
  const wins = windowsOf(room);
  const y = 6;
  for (let i = 0; i < wins.length; i++) {
    const win = wins[i]!;
    // The blinds' own window has none.
    if (win.y !== 12 || !inView(win.x + win.w / 2, 30, win.w)) continue;
    for (const right of [false, true]) {
      const x = right ? win.x + win.w - 10 : win.x - 8;
      const { inner, outer } = right ? CLOTH.right : CLOTH.left;
      const seed = win.x * 0.013 + (right ? 1.9 : 0);
      const push = 1 + wind * 1.6;
      const mid = t === 0 ? 0 : Math.sin(t / 1_250 + seed) * 0.35 * push;
      const hem = t === 0 ? 0 : (Math.sin(t / 1_250 + seed - 0.9) * 0.9 + Math.sin(t / 610 + seed * 2.3) * 0.35) * push;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x + outer[0], y);
      ctx.lineTo(x + inner[0], y);
      ctx.quadraticCurveTo(x + inner[1] + mid, y + 24, x + inner[2] + hem, y + 48);
      // The hem ripples between the folds.
      ctx.quadraticCurveTo(x + (inner[2] + outer[2]) / 2 + hem, y + 50.5 + hem * 0.5, x + outer[2] + hem, y + 48);
      ctx.quadraticCurveTo(x + outer[1] + mid, y + 24, x + outer[0], y);
      ctx.fill();
      ctx.strokeStyle = celShade(colour);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const f of FOLDS) {
        ctx.moveTo(x + outer[0] + (inner[0] - outer[0]) * f, y + 0.6);
        ctx.quadraticCurveTo(
          x + outer[1] + (inner[1] - outer[1]) * f + mid,
          y + 24,
          x + outer[2] + (inner[2] - outer[2]) * f + hem * (0.8 + f * 0.3),
          y + 47.6,
        );
      }
      ctx.stroke();
    }
  }
}

/** Share of the sky's colour grade (`Sky.ambientAlpha`) applied as the wash: subtle. */
export const WASH_SCALE = 0.55;
/** The wash, recomputed once a minute (or when the cloud changes), not every frame. */
const wash = { minute: -1, cloud: -1, hour: null as number | null, colour: "#000000", alpha: 0 };

/** The time-of-day wash at `now` under `cloud` (0..1): the office sky's ambient colour, scaled. */
export function washAt(now: number, cloud: number): { colour: string; alpha: number } {
  const minute = Math.floor(now / 60_000);
  const hour = skyHour();
  if (minute !== wash.minute || cloud !== wash.cloud || hour !== wash.hour) {
    const sky = skyAt(now, { cloud });
    wash.minute = minute;
    wash.cloud = cloud;
    wash.hour = hour;
    wash.colour = sky.ambient;
    wash.alpha = sky.ambientAlpha * WASH_SCALE;
  }
  return wash;
}
// Windowless rooms keep their own light: the server room and the archive (v2.35) too.
const ROOM_LIT: ReadonlySet<LobbyRoomId> = new Set([
  "library",
  "hallway",
  "warehouse",
  "server",
  "archive",
  "musholla",
]);

/**
 * After people, under the lights-off tint: rain and fog outdoors, the time-of-day wash (greyer
 * under cloud) and a lightning flash. world-fx.ts `drawDarkness` calls it, so it uses the camera rect
 * that `drawAmbientBelow` stored this frame.
 */
export function drawAmbientAbove(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean) {
  const w = currentWeather();
  const p = ambientPlan(room.id, w, still);
  if (p.outdoor) {
    drawRain(ctx, now, p);
    drawFog(ctx, room, now, p);
  }
  const x = view.x0;
  const y = view.y0;
  const vw = view.x1 - view.x0;
  const vh = view.y1 - view.y0;
  if (vw <= 0 || vh <= 0) return;
  // Indoors the lamps soften the outside light: the wash is weaker in rooms without windows.
  const indoor = p.outdoor ? 1.4 : ROOM_LIT.has(room.id) ? 0.5 : 1;
  const tint = washAt(now, p.cover);
  if (tint.alpha > 0.002) {
    ctx.fillStyle = tint.colour;
    ctx.globalAlpha = Math.min(0.3, tint.alpha * indoor);
    ctx.fillRect(x, y, vw, vh);
  }
  const flash = p.lightning ? lightningLevel(now, w, still) : 0;
  if (flash > 0) {
    ctx.fillStyle = "#eef3ff";
    ctx.globalAlpha = flash * FLASH_PEAK * (p.outdoor ? 1 : ROOM_LIT.has(room.id) ? 0.25 : 0.55);
    ctx.fillRect(x, y, vw, vh);
  }
  ctx.globalAlpha = 1;
}
