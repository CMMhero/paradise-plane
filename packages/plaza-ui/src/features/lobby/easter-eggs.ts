import {
  AVATAR_RADIUS,
  DEED_GAP_MS,
  deedById,
  inDeedMoment,
  inDeedWindow,
  objectAt,
  objectById,
  objectKind,
  type LobbyDeedId,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomObject,
} from "@plaza/contracts";
import type { Scene } from "./lobby-draw";
import type { Point } from "./lobby-state";
import type { PetDraw } from "./pets-layer";
import { cloudVisibility, currentFlight, drawPlaneShadow, shadowAlpha } from "./plane-draw";
import { roomHasSky, windowsOf } from "./room-art";
import { OUTDOOR } from "./room-art-world";
import { skyAt } from "./sky";
import { currentWeather, cloudCover } from "./weather";
import { playFrame, say, sendPlay, switched } from "./world-play";

/**
 * Easter eggs and counted deeds (contracts: lobby-deeds.ts). This file decides when one happened
 * and draws the little props some of them need; the server re-checks room, spot, objects and the
 * Jakarta clock (apps/server lobby/deeds.ts) and records it. The browser mirrors those checks
 * (`mayDeed`) so it never reports, or latches "done", for something the server would refuse.
 *
 * Wiring (see the callers): `stepEggs` once a frame after `stepPlay`; `drawEggsBelow` right after
 * the room objects; `eggTap` first in the canvas tap (true = consumed); `eggKey` from the page's
 * keydown; `eggObjectUsed` at the top of the page's `useObject`. Nothing here draws an image.
 */

const R = AVATAR_RADIUS;

// ---------------------------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------------------------

/** Eggs reported this visit (once each), and counted deeds already announced with a label. */
const reported = new Set<LobbyDeedId>();
const announced = new Set<LobbyDeedId>();
const lastCount = new Map<LobbyDeedId, number>();

/** Slack on a `near` spot, and the factor on an object's range: the server's own numbers. */
const NEAR_SLACK = 40;
const OBJECT_RANGE_FACTOR = 2;

/** Whether `self` standing in `room` at `now` may be credited with deed `id`: the server's check. */
export function mayDeed(
  id: LobbyDeedId,
  room: Pick<LobbyRoomDef, "id" | "objects">,
  self: Point | null,
  now: number,
): boolean {
  const deed = deedById(id);
  if (!deed || !self) return false;
  if (deed.rooms && !(deed.rooms as readonly string[]).includes(room.id)) return false;
  if (!inDeedWindow(deed, new Date(now)) || !inDeedMoment(deed, new Date(now))) return false;
  if (deed.near && Math.hypot(deed.near.x - self.x, deed.near.y - self.y) > deed.near.r + NEAR_SLACK) return false;
  if (deed.objects) {
    const close = deed.objects.some((objectId) => {
      const object = objectById(room, objectId);
      return (
        object !== null &&
        Math.hypot(object.stand.x - self.x, object.stand.y - self.y) <=
          objectKind(object.kind).range * OBJECT_RANGE_FACTOR
      );
    });
    if (!close) return false;
  }
  return true;
}

/**
 * You did something worth a deed. Sends `{kind: "deed", id}` when the browser's mirror of the
 * server's checks passes: an egg once per visit, a counted deed at most once per its `gapMs`. The
 * first time this visit a label with the deed's emoji and name floats over you (or `at`).
 * Returns whether it was sent.
 */
export function reportDeed(id: LobbyDeedId, at?: Point, now = Date.now()): boolean {
  const deed = deedById(id);
  const frame = playFrame();
  if (!deed || !frame || !mayDeed(id, frame.room, frame.self, now)) return false;
  if (deed.kind === "egg") {
    if (reported.has(id)) return false;
    reported.add(id);
  } else {
    const before = lastCount.get(id);
    if (before !== undefined && now - before < (deed.gapMs ?? DEED_GAP_MS)) return false;
    lastCount.set(id, now);
  }
  if (!announced.has(id)) {
    announced.add(id);
    const where = at ?? frame.self;
    if (where) say(`${deed.emoji} ${deed.name}`, { x: where.x, y: where.y - 40 }, 3_500, now);
  }
  sendPlay({ kind: "deed", id });
  return true;
}

// ---------------------------------------------------------------------------------------------
// Pure pieces (tested)
// ---------------------------------------------------------------------------------------------

/** Taps per key, newest last. */
const taps = new Map<string, number[]>();

/**
 * Records a tap for `key` and says whether `needed` taps now fall inside `windowMs`. A completed
 * combo starts over, so the next one needs `needed` fresh taps.
 */
export function comboHit(
  store: Map<string, number[]>,
  key: string,
  now: number,
  needed: number,
  windowMs: number,
): boolean {
  const list = (store.get(key) ?? []).filter((at) => now - at <= windowMs);
  list.push(now);
  if (list.length >= needed) {
    store.delete(key);
    return true;
  }
  store.set(key, list);
  return false;
}

/** The TV remote's code: eight arrows, then E, all within `TV_CODE_MS` of the first. */
export const TV_CODE = [
  "ArrowLeft",
  "ArrowLeft",
  "ArrowRight",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "ArrowUp",
  "ArrowDown",
] as const;
export const TV_CODE_MS = 12_000;

export type CodeState = { step: number; since: number };

/**
 * Feeds one key to the TV code. Returns "done" when the last arrow was followed by E in time;
 * a wrong key starts over (and counts as the first when it is the first arrow).
 */
export function advanceCode(state: CodeState, key: string, now: number): "none" | "progress" | "done" {
  if (state.step > 0 && now - state.since > TV_CODE_MS) state.step = 0;
  const lower = key.length === 1 ? key.toLowerCase() : key;
  if (state.step === TV_CODE.length) {
    const ok = lower === "e";
    state.step = 0;
    if (ok) return "done";
  }
  if (lower === TV_CODE[state.step]) {
    if (state.step === 0) state.since = now;
    state.step += 1;
    return "progress";
  }
  state.step = lower === TV_CODE[0] ? 1 : 0;
  if (state.step === 1) state.since = now;
  return "none";
}

/** Server racks must be tapped 1 to 8 within this long of the first. */
export const RACK_MS = 30_000;
export type RackState = { next: number; since: number };

/** One tap on rack `k` (1 to 8): "step" on progress, "done" on the eighth, "same" for a repeat, else "reset". */
export function advanceRack(state: RackState, k: number, now: number): "step" | "done" | "same" | "reset" {
  if (state.next > 0 && now - state.since > RACK_MS) state.next = 0;
  if (k === state.next) return "same";
  if (k === state.next + 1) {
    if (state.next === 0) state.since = now;
    state.next = k;
    return k === 8 ? "done" : "step";
  }
  if (k === 1) {
    state.next = 1;
    state.since = now;
    return "step";
  }
  state.next = 0;
  return "reset";
}

/** A stable 0..1 number for a whole number (the golden duck's slot). */
export function slotChance(slot: number): number {
  let h = 2166136261 ^ slot;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The golden duck: a slot of ten minutes, the duck out in the first minute of 15 in 100 slots. */
export const DUCK_SLOT_MS = 10 * 60_000;
export const DUCK_OUT_MS = 60_000;
export const DUCK_CHANCE = 0.15;
export const duckSlot = (now: number): number => Math.floor(now / DUCK_SLOT_MS);
export const duckVisible = (now: number): boolean =>
  now - duckSlot(now) * DUCK_SLOT_MS < DUCK_OUT_MS && slotChance(duckSlot(now)) < DUCK_CHANCE;

const POND = { x: 760, y: 495 } as const;
/** Where the duck swims: the same for everyone (a function of the shared clock), always on the pond. */
export function duckAt(now: number, reduced = false): Point {
  const t = reduced ? 0 : (now - duckSlot(now) * DUCK_SLOT_MS) / 1000;
  return { x: POND.x + Math.cos(t * 0.5) * 110, y: POND.y + Math.sin(t * 0.7) * 70 };
}

/** Fireflies over the garden at dusk. */
export const FIREFLIES = 7;
const FIREFLY_HOME = { x: 530, y: 750 } as const;
export function fireflyAt(i: number, now: number, reduced = false): Point {
  const t = reduced ? 0 : now / 1000;
  return {
    x: FIREFLY_HOME.x + Math.cos(t * 0.3 + i * 1.7) * (150 + i * 38),
    y: FIREFLY_HOME.y + Math.sin(t * 0.4 + i * 2.3) * (70 + i * 9),
  };
}

/** A tap box: at least 44 CSS pixels across whatever the zoom (`scale` CSS pixels per room unit). */
export const hitHalf = (base: number, scale: number): number => Math.max(base, 22 / Math.max(scale, 0.1));
export const inBox = (p: Point, c: Point, half: number): boolean =>
  Math.abs(p.x - c.x) <= half && Math.abs(p.y - c.y) <= half;

/** The funny office lines on the desk note, in turn. */
export const NOTE_LINES = [
  "Rapat jam 3. Setelah itu rapat tentang rapat tadi.",
  "Siapa yang ambil spidol saya? Tertanda: Spidol.",
  "Printer sedang tidur. Jangan dibangunkan.",
  "Kopi gratis besok. (Catatan ini sudah kedaluwarsa.)",
  "Password wifi ada di post-it. Post-it-nya hilang.",
] as const;

// ---------------------------------------------------------------------------------------------
// Where things are (room units)
// ---------------------------------------------------------------------------------------------

const CRACK = { x: 516, y: 88 } as const;
const NOTE = { x: 1300, y: 810 } as const;
const SOCK = { x: 1100, y: 740 } as const;
const CLOCK_IDS = new Set(["clock", "clock-1", "clock-2", "clock-digital"]);
const VENDING_IDS = new Set(["vending", "drinks"]);
const RACK_IDS = /^rack-([1-8])$/;

// ---------------------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------------------

const lastHit = new Map<string, number>();
const rack: RackState & { pendingUntil: number; chaseAt: number } = {
  next: 0,
  since: 0,
  pendingUntil: 0,
  chaseAt: -Infinity,
};
const code: CodeState = { step: 0, since: 0 };
const calm = { since: 0, at: { x: 0, y: 0 } as Point, room: "" as string };
const hop = { x: 0, y: 0, at: -Infinity };
const caughtFlies = new Map<number, number>();
const hearts = new Map<string, boolean>();
let duckCaught = -1;
let noteReads = 0;
let reduced = false;

/** The dusk fireflies' catch pause, and how long the sock/duck stay gone. */
const FLY_BACK_MS = 8_000;
/** Standing still this long in the musholla is Hening sejenak. */
export const CALM_MS = 60_000;
const HOP_MS = 700;

/** For tests. */
export function resetEggs() {
  reported.clear();
  announced.clear();
  lastCount.clear();
  taps.clear();
  lastHit.clear();
  Object.assign(rack, { next: 0, since: 0, pendingUntil: 0, chaseAt: -Infinity });
  Object.assign(code, { step: 0, since: 0 });
  Object.assign(calm, { since: 0, at: { x: 0, y: 0 }, room: "" });
  hop.at = -Infinity;
  caughtFlies.clear();
  hearts.clear();
  duckCaught = -1;
  noteReads = 0;
  reduced = false;
}

// ---------------------------------------------------------------------------------------------
// Per frame
// ---------------------------------------------------------------------------------------------

export type EggStep = {
  room: LobbyRoomDef;
  /** Where you stand (null while seated or before you joined). */
  self: Point | null;
  moving: boolean;
  pets: readonly PetDraw[] | undefined;
  now: number;
  reducedMotion: boolean;
};

/** How close to a window (room units, from the middle of its glass) you must stand to look out of it. */
export const WINDOW_LOOK_RANGE = 320;

/**
 * Whether someone standing at `self` in `room` can see the plane at `now`: a flight is on, they are
 * not under reduced motion (it draws nothing then), the cloud has not hidden it, and either they are
 * in the open garden (where the sun must be strong enough to cast its shadow) or near a window
 * whose blinds are up. The browser's half of "Lihat ke atas"; the server checks room and the clock.
 */
export function seesPlane(room: LobbyRoomDef, self: Point, now: number, still: boolean): boolean {
  if (still || !currentFlight(now).active || !roomHasSky(room)) return false;
  const cloud = cloudCover(currentWeather());
  if (cloudVisibility(cloud) <= 0) return false;
  if (OUTDOOR.has(room.id)) return shadowAlpha(skyAt(now, { cloud }).sunStrength) > 0;
  const blinds = room.objects.find((object) => object.bind === "blinds");
  if (blinds && switched(blinds.id, now)) return false;
  return windowsOf(room).some(
    (win) => Math.hypot(win.x + win.w / 2 - self.x, win.y + win.h / 2 - self.y) <= WINDOW_LOOK_RANGE,
  );
}

/** One frame of egg logic: patting pets, the musholla's quiet minute, and a finished rack order waiting for you to arrive. */
export function stepEggs({ room, self, moving, pets, now, reducedMotion }: EggStep) {
  reduced = reducedMotion;
  // Pats: a new heart is a pat that landed (a refused one has none), like world-fx.ts.
  for (const pet of pets ?? []) {
    const name = pet.pet.name;
    const heart = pet.heart >= 0 && !pet.refused;
    if (heart && !hearts.get(name)) {
      if (name === "Rocky") reportDeed("pat-rocky", undefined, now);
      else if (pet.pet.species === "cat") reportDeed("pat-cat", undefined, now);
    }
    hearts.set(name, heart);
  }
  if (!self) {
    calm.since = 0;
    return;
  }
  // Lihat ke atas: standing by a window or out in the garden while the plane passes (nothing under reduced motion).
  if (seesPlane(room, self, now, reducedMotion)) reportDeed("plane-look", undefined, now);
  if (rack.pendingUntil > now && mayDeed("rack-order", room, self, now)) {
    rack.pendingUntil = 0;
    reportDeed("rack-order", undefined, now);
  }
  if (room.id !== "musholla") {
    calm.since = 0;
    return;
  }
  if (calm.since === 0 || calm.room !== room.id || moving || Math.hypot(self.x - calm.at.x, self.y - calm.at.y) > 2) {
    calm.since = now;
    calm.at = { x: self.x, y: self.y };
    calm.room = room.id;
  } else if (now - calm.since >= CALM_MS) {
    reportDeed("musholla-calm", undefined, now);
  }
}

// ---------------------------------------------------------------------------------------------
// Taps, uses, keys
// ---------------------------------------------------------------------------------------------

const nearStand = (object: RoomObject, self: Point | null): boolean =>
  self !== null &&
  Math.hypot(object.stand.x - self.x, object.stand.y - self.y) <= objectKind(object.kind).range * OBJECT_RANGE_FACTOR;

/**
 * A tap or a use landed on `object`: counts towards the tap combos tied to it. Combos count only
 * while you stand at the object, so a tap from across the room that walks you over is not a knock.
 * A rack counts from anywhere (the order is the point; the deed is sent when you arrive).
 */
function objectHit(object: RoomObject, room: LobbyRoomDef, self: Point | null, now: number) {
  const rackMatch = RACK_IDS.exec(object.id);
  if (rackMatch && room.id === "server") {
    const result = advanceRack(rack, Number(rackMatch[1]), now);
    if (result === "done") {
      rack.pendingUntil = now + 20_000;
      rack.chaseAt = now;
      if (mayDeed("rack-order", room, self, now)) {
        rack.pendingUntil = 0;
        reportDeed("rack-order", undefined, now);
      }
    }
    return;
  }
  if (CLOCK_IDS.has(object.id)) {
    if (mayDeed("time-1717", room, self, now) && nearStand(object, self)) {
      say(
        "🕔 17.17: Waktunya pulang. Jangan lupa matikan lampu!",
        { x: object.x + object.w / 2, y: object.y - 6 },
        4_500,
        now,
      );
      reportDeed("time-1717", undefined, now);
    }
    return;
  }
  if (!nearStand(object, self)) return;
  // A tap that walks up and then the use on arrival are one knock: 120 ms apart is the same hit.
  if (now - (lastHit.get(object.id) ?? -Infinity) < 120) return;
  lastHit.set(object.id, now);
  const combo = (key: string, id: LobbyDeedId, needed: number, windowMs: number) => {
    if (comboHit(taps, key, now, needed, windowMs)) reportDeed(id, undefined, now);
  };
  if (room.id === "office" && object.id === "miniplant") combo("plant", "plant-ten", 10, 40_000);
  else if (room.id === "hallway" && object.id === "mailbox") combo("mailbox", "mailbox-knock", 3, 2_000);
  else if (room.id === "library" && object.id === "globe") combo("globe", "globe-spin", 5, 4_000);
  else if (VENDING_IDS.has(object.id)) combo("vending", "vending-kick", 3, 3_000);
}

/**
 * Something was used (E, a tap that walked up): counted deeds for the TV and the radio, and the
 * same combos a tap feeds. Call at the top of the page's `useObject`.
 */
export function eggObjectUsed(object: RoomObject, room: LobbyRoomId | Pick<LobbyRoomDef, "id">, now = Date.now()) {
  const frame = playFrame();
  if (!frame) return;
  const roomId = typeof room === "string" ? room : room.id;
  if (frame.room.id !== roomId) return;
  const self = frame.self;
  objectHit(object, frame.room, self, now);
  if (deedById("tv-used")?.objects?.includes(object.id as never)) reportDeed("tv-used", undefined, now);
  if (deedById("radio-used")?.objects?.includes(object.id as never)) reportDeed("radio-used", undefined, now);
}

/**
 * A tap at `point` (room units). True when it landed on one of the egg props and you are close
 * enough for it to count: the canvas then does nothing else. Taps on ordinary objects feed the tap
 * combos but are never consumed, so walking and using work as always; a prop out of reach is not
 * consumed either (the tap walks you over, the next one counts).
 */
export function eggTap(room: LobbyRoomDef, point: Point, self: Point | null, now = Date.now()): boolean {
  const frame = playFrame();
  const scale = frame?.scale ?? 1;
  const pos = self ?? frame?.self ?? null;
  const object = objectAt(room, point);
  if (object) objectHit(object, room, pos, now);
  const may = (id: LobbyDeedId) => mayDeed(id, room, pos, now);
  switch (room.id) {
    case "archive":
      if (inBox(point, CRACK, hitHalf(14, scale)) && may("hidden-crack")) {
        say("🕳️ tok", { x: CRACK.x, y: CRACK.y + 16 }, 900, now);
        if (comboHit(taps, "crack", now, 3, 5_000)) reportDeed("hidden-crack", CRACK, now);
        return true;
      }
      return false;
    case "garden": {
      const slot = duckSlot(now);
      if (duckVisible(now) && duckCaught !== slot && !reported.has("golden-duck")) {
        if (inBox(point, duckAt(now, reduced), hitHalf(16, scale)) && may("golden-duck")) {
          duckCaught = slot;
          reportDeed("golden-duck", duckAt(now, reduced), now);
          return true;
        }
      }
      if (may("firefly-dusk")) {
        for (let i = 0; i < FIREFLIES; i++) {
          if ((caughtFlies.get(i) ?? -Infinity) > now) continue;
          const at = fireflyAt(i, now, reduced);
          if (!inBox(point, at, hitHalf(10, scale))) continue;
          caughtFlies.set(i, now + FLY_BACK_MS);
          reportDeed("firefly-dusk", at, now);
          return true;
        }
      }
      return false;
    }
    case "office":
      if (inBox(point, NOTE, hitHalf(12, scale)) && may("desk-note")) {
        say(`📝 ${NOTE_LINES[noteReads % NOTE_LINES.length]}`, { x: NOTE.x, y: NOTE.y - 18 }, 4_500, now);
        noteReads += 1;
        reportDeed("desk-note", NOTE, now);
        return true;
      }
      return false;
    case "library": {
      const laptop = objectById(room, "laptop-3");
      if (!laptop || !may("cat-keyboard")) return false;
      const centre = { x: laptop.x + laptop.w / 2, y: laptop.y + laptop.h / 2 };
      if (!inBox(point, centre, hitHalf(14, scale))) return false;
      say("😺 Zzz… jangan diganggu", { x: centre.x, y: centre.y - 14 }, 2_400, now);
      reportDeed("cat-keyboard", centre, now);
      return true;
    }
    case "lounge":
      if (!reported.has("lost-sock") && inBox(point, SOCK, hitHalf(12, scale)) && may("lost-sock")) {
        reportDeed("lost-sock", SOCK, now);
        return true;
      }
      return false;
    default:
      return false;
  }
}

/**
 * A key press (the page forwards every keydown in the stage; nothing is consumed): the TV code in
 * the lounge and Space at the fountain. `repeat` presses are ignored.
 */
export function eggKey(key: string, options: { repeat?: boolean; now?: number } = {}) {
  const frame = playFrame();
  if (!frame || options.repeat) return;
  const now = options.now ?? Date.now();
  const { room, self } = frame;
  if (
    (key === " " || key === "Spacebar") &&
    room.id === "garden" &&
    self &&
    mayDeed("fountain-jump", room, self, now)
  ) {
    hop.x = self.x;
    hop.y = self.y;
    hop.at = now;
    reportDeed("fountain-jump", undefined, now);
    return;
  }
  if (room.id === "lounge") {
    const result = advanceCode(code, key, now);
    if (result === "done" && mayDeed("tv-cheat", room, self, now)) reportDeed("tv-cheat", undefined, now);
  }
  // The golden duck also answers E when it is close.
  if (
    (key === "e" || key === "E") &&
    room.id === "garden" &&
    self &&
    duckVisible(now) &&
    duckCaught !== duckSlot(now)
  ) {
    const duck = duckAt(now, reduced);
    if (Math.hypot(duck.x - self.x, duck.y - self.y) < 90 && mayDeed("golden-duck", room, self, now)) {
      duckCaught = duckSlot(now);
      reportDeed("golden-duck", duck, now);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Drawing (room units, under the people)
// ---------------------------------------------------------------------------------------------

const inView = (scene: Scene, x: number, y: number, pad: number) => {
  const { camera, view } = scene;
  return (
    x + pad >= camera.x &&
    x - pad <= camera.x + view.width / camera.scale &&
    y + pad >= camera.y &&
    y - pad <= camera.y + view.height / camera.scale
  );
};

function drawCrack(ctx: CanvasRenderingContext2D, scene: Scene) {
  if (!inView(scene, CRACK.x, CRACK.y, 60)) return;
  const self = playFrame()?.self;
  const near = self ? Math.max(0, 1 - Math.hypot(self.x - CRACK.x, self.y - CRACK.y) / 320) : 0;
  const pulse = scene.reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(scene.now / 700);
  const line = (width: number, style: string) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(CRACK.x + 4, CRACK.y - 30);
    ctx.lineTo(CRACK.x - 3, CRACK.y - 16);
    ctx.lineTo(CRACK.x + 5, CRACK.y - 4);
    ctx.lineTo(CRACK.x - 5, CRACK.y + 10);
    ctx.lineTo(CRACK.x + 1, CRACK.y + 24);
    ctx.moveTo(CRACK.x - 3, CRACK.y - 16);
    ctx.lineTo(CRACK.x - 11, CRACK.y - 12);
    ctx.moveTo(CRACK.x - 5, CRACK.y + 10);
    ctx.lineTo(CRACK.x + 6, CRACK.y + 16);
    ctx.stroke();
  };
  ctx.save();
  if (near > 0) line(5, `rgba(255,214,120,${0.1 + 0.3 * near * pulse})`);
  line(1.5, "rgba(28,20,14,0.85)");
  if (near > 0.2) line(0.8, `rgba(255,226,150,${0.8 * near * pulse})`);
  ctx.restore();
}

function drawDuck(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { now } = scene;
  if (!duckVisible(now) || duckCaught === duckSlot(now) || reported.has("golden-duck")) return;
  const at = duckAt(now, scene.reducedMotion);
  if (!inView(scene, at.x, at.y, 40)) return;
  const t = scene.reducedMotion ? 0 : now / 1000;
  const bob = Math.sin(t * 3) * 1.2;
  const heading = Math.cos(((now - duckSlot(now) * DUCK_SLOT_MS) / 1000) * 0.5) > 0 ? -1 : 1;
  ctx.save();
  ctx.translate(at.x, at.y + bob);
  ctx.scale(heading, 1);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, 6, 15 + Math.sin(t * 2) * 1.5, 4.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#f5c518";
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-9, -7, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e59a1d";
  ctx.beginPath();
  ctx.moveTo(-13.5, -7);
  ctx.lineTo(-18, -5.5);
  ctx.lineTo(-13.5, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#3a2a00";
  ctx.beginPath();
  ctx.arc(-10, -8, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe98a";
  ctx.beginPath();
  ctx.ellipse(2, -1, 5, 2.6, 0.2, 0, Math.PI * 2);
  ctx.fill();
  const glint = scene.reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(t * 5);
  ctx.fillStyle = `rgba(255,255,255,${glint})`;
  ctx.fillRect(4, -9, 1.2, 4);
  ctx.fillRect(2.6, -7.6, 4, 1.2);
  ctx.restore();
}

function drawFireflies(ctx: CanvasRenderingContext2D, scene: Scene) {
  const deed = deedById("firefly-dusk");
  if (!deed || !inDeedWindow(deed, new Date(scene.now))) return;
  ctx.save();
  for (let i = 0; i < FIREFLIES; i++) {
    if ((caughtFlies.get(i) ?? -Infinity) > scene.now) continue;
    const at = fireflyAt(i, scene.now, scene.reducedMotion);
    if (!inView(scene, at.x, at.y, 20)) continue;
    const pulse = scene.reducedMotion ? 0.8 : 0.55 + 0.45 * Math.sin(scene.now / 420 + i * 1.9);
    ctx.fillStyle = `rgba(255,236,120,${0.1 * pulse})`;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,236,120,${0.25 * pulse})`;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,252,200,${0.55 + 0.4 * pulse})`;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A hop at the fountain: a dotted arc where you went up, and a ring where you land. */
function drawHop(ctx: CanvasRenderingContext2D, scene: Scene) {
  const p = (scene.now - hop.at) / HOP_MS;
  if (scene.reducedMotion || p < 0 || p > 1) return;
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  for (let s = 0; s <= 12; s++) {
    const u = s / 12;
    const x = hop.x + (u - 0.5) * 36;
    const y = hop.y - R * 0.4 - 4 * u * (1 - u) * 38;
    if (s === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1 - p;
  ctx.beginPath();
  ctx.ellipse(hop.x, hop.y + R * 0.75, R * (0.6 + p), R * (0.25 + p * 0.3), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawNote(ctx: CanvasRenderingContext2D, scene: Scene) {
  if (!inView(scene, NOTE.x, NOTE.y, 30)) return;
  ctx.save();
  ctx.translate(NOTE.x, NOTE.y);
  ctx.rotate(-0.22);
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(-7, -4.5, 16, 12);
  ctx.fillStyle = "#fbf3c4";
  ctx.fillRect(-8, -6, 16, 12);
  ctx.fillStyle = "#e5d58a";
  ctx.beginPath();
  ctx.moveTo(8, 2);
  ctx.lineTo(8, 6);
  ctx.lineTo(4, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(60,50,20,0.55)";
  for (let l = 0; l < 3; l++) ctx.fillRect(-6, -3.5 + l * 3.2, 9 - l * 1.5, 0.9);
  ctx.restore();
}

function drawSock(ctx: CanvasRenderingContext2D, scene: Scene) {
  if (reported.has("lost-sock") || !inView(scene, SOCK.x, SOCK.y, 30)) return;
  ctx.save();
  ctx.translate(SOCK.x, SOCK.y);
  ctx.rotate(0.5);
  ctx.fillStyle = "rgba(0,0,0,0.14)";
  ctx.beginPath();
  ctx.ellipse(1, 7, 10, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f4f1ea";
  ctx.beginPath();
  ctx.roundRect(-4, -9, 8, 12, 2);
  ctx.roundRect(-4, 0, 13, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = "#d8473f";
  ctx.fillRect(-4, -9, 8, 2.4);
  ctx.fillRect(-4, -3.8, 8, 2);
  ctx.fillRect(4.5, 1, 2, 6);
  ctx.restore();
}

function drawSleepingCat(ctx: CanvasRenderingContext2D, scene: Scene, room: LobbyRoomDef) {
  const deed = deedById("cat-keyboard");
  const laptop = objectById(room, "laptop-3");
  if (!laptop || !deed || !inDeedWindow(deed, new Date(scene.now))) return;
  const cx = laptop.x + laptop.w / 2;
  const cy = laptop.y + laptop.h / 2;
  if (!inView(scene, cx, cy, 30)) return;
  const breath = scene.reducedMotion ? 0 : Math.sin(scene.now / 900) * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#e0a566";
  ctx.beginPath();
  ctx.ellipse(1, 0, 11 + breath * 0.3, 6 + breath * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c98b4b";
  ctx.fillRect(-2, -5, 1.6, 10);
  ctx.fillRect(3, -5.5, 1.6, 11);
  ctx.beginPath();
  ctx.arc(-9, 1, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = "#e0a566";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-12, -1.5);
  ctx.lineTo(-11.4, -6);
  ctx.lineTo(-8.6, -2.6);
  ctx.moveTo(-8, -2.4);
  ctx.lineTo(-5.6, -5.6);
  ctx.lineTo(-5, -0.6);
  ctx.fill();
  ctx.strokeStyle = "#8a5a2b";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(-10.5, 1.6, 1, 0.2, Math.PI - 0.2);
  ctx.arc(-7.5, 1.6, 1, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#e0a566";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(9, 4, 5, -1.2, 2);
  ctx.stroke();
  if (!scene.reducedMotion) {
    const rise = (scene.now / 1300) % 1;
    ctx.globalAlpha = 1 - rise;
    ctx.fillStyle = "#fff";
    ctx.font = "bold 7px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("z", -2 + rise * 7, -10 - rise * 9);
  }
  ctx.restore();
}

/** The racks' LEDs: each rack in order lights green as you tap it; the finished order chases along the row. */
function drawRackLeds(ctx: CanvasRenderingContext2D, scene: Scene, room: LobbyRoomDef) {
  const chasing = scene.now - rack.chaseAt < 2_000;
  const live = rack.next > 0 && scene.now - rack.since <= RACK_MS;
  if (!chasing && !live) return;
  ctx.save();
  for (let k = 1; k <= 8; k++) {
    const object = objectById(room, `rack-${k}`);
    if (!object || !inView(scene, object.x, object.y, object.w)) continue;
    const lit = chasing
      ? scene.reducedMotion || Math.floor((scene.now - rack.chaseAt) / 120) % 8 === k - 1
      : k <= rack.next;
    const blink = scene.reducedMotion || Math.floor(scene.now / 160) % 2 === 0;
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = lit && (j !== 2 || blink) ? "#4cf08a" : "rgba(30,50,40,0.6)";
      ctx.beginPath();
      ctx.arc(object.x + 7 + j * 7, object.y + 6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The plane's shadow over the garden grass (plane-draw.ts); one clock check when no flight is on. */
function drawPlaneGround(ctx: CanvasRenderingContext2D, scene: Scene) {
  if (scene.reducedMotion || !currentFlight(scene.now).active) return;
  const sky = skyAt(scene.now, { cloud: cloudCover(currentWeather()) });
  drawPlaneShadow(ctx, scene.room.size.width, scene.room.size.height, sky, scene.now, scene.reducedMotion);
}

/** The egg props of the room, drawn on the floor under the people. Props draw only in their own room and time. */
export function drawEggsBelow(ctx: CanvasRenderingContext2D, scene: Scene): void {
  reduced = scene.reducedMotion;
  switch (scene.room.id) {
    case "archive":
      return drawCrack(ctx, scene);
    case "garden":
      drawPlaneGround(ctx, scene);
      drawFireflies(ctx, scene);
      drawDuck(ctx, scene);
      return drawHop(ctx, scene);
    case "office":
      return drawNote(ctx, scene);
    case "library":
      return drawSleepingCat(ctx, scene, scene.room);
    case "lounge":
      return drawSock(ctx, scene);
    case "server":
      return drawRackLeds(ctx, scene, scene.room);
    default:
  }
}
