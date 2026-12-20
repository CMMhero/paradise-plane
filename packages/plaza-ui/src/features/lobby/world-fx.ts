import { objectKind, type LobbyPerson, type LobbyRoomDef, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import type { PetDraw } from "./pets-layer";
import { GLOSSY_FLOORS, windowsOf } from "./room-art";
import { skyAt } from "./sky";
import { drawSunPatch, drawWindowSky } from "./window-sky";
import { cloudCover, currentWeather } from "./weather";
import { drawAmbientAbove } from "./world-ambient";
import { chance, foundSecret, playFrame, readPlay, say, switched, writePlay } from "./world-play";
import { lobbySession } from "./use-lobby-session";

/**
 * The world's per-frame play, local to this browser: the room's light level and the sun through
 * its windows, ceiling cameras sweeping, paper planes in flight, confetti, the body motion of
 * someone working out, and the secrets you find by standing somewhere or by a key sequence.
 * lobby-canvas.tsx calls `stepPlay` each frame; lobby-draw.ts calls the draws.
 */

type Point = { x: number; y: number };

// ---------------------------------------------------------------------------------------------
// Light: the switch darkens the room, blinds shut out the sun
// ---------------------------------------------------------------------------------------------

/** How dark a room gets with its lights off (alpha of the night tint). */
export const DARK_ALPHA = 0.55;
const lightLevel = new Map<LobbyRoomId, number>();
/** The frame `darkness` last eased, for `drawDarkness` (which keeps its old signature). */
const lastFrame = { now: 0, still: false };

/** Eases the room's darkness toward its switch: 0 lit, 1 dark, over about 0.4 s. */
export function darkness(room: LobbyRoomDef, now: number, dtMs: number, still: boolean): number {
  lastFrame.now = now;
  lastFrame.still = still;
  const lights = room.objects.find((object) => object.bind === "lights");
  const target = lights && switched(lights.id, now) ? 1 : 0;
  const current = lightLevel.get(room.id) ?? target;
  const next = still ? target : current + (target - current) * Math.min(1, dtMs / 140);
  lightLevel.set(room.id, Math.abs(next - target) < 0.01 ? target : next);
  return lightLevel.get(room.id)!;
}

/**
 * The office sky in the windows and the sun through them on the floor, unless the room's blinds
 * are shut (window-sky.ts, from the office clock in sky.ts). Cloud cover dims the sun; under a
 * storm it is gone. Before people.
 */
export function drawSunlight(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, now: number, still: boolean) {
  const windows = windowsOf(room);
  if (windows.length === 0) return;
  const blinds = room.objects.find((object) => object.bind === "blinds");
  const shut = blinds ? switched(blinds.id, now) : false;
  const floor = room.walk.minY - 26;
  const sky = skyAt(now, { cloud: cloudCover(currentWeather()) });
  const glossy = GLOSSY_FLOORS.has(room.id);
  for (const win of windows) {
    drawWindowSky(ctx, room, win, sky, now, still);
    // Slats over every window: rolled up open, down when shut.
    if (blinds) {
      ctx.fillStyle = "#e9e4d8";
      const drop = shut ? win.h - 8 : 4;
      for (let y = win.y + 4; y < win.y + 4 + drop; y += 3) ctx.fillRect(win.x + 3, y, win.w - 6, 2);
      ctx.fillStyle = "#b9ad94";
      ctx.fillRect(win.x + 2, win.y + 2, win.w - 4, 2);
    }
    if (shut) continue;
    const shimmer = still ? 0 : Math.sin(now / 2400 + win.x) * 0.015;
    drawSunPatch(ctx, win, floor, sky, glossy, shimmer);
  }
}

/**
 * After people (tags stay bright on top): the weather and time-of-day wash (world-ambient.ts),
 * then the night tint of a room with its lights off.
 */
export function drawDarkness(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, level: number) {
  drawAmbientAbove(ctx, room, lastFrame.now || Date.now(), lastFrame.still);
  if (level <= 0) return;
  ctx.fillStyle = `rgba(8,12,32,${DARK_ALPHA * level})`;
  ctx.fillRect(0, 0, room.size.width, room.size.height);
}

// ---------------------------------------------------------------------------------------------
// Ceiling cameras
// ---------------------------------------------------------------------------------------------

/** Small security cameras high on the wall, by room (the hallway's own is an object). They sweep. */
export const CEILING_CAMERAS: Partial<Record<LobbyRoomId, readonly Point[]>> = {
  lounge: [{ x: 1236, y: 8 }],
  library: [{ x: 1090, y: 8 }],
  cafe: [{ x: 1000, y: 8 }],
  pantry: [{ x: 940, y: 8 }],
  rest: [{ x: 1130, y: 8 }],
  office: [
    { x: 30, y: 8 },
    { x: 1440, y: 8 },
  ],
  training: [{ x: 1250, y: 8 }],
  warehouse: [
    { x: 30, y: 8 },
    { x: 1570, y: 8 },
  ],
};

/** One camera on its bracket at `x`, `y`, turning slowly, with a blinking red light. */
export function drawCamera(ctx: CanvasRenderingContext2D, x: number, y: number, now: number, still: boolean) {
  const angle = still ? 0.6 : 0.6 + Math.sin(now / 2600 + x) * 0.55;
  ctx.fillStyle = "#5f6870";
  ctx.beginPath();
  ctx.roundRect(x - 2, y, 4, 7, 1.5);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y + 7);
  ctx.rotate(angle * (x > 600 ? -1 : 1));
  ctx.fillStyle = "#d5dadd";
  ctx.beginPath();
  ctx.roundRect(-4, -3, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillRect(-2, -2.4, 10, 1.2);
  ctx.fillStyle = "#2b2f34";
  ctx.beginPath();
  ctx.roundRect(9, -2.2, 3.4, 5.4, 1.5);
  ctx.fill();
  // The recording light breathes rather than snapping on and off.
  const on = still ? 1 : 0.5 + 0.5 * Math.sin(now / 350);
  ctx.fillStyle = "#ff3b30";
  ctx.globalAlpha = 0.35 + on * 0.65;
  ctx.beginPath();
  ctx.arc(-1, -0.5, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = on * 0.25;
  ctx.beginPath();
  ctx.arc(-1, -0.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** The office's monitor bank: four little feeds flicker, each with a red REC dot. */
export function drawMonitorBank(ctx: CanvasRenderingContext2D, o: RoomObject, now: number, still: boolean) {
  const t = still ? 0 : now;
  for (let i = 0; i < 4; i++) {
    const mx = o.x + 6 + i * ((o.w - 8) / 4);
    const mw = (o.w - 8) / 4 - 8;
    const mh = o.h * 0.52 - 6;
    ctx.fillStyle = "rgba(160,220,190,0.18)";
    ctx.fillRect(mx, o.y + 2 + ((t / 50 + i * 9) % mh), mw, 2);
    ctx.fillStyle = "rgba(200,240,220,0.5)";
    ctx.fillRect(mx + 3 + ((i * 7 + Math.floor(t / 900)) % (mw - 6)), o.y + mh - 4, 2, 3);
    if (Math.floor(now / 700) % 2 === 0 || still) {
      ctx.fillStyle = "#ff3b30";
      ctx.fillRect(mx + mw - 3, o.y + 4, 2, 2);
    }
  }
}

export function drawCeilingCameras(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, now: number, still: boolean) {
  for (const spot of CEILING_CAMERAS[room.id] ?? []) drawCamera(ctx, spot.x, spot.y, now, still);
}

// ---------------------------------------------------------------------------------------------
// Paper planes and confetti
// ---------------------------------------------------------------------------------------------

type Plane = { from: Point; to: Point; at: number; ms: number; room: LobbyRoomId };
const planes: Plane[] = [];
const FLIGHT_MS = 2_600;
/** A landed plane stays this long unless picked up. */
const LANDED_MS = 60_000;

const STEP: Record<LobbyPerson["facing"], Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Throws a paper plane from `from` the way you face. How far it glides is a stable surprise
 * (seeded by who threw it and when), stopped by the walls. Returns the distance (for the record) and where it lands.
 */
export function throwPlane(room: LobbyRoomDef, from: Point, facing: LobbyPerson["facing"], seed: string, now: number) {
  const dir = STEP[facing];
  const reach = 140 + chance(seed) * 480;
  const drift = (chance(`${seed}:drift`) - 0.5) * 120;
  const { walk } = room;
  const to = {
    x: Math.min(walk.maxX, Math.max(walk.minX, from.x + dir.x * reach + (dir.x === 0 ? drift : 0))),
    y: Math.min(walk.maxY, Math.max(walk.minY, from.y + dir.y * reach + (dir.y === 0 ? drift : 0))),
  };
  planes.push({ from: { x: from.x, y: from.y - 20 }, to, at: now, ms: FLIGHT_MS, room: room.id });
  if (planes.length > 6) planes.shift();
  return { distance: Math.round(Math.hypot(to.x - from.x, to.y - from.y)), to };
}

function planeAt(plane: Plane, now: number): { p: Point; flying: boolean; heading: number } {
  const k = Math.min(1, (now - plane.at) / plane.ms);
  const ease = 1 - (1 - k) * (1 - k);
  const arc = Math.sin(k * Math.PI) * 34;
  const p = {
    x: plane.from.x + (plane.to.x - plane.from.x) * ease,
    y: plane.from.y + (plane.to.y - plane.from.y) * ease - arc + 20 * k,
  };
  return { p, flying: k < 1, heading: Math.atan2(plane.to.y - plane.from.y, plane.to.x - plane.from.x) };
}

type Spark = { x: number; y: number; vx: number; vy: number; colour: string; at: number };
const confetti: Spark[] = [];
const CONFETTI = ["#e5533d", "#f2d06b", "#3fb68b", "#38a3d8", "#8b7fe0", "#e879a8"];

/** A burst of confetti at `at` (deterministic spread), for the Konami code and big moments. */
export function burst(at: Point, now: number, count = 48) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const speed = 60 + chance(`c${i}`) * 140;
    confetti.push({
      x: at.x,
      y: at.y - 30,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 120,
      colour: CONFETTI[i % CONFETTI.length]!,
      at: now,
    });
  }
  if (confetti.length > 200) confetti.splice(0, confetti.length - 200);
}

/** Planes and confetti, drawn after people. */
export function drawAirborne(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, now: number) {
  for (let i = planes.length - 1; i >= 0; i--) {
    const plane = planes[i]!;
    if (plane.room !== room.id) continue;
    if (now - plane.at > plane.ms + LANDED_MS) {
      planes.splice(i, 1);
      continue;
    }
    const { p, flying, heading } = planeAt(plane, now);
    if (flying) {
      // A dotted trail behind it.
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      for (let k = 1; k <= 4; k++) {
        const back = planeAt(plane, now - k * 70).p;
        ctx.fillRect(back.x - 1, back.y - 1, 2, 2);
      }
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(flying ? heading : heading + 0.3);
    ctx.fillStyle = "#fbfbf8";
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-7, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#b5bcc1";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  for (let i = confetti.length - 1; i >= 0; i--) {
    const spark = confetti[i]!;
    const t = (now - spark.at) / 1000;
    if (t > 2.6) {
      confetti.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = Math.min(1, (2.6 - t) / 0.6);
    ctx.fillStyle = spark.colour;
    ctx.fillRect(spark.x + spark.vx * t, spark.y + spark.vy * t + 160 * t * t, 3, 4);
  }
  ctx.globalAlpha = 1;
}

/** Picks up a landed plane within reach of `self`. True when one was picked up. */
export function pickUpPlane(room: LobbyRoomDef, self: Point, now: number): boolean {
  for (let i = 0; i < planes.length; i++) {
    const plane = planes[i]!;
    if (plane.room !== room.id || now - plane.at < plane.ms) continue;
    if (Math.hypot(plane.to.x - self.x, plane.to.y - self.y) < 26) {
      planes.splice(i, 1);
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// Working out: the body motion, and staying on the machine keeps going
// ---------------------------------------------------------------------------------------------

/** The exercise or game object someone at `pos` is using, if they stand on its spot. */
export function activityAt(room: LobbyRoomDef, pos: Point): RoomObject | null {
  for (const object of room.objects)
    if (
      (object.kind === "exercise" || object.kind === "play") &&
      Math.hypot(object.stand.x - pos.x, object.stand.y - pos.y) < 24
    )
      return object;
  return null;
}

/** The body motion of someone working out or playing, like an emote's (lift up, turn), stepped like the pixel art. */
export function activityMotion(
  room: LobbyRoomDef,
  person: Pick<LobbyPerson, "status">,
  pos: Point,
  now: number,
): { lift: number; turn: number } | null {
  const status = person.status;
  if (!status || Date.parse(status.until) <= now) return null;
  if (status.kind !== "workout" && status.kind !== "playing") return null;
  const step = (value: number, size: number) => Math.round(value / size) * size;
  switch (activityAt(room, pos)?.bind) {
    case "treadmill":
    case "jog":
      return { lift: step(Math.abs(Math.sin(now / 85)) * 4, 1), turn: 0 };
    case "punchbag":
      return { lift: 0, turn: step(Math.sin(now / 130) * 0.22, 0.11) };
    case "yoga":
      return { lift: step(Math.max(0, Math.sin(now / 900)) * 3, 1), turn: step(Math.sin(now / 1400) * 0.35, 0.07) };
    case "pullup":
      return { lift: step((Math.sin(now / 450) + 1) * 6, 2), turn: 0 };
    default:
      return { lift: step(Math.abs(Math.sin(now / 160)) * 2, 1), turn: step(Math.sin(now / 240) * 0.12, 0.06) };
  }
}

/** Reps a hold keeps going for before you have to press again (about a minute). */
const HOLD_REPS = 8;
const hold = { object: "", reps: 0, last: 0 };

/** Standing still on a machine after a use keeps working out: each rep is a new use, the server's cooldown applies. */
function keepWorkingOut(room: LobbyRoomDef, self: Point, moving: boolean, status: LobbyPerson["status"], now: number) {
  const object = activityAt(room, self);
  if (moving || !object || object.kind !== "exercise") {
    hold.object = "";
    hold.reps = 0;
    return;
  }
  if (status?.kind === "workout" && Date.parse(status.until) > now && hold.object !== object.id) {
    hold.object = object.id;
    hold.reps = 0;
    hold.last = now;
  }
  if (hold.object !== object.id || hold.reps >= HOLD_REPS) return;
  const use = playFrame()?.objects?.get(object.id);
  const gap = objectKind(object.kind).cooldownMs + 300;
  if ((!use || use.until <= now) && now - hold.last >= gap) {
    hold.last = now;
    hold.reps += 1;
    lobbySession().useObject(object.id);
  }
}

// ---------------------------------------------------------------------------------------------
// Secrets found by standing somewhere, by pets, or by keys
// ---------------------------------------------------------------------------------------------

const KONAMI = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];
let konamiAt = 0;
let listening = false;

/** Feeds one key to the Konami matcher. True when the sequence just completed. */
export function konamiKey(key: string): boolean {
  const k = key.length === 1 ? key.toLowerCase() : key;
  if (k === KONAMI[konamiAt]) konamiAt += 1;
  else konamiAt = k === KONAMI[0] ? 1 : 0;
  if (konamiAt === KONAMI.length) {
    konamiAt = 0;
    return true;
  }
  return false;
}

function listenForKonami() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null;
    // Typing in chat or in a panel never counts.
    if (target?.closest?.("input, textarea, [contenteditable='true'], [data-lobby-app]")) return;
    if (!konamiKey(event.key)) return;
    const self = playFrame()?.self;
    if (!self) return;
    burst(self, Date.now());
    foundSecret("konami");
  });
}

/** How long standing still near a sleeping cat, or before the hallway painting, takes. */
export const PURR_MS = 5_000;
export const LOOK_MS = 4_000;

const still = { since: 0, at: { x: 0, y: 0 } };
const purred = new Set<string>();
const pats = new Map<string, number>();
const hearts = new Map<string, boolean>();
/** The hallway painting showed its message (drawn by world-props.ts). */
export const reveal = { painting: -Infinity };

export type PlayStep = {
  room: LobbyRoomDef;
  self: Point | null;
  moving: boolean;
  status: LobbyPerson["status"];
  pets: readonly PetDraw[] | undefined;
  now: number;
};

/** The `until` of the last status you got, so a new coffee is noticed once. */
let lastStatus = "";

/** One cup in twenty is golden: seeded by who made it and when, so it cannot be rerolled by asking again. */
export const goldenCup = (sub: string, until: string): boolean => chance(`${sub}:${until}`) < 0.05;

/** Per-frame play: secrets by standing still, pets, the Konami listener and holding a workout. */
export function stepPlay({ room, self, moving, status, pets, now }: PlayStep) {
  listenForKonami();
  if (!self) return;
  if (status && status.until !== lastStatus) {
    lastStatus = status.until;
    if (status.kind === "coffee" && Date.parse(status.until) > now && goldenCup(playFrame()?.you ?? "", status.until)) {
      say("🏆 A golden cup!", { x: self.x, y: self.y - 40 }, 3_000, now);
      foundSecret("golden-cup");
    }
  }
  keepWorkingOut(room, self, moving, status, now);
  if (moving || Math.hypot(self.x - still.at.x, self.y - still.at.y) > 2) {
    still.since = now;
    still.at = { x: self.x, y: self.y };
  }
  const quiet = now - still.since;
  // A sleeping cat purrs for someone who keeps it quiet company.
  for (const pet of pets ?? []) {
    const name = pet.pet.name;
    if (
      pet.pet.species === "cat" &&
      pet.pose === "sleep" &&
      quiet >= PURR_MS &&
      Math.hypot(pet.x - self.x, pet.y - self.y) < 70 &&
      !purred.has(name)
    ) {
      purred.add(name);
      say(`💤 ${name} purrs…`, { x: pet.x, y: pet.y - 20 }, 3_200, now);
      foundSecret("purring-cat");
    }
    // A new heart is a pat that landed (a refused pat has no heart).
    const heart = pet.heart >= 0 && !pet.refused;
    if (heart && !hearts.get(name)) pats.set(name, now);
    hearts.set(name, heart);
  }
  let recent = 0;
  for (const at of pats.values()) if (now - at < 60_000) recent += 1;
  if (recent >= 3) foundSecret("pet-pals");
  // Look at the hallway painting long enough and its hidden line shows.
  const painting = room.objects.find((object) => object.bind === "painting");
  if (painting && quiet >= LOOK_MS && Math.hypot(painting.stand.x - self.x, painting.stand.y - self.y) < 30) {
    if (now - reveal.painting > 8_000) {
      reveal.painting = now;
      foundSecret("hidden-message");
    }
  }
}

/** A personal best, kept per account in this browser. True when `value` beat it. */
export function personalBest(key: string, value: number): boolean {
  const best = readPlay<number>(key, 0);
  if (value <= best) return false;
  writePlay(key, value);
  return true;
}

/** For tests. */
export function resetFx() {
  planes.length = 0;
  confetti.length = 0;
  lightLevel.clear();
  purred.clear();
  pats.clear();
  hearts.clear();
  still.since = 0;
  konamiAt = 0;
  hold.object = "";
  hold.reps = 0;
  reveal.painting = -Infinity;
  lastStatus = "";
}
