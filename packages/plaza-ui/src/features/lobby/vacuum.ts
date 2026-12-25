import {
  objectKind,
  readOrders,
  VACUUM_PAT_MS,
  vacuumAt,
  vacuumBox,
  vacuumDock,
  vacuumGo,
  vacuumMayStand,
  type LobbyRoomDef,
  type ObjectUse,
  type RoomObject,
  type VacuumOrders,
  type VacuumState,
} from "@plaza/contracts";
import { between, up } from "./act-body";
import type { Act } from "./act";
import { addThing } from "./act-things";
import { boxInView, type ViewBox } from "./cull";
import { livingTarget, outlined } from "./interact-outline";
import type { InteractTarget } from "./interact-targets";
import { burst, thud, tone } from "./item-sound";
import { smoothDamp, spring, type Spring } from "./procedural";
import { disc, paintVacuum } from "./vacuum-art";
import type { registerObjectHandler } from "./world-objects";
import { say } from "./world-play";

/**
 * The robot vacuum in the browser (contracts lobby-vacuum.ts says where it is, from the shared clock).
 * On top of that, worked out here from who stands where: it waits for someone in its way or beside it and
 * then catches up, and it bends round feet and paws. Everyone is in the same place on every screen, so it
 * is too, and it always ends up back on the shared round. Nothing ever waits for it: people walk over it.
 *
 * Its room object follows it (`x`, `y`, `stand`), so the prompt, taps, E and the label need nothing of
 * their own. Out of sight it costs one look at the timetable a frame.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
/** Someone this near ahead stops it, or beside it standing still. */
const AHEAD = 50;
const BESIDE = 38;
/** It waits this long at most, then drives on however slowly it gets there. */
const PATIENCE_MS = 7_000;
const PAT_STOP_MS = 1_500;
/** It catches up at this much over its own pace. */
const HURRY = 0.8;
const ROOM_FOR_FEET = 25;

type Live = {
  room: LobbyRoomDef;
  object: RoomObject;
  at: VacuumState;
  orders: VacuumOrders;
  choice: string | undefined;
  /** How far behind the timetable it is, ms, and whether its patience is up until it has caught up. */
  lag: number;
  fed: boolean;
  dx: Spring;
  dy: Spring;
  /** The shared clock it is drawn at. */
  shown: number;
  /** Shared-clock time of the last pat heard, and what was heard of the round so far. */
  patted: number;
  heard: { move: VacuumState["move"]; hum: number };
};
const blank = (): VacuumState => ({ x: 0, y: 0, angle: 0, move: "docked", homing: false, k: 0, battery: 1 });
let live: Live | null = null;

/** Where it is drawn now, or null in a room without one. For whoever looks at it. */
export const vacuumSpot = (room: Pick<LobbyRoomDef, "id">): Point | null =>
  live?.room.id === room.id ? { x: live.at.x + live.dx.x, y: live.at.y + live.dy.x } : null;
export const resetVacuum = () => {
  live = null;
};

let kept = 0;
/** It stands still for you while you choose what it should do. Returns the end of that. */
export function keepVacuum(): () => void {
  kept += 1;
  let over = false;
  return () => {
    if (!over) kept -= 1;
    over = true;
  };
}
/** As long as that lasts, at most. */
const KEEP_MS = 30_000;

export type VacuumFrame = {
  room: LobbyRoomDef;
  objects: ReadonlyMap<string, ObjectUse>;
  /** The clock everyone in the room shares (interp.ts's render time). */
  clock: number;
  now: number;
  dtMs: number;
  people: readonly { pos: Point; walking: boolean }[];
  /** The room's own pets: it goes round them. */
  paws?: readonly Point[];
  self: Point | null;
  /** You are on your way to it: it stays where you saw it. */
  sought?: boolean;
  still: boolean;
};

/** Moves it to this frame. Call before targets are collected and the room is drawn. */
export function stepVacuum(f: VacuumFrame): void {
  const object = f.room.objects.find((one) => one.kind === "vacuum");
  if (!object) {
    live = null;
    return;
  }
  if (!live || live.room !== f.room)
    live = {
      room: f.room, object, at: blank(), orders: {}, choice: undefined, lag: 0, fed: false, dx: spring(), dy: spring(),
      shown: f.clock, patted: 0, heard: { move: "docked", hum: 0 },
    }; // prettier-ignore
  const v = live;
  const use = f.objects.get(object.id);
  const choice = use && use.until > f.now ? use.choice : undefined;
  if (choice !== v.choice) {
    v.choice = choice;
    v.orders = readOrders(choice);
  }
  const dt = Math.min(100, Math.max(0, f.dtMs));
  if (f.still || f.dtMs > 1_000) v.lag = 0;
  // An order counts from the moment it was given, however far behind it was.
  const last = Math.max(v.orders.start ?? 0, v.orders.home ?? 0);
  if (f.clock > last && f.clock - v.lag < last) v.lag = f.clock - last;
  vacuumAt(f.room, f.clock - v.lag, v.orders, v.at);

  const { at } = v;
  const since = v.orders.pat === undefined ? Infinity : f.clock - v.orders.pat;
  let wait = since >= 0 && since < PAT_STOP_MS;
  let px = 0;
  let py = 0;
  if (at.move !== "docked" && !f.still) {
    const [cx, cy] = [Math.cos(at.angle), Math.sin(at.angle)];
    for (const { pos, walking } of f.people) {
      const ox = pos.x - at.x;
      // Feet are what it minds: they are below where a person stands.
      const oy = pos.y + 14 - at.y;
      const d = Math.hypot(ox, oy);
      if (d > AHEAD + 10) continue;
      if (!walking && !v.fed && (d < BESIDE || (d < AHEAD && ox * cx + oy * cy > d * 0.5))) wait = true;
      if (d < ROOM_FOR_FEET && d > 0.5) {
        px -= (ox / d) * (ROOM_FOR_FEET - d);
        py -= (oy / d) * (ROOM_FOR_FEET - d);
      }
    }
    for (const paw of f.paws ?? []) {
      const [ox, oy] = [paw.x - at.x, paw.y - at.y];
      const d = Math.hypot(ox, oy);
      if (d >= ROOM_FOR_FEET + 6 || d < 0.5) continue;
      px -= (ox / d) * (ROOM_FOR_FEET + 6 - d);
      py -= (oy / d) * (ROOM_FOR_FEET + 6 - d);
    }
    if (!vacuumMayStand(f.room, { x: at.x + px, y: at.y + py })) px = py = 0;
  }
  const chosen = (kept > 0 || f.sought === true) && at.move !== "docked" && v.lag < KEEP_MS;
  if ((wait || chosen) && !f.still) {
    v.lag += dt;
    if (v.lag > PATIENCE_MS && !chosen) v.fed = true;
  } else {
    v.lag = Math.max(0, v.lag - dt * HURRY);
    if (v.lag === 0) v.fed = false;
  }
  smoothDamp(v.dx, px, 0.18, dt / 1_000);
  smoothDamp(v.dy, py, 0.18, dt / 1_000);
  v.shown = f.clock - v.lag;
  const box = vacuumBox(at.x + v.dx.x, at.y + v.dy.x);
  object.x = box.x;
  object.y = box.y;
  object.stand.x = box.stand.x;
  object.stand.y = Math.min(f.room.walk.maxY, box.stand.y);
  listen(v, f, since);
}

/** Its few sounds, soft and only near you. */
function listen(v: Live, f: VacuumFrame, since: number) {
  const { at, heard, orders } = v;
  const d = f.self ? Math.hypot(f.self.x - at.x, f.self.y - at.y) : Infinity;
  const loud = Math.max(0, 0.5 * (1 - d / 200));
  if (orders.pat !== undefined && orders.pat !== v.patted && since >= 0) {
    v.patted = orders.pat;
    if (since < 600) {
      const near = Math.max(0, 0.9 * (1 - d / 420));
      tone(near, 880, 0.09, { type: "triangle", vol: 0.1 });
      tone(near, 1_320, 0.12, { to: 1_560, type: "triangle", vol: 0.1, delay: 0.11 });
      say("Beep boop!", { x: at.x, y: at.y - 16 }, 1_600, f.now);
    }
  }
  if (at.move !== heard.move) {
    if (at.move === "bump") thud(loud, 0.35);
    else if (at.move === "docked" && heard.move === "park")
      [523, 659, 784].forEach((hz, i) => tone(loud, hz, 0.14, { type: "triangle", vol: 0.07, delay: i * 0.09 }));
    heard.move = at.move;
  }
  if (at.move !== "docked" && loud > 0.02 && !f.still && f.now - heard.hum > 420) {
    heard.hum = f.now;
    burst(loud, 240, 0.62, 0.016, { to: 260, q: 0.7 });
  }
}

// ---------------------------------------------------------------------------------------------
// What you can ask of it
// ---------------------------------------------------------------------------------------------

/** What to pick from at `object`: the kind's list, with the robot's order named by what it would do now. */
export function picksOf(object: RoomObject): readonly { id: string; label: string; emoji: string }[] | undefined {
  const picks = objectKind(object.kind).choices;
  if (object.kind !== "vacuum" || !picks || !live) return picks;
  const go = vacuumGo(live.room, live.shown, live.orders);
  return picks.flatMap((one) =>
    one.id !== "go"
      ? [one]
      : go === null
        ? []
        : [go === "home" ? one : { id: one.id, label: "Start cleaning", emoji: "🧹" }],
  );
}

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

const back = blank();
/** The stripe it leaves: a little cleaner, fading over a few seconds. */
function drawTrail(ctx: Ctx, v: Live) {
  ctx.lineCap = "butt";
  ctx.lineWidth = 19;
  ctx.strokeStyle = "#ffffff";
  let x = v.at.x + v.dx.x;
  let y = v.at.y + v.dy.x;
  for (let i = 1; i <= 26; i++) {
    vacuumAt(v.room, v.shown - i * 340, v.orders, back);
    if (back.move === "docked") break;
    // Its bend round feet a moment ago is not known any more: it eases into the straight line.
    const k = Math.max(0, 1 - i / 6);
    const bx = back.x + v.dx.x * k;
    const by = back.y + v.dy.x * k;
    if (Math.abs(bx - x) + Math.abs(by - y) > 0.4) {
      ctx.globalAlpha = 0.15 * (1 - i / 27);
      ctx.beginPath();
      ctx.moveTo(x, y + 2);
      ctx.lineTo(bx, by + 2);
      ctx.stroke();
    }
    x = bx;
    y = by;
  }
  ctx.globalAlpha = 1;
}

/** Green while it cleans, amber on the way home, and a breathing light on the dock: amber filling, then green. */
function lampOf(v: Live, now: number, still: boolean): { colour: string; glow: number } {
  const { at } = v;
  const colour = at.move === "docked" ? (at.battery < 1 ? "#ffb547" : "#4fe08f") : at.homing ? "#ffb547" : "#4fe08f";
  const breath = still ? 0.7 : 0.55 + 0.45 * Math.sin(now / 620);
  return { colour, glow: at.move === "docked" ? breath : 0.9 };
}

/** Its stripe, the dock's light and itself; under everyone's feet. */
export function drawVacuum(
  ctx: Ctx,
  scene: {
    room: LobbyRoomDef;
    now: number;
    reducedMotion: boolean;
    accent: string;
    dpr: number;
    interact?: { target: InteractTarget | null } | null;
  },
  seen: ViewBox,
): void {
  const v = live;
  if (!v || v.room.id !== scene.room.id) return;
  const { now, reducedMotion: still } = scene;
  const lamp = lampOf(v, now, still);
  const home = vacuumDock(v.room)!.dock;
  if (boxInView(seen, { x: home.x - 20, y: home.y - 30, w: 40, h: 40 }, 0)) {
    const on = v.at.move === "docked";
    ctx.globalAlpha = on ? 0.35 + 0.65 * lamp.glow : 0.5;
    disc(ctx, home.x + 9, home.y - 22.5, 1.5, 1.5, on ? lamp.colour : "#8b93a0");
    ctx.globalAlpha = 1;
  }
  const { object, at } = v;
  if (!boxInView(seen, object, 420)) return;
  ctx.save();
  if (at.move !== "docked") drawTrail(ctx, v);
  if (boxInView(seen, object, 24)) {
    const since = v.orders.pat === undefined ? -1 : v.shown + v.lag - v.orders.pat;
    const happy = still || since < 0 || since > VACUUM_PAT_MS ? 0 : (1 - since / VACUUM_PAT_MS) ** 1.5;
    const working = at.move !== "docked" && !still;
    ctx.translate(at.x + v.dx.x, at.y + v.dy.x);
    const paint = (c: Ctx) =>
      paintVacuum(c, {
        angle: at.angle + Math.sin(since / 55) * 0.34 * happy,
        spin: working ? now / 60 : 0.4,
        lamp,
        squash: at.move === "bump" && !still ? Math.sin(Math.PI * at.k) * 1.6 : 0,
        hop: Math.abs(Math.sin(since / 110)) * 2.4 * happy,
      });
    if (picked(scene.interact?.target ?? null)) outlined(ctx, scene.accent, scene.dpr, 26, paint);
    else paint(ctx);
  }
  ctx.restore();
}
const picked = (target: InteractTarget | null) =>
  target?.kind === "object" && target.object.kind === "vacuum" && livingTarget(target).sub === undefined;

// ---------------------------------------------------------------------------------------------
// The hand on it
// ---------------------------------------------------------------------------------------------

const P = { x: 0, y: 0 };
/** Down on the haunches, two pats, and up again. */
const pat: Act = {
  ms: 1_500,
  still: 500,
  again: 260,
  stay: true,
  body(b, t, a) {
    const o = a.object;
    if (!o) return;
    const k = between(t, 0, 260, 1_050, 1_400);
    const [x, y] = [o.x + o.w / 2, o.y + 5];
    const near = Math.min(1, 20 / Math.max(1, Math.hypot(x - b.px, y - b.py)));
    P.x = b.px + (x - b.px) * near;
    P.y =
      b.py + (y - b.py) * near - 2.4 * Math.abs(Math.sin((t - 260) / 125)) * up(t, 240, 320) * (1 - up(t, 980, 1_060));
    b.at(P, k);
    b.crouch(3.4 * k);
    b.lookAt({ x, y }, k);
    if (t > 320) b.mood = "happy";
  },
};

export function registerVacuum(register: typeof registerObjectHandler) {
  addThing("vacuum", "touch:vacuum", pat);
  register("vacuum", { verb: () => "Use the robot vacuum" });
}
