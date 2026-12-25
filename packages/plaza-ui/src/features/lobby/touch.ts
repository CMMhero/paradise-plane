import { objectKind, TOUCH_SEED, type ObjectUse, type RoomObject } from "@plaza/contracts";
import { actById, actFace, startAct } from "./act";
import { actOf } from "./act-things";
import { easeOutCubic, lerp, smoothstep } from "./procedural";
import { claimStation, stationOf, type Station } from "./stations";
import { anchor, hasHand } from "./prop-anchors";
import { playFrame, sendPlay } from "./world-play";

/**
 * Hands on things. When someone uses an object (the coffee machine, a switch, the printer, the candy
 * jar) their figure steps up to it, reaches for the part it works by, does it, and steps back. What
 * starts it is what the room already hears: a server `use`, or a `prop` play (which may be
 * `TOUCH_ONLY`, for things whose effect is private). `lobby-page.tsx` starts your own at once.
 *
 * What the body does there is an act (act-things.ts); this only walks them up and back. The machines that stay
 * with the older gestures (a few keyframes: where the hand is, from the object's corner, at which moment) are
 * those a server use runs, and the ones that sit or bend for it.
 */

type Point = { x: number; y: number };
/** At `t` ms the right hand is at (x, y) from the object's corner; `both` hands, a stoop, or a hand on yourself. */
type Key = {
  t: number;
  x: number;
  y: number;
  both?: boolean;
  crouch?: number;
  /** From the figure's own middle instead: at the mouth, rubbing hands. */
  self?: boolean;
};
type Gesture = {
  ms: number;
  keys: readonly Key[];
  /** Sitting down for it, and hands to yourself with your back to us (washing at the taps). */
  sit?: boolean;
  away?: boolean;
  /** Feet stay where they are (a throw). */
  stay?: boolean;
  /** Rubs or shakes the hands this many units while it lasts. */
  shake?: number;
};

/** The prop play that only moves a hand on other screens (contracts lobby-props.ts `seed`). */
export const TOUCH_ONLY = TOUCH_SEED;

const MOUTH: Pick<Key, "x" | "y" | "self"> = { x: 5, y: -9, self: true };
const GESTURES: Record<string, (o: RoomObject) => Gesture> = {
  coffee: ({ w, h }) => ({
    ms: 4_000,
    keys: [
      // Press the button, then hold the cup under the spout until it is full.
      { t: 0, x: w * 0.72, y: h * 0.34 },
      { t: 380, x: w * 0.72, y: h * 0.34 },
      { t: 760, x: w * 0.62, y: h * 0.86 },
      { t: 4_000, x: w * 0.62, y: h * 0.86 },
    ],
  }),
  water: ({ w, h }) => ({
    ms: 2_500,
    keys: [
      { t: 0, x: w * 0.6, y: h * 0.62 },
      { t: 2_500, x: w * 0.6, y: h * 0.62 },
    ],
  }),
  microwave: ({ w, h }) => ({
    ms: 1_250,
    keys: [
      // Lunch in with both hands, then the door and the button.
      { t: 0, x: w * 0.4, y: h * 0.7, both: true },
      { t: 480, x: w * 0.4, y: h * 0.7, both: true },
      { t: 820, x: w * 0.83, y: h * 0.5 },
      { t: 1_250, x: w * 0.83, y: h * 0.5 },
    ],
  }),
  vending: ({ w, h }) => ({
    ms: 1_900,
    keys: [
      { t: 0, x: w * 0.82, y: h * 0.4 },
      { t: 620, x: w * 0.82, y: h * 0.4 },
      // It drops: bend down to the tray for it.
      { t: 1_000, x: w * 0.45, y: h * 0.88, crouch: 4.5 },
      { t: 1_500, x: w * 0.45, y: h * 0.88, crouch: 4.5 },
      { t: 1_900, ...MOUTH },
    ],
  }),
  "prop:locker": (o) => ({
    ms: 1_100,
    keys: [
      { t: 0, x: o.stand.x - o.x + 8, y: o.h * 0.72 },
      { t: 400, x: o.stand.x - o.x + 8, y: o.h * 0.72 },
      { t: 1_100, x: o.stand.x - o.x + 15, y: o.h * 0.74 },
    ],
  }),
  "prop:filecabinet": ({ w, h }) => ({
    ms: 1_900,
    keys: [
      { t: 0, x: w / 2, y: h * 0.3 },
      { t: 180, x: w / 2, y: h * 0.3 },
      // The drawer comes out with the hand, which leafs through it and pushes it home.
      { t: 560, x: w / 2, y: h * 0.3 + 11 },
      { t: 950, x: w / 2 - 4, y: h * 0.3 + 6, both: true },
      { t: 1_350, x: w / 2 + 3, y: h * 0.3 + 6, both: true },
      { t: 1_900, x: w / 2, y: h * 0.3 },
    ],
  }),
  "prop:wudhu": () => ({
    ms: 9_600,
    sit: true,
    away: true,
    // Unhurried and in order: the hands, mouth and face, the arms, the head, the feet.
    keys: [
      { t: 0, x: 104, y: 54, both: true },
      { t: 1_700, x: 104, y: 54, both: true },
      { t: 2_200, x: 0, y: -10, self: true, both: true },
      { t: 3_300, x: 0, y: -13, self: true, both: true },
      { t: 3_800, x: 104, y: 54, both: true },
      { t: 4_400, x: -10, y: 2, self: true },
      { t: 5_300, x: -13, y: 6, self: true },
      { t: 5_900, x: 104, y: 54, both: true },
      { t: 6_400, x: 1, y: -24, self: true, both: true },
      { t: 7_300, x: 3, y: -17, self: true, both: true },
      { t: 7_900, x: -4, y: 13, self: true, both: true, crouch: 2 },
      { t: 8_700, x: 5, y: 13, self: true, both: true, crouch: 2 },
      { t: 9_600, x: 0, y: 8, self: true, both: true },
    ],
    shake: 0.6,
  }),
};
function tap({ w, h }: RoomObject): Gesture {
  return { ms: 420, keys: [{ t: 0, x: w / 2, y: h * 0.6 }] };
}
const gestureOf = (o: RoomObject): Gesture => (GESTURES[`${o.kind}:${o.bind}`] ?? GESTURES[o.kind] ?? tap)(o);

/** They step up to the thing at most this far from where they stand. */
const STEP = 58;
/** Nothing further than this is reached for: the hand only points to it. */
const ARM = 2.4;
/** They stand this far to the left of what the right hand does, so their head does not hide it. */
const SIDE = 14.5;

/** Where the hand of an act goes, or null for a thing that is only looked at: they stay where they are. */
const reachOf = (o: RoomObject): Point | null => (hasHand(o) ? anchor(o, "hand") : null);
const actStations = new Map<string, Station>();
function actStation(id: string): Station {
  let station = actStations.get(id);
  if (station) return station;
  station = {
    spots: (o) => [o.stand],
    mountMs: 260,
    leaveMs: 300,
    pose(p, s, _rig, b) {
      const { object: o, from } = s;
      const hand = b.still || actById(id)?.stay ? null : reachOf(o);
      p.x = from.x;
      p.y = from.y;
      const above = o.y + o.h / 2 < from.y;
      if (hand) {
        // Beside what one hand does, so the head does not hide it; square to it for two.
        const side = actById(id)?.side ?? SIDE;
        const dx = hand.x - side - from.x;
        const dy = (above ? Math.max(hand.y + 16, o.y + o.h - 14) : o.y - 18) - from.y;
        const k = Math.min(1, STEP / Math.max(1, Math.hypot(dx, dy)));
        p.x += dx * k;
        p.y += dy * k;
      }
      // Hands, head and trunk are the act's (lobby-draw.ts `stepAct`); it also turns them round to us.
      p.facing = actFace(s.sub) ?? (above ? "up" : "down");
    },
  };
  actStations.set(id, station);
  return station;
}

/** A touch as a station of its own per kind of object: `since` runs the keyframes. */
const stations = new Map<string, Station>();

type Hand = { x: number; y: number; both: number; crouch: number; self: number };
function keyAt(g: Gesture, ms: number, o: RoomObject, at: Point): Hand {
  const { keys } = g;
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1]!.t <= ms) i += 1;
  const a = keys[i]!;
  const b = keys[i + 1] ?? a;
  const k = b === a ? 1 : smoothstep((ms - a.t) / Math.max(1, b.t - a.t));
  const px = (one: Key) => (one.self ? one.x : o.x + one.x - at.x);
  const py = (one: Key) => (one.self ? one.y : o.y + one.y - at.y);
  return {
    x: lerp(px(a), px(b), k),
    y: lerp(py(a), py(b), k),
    both: lerp(a.both ? 1 : 0, b.both ? 1 : 0, k),
    crouch: lerp(a.crouch ?? 0, b.crouch ?? 0, k),
    self: lerp(a.self ? 1 : 0, b.self ? 1 : 0, k),
  };
}

const touchStation = (kind: string): Station => {
  let station = stations.get(kind);
  if (station) return station;
  station = {
    spots: (o) => [o.stand],
    mountMs: 260,
    leaveMs: 280,
    pose(p, s, _rig, b) {
      const o = s.object;
      const g = gestureOf(o);
      const from = s.from;
      const ms = s.since === 0 ? g.ms : b.now - s.since;
      // Close enough that the hand gets there: in front of it, a little to the left of the handle.
      const first = g.keys.find((one) => !one.self);
      if (g.stay || !first || b.still) {
        p.x = from.x;
        p.y = from.y;
      } else {
        const side = from.y < o.y + o.h / 2 ? -1 : 1;
        const hx = o.x + first.x - (first.both ? 0 : SIDE);
        const hy = g.sit ? o.stand.y - 40 : side > 0 ? Math.max(o.y + first.y + 16, o.y + o.h - 14) : o.y - 18;
        const dx = hx - from.x;
        const dy = hy - from.y;
        const k = Math.min(1, STEP / Math.max(1, Math.hypot(dx, dy)));
        p.x = from.x + dx * k;
        p.y = from.y + dy * k;
      }
      const at = keyAt(g, ms, o, p);
      // Back to us at the thing; round to us with what they took from it.
      const mine = at.self > 0.4 && !g.stay && !g.away;
      p.facing = o.y + o.h / 2 < p.y && !mine ? "up" : "down";
      p.armsFar = g.away === true && at.self > 0.4;
      p.sit = g.sit ? 1 : 0;
      const shake = b.still || !g.shake ? 0 : Math.sin(b.now / 55) * g.shake;
      p.hands = true;
      p.armStretch = ARM;
      p.crouch = at.crouch;
      // Both hands: either side of the head at a thing, together on yourself.
      const apart = lerp(SIDE, 2.4, at.self) * at.both;
      p.rx = at.x + apart + shake * 0.6;
      p.ry = at.y + shake * 0.4;
      p.lx = lerp(-11.3, at.x - apart - shake * 0.6, at.both);
      p.ly = lerp(5.6, at.y - shake * 0.4, at.both);
      // A press goes in and springs back.
      if (g.keys.length === 1 && !g.shake) p.ry += 1.6 * (1 - easeOutCubic(Math.abs(ms - 240) / 160));
    },
  };
  stations.set(kind, station);
  return station;
};

/** Too big to have one place to touch (a rack, the reception desk) unless it has a gesture of its own. */
const touchable = (o: RoomObject): boolean =>
  actOf(o) !== null ||
  `${o.kind}:${o.bind}` in GESTURES ||
  o.kind in GESTURES ||
  ((o.kind === "prop" || o.kind === "toggle") && o.w <= 80);

const touchedAt = new Map<string, number>();
/** How long ago anyone last touched the thing `id` (running water at the taps), ms. */
export const sinceTouch = (id: string, now: number): number => now - (touchedAt.get(id) ?? -Infinity);

/** `sub` put a hand on `object` just now. Machines you get on and tables have poses of their own. */
export function noteTouch(sub: string, object: RoomObject, now: number, seed = String(now)) {
  if (stationOf(object) || !touchable(object)) return;
  touchedAt.set(object.id, now);
  const id = actOf(object);
  const act = id && actById(id);
  if (id && act) {
    startAct(sub, id, now, { object, room: playFrame()?.room ?? null, seed });
    return claimStation(sub, object.id, now + act.ms, actStation(id));
  }
  claimStation(sub, object.id, now + gestureOf(object).ms, touchStation(`${object.kind}:${object.bind ?? ""}`));
}

/**
 * You used `object` here: your hand goes to it at once. Things the server runs come back as a `use`
 * (`touchUses`); a prop whose play is not relayed anyway sends one that only moves your hand.
 */
export function touchOwn(object: RoomObject, you: string | null, now: number) {
  if (!you || objectKind(object.kind).mode !== "local" || stationOf(object) || !touchable(object)) return;
  noteTouch(you, object, now);
  // Screens, racks and the lift too: older servers drop those without a word.
  if (object.kind !== "prop" || !shared.has(`prop:${object.bind}`))
    sendPlay({ kind: "prop", object: object.id, seed: TOUCH_ONLY });
}
/** Props whose plays go to the room already, by key (prop-relay.ts fills it as replays are plugged in). */
const shared = new Set<string>();
export const markShared = (key: string) => void shared.add(key);

// ---------------------------------------------------------------------------------------------
// Server uses
// ---------------------------------------------------------------------------------------------

let known: ReadonlyMap<string, ObjectUse> | null = null;
const uses = new Map<string, ObjectUse>();
/**
 * Watches the room's uses (a new entry is a new use) and puts the user's hand on the object. The uses
 * already running when we came in are old news.
 */
export function touchUses(
  objects: ReadonlyMap<string, ObjectUse> | undefined,
  all: readonly RoomObject[],
  now: number,
) {
  if (!objects) return;
  const fresh = objects !== known;
  if (fresh) {
    known = objects;
    uses.clear();
  }
  if (!fresh && objects.size === 0) return;
  for (const [id, use] of objects) {
    if (uses.get(id) === use) continue;
    uses.set(id, use);
    if (fresh) continue;
    const object = all.find((one) => one.id === id);
    if (object) noteTouch(use.by, object, now);
  }
}
