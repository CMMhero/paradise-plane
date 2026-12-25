import type { ItemPlay } from "@plaza/contracts";
import {
  CRADLE,
  HT,
  JUGGLE_COLOURS,
  paintAngklungFrame,
  paintBeanbag,
  paintBekelBall,
  paintBlister,
  paintBouncy,
  paintCradleFrame,
  paintDiabolo,
  paintHardBall,
  paintHt,
  paintKen,
  paintPoiHead,
  paintPopped,
  paintPopper,
  paintSeed,
  paintSlime,
  paintSteel,
  paintStick,
  paintTakraw,
  paintTama,
  paintTube,
  paintWrapSheet,
  POI_COLOURS,
  popItColour,
  SLIME,
  slimeFace,
  TUBES,
  WRAP_CELLS,
  wrapCell,
  wrapRow,
} from "./item-art-toys";
import {
  cord,
  type Ctx,
  floorShadow,
  hump,
  live,
  mix,
  Motes,
  ramp,
  type Rig,
  SIZE,
  stamp,
  TAU,
  toy,
  type Toy,
} from "./item-rig";
import { burst, clack, click, noteOf, pluck, pop, thud, tone, whoosh } from "./item-sound";
import { drawNotes } from "./item-moves";
import { type Spring, spring, stepSpring } from "./procedural";
import { chance } from "./world-play";

/**
 * The toys you keep going (2.46). A press in time builds on the last one and a press out of time
 * costs you; what a press counted for travels with it (`Combo` in item-rig.ts), judged once by the
 * browser that pressed, so everyone sees the same ball drop. Between presses each toy is physics.
 */

const carry = (rig: Rig, x = 11, y = 3.4) => rig.put(1, x, y);
const say = (rig: Rig, text: string, at = 0, ms = 1_000) => {
  rig.word = { at, text, ms };
};
/** How far `t` is from the nearest whole `period`, as a share of it: 0 on the beat, 0.5 between two. */
const offBeat = (t: number, period: number): number => {
  const k = t / period - Math.floor(t / period);
  return Math.min(k, 1 - k);
};
const ball = (
  ctx: Ctx,
  key: string,
  paint: (c: Ctx) => void,
  x: number,
  y: number,
  r: number,
  rot = 0,
  sx = 1,
  sy = 1,
) => stamp(ctx, key, paint, x, y, r * 2.4, rot, sx, sy);

// ---------------------------------------------------------------------------------------------
// Juggling: a true cascade, three balls from the first press. Two wait in one hand and one in the
// other; the hand with two throws first, then the hands take turns, one throw a beat. A throw of
// height h lands h beats later, so odd heights cross to the other hand and even ones come back.
// A press in time makes every throw a beat higher, which leaves one beat with nothing to catch:
// the fourth ball, then the fifth, goes in there.
// ---------------------------------------------------------------------------------------------

const BEAT = 0.4;
/** How long a hand holds a ball between catching and throwing it. */
const DWELL = 0.44;
/** How high a throw of 3, 4 and 5 beats goes, in units: over the head, so the face stays clear. */
const ARC = [0, 0, 0, 33, 42, 52] as const;
const CASCADE = 3;
const MAX_BALLS = 5;
/** Where a ball sits over the middle of the hand that holds it. */
const PALM = 3.2;
type Side = 0 | 1;
type JBall = {
  /** The beat it was thrown on and how many beats it flies; `h` 0 while it waits in a hand. */
  from: number;
  h: number;
  /** The hand it waits in, or was caught by: 0 right, 1 left. */
  side: Side;
  /** In play or in a hand; the spares are not until their beat comes. */
  out: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How far the hand that threw it was from where the pattern has it, so it leaves the fingers themselves. */
  ox: number;
  oy: number;
  /** 0 where it was .. 1 in the hand. */
  home: number;
  /** Two in one hand sit apart: -1 and 1, eased; 0 alone in the middle. */
  apart: number;
  /** Where it was turned to when it was last caught. */
  turn: number;
};
type Juggle = { balls: JBall[]; beat: number; dropped: number };

const sideOf = (beat: number): Side => (beat % 2 === 0 ? 0 : 1);
/** The balls a run of this level keeps up: three, then one more per press in time. */
const ballsAt = (level: number): number => Math.min(MAX_BALLS, level + CASCADE - 1);

/** The hand on `side` at `t` seconds: scooping under and in with a ball, out over the top without. It never skips. */
export function juggleHand(side: Side, t: number): [number, number] {
  let p = t / (BEAT * 2) - side / 2;
  p -= Math.floor(p);
  const empty = 1 - DWELL / (BEAT * 2);
  const sign = side === 0 ? 1 : -1;
  if (p < empty) return [sign * mix(5.4, 10.6, ramp(p, 0, empty)), 0.4 - Math.sin(Math.PI * (p / empty)) * 1.5];
  const k = (p - empty) / (1 - empty);
  return [sign * mix(10.6, 5.4, ramp(k, 0, 1)), 0.4 + Math.sin(Math.PI * k) * 3.6];
}

/** Two balls in the left hand and one in the right, the spares away. */
function pocket(balls: JBall[]) {
  for (let i = 0; i < MAX_BALLS; i++) {
    const b = balls[i]!;
    b.h = 0;
    b.out = i < CASCADE;
    b.side = i === 1 ? 0 : 1;
    b.apart = i === 1 ? 0 : i === 0 ? 1 : -1;
  }
}
/** The next beat with nothing to catch: where a waiting ball is thrown. */
function gapAfter(s: Juggle): number {
  let beat = s.beat + 1;
  while (s.balls.some((b) => b.h > 0 && b.from + b.h === beat)) beat++;
  return beat;
}
/** The ball a gap at `beat` takes: one waiting in that hand, else any waiting one, else a spare. */
const waiting = (s: Juggle, beat: number): JBall | undefined =>
  s.balls.find((b) => b.out && b.h === 0 && b.side === sideOf(beat)) ??
  s.balls.find((b) => b.out && b.h === 0) ??
  s.balls.find((b) => !b.out);
const flightTurn = (b: JBall): number => (b.side === 0 ? 1 : -1) * b.h * 0.9;

/** Puts every ball where the hands, as just drawn, throw, hold and catch it. */
function placeBalls(rig: Rig, s: Juggle) {
  if (s.dropped > 0) return;
  const next = rig.playing ? gapAfter(s) : 0;
  const nextBall = next > 0 ? waiting(s, next) : undefined;
  const inHand = [0, 0];
  for (const b of s.balls) {
    const hand = b.side === 0 ? rig.R : rig.L;
    const t = rig.time - b.from * BEAT;
    const air = b.h * BEAT - DWELL;
    if (!rig.reduced && b.h > 0 && t < air) {
      const u = Math.max(0, t / air);
      const a = juggleHand(sideOf(b.from), b.from * BEAT);
      const c = juggleHand(b.side, (b.from + b.h) * BEAT - DWELL);
      const at = juggleHand(b.side, rig.time);
      b.x = rig.px(mix(a[0], c[0], u)) + mix(b.ox, hand.x - rig.px(at[0]), u);
      b.y = mix(a[1], c[1], u) - PALM + mix(b.oy, hand.y - at[1], u) - 4 * ARC[Math.min(MAX_BALLS, b.h)]! * u * (1 - u);
      b.home = 0;
      b.apart = 0;
      continue;
    }
    if (!b.out) continue;
    // Caught, or still waiting. Two in one hand sit side by side; the one about to go rolls to the middle.
    let hx = hand.x;
    let hy = hand.y - PALM;
    if (b.h === 0) {
      const n = inHand[b.side]!++;
      const pair = s.balls.some((o) => o !== b && o.out && o.h === 0 && o.side === b.side);
      const going = b === nextBall && rig.time > (next - 1) * BEAT;
      const spot = !pair || going ? 0 : n === 0 ? 1 : -1;
      b.apart += (spot - b.apart) * Math.min(1, rig.dt * 12);
      hx += 1.9 * b.apart * rig.dir;
      hy -= Math.max(0, -b.apart);
      const m = ramp(b.home, 0, 1);
      if (b.home < 1) {
        hx = mix(b.x, hx, m);
        hy = mix(b.y, hy, m);
      }
    }
    b.x = hx;
    b.y = hy;
  }
}

const juggle = toy<Juggle>({
  ms: 5_600,
  still: false,
  make: () => {
    const balls = Array.from({ length: MAX_BALLS }, (): JBall => {
      return { from: 0, h: 0, side: 0, out: false, x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0, home: 1, apart: 0, turn: 0 };
    });
    pocket(balls);
    return { balls, beat: 0, dropped: 0 };
  },
  due: (rig, _, now) => rig.since > 0.45 && offBeat((now - rig.start) / 1000, BEAT * 2) < 0.12,
  next: (rig, s, now) => {
    const { combo } = rig;
    if (s.dropped > 0) return { step: 1, level: 1, grade: 1 };
    // In time is as a ball leaves the right hand: the knees dip on it.
    const good = offBeat((now - rig.start) / 1000, BEAT * 2) < 0.34;
    if (good) return { step: combo.step + 1, level: Math.min(MAX_BALLS - CASCADE + 1, combo.level + 1), grade: 1 };
    return { step: combo.step + 1, level: combo.level, grade: combo.grade === 0 ? 9 : 0 };
  },
  onPress: (rig, s) => {
    const { step, level, grade } = rig.combo;
    if (step === 1) {
      // Whatever is still up comes to the hands first.
      const loose = s.dropped > 0 || s.balls.some((b) => b.h > 0);
      if (loose) {
        pocket(s.balls);
        for (const b of s.balls) b.home = 0;
      }
      s.dropped = 0;
      // The hand with two starts.
      s.beat = s.balls.filter((b) => b.out && b.side === 1).length >= 2 ? 0 : 1;
      return say(rig, "Here we go", 0.1, 900);
    }
    if (grade === 9) {
      // Twice off the beat: they all come down.
      s.dropped = 1.7;
      for (let i = 0; i < MAX_BALLS; i++) {
        const b = s.balls[i]!;
        b.vx = (chance(`${rig.press!.key}${i}`) - 0.5) * 60;
        b.vy = -10 - i * 6;
      }
      return say(rig, "Whoops!", 0, 1_300);
    }
    if (grade === 0) return say(rig, "Off the beat...", 0, 900);
    say(rig, step > MAX_BALLS - CASCADE + 1 ? `x${step}` : `${ballsAt(level)} balls!`, 0, 900);
    tone(rig.loud, noteOf(level + 4), 0.18, { type: "triangle", vol: 0.06 });
  },
  step: (rig, s) => {
    if (rig.reduced) return;
    if (s.dropped > 0) {
      s.dropped -= rig.dt;
      for (const b of s.balls) {
        if (!b.out) continue;
        b.vy += 420 * rig.dt;
        b.x += b.vx * rig.dt;
        b.y += b.vy * rig.dt;
        const floor = rig.floor - 2.4;
        if (b.y > floor) {
          b.y = floor;
          if (b.vy > 30) thud(rig.loud, Math.min(0.5, b.vy / 300));
          b.vy *= -0.38;
          b.vx *= 0.6;
        }
        b.home = 0;
      }
      if (s.dropped <= 0) {
        rig.until = Math.min(rig.until, rig.now);
        pocket(s.balls);
      }
      return;
    }
    const beatNow = Math.floor(rig.time / BEAT);
    // A tab that slept picks the pattern up where it is instead of throwing everything it missed.
    if (beatNow - s.beat > 12) {
      pocket(s.balls);
      s.beat = beatNow - (beatNow % 2);
    }
    const want = rig.playing ? ballsAt(rig.combo.level) : 0;
    while (s.beat < beatNow) {
      const beat = s.beat + 1;
      let b = s.balls.find((o) => o.h > 0 && o.from + o.h === beat);
      if (b) b.turn += flightTurn(b);
      if (want === 0) {
        s.beat = beat;
        if (!b) continue;
        // The end: the first three stay in the hands they came down in, two and one; the rest go away.
        b.out = s.balls.filter((o) => o.out && o.h === 0).length < CASCADE;
        b.h = 0;
        continue;
      }
      if (!b && s.balls.filter((o) => o.h > 0).length < want) b = waiting(s, beat);
      s.beat = beat;
      if (!b) continue;
      const side = sideOf(beat);
      const hand = side === 0 ? rig.R : rig.L;
      const at = juggleHand(side, rig.time);
      b.ox = hand.x - rig.px(at[0]);
      b.oy = hand.y - at[1];
      b.out = true;
      b.from = beat;
      b.h = Math.max(CASCADE, want);
      b.side = sideOf(beat + b.h);
      burst(rig.loud, 520, 0.03, 0.05, { q: 0.7 });
    }
    for (const b of s.balls) if (b.h === 0) b.home = Math.min(1, b.home + rig.dt * 5);
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    rig.put(0, -11, 3.6);
    carry(rig);
    if (s.dropped > 0) {
      // Hands up, then a look at the damage.
      const oh = hump(s.dropped, 0.2, 0.7, 1.4, 1.7);
      rig.put(0, -12.5, -5, oh);
      rig.put(1, 12.5, -5, oh);
      rig.look(4, 16, on);
      return;
    }
    const [rx, ry] = juggleHand(0, rig.time);
    const [lx, ly] = juggleHand(1, rig.time);
    rig.put(1, rx, ry, on);
    rig.put(0, lx, ly, on);
    const dip = Math.cos((rig.time / (BEAT * 2)) * TAU);
    rig.crouch = (0.7 + 0.6 * dip) * on;
    // Eyes on the top of the pattern, following the balls across.
    let sum = 0;
    let up = 0;
    for (const b of s.balls) {
      if (b.h === 0) continue;
      const w = Math.max(0, -6 - b.y);
      sum += b.x * w;
      up += w;
    }
    if (up > 0) rig.look(sum / up, -14 - rig.combo.level * 3, on * 0.8);
  },
  draw: (ctx, rig, s) => {
    placeBalls(rig, s);
    for (let i = 0; i < MAX_BALLS; i++) {
      const b = s.balls[i]!;
      if (!b.out) continue;
      const t = rig.time - b.from * BEAT;
      const air = b.h * BEAT - DWELL;
      const flying = b.h > 0 && t < air && s.dropped <= 0;
      if (flying || s.dropped > 0) floorShadow(ctx, b.x, rig.floor, 2.4, rig.floor - b.y);
      const rot = b.turn + (b.h > 0 ? flightTurn(b) * Math.min(1, Math.max(0, t / air)) : 0);
      ball(ctx, `beanbag${i}`, JUGGLE_PAINT[i]!, b.x, b.y, 2.7, rot);
    }
  },
});
const JUGGLE_PAINT = JUGGLE_COLOURS.map((_, i) => (c: Ctx) => paintBeanbag(c, i));

// ---------------------------------------------------------------------------------------------
// Lato-lato: two balls on one cord, mirrored pendulums that hit at the bottom and, once there is
// enough speed, at the top as well. The hand pumps energy in with every press on the clack.
// ---------------------------------------------------------------------------------------------

/** Gravity over cord length: sets the beat (about 0.3 s a clack when small). */
const LATO_G = 105;
const LATO_CORD = 11;
/** Speed at the bottom for a swing to `level`: small arcs, wide ones, then right over the top. */
const latoSpeed = (level: number): number =>
  level <= 0
    ? 0
    : level >= 5
      ? Math.sqrt(4 * LATO_G + (level - 4) * 90)
      : Math.sqrt(2 * LATO_G * (1 - Math.cos(level * 0.66)));
type Lato = {
  a: number;
  w: number;
  clack: number;
  gap: number;
  pump: Spring;
  wob: Spring;
  seen: number;
  full: boolean;
};
const lato = toy<Lato>({
  ms: 2_600,
  still: false,
  make: () => ({ a: 0, w: 0, clack: 0, gap: 0.32, pump: spring(0), wob: spring(0), seen: 0, full: false }),
  // On a clack, but no more than three times a second.
  due: (rig, s, now) => {
    const since = (now - s.clack) / 1000;
    return rig.since > 0.34 && (Math.min(since, Math.abs(s.gap - since)) < s.gap * 0.25 || rig.since > 1);
  },
  next: (rig, s, now) => {
    const { step, level } = rig.combo;
    const since = (now - s.clack) / 1000;
    const off = Math.min(since, Math.abs(s.gap - since)) / s.gap;
    const good = level < 2 || off < 0.36;
    return {
      step: good ? step + 1 : 1,
      level: good ? Math.min(7, level + 1) : Math.max(1, level - 2),
      grade: good ? 1 : 0,
    };
  },
  onPress: (rig, s) => {
    const { step, level, grade } = rig.combo;
    s.pump.v -= 60;
    if (s.w === 0 && s.a < 0.02) s.w = latoSpeed(1);
    if (grade === 0) {
      // Out of time: the balls catch each other wrong and swing together.
      s.wob.v += (chance(rig.press!.key) < 0.5 ? -1 : 1) * 9;
      s.w *= 0.45;
      return say(rig, "Tek... tok?", 0, 900);
    }
    if (level === 5) say(rig, "Over the top!", 0.1, 1_200);
    else if (step > 6 && step % 5 === 0) say(rig, `Tek tek tek x${step}`, 0, 1_000);
    else if (step === 1) say(rig, "Tek...", 0.25, 700);
  },
  step: (rig, s) => {
    stepSpring(s.pump, 0, 420, 24, rig.dt);
    stepSpring(s.wob, rig.swing.x * 2, 46, 2.6, rig.dt);
    if (rig.reduced) return void (s.a = s.w = 0);
    // The energy fades when nobody keeps the beat.
    const level = rig.playing ? rig.combo.level - Math.max(0, Math.floor((rig.since - 1.1) / 0.45)) : 0;
    const want = latoSpeed(level);
    let left = rig.dt;
    while (left > 0) {
      const h = Math.min(left, 1 / 240);
      left -= h;
      s.w -= LATO_G * Math.sin(s.a) * h;
      s.a += s.w * h;
      if (s.a <= 0 && s.w < 0) {
        const speed = -s.w;
        s.a = -s.a;
        // Hard plastic keeps most of the speed; the hand makes up the rest.
        s.w = level > 0 ? mix(speed * 0.94, want, 0.5) : speed * 0.62;
        if (speed < 1.6 && level <= 0) s.a = s.w = 0;
        else heardClack(rig, s, speed / 24);
        s.pump.v -= level > 0 ? 26 : 0;
      } else if (s.a >= Math.PI && s.w > 0) {
        s.a = TAU - s.a;
        s.w = -s.w * 0.97;
        s.full = true;
        heardClack(rig, s, 1);
      }
    }
    if (level < 5) s.full = false;
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    carry(rig, 11.2, 1.8);
    rig.put(1, 11, -1.4 + s.pump.x, on);
    rig.crouch = Math.max(0, s.pump.x) * 0.3 * on + 0.4 * on;
    rig.look(12, 4 - (s.full ? 6 : 0), on * 0.7);
    rig.turn = s.pump.x * 0.008 * on;
  },
  draw: (ctx, rig, s) => {
    const x = rig.R.x;
    const y = rig.R.y;
    const len = LATO_CORD;
    for (const side of [-1, 1] as const) {
      const a = side * s.a + s.wob.x * 0.6 + rig.swing.x;
      // At rest they touch: each half a ball out from the middle.
      const rest = side * 0.22 * (1 - Math.min(1, s.a / 0.3));
      const bx = x + Math.sin(a + rest) * len;
      const by = y + Math.cos(a + rest) * len;
      if (Math.abs(s.w) > 9) {
        ctx.strokeStyle = side < 0 ? "rgba(239,70,50,0.32)" : "rgba(58,138,236,0.32)";
        ctx.lineWidth = 3.4;
        ctx.lineCap = "round";
        const tail = Math.min(1.1, Math.abs(s.w) * 0.035) * Math.sign(s.w) * side;
        const from = Math.PI / 2 - a;
        ctx.beginPath();
        ctx.arc(x, y, len, Math.min(from, from + tail), Math.max(from, from + tail));
        ctx.stroke();
      }
      cord(ctx, x, y, bx, by, 0, "#f6f3ea", 0.5);
      ball(ctx, side < 0 ? "lato-a" : "lato-b", side < 0 ? LATO_RED : LATO_BLUE, bx, by, 2.6);
    }
    // A spark where they meet hard.
    const flash = 1 - (rig.now - s.clack) / 90;
    if (flash > 0 && s.w * s.w > 120) {
      const top = s.full && s.a > Math.PI / 2;
      ctx.strokeStyle = `rgba(255,236,150,${flash})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      const cy = y + (top ? -len : len);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.3;
        ctx.moveTo(x + Math.cos(a) * 3.6, cy + Math.sin(a) * 3.6);
        ctx.lineTo(x + Math.cos(a) * (4.6 + 2 * (1 - flash)), cy + Math.sin(a) * (4.6 + 2 * (1 - flash)));
      }
      ctx.stroke();
    }
    rig.grip(ctx, 1, 2.2);
  },
});
const LATO_RED = (c: Ctx) => paintHardBall(c, "#ef4632");
const LATO_BLUE = (c: Ctx) => paintHardBall(c, "#3a8aec");
function heardClack(rig: Rig, s: Lato, hard: number) {
  const gap = (rig.now - s.clack) / 1000;
  if (gap > 0.1 && gap < 0.7) s.gap = gap;
  s.clack = rig.now;
  clack(rig.loud, Math.min(1, hard));
}

// ---------------------------------------------------------------------------------------------
// Bubble wrap and the pop-it. The count is the sheet itself: one bit a bubble, so a browser that
// missed a press is right again with the next, and a tap in the panel can pop any one of them.
// ---------------------------------------------------------------------------------------------

export const WRAP_FULL = (1 << WRAP_CELLS) - 1;
/** The sheet after the next bubble along the snake pops; a finished sheet starts over. */
export function nextWrap(mask: number): number {
  if (mask >= WRAP_FULL) return 1;
  let i = 0;
  while (mask & (1 << i)) i++;
  return mask | (1 << i);
}
/** The sheet after bubble `cell` pops, or null when it already has. */
export const popCell = (mask: number, cell: number): number | null =>
  mask >= WRAP_FULL ? 1 << cell : mask & (1 << cell) ? null : mask | (1 << cell);

/** The thumb lands this long after the press. */
const THUMB = 0.055;
export type Wrap = { mask: number; at: Float64Array; cell: number; flip: number };
const wrap = toy<Wrap>({
  ms: 1_500,
  make: () => ({ mask: 0, at: new Float64Array(WRAP_CELLS), cell: 0, flip: 0 }),
  count: (_, s) => nextWrap(s.mask),
  onPress: (rig, s) => {
    const mask = Math.min(WRAP_FULL, rig.press!.n ?? nextWrap(s.mask));
    // Fewer than before: a new sheet (the pop-it turns over to its other side).
    const fresh = (s.mask & ~mask) !== 0;
    if (fresh) {
      s.flip = 1;
      s.mask = 0;
      whoosh(rig.loud, 0.2, 0.06);
    }
    let late = 0;
    for (let i = 0; i < WRAP_CELLS; i++) {
      if (!(mask & (1 << i)) || s.mask & (1 << i)) continue;
      s.cell = i;
      s.at[i] = rig.now + THUMB * 1000 + late * 45;
      if (rig.item.id === "pop-it")
        tone(rig.loud, 300 + (i % 4) * 40, 0.07, { to: 180, vol: 0.16, delay: THUMB + late * 0.045 });
      pop(rig.loud, 0.85 + chance(`${rig.press!.key}${i}`) * 0.4);
      late++;
    }
    s.mask = mask;
    if (mask === WRAP_FULL) say(rig, rig.item.id === "pop-it" ? "Flip it!" : "All popped!", 0.25, 1_300);
  },
  step: (rig, s) => {
    s.flip = Math.max(0, s.flip - rig.dt / 0.32);
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    carry(rig, 10.6, 3);
    rig.put(0, -8.4, 3.4, on);
    rig.put(1, 8.4, 3.4, on);
    const [cx, cy] = wrapCell(s.cell);
    const slot = cx < 0 ? 0 : 1;
    // The nearer thumb goes to the bubble, pushes through, and stays close for the next.
    const press = hump(rig.since, 0, THUMB, 0.35, 0.8) * on;
    const push = hump(rig.since, 0.02, THUMB, 0.09, 0.2);
    rig.put(slot, cx * WRAP_K + (slot ? 1.4 : -1.4), WRAP_Y + cy * WRAP_K + 1 - push * 0.4, press);
    rig.look(cx * 0.5, 7, on);
    rig.crouch = push * 0.5 * on;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const popIt = rig.item.id === "pop-it";
    const push = hump(rig.since, 0.02, THUMB, 0.09, 0.24) * on;
    const x = mix(rig.R.x + rig.dir * 0.4, rig.toe === 0 ? 0 : (rig.L.x + rig.R.x) / 2, on);
    const y = mix(rig.R.y - 4, WRAP_Y + rig.bob, on) + push * 0.5;
    const size = mix(SIZE, WRAP_SIZE, on);
    const turn = Math.cos(s.flip * Math.PI);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rig.swing.x * (1 - on) + push * wrapCell(s.cell)[0] * 0.004);
    ctx.scale((size / 24) * Math.max(0.08, Math.abs(turn)), size / 24);
    stamp(ctx, popIt ? "wrap:it" : "wrap:sheet", popIt ? SHEET_IT : SHEET_WRAP, 0, 0, 24);
    for (let i = 0; i < WRAP_CELLS; i++) {
      const [cx, cy] = wrapCell(i);
      const row = wrapRow(i);
      const age = (rig.now - s.at[i]!) / 1000;
      const popped = (s.mask & (1 << i)) !== 0 && age >= 0;
      const key = popIt ? row : 4;
      if (!popped) {
        // Under the thumb a bubble bulges before it goes.
        const bulge = i === s.cell && rig.since < THUMB ? ramp(rig.since, 0, THUMB) : 0;
        stamp(ctx, `blister${key}`, BLISTER[key]!, cx, cy, 5.2, 0, 1 + bulge * 0.18, 1 - bulge * 0.25);
        continue;
      }
      const snap = age < 0.22 ? Math.sin(age * 40) * 0.3 * Math.exp(-age * 16) : 0;
      stamp(ctx, `popped${key}`, POPPED[key]!, cx, cy, 5.2, 0, 1 + snap, 1 - snap);
      if (age < 0.16) {
        ctx.strokeStyle = `rgba(255,255,255,${1 - age / 0.16})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.4 + age * 16, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
    if (on > 0.4) {
      rig.grip(ctx, 0, 1.9 * on);
      rig.grip(ctx, 1, 1.9 * on);
    } else rig.grip(ctx, 1, 1.9);
  },
});
const WRAP_SIZE = SIZE * 1.45;
const WRAP_K = WRAP_SIZE / 24;
const WRAP_Y = 3.2;
const SHEET_IT = (c: Ctx) => paintWrapSheet(c, true);
const SHEET_WRAP = (c: Ctx) => paintWrapSheet(c, false);
const cellColour = (key: number) => (key === 4 ? null : popItColour(key));
const BLISTER = [0, 1, 2, 3, 4].map((key) => (c: Ctx) => paintBlister(c, cellColour(key)));
const POPPED = [0, 1, 2, 3, 4].map((key) => (c: Ctx) => paintPopped(c, cellColour(key)));

// ---------------------------------------------------------------------------------------------
// Kendama: big cup, small cup, spike
// ---------------------------------------------------------------------------------------------

const KEN_K = (SIZE * 1.05) / 24;
/** Where the ball rests for each catch, from the hand, and how the ken is turned to take it. */
const CATCHES = [
  { rot: Math.PI / 2, x: 3.4, y: -6.6, word: "Big cup!" },
  { rot: -Math.PI / 2, x: -3.4, y: -6.4, word: "Small cup!" },
  { rot: 0, x: 0, y: -9.4, word: "Spike!" },
] as const;
const PULL = 0.18;
const FLIGHT = 0.52;
type Kendama = { x: Spring; y: Spring; from: [number, number]; rot: Spring; sat: boolean; heard: boolean };
const kendama = toy<Kendama>({
  ms: 2_900,
  make: () => ({ x: spring(0), y: spring(10), from: [0, 10], rot: spring(0.25), sat: false, heard: true }),
  next: (rig, _, now) => {
    const { step, grade } = rig.combo;
    // Settled in the cup before the next one, or it is knocked off.
    const settled = now - (rig.press?.at ?? 0) > (PULL + FLIGHT + 0.12) * 1000;
    return { step: settled && grade === 1 ? step + 1 : 1, level: 1, grade: settled ? 1 : 0 };
  },
  onPress: (rig, s) => {
    const { step, grade } = rig.combo;
    s.sat = s.heard = false;
    s.from = [s.x.x, s.y.x];
    if (grade === 0) return say(rig, "Too soon!", 0.4, 1_000);
    const word = CATCHES[(step - 1) % 3]!.word;
    say(rig, `${word}${step > 3 ? ` x${step}` : ""}`, PULL + FLIGHT, 1_100);
  },
  step: (rig, s) => {
    const { step, grade } = rig.combo;
    const t = rig.since;
    const goal = CATCHES[(step - 1) % 3]!;
    const live = rig.playing && !rig.reduced;
    stepSpring(
      s.rot,
      live && t > PULL * 0.6 && grade !== 0 ? goal.rot : live && t > PULL + FLIGHT ? goal.rot * 0.4 : 0.25,
      190,
      19,
      rig.dt,
    );
    if (live && t >= PULL && t < PULL + FLIGHT) {
      // Pulled straight up, weightless at the top.
      const u = (t - PULL) / FLIGHT;
      const tx = grade === 0 ? 9 : goal.x;
      s.x.x = mix(s.from[0], tx, u);
      s.y.x = mix(s.from[1], goal.y, u) - 4 * 13 * u * (1 - u);
      s.x.v = s.y.v = 0;
      return;
    }
    if (live && t >= PULL + FLIGHT && grade !== 0) {
      if (!s.heard) {
        s.heard = true;
        s.sat = true;
        s.y.v = 42;
        tone(rig.loud, 640, 0.09, { to: 480, type: "triangle", vol: 0.16 });
        burst(rig.loud, 1500, 0.04, 0.16);
      }
      // Wood on wood: it sits down into the cup with one small bounce.
      stepSpring(s.x, goal.x, 900, 38, rig.dt);
      stepSpring(s.y, goal.y, 900, 26, rig.dt);
      return;
    }
    if (live && t < PULL) {
      if (s.sat) return;
      return void stepSpring(s.y, 11, 240, 14, rig.dt);
    }
    if (!s.heard) {
      s.heard = true;
      clack(rig.loud, 0.5);
      s.x.v = 30;
    }
    // On its cord: a pendulum that swings out and settles under the hand.
    s.sat = false;
    stepSpring(s.x, rig.swing.x * -14, 40, 2.6, rig.dt);
    stepSpring(s.y, 10.4 - Math.min(3, Math.abs(s.x.x) * 0.18), 130, 9, rig.dt);
  },
  pose: (rig) => {
    const on = rig.on.x;
    const t = rig.since;
    carry(rig, 11, 1.6);
    if (rig.reduced) return;
    const dip = hump(t, 0, 0.1, 0.11, PULL + 0.03);
    const pull = hump(t, PULL * 0.7, PULL + 0.08, PULL + 0.18, PULL + FLIGHT);
    const give = hump(t, PULL + FLIGHT - 0.04, PULL + FLIGHT + 0.06, PULL + FLIGHT + 0.08, PULL + FLIGHT + 0.36);
    rig.put(1, 9.4, 0.4, on);
    rig.put(1, 9.4, 4.4, dip * on);
    rig.put(1, 9.4, -3.6, pull * on);
    rig.put(1, 9.4, 3.2, give * on);
    rig.put(0, -11, -0.6, on * 0.6);
    // The knees do the work.
    rig.crouch = (2.8 * dip + 2 * give + 0.5) * on;
    rig.bodyLift = 1.4 * pull * on;
    const s = rig.state as Kendama;
    rig.look(9 + s.x.x, s.y.x - 4, on);
  },
  draw: (ctx, rig, s) => {
    const d = rig.dir;
    const x = rig.R.x + d * s.x.x;
    const y = rig.R.y + s.y.x;
    const rot = d * s.rot.x;
    // The cord runs from the crossbar to the ball, slack while the ball is above.
    const ax = rig.R.x + Math.sin(rot) * 3.6;
    const ay = rig.R.y - Math.cos(rot) * 3.6;
    cord(ctx, ax, ay, x, y, Math.max(0.5, 9 - Math.hypot(x - ax, y - ay)), "#f6f3ea", 0.5);
    const behind = s.sat && (rig.combo.step - 1) % 3 !== 2;
    const ballOn = () => ball(ctx, "tama", paintTama, x, y, 3, s.sat ? 0 : s.x.x * 0.1);
    if (behind) ballOn();
    ctx.save();
    ctx.translate(rig.R.x, rig.R.y);
    ctx.rotate(rot);
    stamp(ctx, "ken", paintKen, 0, -4 * KEN_K, SIZE * 1.05, 0, d, 1);
    ctx.restore();
    if (!behind) ballOn();
    rig.grip(ctx, 1);
  },
});

// ---------------------------------------------------------------------------------------------
// Diabolo
// ---------------------------------------------------------------------------------------------

const TOSS = 0.2;
const tossAir = (level: number): number => 0.62 + level * 0.07;
type Diabolo = { spin: number; w: number; sag: Spring; tilt: Spring; caught: boolean };
const inAir = (rig: Rig): boolean =>
  rig.combo.level > 1 && rig.playing && rig.since > TOSS && rig.since < TOSS + tossAir(rig.combo.level);
const diabolo = toy<Diabolo>({
  ms: 4_600,
  make: () => ({ spin: 0, w: 0, sag: spring(0), tilt: spring(0), caught: true }),
  next: (rig, _, now) => {
    const { step, level } = rig.combo;
    const t = (now - (rig.press?.at ?? 0)) / 1000;
    // Pressed while it is up there: the string is not under it when it lands.
    if (level > 1 && t < TOSS + tossAir(level)) return { step: 1, level: 1, grade: 0 };
    return { step: step + 1, level: Math.min(6, level + 1), grade: 1 };
  },
  onPress: (rig, s) => {
    const { level, grade, step } = rig.combo;
    s.caught = level === 1;
    if (grade === 0) {
      s.tilt.v += 9;
      s.sag.v += 60;
      return say(rig, "Steady...", 0, 900);
    }
    if (level === 1) return say(rig, "Spin it up", 0, 800);
    whoosh(rig.loud, 0.4, 0.1);
    say(rig, `${level > 5 ? "To the ceiling!" : "Hup!"}${step > 3 ? ` x${step - 1}` : ""}`, TOSS, 900);
  },
  step: (rig, s) => {
    const go = rig.playing && !rig.reduced;
    s.w += ((go ? 26 : 0) - s.w) * (1 - Math.exp(-rig.dt / (go ? 0.7 : 0.4)));
    s.spin += s.w * rig.dt;
    if (!s.caught && rig.since >= TOSS + tossAir(rig.combo.level)) {
      s.caught = true;
      s.sag.v += 46 + rig.combo.level * 8;
      thud(rig.loud, 0.5);
      burst(rig.loud, 700, 0.3, 0.05, { q: 3 });
    }
    stepSpring(s.sag, 0, 210, 13, rig.dt);
    stepSpring(s.tilt, 0, 40, 3, rig.dt);
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    rig.put(0, -10.6, 3.2);
    carry(rig, 10.6, 3.2);
    const t = rig.since;
    const level = rig.combo.level;
    const air = tossAir(level);
    // One stick up, one down, over and over: that is what spins it.
    const pump = Math.sin(rig.time * 11) * (inAir(rig) ? 0.2 : 1);
    rig.put(0, -9, -0.4 + pump * 2.4 + s.sag.x * 0.12, on);
    rig.put(1, 9, -0.4 - pump * 2.4 + s.sag.x * 0.12, on);
    if (level > 1) {
      const dip = hump(t, 0, 0.1, 0.12, TOSS) * on;
      const throwUp = hump(t, 0.13, TOSS + 0.04, TOSS + 0.2, TOSS + air * 0.6) * on;
      const reach = hump(t, TOSS + air * 0.5, TOSS + air * 0.8, TOSS + air, TOSS + air + 0.25) * on;
      rig.put(0, -6, 4.4, dip);
      rig.put(1, 6, 4.4, dip);
      rig.put(0, -12.6, -7, throwUp);
      rig.put(1, 12.6, -7, throwUp);
      rig.put(0, -8.6, -7.6, reach);
      rig.put(1, 8.6, -7.6, reach);
      rig.crouch = 2.4 * dip + Math.max(0, s.sag.x) * 0.2;
      rig.bodyLift = 2 * throwUp;
    }
    rig.look(0, inAir(rig) ? -44 : 8, on);
  },
  draw: (ctx, rig, s) => {
    const { L, R } = rig;
    const t = (rig.since - TOSS) / tossAir(rig.combo.level);
    const air = inAir(rig);
    // Stick tips, a little in and up from the fists.
    const lx = L.x + rig.dir * 1.8;
    const rx = R.x - rig.dir * 1.8;
    const up = 7.6;
    const ly = L.y - up;
    const ry = R.y - up;
    const mx = (lx + rx) / 2 + (R.y - L.y) * 0.18 * rig.dir;
    // The string is one length: the closer the sticks, the deeper it hangs.
    const deep = Math.max(3, 14.5 - Math.abs(rx - lx) * 0.28) + s.sag.x * 0.4;
    const my = (ly + ry) / 2 + deep;
    let x = mx;
    let y = my;
    if (air) {
      const high = 22 + rig.combo.level * 6;
      y = my - 4 * high * t * (1 - t);
      x = mx * (1 - t * (1 - t) * 2);
      floorShadow(ctx, x, rig.floor, 5, rig.floor - y);
      cord(ctx, lx, ly, rx, ry, mix(8, 1, Math.min(1, t * 6)) + ramp(t, 0.5, 1) * 3, "#f6f3ea", 0.6);
    } else {
      ctx.strokeStyle = "#f6f3ea";
      ctx.lineWidth = 0.6;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(x, y);
      ctx.lineTo(rx, ry);
      ctx.stroke();
    }
    stamp(ctx, "diabolo:stick", paintStick, (L.x + lx) / 2, L.y - up / 2 + 0.6, SIZE * 0.95, 0.23 * rig.dir);
    stamp(ctx, "diabolo:stick", paintStick, (R.x + rx) / 2, R.y - up / 2 + 0.6, SIZE * 0.95, -0.23 * rig.dir);
    rig.grip(ctx, 0);
    rig.grip(ctx, 1);
    live(
      ctx,
      x,
      y,
      SIZE * 0.92,
      s.tilt.x + Math.sin(rig.now / 300) * 0.05 * Math.min(1, s.w / 20) + rig.swing.x,
      () => {
        paintDiabolo(ctx, s.spin);
        if (s.w > 14) {
          ctx.fillStyle = `rgba(255,255,255,${Math.min(0.22, s.w * 0.008)})`;
          ctx.fillRect(-10, -4, 8, 8);
          ctx.fillRect(2, -4, 8, 8);
        }
      },
    );
  },
});

// ---------------------------------------------------------------------------------------------
// Bekel: throw the ball up, sweep the seeds, catch it after one bounce
// ---------------------------------------------------------------------------------------------

const BEKEL = { toss: 0.24, bounce: 0.74, catch: 1.14 } as const;
type Bekel = { got: number; scatter: number; heard: number };
const seedSpot = (i: number, key: string): [number, number] => [
  -7 + ((i * 7) % 5) * 3.2 + (chance(`${key}:x${i}`) - 0.5) * 2,
  -1.6 + (chance(`${key}:y${i}`) - 0.5) * 3.4,
];
const bekel = toy<Bekel>({
  ms: 2_600,
  still: true,
  make: () => ({ got: 0, scatter: 0, heard: 0 }),
  next: (rig, _, now) => {
    const { step, level } = rig.combo;
    if (now - (rig.press?.at ?? 0) < BEKEL.catch * 940) return { step: 1, level: 1, grade: 0 };
    return { step: step + 1, level: level >= 5 ? 1 : level + 1, grade: 1 };
  },
  onPress: (rig, s) => {
    const { level, grade } = rig.combo;
    s.heard = 0;
    s.got = grade === 0 ? 0 : level;
    if (grade === 0) return say(rig, "Dropped it!", 0.2, 1_000);
    say(rig, level === 5 ? "All five!" : `${level}`, BEKEL.catch, 1_000);
    for (let i = 0; i < 4; i++) click(rig.loud, 0.2 + i * 0.05);
  },
  step: (rig, s) => {
    if (rig.reduced) return;
    if (s.heard === 0 && rig.since > BEKEL.bounce) {
      s.heard = 1;
      thud(rig.loud, 0.7);
      for (let i = 0; i < s.got; i++) burst(rig.loud, 5200, 0.03, 0.09, { q: 3, delay: i * 0.035 });
    }
    s.scatter = rig.since;
  },
  pose: (rig) => {
    const on = rig.on.x;
    carry(rig);
    const t = rig.since;
    // Down on the haunches, floor within reach.
    rig.crouch = 5.8 * on;
    rig.put(0, -8, 9.4, on);
    rig.put(1, 8.6, 5.4, on);
    const toss = hump(t, 0.12, BEKEL.toss, BEKEL.toss + 0.02, BEKEL.toss + 0.16) * on;
    rig.put(1, 8.6, 0.6, toss);
    const sweep = hump(t, BEKEL.toss + 0.08, BEKEL.toss + 0.24, BEKEL.catch - 0.24, BEKEL.catch - 0.04) * on;
    const across = ramp(t, BEKEL.toss + 0.2, BEKEL.catch - 0.24);
    rig.put(1, mix(-6, 7, across), 9.6, sweep);
    const grab = hump(t, BEKEL.catch - 0.08, BEKEL.catch, BEKEL.catch + 0.05, BEKEL.catch + 0.3) * on;
    rig.put(1, 9, 3.6, grab);
    rig.look(4, t > BEKEL.toss && t < 0.6 ? -8 : 15, on);
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const t = rig.reduced ? 9 : rig.since;
    const floor = rig.floor;
    const key = rig.press?.key ?? "";
    if (on > 0.02) {
      const sweepX = rig.R.x;
      const swept = ramp(t, BEKEL.toss + 0.2, BEKEL.catch - 0.24);
      for (let i = 0; i < 5; i++) {
        const [sx, sy] = seedSpot(i, key);
        // Scattered from the hand, then gathered as the hand passes.
        const out = ramp(t, 0, 0.18 + i * 0.02);
        const gathered = i < s.got && swept > 0 && (t > BEKEL.catch - 0.24 || rig.dir * sx < sweepX * rig.dir + 1);
        const x = gathered ? rig.R.x + ((i % 3) - 1) * 1.4 : rig.dir * mix(6, sx, out);
        const y = gathered ? rig.R.y + 0.6 + (i % 2) : floor + sy - (1 - out) * 6 - Math.sin(out * Math.PI) * 3;
        ctx.globalAlpha = on;
        stamp(ctx, "bekel:seed", paintSeed, x, y, 10, i * 1.3 + out * 2);
        ctx.globalAlpha = 1;
      }
      if (t > BEKEL.toss + 0.1 && t < BEKEL.catch) rig.grip(ctx, 1, 2.2);
    }
    const hx = rig.R.x + rig.dir * 0.4;
    const hy = rig.R.y - 3.6;
    let x = hx;
    let y = hy;
    const from = rig.dir * (rig.toe === 0 ? 8.6 : 8);
    const missed = rig.combo.grade === 0;
    if (on > 0.3 && t > BEKEL.toss && t < (missed ? 2.2 : BEKEL.catch)) {
      const ground = floor - 3;
      const top = 0.6 + 5.8 - 3.6;
      if (t < BEKEL.bounce) {
        const u = (t - BEKEL.toss) / (BEKEL.bounce - BEKEL.toss);
        x = from;
        y = mix(top, ground, u) - 4 * 13 * u * (1 - u);
      } else {
        const u = (t - BEKEL.bounce) / (BEKEL.catch - BEKEL.bounce);
        x = missed ? from + rig.dir * u * 7 : mix(from, hx, Math.min(1, u));
        y = missed
          ? ground - Math.abs(Math.sin(u * Math.PI)) * 12 * Math.exp(-u * 0.9)
          : mix(ground, hy, Math.min(1, u)) - 4 * 8 * u * (1 - u);
      }
      floorShadow(ctx, x, floor, 3, floor - y);
    }
    const hit = 1 - Math.abs(t - BEKEL.bounce) / 0.05;
    const squash = hit > 0 && on > 0.3 ? hit * 0.24 : 0;
    ball(ctx, "bekel:ball", paintBekelBall, x, y + squash * 2, 3, on > 0.3 ? t * 5 : 0, 1 + squash, 1 - squash);
  },
});

// ---------------------------------------------------------------------------------------------
// Takraw: keep it up
// ---------------------------------------------------------------------------------------------

const KICK_AIR = 0.8;
const KICK_G = 250;
type Takraw = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  out: boolean;
  home: number;
  roll: number;
  foot: number;
  floored: boolean;
};
/** Which part of the body meets the ball on kick `step`: feet by turns, a knee now and then, the head every eighth. */
const contactOf = (step: number): { x: number; y: number; part: "foot" | "knee" | "head" } => {
  const side = step % 2 ? 1 : -1;
  if (step % 8 === 0) return { x: 0, y: -35, part: "head" };
  if (step % 4 === 0) return { x: side * 4, y: 4, part: "knee" };
  return { x: side * 5.4, y: 10, part: "foot" };
};
const takraw = toy<Takraw>({
  ms: 3_000,
  still: false,
  make: () => ({ x: 0, y: 0, vx: 0, vy: 0, out: false, home: 1, roll: 0, foot: 1, floored: false }),
  next: (rig, s, now) => {
    const t = (now - (rig.press?.at ?? 0)) / 1000;
    const { step } = rig.combo;
    if (s.floored || t > KICK_AIR + 0.3) return { step: 1, level: 1, grade: 1 };
    // Pressed as it comes down; much too early and it is sliced away.
    if (t < KICK_AIR * 0.52) return { step: 1, level: 1, grade: 0 };
    return { step: step + 1, level: Math.min(9, step + 1), grade: 1 };
  },
  onPress: (rig, s) => {
    const { step, grade } = rig.combo;
    const next = contactOf(step + 1);
    if (!s.out) {
      s.out = true;
      s.x = rig.R.x;
      s.y = rig.R.y - 4;
    }
    s.home = 0;
    s.floored = false;
    s.foot = contactOf(step).x > 0 ? 1 : -1;
    if (grade === 0) {
      s.vx = (chance(rig.press!.key) < 0.5 ? -1 : 1) * 46;
      s.vy = -70;
      thud(rig.loud, 0.8);
      return say(rig, "Too early!", 0, 900);
    }
    // Aimed at the next contact, from wherever the ball is now: one clean parabola.
    s.vx = (rig.dir * next.x - s.x) / KICK_AIR;
    s.vy = (next.y - s.y) / KICK_AIR - (KICK_G * KICK_AIR) / 2;
    burst(rig.loud, 900, 0.05, 0.2, { q: 0.8 });
    tone(rig.loud, 260, 0.07, { to: 150, vol: 0.16 });
    if (step > 1) say(rig, `x${step}`, 0, 800);
  },
  step: (rig, s) => {
    if (!s.out) return;
    if (rig.reduced) return void (s.out = false);
    if (!rig.playing) {
      s.home = Math.min(1, s.home + rig.dt / 0.35);
      if (s.home >= 1) s.out = false;
      return;
    }
    s.vy += KICK_G * rig.dt;
    s.x += s.vx * rig.dt;
    s.y += s.vy * rig.dt;
    s.roll += s.vx * 0.14 * rig.dt;
    const floor = rig.floor - 3.4;
    if (s.y > floor) {
      s.y = floor;
      if (s.vy > 25) thud(rig.loud, Math.min(0.8, s.vy / 160));
      s.floored = true;
      s.vy *= -0.52;
      s.vx *= 0.75;
    }
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    carry(rig);
    if (!s.out) return;
    const t = rig.since;
    const hit = contactOf(rig.combo.step);
    // Arms out for balance, tipping away from the leg that kicks.
    const sway = Math.sin(rig.time * 5);
    rig.put(0, -13, 1.6 + sway, on);
    rig.put(1, 13, 1.6 - sway, on);
    const swing = hump(t, 0, 0.05, 0.12, 0.36) * on;
    // The standing knee gives as the ball comes down again.
    const ready = ramp(t, KICK_AIR - 0.3, KICK_AIR - 0.05) * (1 - ramp(t, KICK_AIR + 0.1, KICK_AIR + 0.4));
    if (hit.part === "head") rig.bodyLift = 5 * hump(t, 0, 0.05, 0.08, 0.3);
    else if (!rig.walking) rig.kick = (rig.toe || 1) * s.foot * swing * (hit.part === "knee" ? 1.5 : 2.1);
    rig.crouch = 1.4 * ready * on;
    rig.turn = -s.foot * 0.05 * swing;
    rig.look(s.x, s.y, on);
  },
  draw: (ctx, rig, s) => {
    const k = s.out ? ramp(s.home, 0, 1) : 1;
    const hx = rig.R.x;
    const hy = rig.R.y - 4.2;
    const x = mix(s.x, hx, k);
    const y = mix(s.y, hy, k) - Math.sin(k * Math.PI) * 8 * (s.out ? 1 : 0);
    if (s.out) floorShadow(ctx, x, rig.floor, 3.6, rig.floor - y);
    const hit = s.out ? Math.exp(-rig.since * 30) * 0.2 : 0;
    ball(ctx, "takraw", paintTakraw, x, y, 3.8, s.out ? s.roll : rig.swing.x, 1 + hit, 1 - hit);
  },
});

// ---------------------------------------------------------------------------------------------
// The bouncy ball
// ---------------------------------------------------------------------------------------------

const BOUNCE_G = 460;
type Bouncy = { y: number; v: number; x: number; free: boolean; squash: Spring; roll: number; slap: number };
const bouncy = toy<Bouncy>({
  ms: 3_200,
  still: false,
  make: () => ({ y: 0, v: 0, x: 0, free: false, squash: spring(0), roll: 0, slap: 9 }),
  // Back up at the hand.
  due: (rig, s) => rig.since > 0.3 && ((Math.abs(s.y - rig.R.y) < 14 && Math.abs(s.v) < 60) || rig.since > 1.4),
  next: (rig, s) => {
    const { step, level } = rig.combo;
    // Catching it on the way down keeps the height; swatting at nothing loses some.
    const near = Math.abs(s.y - rig.R.y) < 24;
    return { step: step + 1, level: near ? Math.min(6, level + 1) : Math.max(1, level - 1), grade: near ? 1 : 0 };
  },
  onPress: (rig, s) => {
    const { level, grade } = rig.combo;
    if (!s.free) {
      s.y = rig.R.y - 1;
      s.x = rig.R.x;
      s.free = true;
    }
    s.slap = 0;
    // Thrown down hard enough to come back `rise` over the hand.
    const rise = 4 + level * 9;
    s.v = Math.sqrt(2 * BOUNCE_G * Math.max(4, rise + 6));
    if (grade === 0) s.v *= 0.8;
    thud(rig.loud, 0.4);
    if (level === 6) say(rig, "Mind the lamps!", 0.4, 1_000);
  },
  step: (rig, s) => {
    stepSpring(s.squash, 0, 700, 20, rig.dt);
    s.slap += rig.dt;
    if (!s.free) return;
    if (rig.reduced) return void (s.free = false);
    let left = rig.dt;
    const floor = rig.floor - 3;
    while (left > 0) {
      const h = Math.min(left, 1 / 120);
      left -= h;
      s.v += BOUNCE_G * h;
      s.y += s.v * h;
      if (s.y > floor && s.v > 0) {
        s.y = floor;
        const hard = Math.min(1, s.v / 260);
        s.v *= -0.86;
        s.squash.v += 9 + hard * 13;
        tone(rig.loud, 240 + hard * 220, 0.09, { to: 520 + hard * 260, vol: 0.12 });
        burst(rig.loud, 800, 0.03, 0.12 * hard);
      }
    }
    // The hand stays over it, and a tired ball is patted on.
    s.x += (rig.R.x - s.x) * (1 - Math.exp(-rig.dt / 0.12));
    s.roll += rig.dt * 7;
    const palmY = rig.R.y + 2.4;
    const atHand = s.y < palmY + 4 && s.v < 0 && s.v > -120;
    if (rig.playing) {
      if (s.y < palmY && s.v < 0 && s.v > -70) {
        s.v = 120;
        s.slap = 0;
      } else if (s.v < 0 && s.y > floor - 8 && s.v > -90) s.v = -110;
    } else if (atHand || (s.y > floor - 1 && Math.abs(s.v) < 30)) s.free = false;
    else if (s.v < 0 && s.y > floor - 8 && s.v > -110) s.v = -125;
  },
  pose: (rig, s) => {
    const on = Math.max(rig.on.x, s.free ? 0.8 : 0);
    carry(rig);
    if (!s.free) return;
    // Palm down, riding the ball: up with it, then pushing it away.
    const near = 1 - Math.min(1, Math.max(0, (s.y - 2) / 10));
    const slap = hump(s.slap, 0, 0.04, 0.08, 0.3);
    rig.put(1, 12, 0.6 - near * 3 + slap * 5.4, on);
    rig.put(0, -12, 2, rig.on.x);
    rig.crouch = (0.8 + slap * 1.4) * on;
    rig.look(12, s.y, on);
    rig.turn = 0.02 * slap * rig.dir;
  },
  draw: (ctx, rig, s) => {
    const x = s.free ? s.x : rig.R.x + rig.dir * 0.3;
    const y = s.free ? s.y : rig.R.y - 3.6;
    if (s.free) floorShadow(ctx, x, rig.floor, 3.2, rig.floor - y);
    // Long when it is fast, flat when it lands.
    const long = s.free ? Math.min(0.14, Math.abs(s.v) / 2200) : 0;
    const q = s.squash.x;
    ball(ctx, "bouncy", paintBouncy, x, y + Math.max(0, q) * 1.6, 3.1, 0, 1 + q * 0.5 - long, 1 - q * 0.5 + long);
  },
});

// ---------------------------------------------------------------------------------------------
// Newton's cradle
// ---------------------------------------------------------------------------------------------

const CRADLE_LIFT = 0.32;
const CRADLE_PERIOD = 0.72;
type Cradle = { a: number; from: number; k: number; side: number };
const cradle = toy<Cradle>({
  ms: 6_500,
  make: () => ({ a: 0, from: 0, k: 1, side: 0 }),
  next: (rig) => ({ step: rig.combo.step + 1, level: (rig.combo.level % 3) + 1, grade: 1 }),
  onPress: (rig, s) => {
    s.from = s.a > 0 ? s.a : 0;
    s.k = Math.min(3, rig.combo.level);
  },
  step: (rig, s) => {
    if (rig.reduced || !rig.press) return void (s.a = 0);
    const t = rig.since;
    const before = Math.sign(s.a);
    if (t < CRADLE_LIFT) s.a = mix(s.from, 0.85, ramp(t, 0.06, CRADLE_LIFT));
    else {
      // Each knock loses a little; the swing itself is a pendulum's.
      const u = t - CRADLE_LIFT;
      const size = 0.85 * Math.exp(-u / 2.6);
      s.a = size < 0.02 ? 0 : size * Math.cos((TAU * u) / CRADLE_PERIOD);
      if (Math.sign(s.a) !== before && before !== 0 && size > 0.03)
        click(rig.loud, Math.min(1, size * 1.4 + 0.1 * s.k));
    }
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const t = rig.since;
    carry(rig, 10.6, 3.6);
    rig.put(0, -7, 7, on);
    rig.put(1, 7, 7, on);
    // Two fingers draw the balls out and let them go.
    const pull = hump(t, 0, 0.09, CRADLE_LIFT, CRADLE_LIFT + 0.3) * on;
    rig.put(1, 7.4 + s.a * 8, 0.6 - s.a * 4, pull);
    rig.look(Math.sin(s.a) * 10, 6, on);
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const size = SIZE * mix(1, 1.45, on);
    const k = size / 24;
    const x = mix(rig.R.x, rig.toe === 0 ? 0 : (rig.L.x + rig.R.x) / 2, on);
    const y = mix(rig.R.y - 5.6, 6 + rig.bob - 11 * k, on);
    stamp(ctx, "cradle:frame", paintCradleFrame, x, y, size);
    const len = (CRADLE.ball - CRADLE.rail) * k;
    ctx.strokeStyle = "#8d97a6";
    ctx.lineWidth = 0.3;
    for (let i = 0; i < 5; i++) {
      const out = i >= 5 - s.k ? Math.max(0, s.a) : i < s.k ? Math.min(0, s.a) : 0;
      // Everyone on the row trembles a little at a knock.
      const a = out + rig.swing.x * (1 - on);
      const px = x + (i - 2) * CRADLE.gap * k;
      const py = y + CRADLE.rail * k;
      const bx = px + Math.sin(a) * len;
      const by = py + Math.cos(a) * len;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ball(ctx, "steel", paintSteel, bx, by, CRADLE.r * k);
    }
    rig.grip(ctx, 1, 2 * on + 1.6 * (1 - on));
    if (on > 0.3) rig.grip(ctx, 0, 2 * on);
  },
});

// ---------------------------------------------------------------------------------------------
// Slime
// ---------------------------------------------------------------------------------------------

type Slime = { pull: Spring; jig: Spring; snapped: boolean };
const slime = toy<Slime>({
  ms: 1_900,
  make: () => ({ pull: spring(0), jig: spring(0), snapped: false }),
  next: (rig) => ({ step: rig.combo.step + 1, level: (rig.combo.level % 5) + 1, grade: 1 }),
  onPress: (rig, s) => {
    const { level } = rig.combo;
    s.snapped = level === 5;
    if (level === 5) {
      say(rig, "SLAP!", 0.36, 1_000);
      burst(rig.loud, 700, 0.12, 0.32, { delay: 0.36, q: 0.6 });
      pop(rig.loud, 0.6);
    } else tone(rig.loud, 150 + level * 30, 0.4, { to: 320 + level * 60, vol: 0.08 });
    burst(rig.loud, 380, 0.3, 0.07, { to: 900, q: 2.4 });
  },
  step: (rig, s) => {
    const { level } = rig.combo;
    const t = rig.since;
    const go = rig.playing && !rig.reduced;
    // Pulled further each time, sagging back; the fifth lets go and it slaps together.
    const goal = !go
      ? 0
      : level === 5
        ? t < 0.26
          ? 1.15
          : -0.12 * (t < 0.5 ? 1 : 0)
        : t < 0.7
          ? 0.3 + level * 0.2
          : 0.22 + level * 0.09;
    const quick = level === 5 && t > 0.26;
    stepSpring(s.pull, goal, quick ? 900 : 150, quick ? 26 : 15, rig.dt);
    stepSpring(s.jig, Math.max(-1, Math.min(1, s.pull.v * 0.06)) + rig.swing.x * 2, 150, 6, rig.dt);
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const w = 3.2 + Math.max(-0.3, s.pull.x) * 10.4;
    carry(rig);
    rig.put(0, -w, 1.6 - s.pull.x * 1.4, on);
    rig.put(1, w, 1.6 - s.pull.x * 1.4, on);
    rig.crouch = Math.max(0, s.pull.x) * 1.2 * on;
    rig.look(0, 8, on);
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const { L, R } = rig;
    const wide = Math.abs(R.x - L.x);
    if (on < 0.35 || rig.toe !== 0) {
      // One blob on the palm (or between the hands side on), jiggling as they go.
      const k = rig.toe === 0 ? 0 : on;
      const q = s.jig.x * 0.5 + (rig.toe !== 0 ? s.pull.x * 0.3 : 0);
      stamp(
        ctx,
        "slime",
        paintSlime,
        mix(R.x, (L.x + R.x) / 2, k),
        R.y - 4 + q,
        SIZE * (0.95 + (rig.toe === 0 ? on * 0.4 : 0)),
        q * 0.1,
        1 + q * 0.4,
        1 - q * 0.4,
      );
      return;
    }
    // Volume is kept: the longer it is, the thinner its waist, and the more it sags.
    const y = (L.y + R.y) / 2;
    const thick = Math.min(6.4, 40 / (wide + 3));
    const waist = Math.max(0.5, thick - wide * 0.12) * (1 + s.jig.x * 0.12);
    const sag = Math.max(0, wide - 8) * 0.16 + s.jig.x * 2.2;
    const lobe = Math.min(5, thick * 0.95 + 1);
    const cx = (L.x + R.x) / 2;
    ctx.beginPath();
    ctx.moveTo(L.x - lobe * 0.8, y);
    ctx.bezierCurveTo(L.x - lobe * 0.7, y - lobe, L.x + lobe * 0.7, y - lobe, L.x + lobe, y - lobe * 0.5);
    ctx.quadraticCurveTo(cx, y + sag - waist * 1.6, R.x - lobe, y - lobe * 0.5);
    ctx.bezierCurveTo(R.x - lobe * 0.7, y - lobe, R.x + lobe * 0.7, y - lobe, R.x + lobe * 0.8, y);
    ctx.bezierCurveTo(R.x + lobe * 0.8, y + lobe * 1.1, R.x - lobe * 0.6, y + lobe * 1.2, R.x - lobe, y + lobe * 0.6);
    ctx.quadraticCurveTo(cx, y + sag + waist * 1.7, L.x + lobe, y + lobe * 0.6);
    ctx.bezierCurveTo(L.x + lobe * 0.6, y + lobe * 1.2, L.x - lobe * 0.8, y + lobe * 1.1, L.x - lobe * 0.8, y);
    ctx.closePath();
    ctx.fillStyle = SLIME;
    ctx.fill();
    // Its one hard shade along the underside.
    ctx.strokeStyle = "rgba(44,30,82,0.2)";
    ctx.lineWidth = Math.max(0.6, waist * 0.5);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(L.x, y + lobe * 0.75);
    ctx.quadraticCurveTo(cx, y + sag + waist * 1.2, R.x, y + lobe * 0.75);
    ctx.stroke();
    // Wet along the top, over each hand and thin across the middle.
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = Math.max(0.35, waist * 0.22);
    ctx.beginPath();
    ctx.moveTo(L.x + lobe * 0.9, y - lobe * 0.34);
    ctx.quadraticCurveTo(cx, y + sag - waist * 1.15, cx + (R.x - cx) * 0.35, y + sag * 0.7 - waist * 0.75);
    ctx.stroke();
    if (waist > 1.4) slimeFace(ctx, cx, y + sag * 0.55 - 0.4, Math.min(0.62, waist * 0.13));
    rig.grip(ctx, 0, 2);
    rig.grip(ctx, 1, 2);
  },
});

// ---------------------------------------------------------------------------------------------
// The party popper
// ---------------------------------------------------------------------------------------------

const BANG = 0.26;
const CONFETTI = ["#e5533d", "#f2d06b", "#3fb68b", "#38a3d8", "#8b7fe0", "#e879a8"];
type Popper = { bits: Motes; fired: boolean; kick: Spring };
const popper = toy<Popper>({
  ms: 2_800,
  chain: 3_400,
  gap: 600,
  front: false,
  make: () => ({ bits: new Motes(110), fired: true, kick: spring(0) }),
  next: (rig, s) => (s.fired ? { step: rig.combo.step + 1, level: (rig.combo.level % 3) + 1, grade: 1 } : rig.combo),
  onPress: (rig, s) => {
    s.fired = rig.reduced;
    burst(rig.loud, 2300, 0.12, 0.06, { q: 3 });
    say(rig, rig.combo.level === 3 ? "HOORAY!" : "Pop!", BANG, rig.combo.level === 3 ? 1_800 : 900);
  },
  step: (rig, s) => {
    stepSpring(s.kick, 0, 170, 9, rig.dt);
    s.bits.step(rig.dt, 95, 2.1, 70);
    if (s.fired || rig.since < BANG) return;
    s.fired = true;
    s.kick.v += 26;
    const big = rig.combo.level === 3;
    burst(rig.loud, 900, 0.16, 0.5, { to: 240, q: 0.5 });
    tone(rig.loud, 190, 0.16, { to: 60, vol: 0.3 });
    burst(rig.loud, 6000, 0.7, 0.05, { to: 3000 });
    if (big) for (let i = 0; i < 4; i++) pluck(rig.loud, noteOf(i * 2 + 5), 0.7, 0.05);
    const mouth = popperMouth(rig);
    const n = big ? 70 : 34;
    for (let i = 0; i < n; i++) {
      const key = `${rig.press!.key}:${i}`;
      const b = s.bits.add();
      const a = -Math.PI / 2 + rig.dir * 0.5 + (chance(key) - 0.5) * (big ? 1.7 : 1);
      const v = (90 + chance(`${key}v`) * 170) * (big ? 1.2 : 1);
      b.x = rig.x + mouth[0];
      b.y = rig.y - rig.lift + mouth[1];
      b.vx = Math.cos(a) * v;
      b.vy = Math.sin(a) * v;
      b.life = 2.2 + chance(`${key}l`) * 1.6;
      b.r = 1 + chance(`${key}r`) * 0.8;
      b.a = chance(`${key}a`) * 9;
      b.kind = i % 6;
      b.ground = rig.y + 16 + (chance(`${key}g`) - 0.4) * 26;
    }
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const t = rig.since;
    carry(rig, 11, 2);
    // Held out, the cord wound round the other fist, a flinch, and up go the arms.
    rig.put(1, 9.6, -3.4 + s.kick.x * 1.4, on);
    const tug = hump(t, 0.02, 0.12, BANG + 0.06, BANG + 0.3) * on;
    rig.put(0, 5 - ramp(t, 0.14, BANG) * 6, 1 + ramp(t, 0.14, BANG) * 3, tug);
    const cheer = hump(t, BANG + 0.18, BANG + 0.36, 1.5, 2.1) * on;
    const shake = Math.sin(t * 17) * 0.9;
    rig.put(0, -12.4, -9 + shake, cheer);
    rig.crouch = 1.5 * hump(t, 0, 0.14, 0.2, BANG + 0.02) * on;
    rig.bodyLift = (rig.combo.level === 3 ? 6 : 2.5) * hump(t, BANG, BANG + 0.14, BANG + 0.16, BANG + 0.36) * on;
    rig.look(t < BANG ? -14 : 12, t < BANG ? 4 : -34, on);
    rig.turn = -rig.dir * 0.05 * Math.max(0, s.kick.x);
  },
  draw: (ctx, rig, s) => {
    const used = s.fired && rig.since < 2.2 && !rig.reduced && rig.press !== null;
    const { rot, x, y } = popperAt(rig);
    stamp(ctx, used ? "popper:open" : "popper", used ? POPPER_OPEN : POPPER_FULL, x, y, SIZE, rot);
    if (rig.since > 0.06 && rig.since < BANG && rig.on.x > 0.2)
      cord(ctx, x - Math.sin(rot) * 4.4, y + Math.cos(rot) * 4.4, rig.L.x, rig.L.y, 0, "#f6f3ea", 0.5);
    rig.grip(ctx, 1);
    const flash = 1 - (rig.since - BANG) / 0.12;
    if (flash > 0 && flash <= 1 && !rig.reduced) {
      const [mx, my] = popperMouth(rig);
      ctx.fillStyle = `rgba(255,240,180,${0.85 * flash})`;
      ctx.beginPath();
      ctx.arc(mx, my, 3 + (1 - flash) * 7, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < s.bits.count; i++) {
      const b = s.bits.list[i]!;
      const down = b.y >= b.ground;
      const flip = down ? 0.55 : Math.cos(b.age * (7 + (b.a % 4)) + b.a);
      ctx.globalAlpha = Math.min(1, (b.life - b.age) * 2);
      ctx.fillStyle = CONFETTI[b.kind]!;
      ctx.save();
      ctx.translate(b.x - rig.x, b.y - rig.y + rig.lift);
      ctx.rotate(b.a + (down ? 0 : b.age * 3));
      ctx.fillRect(-b.r, -b.r * 0.6 * flip, b.r * 2, b.r * 1.2 * flip);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  },
});
const POPPER_OPEN = (c: Ctx) => paintPopper(c, true);
const POPPER_FULL = (c: Ctx) => paintPopper(c, false);
function popperAt(rig: Rig): { rot: number; x: number; y: number } {
  const s = rig.state as Popper;
  const rot = rig.dir * (0.15 + 0.35 * rig.on.x - s.kick.x * 0.12) + rig.swing.x;
  return { rot, x: rig.R.x + Math.sin(rot) * 2.4, y: rig.R.y - Math.cos(rot) * 2.4 };
}
function popperMouth(rig: Rig): [number, number] {
  const { rot, x, y } = popperAt(rig);
  return [x + Math.sin(rot) * 4.6, y - Math.cos(rot) * 4.6];
}

// ---------------------------------------------------------------------------------------------
// Angklung
// ---------------------------------------------------------------------------------------------

/** An original phrase on the five-note scale, one note a press, sixteen before it repeats. */
const PHRASE = [2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 2, 1, 1, 0] as const;
type Angklung = { force: number; phase: number; notes: Motes };
const angklung = toy<Angklung>({
  ms: 1_600,
  chain: 2_600,
  make: () => ({ force: 0, phase: 0, notes: new Motes(8) }),
  onPress: (rig, s) => {
    const note = PHRASE[(rig.combo.step - 1) % PHRASE.length]!;
    // Bamboo rings by being shaken: the note is a fast tremolo that dies away.
    for (let i = 0; i < 7; i++) {
      const vol = 0.085 * (1 - i / 9);
      tone(rig.loud, noteOf(note, 440), 0.13, { type: "triangle", vol, delay: i * 0.066 });
      tone(rig.loud, noteOf(note, 880), 0.1, { type: "triangle", vol: vol * 0.6, delay: i * 0.066 + 0.03 });
      burst(rig.loud, 1300, 0.025, 0.06, { q: 2, delay: i * 0.066 });
    }
    const n = s.notes.add();
    n.x = rig.x + rig.dir * (4 + note * 2.4);
    n.y = rig.y - rig.lift - 12;
    n.vx = rig.dir * 6;
    n.vy = -16;
    n.life = 1.3;
    n.a = note;
  },
  step: (rig, s) => {
    const go = rig.since < 0.5 && !rig.reduced ? 1 : 0;
    s.force += (go - s.force) * (1 - Math.exp(-rig.dt / (go ? 0.04 : 0.14)));
    s.phase += rig.dt * 47;
    s.notes.step(rig.dt, -8, 0.5, 26);
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    // One hand hangs the frame, the other shakes its foot.
    carry(rig, 10.4, 3.4);
    rig.put(0, -5, -5.4, on);
    rig.put(1, 6.4 + Math.sin(s.phase) * 1.1 * s.force, 5, on);
    rig.look(0, 3, on);
    rig.tilt += Math.sin(rig.time * 3) * 0.05 * on;
    rig.crouch = s.force * 0.6;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const size = SIZE * mix(1, 1.45, on);
    const k = size / 24;
    const jolt = Math.sin(s.phase) * s.force;
    const x = mix(rig.R.x, rig.L.x + rig.dir * 5.8, on) + jolt * 0.5;
    const y = mix(rig.R.y - 5, rig.L.y + 6.4, on);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rig.swing.x + jolt * 0.03);
    stamp(ctx, "angklung:frame", paintAngklungFrame, 0, 0, size);
    for (let i = 0; i < 3; i++) {
      const t = TUBES[i]!;
      // Each tube knocks from side to side in its slot, a touch after the one before.
      const slide = Math.sin(s.phase - i * 0.7) * s.force * 1.5;
      ctx.save();
      ctx.translate((t.x + slide) * k, t.y * k);
      ctx.rotate(Math.sin(s.phase - i * 0.7 - 0.4) * 0.09 * s.force + rig.swing.x * 0.5);
      ctx.scale(k, k);
      paintTube(ctx, i);
      ctx.restore();
    }
    ctx.restore();
    if (on > 0.3) rig.grip(ctx, 0, 2 * on);
    rig.grip(ctx, 1, 2);
    drawNotes(ctx, rig, s.notes);
  },
});

// ---------------------------------------------------------------------------------------------
// Glow poi
// ---------------------------------------------------------------------------------------------

const POI_CORD = 12.5;
const POI_WORDS = ["Same time", "Split time", "Butterfly", "Windmill"];
type Poi = { a: [number, number]; w: [number, number]; way: number };
const poi = toy<Poi>({
  ms: 4_200,
  make: () => ({ a: [0, 0], w: [0, 0], way: 1 }),
  next: (rig) => ({ step: rig.combo.step + 1, level: (rig.combo.level % 4) + 1, grade: 1 }),
  onPress: (rig) => {
    say(rig, `${POI_WORDS[(rig.combo.level - 1) % 4]!}`, 0, 1_000);
    whoosh(rig.loud, 0.6, 0.07);
    pluck(rig.loud, noteOf(rig.combo.level * 2, 262), 0.9, 0.05);
  },
  step: (rig, s) => {
    const pattern = (rig.combo.level - 1) % 4;
    const go = rig.playing && !rig.reduced;
    const speed = pattern === 3 ? 11 : 8.6;
    for (const i of [0, 1] as const) {
      if (go) {
        // Right leads; left holds its place in the pattern: together, opposite, or mirrored.
        const way = i === 1 ? 1 : pattern === 2 || pattern === 0 ? -1 : 1;
        let target = speed * way;
        if (i === 0) {
          const shift = pattern === 1 || pattern === 3 ? Math.PI : 0;
          const want = way * s.a[1] + shift;
          let off = (want - s.a[0]) % TAU;
          if (off > Math.PI) off -= TAU;
          if (off < -Math.PI) off += TAU;
          target += off * 5;
        }
        s.w[i] += (target - s.w[i]) * (1 - Math.exp(-rig.dt / 0.16));
      } else {
        // Let go of the pattern: weights on cords, swinging down to rest.
        s.w[i] -= (Math.sin(s.a[i]) * 46 + s.w[i] * 2.6) * rig.dt;
        if (rig.reduced) s.a[i] = s.w[i] = 0;
      }
      s.a[i] += s.w[i] * rig.dt;
      if (!go) {
        // Back to the nearest hanging turn, so the numbers stay small.
        if (s.a[i] > Math.PI) s.a[i] -= TAU;
        if (s.a[i] < -Math.PI) s.a[i] += TAU;
      }
    }
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    rig.put(0, -11, 2);
    carry(rig, 11, 2);
    // Small circles of the wrists drive the big ones.
    rig.put(0, -11.4 + Math.sin(s.a[0]) * 1.5, -2 + Math.cos(s.a[0]) * 1.5, on);
    rig.put(1, 11.4 + Math.sin(s.a[1]) * 1.5, -2 + Math.cos(s.a[1]) * 1.5, on);
    const beat = Math.sin(s.a[1]);
    rig.turn = beat * 0.035 * on;
    rig.crouch = (0.5 + 0.5 * Math.cos(s.a[1])) * on;
    rig.look(beat * 10, -8, on * 0.6);
  },
  draw: (ctx, rig, s) => {
    for (const i of [0, 1] as const) {
      const p = i === 0 ? rig.L : rig.R;
      const a = s.a[i] + rig.swing.x * (1 - rig.on.x);
      const len = POI_CORD * mix(0.8, 1, rig.on.x);
      const x = p.x + Math.sin(a) * len;
      const y = Math.min(rig.floor - 2, p.y + Math.cos(a) * len);
      const fast = Math.min(1, Math.abs(s.w[i]) / 9);
      if (fast > 0.15) {
        // Light painted behind it: bright by the head, gone after a third of a turn or so.
        const head = Math.PI / 2 - a;
        const way = Math.sign(s.w[i]);
        ctx.lineCap = "butt";
        for (let seg = 0; seg < 7; seg++) {
          const from = head + way * seg * 0.36;
          ctx.strokeStyle = POI_TRAIL[i]![seg]!;
          ctx.globalAlpha = fast;
          ctx.lineWidth = 3.4 - seg * 0.36;
          ctx.beginPath();
          ctx.arc(p.x, p.y, len, Math.min(from, from + way * 0.38), Math.max(from, from + way * 0.38));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      cord(ctx, p.x, p.y, x, y, 0, "#e8edf5", 0.4);
      ctx.fillStyle = POI_GLOW[i]!;
      ctx.beginPath();
      ctx.arc(x, y, 4.4, 0, TAU);
      ctx.fill();
      ball(ctx, `poi${i}`, i === 0 ? POI_A : POI_B, x, y, 2.2);
      rig.grip(ctx, i, 2);
    }
  },
});
const POI_A = (c: Ctx) => paintPoiHead(c, POI_COLOURS[0]);
const POI_B = (c: Ctx) => paintPoiHead(c, POI_COLOURS[1]);
const POI_GLOW = ["rgba(60,224,208,0.28)", "rgba(255,95,180,0.28)"];
const POI_TRAIL = ["60,224,208", "255,95,180"].map((rgb) =>
  Array.from({ length: 7 }, (_, i) => `rgba(${rgb},${(0.62 * (1 - i / 7)).toFixed(3)})`),
);

// ---------------------------------------------------------------------------------------------
// The walkie talkie: up to the mouth, the key down, a line, the key up, and it goes back. A press says a
// line of the catalog's over the head and makes a squelch; no voice, nothing recorded, nothing sent
// but the press itself. Every other one in the room hears the same press and crackles.
// ---------------------------------------------------------------------------------------------

/** The key goes down, and up again, seconds into a press. */
export const HT_KEY = 0.34;
export const HT_OFF = 1.55;
/** The last one to talk, for the others in the room to hear. */
const air = { sub: "", room: "", at: -Infinity };
/** How strongly one hears the room's last talk at `now`, 0..1: nobody hears their own. */
export function airOf(rig: Pick<Rig, "sub" | "room" | "now">): number {
  if (air.sub === rig.sub || air.room !== (rig.room?.id ?? air.room)) return 0;
  const t = (rig.now - air.at) / 1000 - HT_KEY - 0.08;
  return hump(t, 0, 0.1, HT_OFF - HT_KEY, HT_OFF - HT_KEY + 0.2);
}
const HT_UP = (c: Ctx) => paintHt(c);
const HT_IN = (c: Ctx) => paintHt(c, true);
/** Sizes: a real one is nearly a forearm long. */
const HT_SIZE = SIZE * 1.18;

const radio = toy<{ keyed: boolean; heard: number; hiss: number }>({
  ms: 2_200,
  make: () => ({ keyed: false, heard: -1, hiss: 0 }),
  onPress: (rig, s) => {
    s.keyed = false;
    air.sub = rig.sub;
    air.room = rig.room?.id ?? "";
    air.at = rig.press?.at ?? rig.now;
  },
  step: (rig, s) => {
    const t = rig.since;
    const down = t >= HT_KEY && t < HT_OFF;
    if (down !== s.keyed) {
      s.keyed = down;
      if (t < HT_OFF + 0.4) {
        if (down) {
          click(rig.loud, 0.5);
          burst(rig.loud, 2_300, 0.13, 0.12, { q: 0.7 });
        } else {
          // Let go: the tail of noise and the two-note "over".
          burst(rig.loud, 2_700, 0.2, 0.13, { q: 0.6 });
          tone(rig.loud, 1_250, 0.07, { type: "square", vol: 0.025, delay: 0.16 });
          tone(rig.loud, 940, 0.09, { type: "square", vol: 0.025, delay: 0.24 });
        }
      }
    }
    const heard = airOf(rig);
    if (heard > 0.5 && s.heard !== air.at) {
      s.heard = air.at;
      for (let i = 0; i < 5; i++)
        burst(rig.loud * 0.7, 1_500 + chance(`${air.at}:${i}`) * 1_800, 0.05 + 0.05 * (i % 3), 0.07, {
          q: 0.8,
          delay: i * 0.21,
        });
    }
    s.hiss = heard;
  },
  hold: (_, s) => {
    s.keyed = true;
  },
  pose: (rig, s) => {
    const t = rig.since;
    const up = hump(t, 0.02, 0.3, HT_OFF + 0.12, HT_OFF + 0.5);
    // Down a touch first, then up beside the chin; the elbow stays low.
    const dip = hump(t, 0, 0.05, 0.06, 0.16);
    carry(rig, 11, 4 + dip * 1.4);
    rig.put(1, 8.2, -5.2 + (s.keyed && !rig.reduced ? Math.sin(rig.now / 90) * 0.18 : 0), up);
    rig.look(10, -10, up * 0.7);
    rig.crouch = 0.7 * dip;
    // Someone else calls: it comes up to the ear a little, and the head goes to it.
    const ear = s.hiss * (1 - up);
    rig.put(1, 11.4, -1.6, ear * 0.8);
    rig.look(14, -4, ear * 0.6);
  },
  draw: (ctx, rig, s) => {
    const up = hump(rig.since, 0.02, 0.3, HT_OFF + 0.12, HT_OFF + 0.5);
    const buzz = rig.reduced ? 0 : s.hiss * Math.sin(rig.now / 24) * 0.25;
    const x = rig.R.x + rig.dir * (0.9 - up * 0.6) + buzz;
    const y = rig.R.y - 3.4;
    const rot = rig.dir * (0.16 - 0.34 * up) + rig.swing.x * 0.6 * (1 - up);
    stamp(ctx, s.keyed ? "ht:in" : "ht:up", s.keyed ? HT_IN : HT_UP, x, y, HT_SIZE, rot, rig.dir);
    // The lamp: red while you talk, green in flickers while you listen, a slow blink at rest.
    const flick = rig.reduced ? 1 : 0.55 + 0.45 * Math.sin(rig.now / 37) * Math.sin(rig.now / 61);
    const lit = s.keyed ? 1 : s.hiss > 0.05 ? s.hiss * flick : rig.now % 3_200 < 120 && !rig.reduced ? 0.8 : 0.18;
    const colour = s.keyed ? "#ff4b3e" : "#58e07c";
    const k = HT_SIZE / 24;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(k * rig.dir, k);
    ctx.fillStyle = colour;
    if (lit > 0.3) {
      ctx.globalAlpha = 0.3 * lit;
      ctx.beginPath();
      ctx.arc(HT.lamp[0], HT.lamp[1], 3, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = lit;
    ctx.beginPath();
    ctx.arc(HT.lamp[0], HT.lamp[1], 1.05, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    // Waves off the speaker for whoever hears it.
    if (s.hiss > 0.1 && !rig.reduced) {
      ctx.strokeStyle = "rgba(88,224,124,0.85)";
      ctx.lineWidth = 0.7;
      for (let i = 0; i < 2; i++) {
        const u = (rig.now / 420 + i / 2) % 1;
        ctx.globalAlpha = s.hiss * (1 - u) * 0.8;
        ctx.beginPath();
        ctx.arc(x, y - 2, 6 + u * 5, rig.dir === 1 ? -0.7 : Math.PI - 0.7, rig.dir === 1 ? 0.7 : Math.PI + 0.7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    rig.grip(ctx, 1, 2.2);
  },
});

export const TOYS: Partial<Record<ItemPlay, Toy>> = {
  juggle,
  lato,
  wrap,
  kendama,
  diabolo,
  bekel,
  takraw,
  bounce: bouncy,
  cradle,
  slime,
  popper,
  angklung,
  poi,
  radio,
};
/** For the prompt: what a press does. */
export const TOY_VERBS = {
  juggle: "Juggle",
  lato: "Tek the lato-lato",
  wrap: "Pop a bubble",
  kendama: "Swing the kendama",
  diabolo: "Spin the diabolo",
  bekel: "Play bekel",
  takraw: "Kick it up",
  bounce: "Bounce the ball",
  cradle: "Set it clicking",
  slime: "Stretch the slime",
  popper: "Pull the cord",
  angklung: "Shake the angklung",
  poi: "Spin the poi",
  radio: "Talk on the HT",
} as const;
