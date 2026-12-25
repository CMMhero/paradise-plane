import { isPrivateSeat, type Seat } from "@plaza/contracts";
import { restroomStation } from "./world-restroom";
import type { DrawPerson } from "./lobby-draw";
import { figureSeed } from "./figure-draw";
import { lerp, noise1, smoothstep } from "./procedural";
import { deskTop } from "./room-art";
import { registerSeatStations, type Station } from "./stations";

/**
 * What people do on a seat beyond sitting: hands on the keyboard at a desk, and prayer on a rug in the
 * musholla. Both follow from shared state only: the seat, whether they are away, when they are typing.
 */

// ---------------------------------------------------------------------------------------------
// At a desk
// ---------------------------------------------------------------------------------------------

/** People writing a chat line right now (the lobby's typing signal), by sub. */
const writing = new Set<string>();

/** How busy someone's hands are, 0..1: bursts of typing, with pauses to read and think. */
export const typingPace = (t: number, seed: number): number =>
  smoothstep(noise1(t / 4.5 + (seed % 97), seed % 13) * 2.2 + 0.55);

const atDesk: Station = {
  spots: (o) => [{ x: o.x, y: o.y }],
  mountMs: 700,
  pose(p, s, _rig, b) {
    const seed = figureSeed(s.sub);
    const pace = b.still ? 0 : (writing.has(s.sub) ? 1 : typingPace(b.t, seed)) * s.e.x;
    // Fingers land one hand after the other, never quite in time.
    const beat = b.t * 21 + noise1(b.t * 3, seed % 31) * 2;
    const l = Math.max(0, Math.sin(beat)) * pace;
    const r = Math.max(0, Math.sin(beat + 2.4)) * pace;
    // The right hand goes to the mouse between bursts now and then.
    const mouse = b.still ? 0 : smoothstep((noise1(b.t / 3.1 + (seed % 53), 7) - 0.35) * 5) * (1 - pace);
    const keys = deskTop({ y: s.object.y, facing: "down" }) + 15 - s.object.y;
    p.hands = true;
    p.armStretch = 3.2;
    p.lx = -4.6 + noise1(b.t * 2.2, seed % 17) * 1.4 * pace;
    p.ly = keys - l * 1.7;
    p.rx = lerp(4.6 + noise1(b.t * 2.4, seed % 19) * 1.4 * pace, 15, mouse);
    p.ry = keys - r * 1.7 + mouse * 1.5;
  },
};

// ---------------------------------------------------------------------------------------------
// On a prayer rug
// ---------------------------------------------------------------------------------------------

/** One position of the prayer, seen from behind facing the Kiblat. */
type Position = {
  /** Kneeling. */
  sit: number;
  bow: number;
  /** Forward on the rug, toward the Kiblat. */
  ahead: number;
  crouch: number;
  /** Hands, on the body: how far out, and their height. */
  hx: number;
  hy: number;
  look?: "left" | "right";
};
const STANDING: Position = { sit: 0, bow: 0, ahead: 0, crouch: 0, hx: 11.3, hy: 5.6 };
/** Hands raised to the ears to begin. */
const TAKBIR: Position = { ...STANDING, hx: 14.5, hy: -13 };
/** Standing, hands folded on the chest. */
const QIYAM: Position = { ...STANDING, hx: 2, hy: 0.5 };
/** Bowed, back level, hands on the knees. */
const RUKU: Position = { sit: 0, bow: 0.95, ahead: 3, crouch: 2.4, hx: 6.5, hy: 10 };
/** Forehead on the rug, hands flat beside it. */
const SUJUD: Position = { sit: 1, bow: 0.42, ahead: 10, crouch: 0, hx: 12.5, hy: -7 };
/** Kneeling back on the heels, hands on the thighs. */
const DUDUK: Position = { sit: 1, bow: 0, ahead: 0, crouch: 0, hx: 5, hy: 7 };
const SALAM_RIGHT: Position = { ...DUDUK, look: "right" };
const SALAM_LEFT: Position = { ...DUDUK, look: "left" };

const RAKAAT: readonly [Position, number][] = [
  [QIYAM, 7],
  [RUKU, 3.4],
  [STANDING, 2.2],
  [SUJUD, 3.8],
  [DUDUK, 2.6],
  [SUJUD, 3.8],
];
/**
 * Two rakaat, unhurried: takbir, standing, ruku', i'tidal, sujud, sitting, sujud; the second the same,
 * then the last sitting and salam to the right and to the left. After it they stay sitting quietly.
 */
export const PRAYER: readonly (readonly [Position, number])[] = [
  [STANDING, 0.8],
  [TAKBIR, 1.6],
  ...RAKAAT,
  ...RAKAAT,
  [DUDUK, 9],
  [SALAM_RIGHT, 2.4],
  [SALAM_LEFT, 2.4],
];
export const PRAYER_S = PRAYER.reduce((sum, [, s]) => sum + s, 0);
const MOVE_S = 1.05;

/** Where they are `t` seconds into it: the position moved from, the one moved to, and how far. */
export function prayerAt(t: number): { from: Position; to: Position; k: number } {
  let start = 0;
  let from = STANDING;
  for (const [to, s] of PRAYER) {
    if (t < start + s) return { from, to, k: smoothstep((t - start) / MOVE_S) };
    start += s;
    from = to;
  }
  return { from, to: DUDUK, k: smoothstep((t - start) / MOVE_S) };
}

const onRug: Station = {
  spots: (o) => [{ x: o.x, y: o.y }],
  mountMs: 500,
  leaveMs: 420,
  pose(p, s, _rig, b) {
    // Already there when we came in: they have finished, or it is theirs to know; they sit quietly.
    const at = prayerAt(s.since === 0 || b.still ? Infinity : (b.now - s.since) / 1000);
    const { from, to, k } = at;
    p.ownSit = true;
    p.armsFar = true;
    p.facing = "up";
    p.armStretch = 1.8;
    p.sit = lerp(from.sit, to.sit, k);
    p.bow = lerp(from.bow, to.bow, k);
    p.crouch = lerp(from.crouch, to.crouch, k) * (1 - p.sit);
    p.y -= lerp(from.ahead, to.ahead, k);
    p.handsOnBody = true;
    p.hands = true;
    p.rx = lerp(from.hx, to.hx, k);
    p.lx = -p.rx;
    p.ly = p.ry = lerp(from.hy, to.hy, k) + p.crouch * 0.6;
    // Salam: the head turns, right first, then left past the middle.
    if (from.look && to.look) {
      p.look = k < 0.5 ? from.look : to.look;
      p.lookK = Math.abs(k * 2 - 1);
    } else if (from.look || to.look) {
      p.look = to.look ?? from.look!;
      p.lookK = to.look ? k : 1 - k;
    }
  },
};

function rule(room: { id: string }, seat: Seat, drawn: DrawPerson, now: number): Station | null {
  const { person, typing } = drawn.entry;
  if (seat.kind === "desk" && seat.facing === "down") {
    if (person.away || person.idle) return null;
    if (typing && typing.until > now) writing.add(person.sub);
    else writing.delete(person.sub);
    return atDesk;
  }
  if (isPrivateSeat(seat)) return restroomStation(room, seat);
  return room.id === "musholla" && seat.id.startsWith("rug-") ? onRug : null;
}

export const registerSeatRules = () => registerSeatStations(rule);
