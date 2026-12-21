import { AVATAR_RADIUS, officeKitKind, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import type { DrawPerson } from "./lobby-draw";
import {
  addKind,
  CANDIES,
  clockText,
  FOLDERS,
  gelLevel,
  JAM_AT,
  JAM_CHANCE,
  FEED_MS,
  jarNow,
  KIT_FEAT_KINDS,
  pickBy,
  PLASTERS,
  pressGel,
  printBusy,
  printPhase,
  refillIn,
  SANITIZER_LINES,
  SCAN_MS,
  takeCandy,
  TEST_PAGES,
  type Gel,
  type Jar,
} from "./office-kit";
import {
  clamp01,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  noise1,
  spring,
  stepSpring,
  type Spring,
} from "./procedural";
import { registerPropReplay, type PropPlay } from "./prop-relay";
import {
  AID_OPENING,
  CABINET_BAYS,
  COPIER,
  DISPENSER,
  dispenserAt,
  GEL_WINDOW,
  JAR_GLASS,
  NOZZLE,
  PUSH_PLATE,
} from "./room-art-office-kit";
import { onCanvas } from "./wardrobe";
import type { ObjectHandler, ObjectRunContext, registerObjectHandler } from "./world-objects";
import { chance, foundFeat, markUse, over, playFrame, readPlay, say, sendPlay, writePlay } from "./world-play";

/**
 * The office kit (v2.35): hand sanitizers, first aid kits, candy jars, printers and filing
 * cabinets. Placements are in contracts `lobby-office-kit.ts`, the still art in
 * room-art-office-kit.ts, the pure logic and word tables in office-kit.ts.
 *
 * A use runs here at once and is sent to the room as a `prop` play (lobby-props.ts) with its seed and
 * a count; everyone else in the room replays it from `officeKitReplays`, so they see the same pump,
 * the same plaster, the same page coming out (or jamming). Motion is procedural (procedural.ts):
 * springs for the door, the lid and the drawer, a damped press for the pump, gravity for the drop.
 * Under reduced motion every state still shows, without the motion between.
 *
 * The plaster you take from a first aid kit sits on your head for 20 s, for everyone in the room:
 * lobby-draw.ts calls `drawPlasters` after the people are drawn. It costs nothing while nobody wears one.
 */

type Ctx = CanvasRenderingContext2D;
type Draw = NonNullable<ObjectHandler["draw"]>;
type Run = (context: ObjectRunContext, now: number) => void;

const TAU = Math.PI * 2;
/** How long the "Feel better" glyph floats (lobby-state.ts's `EMOTE_MS`, kept apart to avoid an import cycle). */
export const KIT_EMOTE_MS = 2_000;
/** How long a plaster stays on someone's head. */
export const PLASTER_MS = 20_000;
/** The first aid door stays open this long, the jar lid this long, a drawer this long. */
const DOOR_OPEN_MS = 3_200;
const LID_MS = 1_300;
const DRAWER_MS = 2_600;
const WRAPPER_MS = 1_600;

const reduced = () => playFrame()?.reducedMotion ?? false;
const you = () => playFrame()?.you ?? "anon";
const roomKey = (room: Pick<LobbyRoomDef, "id">, object: Pick<RoomObject, "id">) => `${room.id}:${object.id}`;
const keyHere = (object: Pick<RoomObject, "id">) => `${playFrame()?.room.id ?? ""}:${object.id}`;

// ---------------------------------------------------------------------------------------------
// State, per object (by room and id): shared plays land here from runs and replays alike
// ---------------------------------------------------------------------------------------------

type Motion = { a: Spring; last: number };
const motions = new Map<string, Motion>();
const gels = new Map<string, Gel>();
const pumps = new Map<string, { at: number; squirted: boolean }>();
const doors = new Map<string, number>();
const jars = new Map<string, Jar>();
const lids = new Map<string, number>();
const wrappers = new Map<string, { at: number; colour: string }>();
type Job = { at: number; jam: boolean; page: number; told: boolean };
const jobs = new Map<string, Job>();
const drawers = new Map<string, { at: number; drawer: number }>();
/** Plasters on heads, by sub. */
const plasters = new Map<string, { until: number; plaster: number; at: number }>();

/** A spring kept for one object, stepped by the time since it was last drawn. */
function motion(key: string, now: number): { m: Motion; dt: number } {
  let m = motions.get(key);
  if (!m) {
    m = { a: spring(0), last: now };
    motions.set(key, m);
  }
  const dt = Math.min(0.05, Math.max(0, (now - m.last) / 1000));
  m.last = now;
  return { m, dt };
}

/** Eases `m` towards `target` with a little overshoot, or snaps under reduced motion. */
function drive(m: Motion, target: number, dt: number, stiffness = 170, damping = 13) {
  if (reduced()) {
    m.a.x = target;
    m.a.v = 0;
  } else stepSpring(m.a, target, stiffness, damping, dt);
  return m.a.x;
}

/** Resets everything (tests). */
export function resetOfficeKit() {
  for (const map of [motions, gels, pumps, doors, jars, lids, wrappers, jobs, drawers, plasters]) map.clear();
}

/** What the kit knows about room `room`'s object `id` (tests). */
export const kitState = (room: string, id: string) => ({
  gel: gels.get(`${room}:${id}`),
  jar: jars.get(`${room}:${id}`),
  job: jobs.get(`${room}:${id}`),
  drawer: drawers.get(`${room}:${id}`),
  door: doors.get(`${room}:${id}`),
});

/** Who wears a plaster now, and which (tests). */
export const plasterOn = (sub: string, now: number): number | null => {
  const p = plasters.get(sub);
  return p && p.until > now ? p.plaster : null;
};

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

const circle = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};
const round = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fill();
};
const vgrad = (ctx: Ctx, y0: number, y1: number, a: string, b: string) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
};
/** Skips drawing objects off the canvas (the room draws only near the camera, but zoomed in that is still wide). */
const offCanvas = (ctx: Ctx, o: RoomObject, margin = 20) =>
  typeof ctx.getTransform === "function" &&
  !onCanvas(
    ctx.getTransform(),
    { x: o.x - margin, y: o.y - margin, w: o.w + margin * 2, h: o.h + margin * 2 },
    ctx.canvas,
  );

/** A pump press: down fast, back up with a little bounce. 0..1 depth. */
export function pressDepth(ms: number, still: boolean): number {
  if (!(ms >= 0)) return 0;
  if (still) return ms < 300 ? 1 : 0;
  const t = ms / 1000;
  if (t < 0.09) return easeOutCubic(t / 0.09);
  const back = t - 0.09;
  return Math.max(0, Math.exp(-back * 13) * Math.cos(back * 26));
}

/** Tells the room you used `object` (lobby-props.ts): a seed and a count, never text. */
function share(object: RoomObject, seed: string, n?: number) {
  sendPlay({ kind: "prop", object: object.id, seed, ...(n === undefined ? {} : { n }) });
}

/** Counts this kind of gadget towards the feat (four of the five). */
function noteKind(object: RoomObject, now: number) {
  const kind = object.bind ? officeKitKind(object.bind) : null;
  if (!kind) return;
  const seen = addKind(readPlay<string[]>("officeKit", []), kind);
  writePlay("officeKit", seen);
  if (seen.length >= KIT_FEAT_KINDS) foundFeat("office-kit", over(object), now);
}

/** Above someone's head, where speech goes. */
const overHead = (at: { x: number; y: number }) => ({ x: at.x, y: at.y - AVATAR_RADIUS * 2.6 });

// ---------------------------------------------------------------------------------------------
// Hand sanitizer
// ---------------------------------------------------------------------------------------------

/** A press `n` encodes: the level after it in hundredths, plus 1000 when nothing came out. */
const gelCount = (level: number, squirted: boolean) => Math.round(level * 100) + (squirted ? 0 : 1000);

function showGel(room: LobbyRoomDef, object: RoomObject, key: string, n: number, now: number) {
  const squirted = n < 1000;
  const k = roomKey(room, object);
  gels.set(k, { level: (n % 1000) / 100, at: now });
  pumps.set(k, { at: now, squirted });
  markUse(object.id, now);
  say(
    squirted ? `🍋 ${pickBy(SANITIZER_LINES, chance(key))}` : "🫧 Pfft… empty. It refills slowly.",
    over(object),
    2_000,
    now,
  );
}

const runSanitizer: Run = ({ object, room }, now) => {
  const seed = String(now);
  const { gel, squirted } = pressGel(gels.get(roomKey(room, object)), now);
  const n = gelCount(gel.level, squirted);
  showGel(room, object, `${you()}:${seed}`, n, now);
  share(object, seed, n);
  noteKind(object, now);
};

const drawSanitizer: Draw = (ctx, o, now) => {
  if (offCanvas(ctx, o)) return;
  const k = keyHere(o);
  const head = dispenserAt(o);
  const still = reduced();
  const pump = pumps.get(k);
  const ms = pump ? now - pump.at : -1;
  const level = gelLevel(gels.get(k), now);
  // The gel in its window: lemon yellow, sloshing for a moment after a press.
  const win = { x: head.x + GEL_WINDOW.x, y: head.y + GEL_WINDOW.y, w: GEL_WINDOW.w, h: GEL_WINDOW.h };
  const slosh = !still && ms >= 0 && ms < 1_400 ? Math.exp(-ms / 380) * Math.sin(ms / 55) * 0.9 : 0;
  const top = win.y + win.h * (1 - level);
  if (level > 0.01) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(win.x, win.y, win.w, win.h, 1.2);
    ctx.clip();
    ctx.fillStyle = vgrad(ctx, top, win.y + win.h, "#fff3a6", "#e9cf4f");
    ctx.beginPath();
    ctx.moveTo(win.x, top + slosh);
    ctx.quadraticCurveTo(win.x + win.w / 2, top - slosh * 0.4, win.x + win.w, top - slosh);
    ctx.lineTo(win.x + win.w, win.y + win.h);
    ctx.lineTo(win.x, win.y + win.h);
    ctx.closePath();
    ctx.fill();
    // A bubble rising after a press.
    if (!still && ms >= 0 && ms < 1_200 && level > 0.15) {
      const rise = ms / 1_200;
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      circle(ctx, win.x + win.w * 0.62 + Math.sin(rise * 9) * 0.6, win.y + win.h - rise * (win.h * level), 0.7);
    }
    ctx.restore();
  }
  // The level marks on the window glass.
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.fillRect(win.x + 0.8, win.y + 0.6, 1, win.h - 1.2);
  // The push plate, pressed in and springing back.
  const d = pressDepth(ms, still) * 1.6;
  const plate = { x: head.x + PUSH_PLATE.x, y: head.y + PUSH_PLATE.y + d, w: PUSH_PLATE.w, h: PUSH_PLATE.h - d * 0.35 };
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  round(ctx, plate.x, plate.y + 0.6, plate.w, plate.h, 1.4);
  ctx.fillStyle = vgrad(ctx, plate.y, plate.y + plate.h, "#9aa6b2", "#6d7884");
  round(ctx, plate.x, plate.y, plate.w, plate.h, 1.4);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  round(ctx, plate.x + 1, plate.y + 0.4, plate.w - 2, 0.8, 0.4);
  // The drop: it swells at the nozzle, then falls (onto the stand's tray, or out of sight).
  if (pump?.squirted && ms >= 0 && ms < 900) {
    const nx = head.x + NOZZLE.x;
    const ny = head.y + NOZZLE.y;
    const floor = o.h > DISPENSER.h + 10 ? head.y + DISPENSER.h + 4 : ny + 12;
    const swell = clamp01(ms / 160);
    const t = Math.max(0, ms - 160) / 1000;
    const y = still ? ny + 2 : Math.min(floor, ny + 1 + 140 * t * t);
    const landed = y >= floor;
    ctx.globalAlpha = landed ? clamp01(1 - (ms - 500) / 300) : 0.95;
    ctx.fillStyle = "#f4dd5c";
    if (landed) {
      ctx.beginPath();
      ctx.ellipse(nx, floor + 0.3, 1.8, 0.6, 0, 0, TAU);
      ctx.fill();
    } else {
      const r = 0.6 + swell * 0.6;
      ctx.beginPath();
      ctx.ellipse(nx, y, r, r * (1 + Math.min(0.8, t * 6)), 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      circle(ctx, nx - r * 0.35, y - r * 0.3, r * 0.3);
    }
    ctx.globalAlpha = 1;
  }
};

// ---------------------------------------------------------------------------------------------
// First aid kit
// ---------------------------------------------------------------------------------------------

/** The "Feel better" glyph over `sub` for a moment, on this screen (the plaster stays 20 s). */
function feelBetter(sub: string, now: number) {
  const drawn = playFrame()?.drawn?.find((person) => person.entry.person.sub === sub);
  if (drawn) drawn.entry.emote = { glyph: "🩹", emote: null, until: now + KIT_EMOTE_MS };
}

function showAid(
  room: LobbyRoomDef,
  object: RoomObject,
  sub: string,
  plaster: number,
  at: { x: number; y: number },
  now: number,
) {
  doors.set(roomKey(room, object), now);
  markUse(object.id, now);
  const p = PLASTERS[plaster % PLASTERS.length]!;
  plasters.set(sub, { until: now + PLASTER_MS, plaster: plaster % PLASTERS.length, at: now });
  feelBetter(sub, now);
  say(`🩹 ${p.name.charAt(0).toUpperCase()}${p.name.slice(1)}. Feel better!`, overHead(at), 2_600, now);
}

const runFirstAid: Run = ({ object, room }, now) => {
  const seed = String(now);
  const plaster = Math.floor(chance(`${you()}:${seed}`) * PLASTERS.length) % PLASTERS.length;
  showAid(room, object, you(), plaster, playFrame()?.self ?? object.stand, now);
  share(object, seed, plaster);
  noteKind(object, now);
};

const drawFirstAid: Draw = (ctx, o, now) => {
  if (offCanvas(ctx, o)) return;
  const k = keyHere(o);
  const opened = doors.get(k);
  const open = opened !== undefined && now - opened < DOOR_OPEN_MS ? 1 : 0;
  const { m, dt } = motion(k, now);
  const a = drive(m, open, dt, 120, 11);
  // The door swings on its left hinge up to about 110°.
  const angle = clamp01(a) * 1.92 + Math.min(0, a) * 0.3;
  const c = Math.cos(angle);
  const lift = Math.sin(angle) * 2.2;
  const x0 = o.x + AID_OPENING.x - 0.5;
  const y0 = o.y + AID_OPENING.y - 0.5;
  const w = AID_OPENING.w + 1;
  const h = AID_OPENING.h + 1;
  const x1 = x0 + w * c;
  // The door's shadow falls into the cabinet while it opens.
  if (a > 0.02 && c > -0.2) {
    ctx.fillStyle = `rgba(30,30,40,${0.22 * clamp01(1 - Math.abs(c - 0.4))})`;
    ctx.fillRect(x0, y0, Math.max(0, x1 - x0) + 3, h);
  }
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y0 - lift);
  ctx.lineTo(x1, y0 + h + lift);
  ctx.lineTo(x0, y0 + h);
  ctx.closePath();
  if (c >= 0) {
    // The outside: white, a red cross, a handle on the free edge.
    ctx.fillStyle = vgrad(ctx, y0, y0 + h, "#ffffff", "#e9e9e3");
    ctx.fill();
    ctx.strokeStyle = "rgba(120,120,110,0.45)";
    ctx.lineWidth = 0.4;
    ctx.stroke();
    const cx = x0 + (w / 2) * c;
    const cy = y0 + h / 2;
    const arm = 3.2;
    ctx.fillStyle = "#d93a3a";
    ctx.fillRect(cx - arm * c, cy - 1.4, arm * 2 * c, 2.8);
    ctx.fillRect(cx - 1.4 * c, cy - arm, 2.8 * c, arm * 2);
    ctx.fillStyle = "#8a929a";
    if (c > 0.15) round(ctx, x1 - 2.4 * c, cy - 2, 1.2, 4, 0.6);
  } else {
    // Past square: the door's inside, greyer, to the left of the hinge.
    ctx.fillStyle = vgrad(ctx, y0, y0 + h, "#d9dbdc", "#bfc3c6");
    ctx.fill();
    ctx.strokeStyle = "rgba(90,90,90,0.4)";
    ctx.lineWidth = 0.4;
    ctx.stroke();
  }
};

/** The plasters on everyone's heads (lobby-draw.ts calls this after the people). Nothing to do while none is worn. */
export function drawPlasters(ctx: Ctx, people: readonly DrawPerson[], room: Pick<LobbyRoomDef, "seats">, now: number) {
  if (plasters.size === 0) return;
  for (const [sub, p] of plasters) if (p.until <= now) plasters.delete(sub);
  if (plasters.size === 0) return;
  const R = AVATAR_RADIUS;
  const headR = R * 0.72;
  for (const drawn of people) {
    const p = plasters.get(drawn.entry.person.sub);
    if (!p) continue;
    const seatId = drawn.entry.person.seat;
    const seat = seatId ? room.seats.find((s) => s.id === seatId) : undefined;
    if (seat && (seat.kind === "bed" || seat.kind === "hammock")) continue;
    const headY = drawn.pos.y + (seat ? -R * 0.55 : -R * 0.9);
    const look = PLASTERS[p.plaster]!;
    const age = now - p.at;
    const pop = reduced() ? 1 : easeOutBack(clamp01(age / 260));
    ctx.save();
    ctx.globalAlpha = clamp01((p.until - now) / 800);
    ctx.translate(drawn.pos.x + headR * 0.32, headY - headR * 0.78);
    ctx.rotate(-0.55);
    ctx.scale(pop, pop);
    const w = R * 0.95;
    const h = R * 0.34;
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    round(ctx, -w / 2 + 0.4, -h / 2 + 0.6, w, h, h / 2);
    ctx.fillStyle = look.colour;
    round(ctx, -w / 2, -h / 2, w, h, h / 2);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    round(ctx, -w * 0.18, -h / 2 + 0.6, w * 0.36, h - 1.2, 1);
    ctx.fillStyle = look.dots;
    for (const dx of [-0.36, -0.27, 0.27, 0.36]) circle(ctx, dx * w, 0, 0.45);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------
// Candy jar
// ---------------------------------------------------------------------------------------------

/** A take `n` encodes: candies left after it plus one; 0 is a try at an empty jar. */
function showCandy(room: LobbyRoomDef, object: RoomObject, key: string, n: number, now: number) {
  const k = roomKey(room, object);
  lids.set(k, now);
  markUse(object.id, now);
  if (n <= 0) {
    const jar = jarNow(jars.get(k), now);
    jars.set(k, { left: 0, emptyAt: jar.left <= 0 && jar.emptyAt !== null ? jar.emptyAt : now });
    say(`🫙 Empty! Refill in ${clockText(refillIn(jars.get(k), now))}. The intern is on it.`, over(object), 2_600, now);
    return;
  }
  const left = n - 1;
  jars.set(k, { left, emptyAt: left === 0 ? now : null });
  const candy = pickBy(CANDIES, chance(key));
  wrappers.set(k, { at: now, colour: candy.colour });
  say(left === 0 ? `🍬 ${candy.flavour}! That was the last one.` : `🍬 ${candy.flavour}!`, over(object), 2_000, now);
}

const runCandy: Run = ({ object, room }, now) => {
  const seed = String(now);
  const next = takeCandy(jars.get(roomKey(room, object)), now);
  const n = next ? next.left + 1 : 0;
  showCandy(room, object, `${you()}:${seed}`, n, now);
  share(object, seed, n);
  if (next) noteKind(object, now);
};

/** The lid's lift (units) and tilt over a take: up quickly, a moment open, down with a bounce. */
export function lidPose(ms: number, still: boolean): { lift: number; tilt: number } {
  if (!(ms >= 0) || ms >= LID_MS) return { lift: 0, tilt: 0 };
  if (still) return { lift: 4, tilt: -0.3 };
  const up = easeOutCubic(clamp01(ms / 220));
  const down = ms > 850 ? easeOutBack(clamp01((ms - 850) / 450), 2.2) : 0;
  const k = up * (1 - down);
  return { lift: k * 5, tilt: -k * 0.38 };
}

const drawCandyJar: Draw = (ctx, o, now) => {
  if (offCanvas(ctx, o)) return;
  const k = keyHere(o);
  const left = jarNow(jars.get(k), now).left;
  const gx = o.x + JAR_GLASS.x;
  const gy = o.y + JAR_GLASS.y;
  const gw = JAR_GLASS.w;
  const gh = JAR_GLASS.h;
  // The candies, packed from the bottom in rows of three.
  for (let i = 0; i < left; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const cx = gx + 2.6 + col * 3.4 + (row % 2) * 0.8;
    const cy = gy + gh - 2.3 - row * 2.6;
    ctx.fillStyle = CANDIES[(i * 5 + 2) % CANDIES.length]!.colour;
    circle(ctx, cx, cy, 1.55);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    circle(ctx, cx - 0.5, cy - 0.5, 0.45);
  }
  // The front glass: a soft highlight and a thin rim.
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  round(ctx, gx + 1, gy + 1.5, 1.4, gh - 4, 0.7);
  ctx.strokeStyle = "rgba(120,160,180,0.55)";
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.roundRect(gx, gy, gw, gh, [3, 3, 4, 4]);
  ctx.stroke();
  // The lid, lifting and tilting on its back edge.
  const lid = lidPose(lids.has(k) ? now - lids.get(k)! : -1, reduced());
  ctx.save();
  ctx.translate(gx + gw - 1, gy - 1 - lid.lift);
  ctx.rotate(lid.tilt);
  ctx.fillStyle = vgrad(ctx, -3.5, 0, "#ff7a8a", "#d63a52");
  round(ctx, -gw + 1, -3.4, gw, 3.6, 1.6);
  ctx.fillStyle = "#ffd1d8";
  circle(ctx, -gw / 2 + 1, -4.2, 1.3);
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  round(ctx, -gw + 2.4, -3, gw - 3, 0.8, 0.4);
  ctx.restore();
  // The wrapper of the candy just taken, fluttering down beside the jar.
  const wrap = wrappers.get(k);
  const wm = wrap ? now - wrap.at : -1;
  if (wrap && wm >= 0 && wm < WRAPPER_MS && !reduced()) {
    const t = wm / WRAPPER_MS;
    const wx = o.x + o.w / 2 + 11 * t + Math.sin(t * 9) * 1.4;
    const wy = o.y + 2 - 8 * Math.sin(Math.PI * Math.min(1, t * 1.4)) + 14 * t * t;
    ctx.save();
    ctx.globalAlpha = clamp01((1 - t) * 3);
    ctx.translate(wx, wy);
    ctx.rotate(t * 7 + noise1(t * 4, 3) * 0.8);
    ctx.fillStyle = wrap.colour;
    ctx.beginPath();
    ctx.moveTo(-2.4, -1.1);
    ctx.lineTo(0, 0);
    ctx.lineTo(-2.4, 1.1);
    ctx.moveTo(2.4, -1.1);
    ctx.lineTo(0, 0);
    ctx.lineTo(2.4, 1.1);
    ctx.fill();
    circle(ctx, 0, 0, 0.9);
    ctx.restore();
  }
};

// ---------------------------------------------------------------------------------------------
// Printer
// ---------------------------------------------------------------------------------------------

function showPrint(room: LobbyRoomDef, object: RoomObject, key: string, now: number) {
  const jam = chance(`${key}:jam`) < JAM_CHANCE;
  const page = Math.floor(chance(key) * TEST_PAGES.length) % TEST_PAGES.length;
  jobs.set(roomKey(room, object), { at: now, jam, page, told: false });
  markUse(object.id, now);
  say("🖨️ Printing a test page…", over(object), 1_800, now);
}

const runPrinter: Run = ({ object, room }, now) => {
  const job = jobs.get(roomKey(room, object));
  if (job && printBusy(now - job.at)) {
    say("🖨️ Busy. One page at a time!", over(object), 1_600, now);
    return;
  }
  const seed = String(now);
  showPrint(room, object, `${you()}:${seed}`, now);
  share(object, seed);
  noteKind(object, now);
};

/** What the printer says once its page is out (or stuck), once per job; null until then. */
export function printerNews(job: Job | undefined, now: number): string | null {
  if (!job || job.told) return null;
  const ms = now - job.at;
  const due = job.jam ? SCAN_MS + FEED_MS * JAM_AT : SCAN_MS + FEED_MS;
  if (ms < due || ms > due + 4_000) return null;
  job.told = true;
  return job.jam ? "⚠️ PC LOAD LETTER (what does that even mean?)" : `📄 Test page: ${TEST_PAGES[job.page]}`;
}

/** A tiny drawing on a test page, in the page's box: what it shows depends on the page. */
function pageArt(ctx: Ctx, page: number, x: number, y: number, w: number, h: number) {
  switch (page % 4) {
    case 0: {
      // A bar chart.
      const colours = ["#3e63dd", "#46a758", "#f76b15", "#e5484d"];
      for (let i = 0; i < 4; i++) {
        const bh = h * (0.3 + ((i * 37) % 60) / 100);
        ctx.fillStyle = colours[i]!;
        ctx.fillRect(x + w * 0.15 + i * w * 0.18, y + h - bh, w * 0.12, bh);
      }
      return;
    }
    case 1: {
      // Big letters: two thick lines and a smaller one.
      ctx.fillStyle = "#2b2b33";
      ctx.fillRect(x + w * 0.12, y + h * 0.15, w * 0.76, h * 0.22);
      ctx.fillRect(x + w * 0.12, y + h * 0.48, w * 0.6, h * 0.16);
      ctx.fillStyle = "#8a8f98";
      ctx.fillRect(x + w * 0.12, y + h * 0.75, w * 0.4, h * 0.1);
      return;
    }
    case 2: {
      // A smiley (or a cat, from far away).
      ctx.fillStyle = "#f2c94c";
      circle(ctx, x + w / 2, y + h / 2, Math.min(w, h) * 0.38);
      ctx.fillStyle = "#2b2b33";
      circle(ctx, x + w * 0.4, y + h * 0.42, 0.5);
      circle(ctx, x + w * 0.6, y + h * 0.42, 0.5);
      ctx.fillRect(x + w * 0.4, y + h * 0.6, w * 0.2, 0.5);
      return;
    }
    default: {
      // A colour gradient.
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, "#ff6b6b");
      g.addColorStop(0.5, "#ffd166");
      g.addColorStop(1, "#4cc9f0");
      ctx.fillStyle = g;
      ctx.fillRect(x + w * 0.1, y + h * 0.2, w * 0.8, h * 0.6);
    }
  }
}

const drawPrinter: Draw = (ctx, o, now) => {
  if (offCanvas(ctx, o, 30)) return;
  const k = keyHere(o);
  const job = jobs.get(k);
  const still = reduced();
  const phase = job ? printPhase(now - job.at, job.jam) : ({ phase: "idle" } as const);
  const sx = o.w / COPIER.w;
  const sy = o.h / COPIER.h;
  const X = (u: number) => o.x + u * sx;
  const Y = (u: number) => o.y + u * sy;
  const jammed =
    phase.phase !== "idle" && phase.phase !== "scan" && phase.jam && (phase.phase === "done" || phase.k >= JAM_AT);
  const blink = still ? true : Math.floor(now / 260) % 2 === 0;

  // The scanning light bar, sweeping under the smoked glass.
  if (phase.phase === "scan") {
    const g = COPIER.glass;
    const t = still ? 0.5 : easeInOutSine(phase.k);
    const bx = X(g.x + 1 + (g.w - 3) * t);
    ctx.save();
    ctx.beginPath();
    ctx.rect(X(g.x), Y(g.y), g.w * sx, g.h * sy);
    ctx.clip();
    ctx.fillStyle = "rgba(150,230,255,0.22)";
    ctx.fillRect(bx - 4 * sx, Y(g.y), 8 * sx, g.h * sy);
    ctx.fillStyle = "rgba(190,245,255,0.55)";
    ctx.fillRect(bx - 1.6 * sx, Y(g.y), 3.2 * sx, g.h * sy);
    ctx.fillStyle = "#f2fdff";
    ctx.fillRect(bx - 0.5 * sx, Y(g.y), 1 * sx, g.h * sy);
    ctx.restore();
    // Light spilling out at the lid's front edge.
    ctx.fillStyle = "rgba(170,240,255,0.5)";
    ctx.fillRect(bx - 3 * sx, Y(19), 6 * sx, 0.8 * sy);
  }

  // The display: a ready bar, the job's progress, or a blinking warning.
  const d = COPIER.display;
  if (jammed) {
    if (blink) {
      ctx.fillStyle = "#ff5a4f";
      ctx.fillRect(X(d.x + d.w / 2 - 0.6), Y(d.y + 0.9), 1.2 * sx, 2.2 * sy);
      ctx.fillRect(X(d.x + d.w / 2 - 0.6), Y(d.y + 3.6), 1.2 * sx, 0.7 * sy);
    }
  } else if (phase.phase === "scan" || phase.phase === "feed") {
    const k = phase.phase === "scan" ? phase.k * 0.4 : 0.4 + phase.k * 0.6;
    ctx.fillStyle = "#7df0b0";
    ctx.fillRect(X(d.x + 1), Y(d.y + 1.8), (d.w - 2) * k * sx, 1.4 * sy);
  } else {
    ctx.fillStyle = "rgba(125,240,176,0.75)";
    ctx.fillRect(X(d.x + 1), Y(d.y + 1.8), 3 * sx, 1.4 * sy);
    ctx.fillRect(X(d.x + 5), Y(d.y + 1.8), 2 * sx, 1.4 * sy);
  }
  // The status light: steady green, blinking while busy, red when jammed.
  const busy = phase.phase === "scan" || phase.phase === "feed";
  ctx.fillStyle = jammed ? (blink ? "#ff4d3d" : "#5a2a2a") : busy && !blink ? "#1f5a3a" : "#3fe08e";
  circle(ctx, X(COPIER.led.x), Y(COPIER.led.y), 0.95 * Math.min(sx, sy));

  // The page, sliding out of the slot into the tray (or crumpled half way).
  if (job && (phase.phase === "feed" || phase.phase === "done")) {
    const pg = COPIER.page;
    const s = COPIER.slot;
    const out = phase.phase === "done" ? (job.jam ? JAM_AT : 1) : phase.k;
    const len = pg.len * out;
    const px = X(pg.x);
    const pw = pg.w * sx;
    const py = Y(s.y + 1);
    const ph = len * sy;
    const fade = phase.phase === "done" && !job.jam ? clamp01((1 - phase.k) / 0.12) : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(px + 0.6, py + 0.8, pw, ph);
    if (job.jam && out >= JAM_AT - 1e-6) {
      // Crumpled: an accordion of shaded folds with a ragged edge.
      const folds = 5;
      for (let i = 0; i < folds; i++) {
        const fx = px + (pw / folds) * i;
        ctx.fillStyle = i % 2 ? "#e4e2dc" : "#ffffff";
        ctx.beginPath();
        ctx.moveTo(fx, py);
        ctx.lineTo(fx + pw / folds, py);
        ctx.lineTo(fx + pw / folds, py + ph - (i % 2 ? 1.2 : 0) * sy);
        ctx.lineTo(fx, py + ph - (i % 2 ? 0 : 1.2) * sy);
        ctx.closePath();
        ctx.fill();
      }
      // A little puff of toner dust.
      if (!still && phase.phase === "feed") {
        ctx.fillStyle = "rgba(90,90,100,0.25)";
        const puff = noise1(now / 200, 5);
        circle(ctx, px + pw * 0.7, py + ph + 1.5 * sy, (1.2 + puff) * sx);
      }
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px, py, pw, ph);
      // What is printed shows only on the part already out (it comes out top edge last).
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();
      const full = pg.len * sy;
      pageArt(ctx, job.page, px + 1.5 * sx, py + ph - full + 2 * sy, pw - 3 * sx, full - 4 * sy);
      ctx.restore();
    }
    ctx.restore();
  }

  const news = printerNews(job, now);
  if (news) say(news, over(o), news.startsWith("⚠️") ? 3_400 : 2_600, now);
};

// ---------------------------------------------------------------------------------------------
// Filing cabinet
// ---------------------------------------------------------------------------------------------

function showRummage(room: LobbyRoomDef, object: RoomObject, key: string, now: number) {
  const drawer = Math.floor(chance(`${key}:drawer`) * 3) % 3;
  drawers.set(roomKey(room, object), { at: now, drawer });
  markUse(object.id, now);
  say(`📁 Found a folder: "${pickBy(FOLDERS, chance(key))}"`, over(object), 3_000, now);
}

const runCabinet: Run = ({ object, room }, now) => {
  const open = drawers.get(roomKey(room, object));
  if (open && now - open.at < DRAWER_MS * 0.6) return;
  const seed = String(now);
  showRummage(room, object, `${you()}:${seed}`, now);
  share(object, seed);
  noteKind(object, now);
};

const drawFileCabinet: Draw = (ctx, o, now) => {
  if (offCanvas(ctx, o)) return;
  const k = keyHere(o);
  const st = drawers.get(k);
  const ms = st ? now - st.at : -1;
  const { m, dt } = motion(k, now);
  const pull = drive(m, ms >= 0 && ms < DRAWER_MS ? 1 : 0, dt, 150, 16);
  const openIndex = st && pull > 0.01 ? st.drawer : -1;
  const { x: bx, ys, h: bh } = CABINET_BAYS;
  const fw = o.w - bx * 2;
  const front = (i: number, off: number) => {
    const fx = o.x + bx;
    const fy = o.y + ys[i]! + off;
    ctx.fillStyle = vgrad(ctx, fy, fy + bh, "#d3d9cf", "#a9b0a5");
    round(ctx, fx, fy, fw, bh, 1.5);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    round(ctx, fx + 1, fy + 0.5, fw - 2, 0.8, 0.4);
    // The label card and the handle.
    ctx.fillStyle = "#f6f3ea";
    ctx.fillRect(fx + fw / 2 - 4, fy + 2.4, 8, 3.2);
    ctx.fillStyle = "rgba(60,60,80,0.45)";
    ctx.fillRect(fx + fw / 2 - 2.6, fy + 3.7, 5.2, 0.6);
    ctx.fillStyle = vgrad(ctx, fy + 8, fy + 10.5, "#8a928c", "#5d645f");
    round(ctx, fx + fw / 2 - 5, fy + 8, 10, 2.4, 1.2);
  };
  for (let i = 0; i < ys.length; i++) if (i !== openIndex) front(i, 0);
  if (openIndex < 0) return;
  const off = pull * 9;
  const fx = o.x + bx;
  const top = o.y + ys[openIndex]!;
  // The drawer's inside: a dark box with hanging folders, jostled while someone rummages.
  ctx.fillStyle = "#3a3f3b";
  ctx.fillRect(fx + 0.5, top, fw - 1, off + 1);
  const rummage = !reduced() && ms > 250 && ms < 1_900 ? 1 : 0;
  const tabs = ["#f2c94c", "#7fb7e6", "#ff9f80", "#9ed39a", "#f2c94c"];
  for (let i = 0; i < tabs.length; i++) {
    const jig = rummage * noise1(now / 90 + i * 3.1, 11) * 1.4;
    const ty = top + 1 + (off - 2) * (i / tabs.length) - Math.max(0, jig);
    ctx.fillStyle = tabs[i]!;
    ctx.fillRect(fx + 2 + ((i * 7) % (fw - 10)), ty, 6, Math.min(2.2, off));
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(fx + 1.5, ty + Math.min(2.2, off), fw - 3, 0.5);
  }
  // A sheet of paper popping up while rummaging.
  if (rummage) {
    const k2 = clamp01((ms - 250) / 500) * (1 - clamp01((ms - 1_500) / 400));
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(fx + fw * 0.55, top - 4 * k2, 6, 4 * k2 + 1);
  }
  // Its shadow over the drawer below, then the front, pulled out towards you.
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(fx, top + off + bh - 0.5, fw, 1.6 * pull);
  front(openIndex, off);
};

// ---------------------------------------------------------------------------------------------
// Replays and handlers
// ---------------------------------------------------------------------------------------------

/** What everyone else in the room sees when someone uses the kit, by `kind:bind` (prop-relay.ts). */
export const officeKitReplays = (): Record<string, (play: PropPlay) => void> => ({
  "prop:sanitizer": ({ room, object, sub, seed, n, now }) => showGel(room, object, `${sub}:${seed}`, n ?? 0, now),
  "prop:sanitizerstand": ({ room, object, sub, seed, n, now }) => showGel(room, object, `${sub}:${seed}`, n ?? 0, now),
  "prop:firstaid": ({ room, object, sub, n, from, now }) => showAid(room, object, sub, n ?? 0, from, now),
  "prop:candyjar": ({ room, object, sub, seed, n, now }) => showCandy(room, object, `${sub}:${seed}`, n ?? 0, now),
  "prop:printer": ({ room, object, sub, seed, now }) => showPrint(room, object, `${sub}:${seed}`, now),
  "prop:filecabinet": ({ room, object, sub, seed, now }) => showRummage(room, object, `${sub}:${seed}`, now),
});

/** The kit's object handlers by `kind:bind`. */
export function officeKitHandlers() {
  const local = (verb: string, run: Run, draw: Draw): ObjectHandler => ({
    verb: () => verb,
    run: (context) => run(context, Date.now()),
    draw,
  });
  return {
    "prop:sanitizer": local("Sanitize your hands", runSanitizer, drawSanitizer),
    "prop:sanitizerstand": local("Sanitize your hands", runSanitizer, drawSanitizer),
    "prop:firstaid": local("Open the first aid kit", runFirstAid, drawFirstAid),
    "prop:candyjar": local("Take a candy", runCandy, drawCandyJar),
    "prop:printer": local("Print a test page", runPrinter, drawPrinter),
    "prop:filecabinet": local("Rummage in the cabinet", runCabinet, drawFileCabinet),
  } satisfies Record<string, ObjectHandler>;
}

/** Plugs the kit's handlers and replays in. world-objects.ts calls it once; returns the unplug. */
export function registerOfficeKitHandlers(register: typeof registerObjectHandler): () => void {
  const offs = [
    ...Object.entries(officeKitHandlers()).map(([key, handler]) =>
      register(key as Parameters<typeof registerObjectHandler>[0], handler),
    ),
    ...Object.entries(officeKitReplays()).map(([key, replay]) => registerPropReplay(key, replay)),
  ];
  return () => offs.forEach((off) => off());
}
