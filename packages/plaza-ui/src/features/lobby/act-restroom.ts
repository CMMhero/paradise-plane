import { towelsOut, WET_FLOOR } from "@plaza/contracts";
import { registerActRule, registerActs, roll, type Act, type Playing } from "./act";
import { box, drawScrap, drawSheet, line, oval, place } from "./act-art";
import { between, type Body, type Ctx, type Point } from "./act-body";
import { addThing } from "./act-things";
import { burst, clack, pop, squeak, thud, tone, whoosh } from "./item-sound";
import { anchor, BINS, type AnchorName } from "./prop-anchors";

/**
 * What people do in the restrooms (contracts lobby-restrooms.ts): washing their hands properly, the dryer, a
 * paper towel that ends in the bin, a knock on a stall, the changing table, and the wet patch of floor. The
 * water, the air and the doors themselves are world-restroom.ts. Everyone keeps their clothes and their dignity.
 */

const A: Point = { x: 0, y: 0 };
const P: Point = { x: 0, y: 0 };
const spot = (a: Playing, name: AnchorName): Point => (a.object ? anchor(a.object, name, A) : A);

/** When the tap runs during a wash, ms from its start: wetting the hands, then rinsing. */
export const TAP_RUNS = [
  [420, 1_250],
  [3_900, 5_600],
] as const;
export const tapRuns = (t: number): boolean => TAP_RUNS.some(([from, to]) => t >= from && t < to);
const SOAPED = [1_600, 5_100] as const;

/** Bubbles between the hands, more as they rub, gone as they rinse. */
function foam(c: Ctx, at: Point, k: number, t: number) {
  if (k <= 0.02) return;
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + Math.sin(t / 190 + i) * 0.3;
    const r = (1.1 + ((i * 7) % 4) * 0.42) * k;
    const x = at.x + Math.cos(a) * (3.4 + (i % 3));
    const y = at.y + Math.sin(a) * 2.6 - 0.6;
    oval(c, x, y, r, r, "rgba(255,255,255,0.95)");
    oval(c, x - r * 0.3, y - r * 0.3, r * 0.3, r * 0.3, "rgba(168,214,236,0.95)");
  }
}
const drops = (c: Ctx, x: number, y: number, t: number, n: number) => {
  for (let i = 0; i < n; i++) {
    const k = (t / 420 + i / n) % 1;
    const side = i % 2 ? 1 : -1;
    oval(c, x + side * (5 + k * 9), y + 2 + k * k * 15 - k * 5, 0.9, 1.3, `rgba(120,190,226,${(1 - k) * 0.9})`);
  }
};

/** Both hands under the tap, soap, a good rub where we see it, a rinse, a shake. */
const wash: Act = {
  side: 0,
  ms: 7_000,
  still: 2_600,
  again: 1_700,
  body(b, t, a) {
    const p = spot(a, "hand");
    const under = Math.max(between(t, 0, 320, 1_200, 1_450), between(t, 3_650, 3_900, 5_600, 5_850));
    const rub = Math.sin(t / 95) * 1.6;
    for (const slot of [0, 1] as const) {
      P.x = p.x + (slot ? 3 : -3) + rub * (slot ? 0.5 : -0.5);
      P.y = p.y + 2 + Math.cos(t / 95 + slot) * 0.8;
      b.at(P, under, slot);
    }
    b.lookAt(p, under);
    b.crouch(1.4 * under);
    const soap = between(t, 1_300, 1_620, 3_600, 3_850);
    if (t > 1_350 && t < 3_750) b.face = "down";
    if (soap > 0) {
      const s = t / 78;
      // Palms, backs, then between the fingers.
      const pass = Math.floor((t - 1_500) / 720);
      b.hand(1.7 + Math.sin(s) * 1.6, 1 + (pass === 1 ? -1.3 : 0) + Math.cos(s) * 0.9, soap);
      b.off(1.7 - Math.sin(s) * 1.6, 1 + (pass === 1 ? 1.3 : pass === 2 ? 0.7 : 0) - Math.cos(s) * 0.9, soap);
      b.look(0, 7, soap);
      b.tilt(0.04 * Math.sin(t / 420) * soap);
    }
    const shake = between(t, 5_900, 6_080, 6_620, 6_950);
    if (t > 5_850) b.face = "down";
    b.both(0, 3 + Math.sin(t / 42) * 2.6, 8.2, shake);
    if (t > 5_900) b.mood = "happy";
  },
  draw(c, b, t) {
    const mid = { x: (b.L.x + b.R.x) / 2, y: (b.L.y + b.R.y) / 2 };
    foam(c, mid, between(t, SOAPED[0], 2_300, 3_900, SOAPED[1]), t);
    if (t > 5_950 && t < 6_800) drops(c, mid.x, mid.y, t, 6);
  },
  cues: [
    [420, (loud) => burst(loud, 3_200, 0.85, 0.05, { q: 0.5 })],
    [1_500, (loud) => pop(loud * 0.6, 0.8)],
    [1_900, (loud) => burst(loud, 2_300, 1.5, 0.022, { q: 0.5 })],
    [3_900, (loud) => burst(loud, 3_200, 1.7, 0.05, { q: 0.5 })],
    [6_050, (loud) => burst(loud, 1_800, 0.12, 0.03)],
  ],
};

/** Hands turned over and over in the warm air; hair and collar move a little, and it is rather pleasant. */
export const DRY_MS = 4_000;
const dry: Act = {
  side: 0,
  ms: DRY_MS,
  still: 1_600,
  again: 500,
  body(b, t, a) {
    const p = spot(a, "hand");
    const k = between(t, 0, 340, DRY_MS - 500, DRY_MS - 120);
    const s = t / 210;
    for (const slot of [0, 1] as const) {
      P.x = p.x + (slot ? 4.6 : -4.6) + Math.sin(s + slot * 2) * 1.6;
      P.y = p.y + 6 + Math.cos(s * 1.3 + slot) * 1.8;
      b.at(P, k, slot);
    }
    b.lookAt(p, k * 0.8);
    const air = between(t, 380, 700, DRY_MS - 700, DRY_MS - 300);
    b.tilt((0.05 + 0.025 * Math.sin(t / 63)) * air);
    b.lean(0.018 * Math.sin(t / 88) * air);
    if (t > 1_200) b.mood = "enjoy";
  },
  draw(c, b, t) {
    const k = between(t, 380, 700, DRY_MS - 700, DRY_MS - 300);
    if (k <= 0.02 || b.reduced) return;
    // Air slipping past the head: a few short strokes, and the hair's loose ends.
    c.save();
    c.globalAlpha *= 0.55 * k;
    for (let i = 0; i < 5; i++) {
      const u = (t / 520 + i * 0.2) % 1;
      const y = b.headY - 14 + i * 5;
      const x = 11 + u * 13;
      line(c, 1, `rgba(255,255,255,${0.9 * (1 - u)})`, x, y, x + 6, y - 1.4);
    }
    c.restore();
  },
  cues: [
    [340, (loud) => burst(loud, 620, 2.9, 0.075, { to: 760, q: 0.5 })],
    [360, (loud) => tone(loud, 210, 2.7, { to: 236, vol: 0.014 })],
  ],
};

/** The bin by the towels, from the body's own feet. */
function binFrom(a: Playing, b: Body): Point {
  const bin = (a.room && BINS[a.room.id]?.[0]) ?? { x: b.px + 30, y: b.py - 20 };
  P.x = bin.x - b.px;
  P.y = bin.y - b.py;
  return P;
}
/** Whether the dispenser was empty as this began: then they fill it instead of taking one. */
let emptyAt = { room: "", at: -Infinity };
export const noteTowelsOut = (room: string, now: number) => void (emptyAt = { room, at: now });
const filling = (a: Playing): boolean =>
  a.room !== null && towelsOut(a.room.id, a.at) && emptyAt.room === a.room.id && Math.abs(a.at - emptyAt.at) < 1_200;

const towel: Act = {
  side: 0,
  ms: 3_900,
  still: 1_400,
  again: 300,
  body(b, t, a) {
    const p = spot(a, "hand");
    if (filling(a)) {
      // A fresh stack from under the counter, in at the top, a pat.
      if (t < 1_100) b.face = "down";
      b.both(0, 6, 6, between(t, 0, 260, 900, 1_250));
      const up = between(t, 1_050, 1_500, 2_500, 2_900);
      for (const slot of [0, 1] as const) {
        P.x = p.x + (slot ? 6 : -6);
        P.y = p.y - 12 + (t > 1_900 && t < 2_300 ? 1.4 * Math.sin(t / 55) : 0);
        b.at(P, up, slot);
      }
      if (t > 2_500) b.mood = "happy";
      return;
    }
    const pull = between(t, 0, 260, 420, 620);
    P.x = p.x;
    P.y = p.y + 3 + 7 * between(t, 260, 420, 420, 700);
    b.at(P, pull);
    b.lookAt(p, pull);
    const wipe = between(t, 620, 860, 2_100, 2_300);
    if (t > 560 && t < 2_900) b.face = "down";
    if (wipe > 0) {
      const s = t / 88;
      b.hand(1.6 + Math.sin(s) * 2, 1.4 + Math.cos(s) * 1.2, wipe);
      b.off(1.6 - Math.sin(s) * 2, 1.4 - Math.cos(s) * 1.2, wipe);
      b.look(0, 7, wipe);
    }
    // Crumpled small, a look at the bin, and in it goes.
    const bin = binFrom(a, b);
    const aim = between(t, 2_300, 2_520, 2_760, 2_860);
    b.hand(8, -6 - 3 * between(t, 2_500, 2_720, 2_760, 2_840), aim);
    b.look(bin.x, 0, between(t, 2_300, 2_500, 3_500, 3_800));
    if (t > 3_250) b.mood = "happy";
  },
  draw(c, b, t, a) {
    const mid = { x: (b.L.x + b.R.x) / 2, y: (b.L.y + b.R.y) / 2 };
    if (filling(a)) {
      if (t > 160 && t < 2_350) {
        box(c, mid.x - 8, mid.y - 4, 16, 6, 1, "#f4f7f8");
        box(c, mid.x - 8, mid.y - 1.6, 16, 1, 0.4, "#c9d3d8");
        box(c, mid.x - 2.4, mid.y - 4, 4.8, 6, 0.4, "#8fb7cc");
      }
      return;
    }
    if (t > 430 && t < 2_150) place(c, mid, Math.sin(t / 88) * 0.1, () => drawSheet(c, 10, 8, false));
    const PAPER = ["#eef3f5", "#cdd8dd"] as const;
    if (t >= 2_150 && t < 2_800) place(c, { x: b.R.x, y: b.R.y - 1 }, t / 300, () => drawScrap(c, PAPER, 0.9));
    if (t >= 2_800 && t < 3_300) {
      const u = (t - 2_800) / 500;
      const bin = binFrom(a, b);
      const x = 8 + (bin.x - 8) * u;
      const y = -7 + (bin.y + 7) * u - 30 * u * (1 - u);
      place(c, { x, y }, u * 7, () => drawScrap(c, PAPER, 0.9 - 0.2 * u));
    }
  },
  cues: [
    [420, (loud) => burst(loud, 4_200, 0.14, 0.06, { q: 0.7 })],
    [1_100, (loud) => burst(loud, 2_800, 0.7, 0.02, { q: 0.6 })],
    [2_200, (loud) => burst(loud, 3_600, 0.16, 0.05, { q: 0.7 })],
    [3_300, (loud, a) => (filling(a) ? undefined : thud(loud * 0.5, 0.3))],
  ],
};

/** Knuckles on the door: three, a wait with the head tilted, listening. */
const KNOCKS = [420, 600, 780] as const;
const knock: Act = {
  ms: 2_100,
  still: 600,
  again: 260,
  body(b, t, a) {
    if (a.seed === "occupied" || a.seed.startsWith("in")) return;
    const p = spot(a, "hand");
    let rap = 0;
    for (const at of KNOCKS) rap = Math.max(rap, between(t, at - 80, at, at + 20, at + 90));
    P.x = p.x;
    P.y = p.y + 4 - 4 * rap;
    const k = between(t, 0, 280, 900, 1_150);
    b.at(P, k);
    b.lookAt(p, k);
    b.tilt(0.09 * between(t, 1_050, 1_250, 1_700, 2_000));
  },
  cues: KNOCKS.map(
    (at, i) =>
      [at, (loud: number, a: Playing) => (a.seed === "knock" ? thud(loud, 0.55 + i * 0.06) : undefined)] as const,
  ),
};

/** Down, a look, a wipe of the pad, and up again. */
export const TABLE_MS = 6_400;
const table: Act = {
  side: 0,
  ms: TABLE_MS,
  still: 2_000,
  body(b, t, a) {
    const p = spot(a, "hand");
    const down = between(t, 0, 300, 900, 1_200);
    const up = between(t, TABLE_MS - 1_500, TABLE_MS - 1_150, TABLE_MS - 420, TABLE_MS - 80);
    const k = Math.max(down, up);
    for (const slot of [0, 1] as const) {
      P.x = p.x + (slot ? 14 : -14);
      P.y = p.y - 6 + 12 * between(t, 300, 900, TABLE_MS - 1_050, TABLE_MS - 420);
      b.at(P, k, slot);
    }
    b.lookAt(p, between(t, 0, 300, TABLE_MS - 400, TABLE_MS));
    const wipe = between(t, 1_500, 1_800, 3_400, 3_700);
    P.x = p.x + Math.sin(t / 170) * 15;
    P.y = p.y + 7;
    b.at(P, wipe);
  },
  cues: [
    [860, (loud) => clack(loud, 0.7)],
    [1_800, (loud) => burst(loud, 2_600, 1.4, 0.02, { q: 0.6 })],
    [TABLE_MS - 430, (loud) => clack(loud, 0.9)],
  ],
};

const duck: Act = {
  ms: 1_100,
  still: 300,
  again: 200,
  body(b, t, a) {
    const p = spot(a, "hand");
    P.x = p.x;
    P.y = p.y + 2 - 2 * between(t, 250, 330, 380, 520);
    const k = between(t, 0, 240, 620, 900);
    b.at(P, k);
    b.lookAt(p, k);
    if (t > 400) b.mood = "happy";
  },
  cues: [[330, (loud, a) => squeak(loud, 0.9 + roll(a, 3) * 0.4)]],
};

/** A foot goes, arms out, caught: on they walk, a little more careful. */
export const SLIP_MS = 760;
const slip: Act = {
  ms: SLIP_MS,
  walks: true,
  still: 0,
  body(b, t) {
    const k = between(t, 0, 130, 420, SLIP_MS);
    const wave = Math.sin(t / 52);
    b.lean((-0.2 * b.dir - 0.05 * wave) * k);
    b.crouch(3 * k);
    b.hand(16 + wave * 2, -9 - wave * 4, k);
    b.off(16 - wave * 2, -8 + wave * 4, k);
    if (t < 520) b.mood = "surprised" as typeof b.mood;
  },
  cues: [
    [20, (loud) => whoosh(loud * 0.8, 0.22, 0.05)],
    [60, (loud) => squeak(loud * 0.35, 1.7)],
  ],
};

/** In the wet patch, walking: when each person stepped into it (this browser's clock). */
const stepped = new Map<string, { at: number; in: boolean }>();
export const inWet = (x: number, y: number): boolean =>
  ((x - WET_FLOOR.x) / WET_FLOOR.rx) ** 2 + ((y - WET_FLOOR.y) / WET_FLOOR.ry) ** 2 <= 1;

export function registerRestroomActs() {
  registerActs({ "restroom:slip": slip });
  addThing("prop:sink", "touch:wash", wash);
  addThing("prop:handdryer", "touch:dryer", dry);
  addThing("toggle:papertowel", "touch:towel", towel);
  addThing("prop:stalldoor", "touch:knock", knock);
  addThing("prop:urinal", "touch:step-up", { ms: 200, body: () => {} });
  addThing("prop:changingtable", "touch:changing", table);
  addThing("prop:bathduck", "touch:bathduck", duck);
  registerActRule(15, ({ person, room, now, walking }) => {
    if (!room.id.startsWith("restroom-")) return null;
    const wet = inWet(person.x, person.y);
    let one = stepped.get(person.sub);
    if (!one) {
      if (!wet) return null;
      if (stepped.size > 64) stepped.clear();
      stepped.set(person.sub, (one = { at: -Infinity, in: false }));
    }
    // Once on the way in; standing in it is safe.
    if (wet && !one.in && walking && now - one.at > 2_500) one.at = now;
    one.in = wet;
    return now - one.at < SLIP_MS ? { id: "restroom:slip", at: one.at, seed: String(Math.round(one.at)) } : null;
  });
}
