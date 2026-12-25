import type { RoomObject } from "@plaza/contracts";
import { useEffect } from "react";
import { clamp, noise1, smoothDamp, spring, type Spring } from "./procedural";
import { claimStation, registerStation, releaseStation, type Session, type Station } from "./stations";
import { playFrame, sendPlay } from "./world-play";

/**
 * Things you play in a panel while your figure plays them in the room: the arcade cabinet and the
 * lounge keyboard. While the panel is open the browser says so with `prop` plays (contracts
 * lobby-props.ts): the seed `on` every few seconds, `off` at the end, and on the keyboard the notes
 * just played, so everyone sees your hands go to the same keys. Someone walking in learns of it with
 * the next `on`. No new message, and nothing is stored.
 */

type Ctx = CanvasRenderingContext2D;

/** How often a player says they are still at it, and how long others believe it. */
export const BEAT_MS = 3_500;
export const TTL_MS = 8_000;
const ON = "on";
const OFF = "off";
const NOTES = "n.";
/** Notes go out in one message at most this often (the relay takes one play a second). */
export const NOTES_MS = 1_150;
const MAX_NOTES = 8;

type Note = { key: number; at: number };
/** Notes by player: played, or about to be (a batch arrives with the times inside it). */
const played = new Map<string, Note[]>();

/** `n.<key>_<ms after the first>-...`: a phrase that fits the relay's seed. */
export const packNotes = (notes: readonly Note[]): string =>
  NOTES + notes.map((note) => `${note.key}_${Math.max(0, Math.round(note.at - notes[0]!.at))}`).join("-");
export function unpackNotes(seed: string, now: number): Note[] {
  if (!seed.startsWith(NOTES)) return [];
  return seed
    .slice(NOTES.length)
    .split("-")
    .map((part) => part.split("_").map(Number))
    .filter(
      ([key, at]) =>
        Number.isInteger(key) && key! >= 0 && key! < KEYS && Number.isFinite(at) && at! >= 0 && at! < 5_000,
    )
    .map(([key, at]) => ({ key: key!, at: now + at! }));
}

const isPanel = (object: RoomObject) => object.kind === "prop" && (object.bind === "arcade" || object.bind === "piano");

/** Someone else's `on`, `off` or notes. True when the play was one of those and nothing more should run. */
export function heardPanelStation(object: RoomObject, sub: string, seed: string, now: number): boolean {
  if (!isPanel(object)) return false;
  if (seed === OFF) releaseStation(sub, object.id);
  else if (seed === ON || seed.startsWith(NOTES)) {
    claimStation(sub, object.id, now + TTL_MS);
    const notes = unpackNotes(seed, now);
    if (notes.length > 0) played.set(sub, [...(played.get(sub) ?? []), ...notes].slice(-24));
  } else return false;
  return true;
}

/** While mounted, your figure is at `object`, here and on every other screen. Returns the note to play. */
export function usePanelStation(object: RoomObject): (key: number) => void {
  useEffect(() => {
    const say = (seed: string) => sendPlay({ kind: "prop", object: object.id, seed });
    const you = playFrame()?.you ?? null;
    if (you) claimStation(you, object.id, Infinity);
    say(ON);
    const beat = setInterval(() => say(ON), BEAT_MS);
    return () => {
      clearInterval(beat);
      if (you) releaseStation(you, object.id);
      say(OFF);
    };
  }, [object]);
  return (key) => playNote(object, key);
}

let phrase: Note[] = [];
let sending: ReturnType<typeof setTimeout> | undefined;
function playNote(object: RoomObject, key: number, now = Date.now()) {
  const you = playFrame()?.you;
  if (!you) return;
  played.set(you, [...(played.get(you) ?? []), { key, at: now }].slice(-24));
  if (phrase.length < MAX_NOTES) phrase.push({ key, at: now });
  sending ??= setTimeout(() => {
    sending = undefined;
    sendPlay({ kind: "prop", object: object.id, seed: packNotes(phrase) });
    phrase = [];
  }, NOTES_MS);
}

// ---------------------------------------------------------------------------------------------
// The arcade cabinet
// ---------------------------------------------------------------------------------------------

/** The stick's tilt (-1..1) and how far the button is down (0..1), the same on every screen. */
const stick = (t: number, e: number) => Math.round(noise1(t * 2.1, 3) * 1.6) * 0.5 * e;
const button = (t: number, e: number) => Math.max(0, Math.sin(t * 13) * (noise1(t * 1.3, 9) > -0.2 ? 1 : 0)) * e;

const arcade: Station = {
  spots: (o) => [{ x: o.x + o.w / 2, y: o.y + o.h - 5 }],
  step(rig, _o, b) {
    const e = rig.users[0]?.e.x ?? 0;
    smoothDamp(rig.a, b.still ? 0 : stick(b.t, e), 0.05, b.dt);
    smoothDamp(rig.b, b.still ? 0 : button(b.t, e), 0.03, b.dt);
  },
  pose(p, s, rig, b) {
    const { x, y, w } = s.object;
    p.facing = "up";
    p.near = 16;
    // Body English: they lean the way they steer.
    p.turn = rig.a.x * 0.05;
    p.lift = b.still ? 0 : Math.max(0, noise1(b.t * 1.7, 12)) * 1.2 * s.e.x;
    p.hands = true;
    p.lx = x + w / 2 - 15 + rig.a.x * 1.8 - p.x;
    p.ly = y + 48.5 - p.y;
    p.rx = x + w / 2 + 15 - p.x;
    p.ry = y + 49 + rig.b.x * 1.6 - p.y;
  },
  base(ctx, o, rig) {
    const cx = o.x + o.w / 2;
    // The stick in its gate, and the two buttons by the right hand.
    ctx.strokeStyle = "#c4cad0";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 15, o.y + 50.5);
    ctx.lineTo(cx - 15 + rig.a.x * 2.4, o.y + 46);
    ctx.stroke();
    ctx.fillStyle = "#e5533d";
    ctx.beginPath();
    ctx.arc(cx - 15 + rig.a.x * 2.4, o.y + 45.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2c94c";
    ctx.beginPath();
    ctx.ellipse(cx + 15, o.y + 49 + rig.b.x * 0.7, 2.2, 1.7 - rig.b.x * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  },
};

// ---------------------------------------------------------------------------------------------
// The keyboard
// ---------------------------------------------------------------------------------------------

/** Two octaves from C4: 24 semitones over 14 white keys, drawn left to right in the art. */
const KEYS = 24;
const WHITE_OF = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6] as const;
const isSharp = (key: number) => WHITE_OF[key % 12]! % 1 !== 0;
/** A key's middle on the painted keyboard. */
export const keyX = (o: RoomObject, key: number): number =>
  o.x + 8 + (Math.floor(key / 12) * 7 + WHITE_OF[key % 12]!) * 8;

/** How long before its note a hand sets off, and how long the key stays down. */
const LEAD_MS = 130;
const DOWN_MS = 170;
/** The hands are at most this far apart: the one that rests comes along, or it would not reach. */
const SPREAD = 22;
type Pianist = {
  /** Where they stand to reach the last note. */
  at: number;
  body: Spring;
  l: Spring;
  r: Spring;
  ld: Spring;
  rd: Spring;
  lt: number;
  rt: number;
};
const pianists = new WeakMap<Session, Pianist>();
const pianist = (s: Session): Pianist => {
  let p = pianists.get(s);
  if (!p) {
    const cx = s.object.x + s.object.w / 2;
    p = {
      at: cx,
      body: spring(cx),
      l: spring(cx - SPREAD / 2),
      r: spring(cx + SPREAD / 2),
      ld: spring(0),
      rd: spring(0),
      lt: cx - SPREAD / 2,
      rt: cx + SPREAD / 2,
    };
    pianists.set(s, p);
  }
  return p;
};

const piano: Station = {
  spots: (o) => [{ x: o.x + o.w / 2, y: o.y + 38 }],
  pose(p, s, _rig, b) {
    const o = s.object;
    const me = pianist(s);
    let ld = 0;
    let rd = 0;
    for (const note of played.get(s.sub) ?? []) {
      if (note.at > b.now + LEAD_MS || note.at < b.now - DOWN_MS) continue;
      const x = keyX(o, note.key);
      // The nearer hand takes it.
      const left = Math.abs(x - me.lt) <= Math.abs(x - me.rt);
      if (left) me.rt = Math.min(me.rt, (me.lt = x) + SPREAD);
      else me.lt = Math.max(me.lt, (me.rt = x) - SPREAD);
      me.at = x + (left ? SPREAD / 2 : -SPREAD / 2);
      if (note.at <= b.now) {
        if (left) ld = 1;
        else rd = 1;
      }
    }
    // Hands never cross, and stay clear of each other.
    if (me.rt - me.lt < 9) me.rt = me.lt + 9;
    const mid = clamp(me.at, o.x + 24, o.x + o.w - 24);
    // The hand that rests comes along: left where it last played, it pulled the body away from the other's key.
    me.lt = clamp(me.lt, mid - 18, mid - 5);
    me.rt = clamp(me.rt, mid + 5, mid + 18);
    const quick = b.still ? 0.001 : 1;
    smoothDamp(me.body, mid, 0.2 * quick, b.dt);
    smoothDamp(me.l, me.lt, 0.05 * quick, b.dt);
    smoothDamp(me.r, me.rt, 0.05 * quick, b.dt);
    smoothDamp(me.ld, ld, 0.03, b.dt);
    smoothDamp(me.rd, rd, 0.03, b.dt);
    const beat = b.still ? 0 : Math.sin(b.t * 2.4);
    p.x = me.body.x;
    p.facing = "up";
    p.near = 16;
    p.turn = beat * 0.03 + (me.ld.x - me.rd.x) * -0.02;
    p.lift = Math.max(0, beat) * 0.4;
    p.hands = true;
    const keys = o.y + 28;
    p.lx = me.l.x - p.x;
    p.rx = me.r.x - p.x;
    p.ly = keys - 2.5 + me.ld.x * 2.5 - p.y;
    p.ry = keys - 2.5 + me.rd.x * 2.5 - p.y;
  },
  base(ctx, o, rig, b) {
    const s = rig.users[0];
    if (!s) return;
    for (const note of played.get(s.sub) ?? []) {
      const age = b.now - note.at;
      if (age < 0 || age > DOWN_MS * 2) continue;
      pressed(ctx, o, note.key, Math.min(1, 2 - age / DOWN_MS));
    }
  },
};
/** A key going down: shaded, with a little light at its lip. */
function pressed(ctx: Ctx, o: RoomObject, key: number, k: number) {
  const x = keyX(o, key);
  const top = o.y + 10;
  const h = o.h - 13;
  const sharp = isSharp(key);
  ctx.globalAlpha = k;
  ctx.fillStyle = sharp ? "#4d78c9" : "#b9d3f4";
  if (sharp) ctx.fillRect(x - 2.3, top, 4.6, h * 0.6);
  else ctx.fillRect(x - 3.5, top + h * 0.6, 7, h * 0.4 - 1);
  ctx.globalAlpha = 1;
}

export function registerPanelStations() {
  registerStation("prop:arcade", arcade);
  registerStation("prop:piano", piano);
}

/** For tests. */
export const notesOf = (sub: string): readonly Note[] => played.get(sub) ?? [];
export const resetPanelStations = () => {
  played.clear();
  phrase = [];
  clearTimeout(sending);
  sending = undefined;
};
