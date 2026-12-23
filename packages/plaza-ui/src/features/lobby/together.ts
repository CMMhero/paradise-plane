import { AVATAR_RADIUS, type LobbyFacing, type LobbyInteraction } from "@plaza/contracts";
import type { HandTargets } from "./figure-anim";
import { SHOULDER_X, SHOULDER_Y, type FigureMood, type GestureKind } from "./figure-draw";
import type { DrawPerson } from "./lobby-draw";
import { EMOTE_MS } from "./lobby-state";
import { clamp01, easeInOutSine, easeOutBack, easeOutCubic, hash1, smoothstep } from "./procedural";

/**
 * What two people do together (wave, high five, hug, dance...), played on both of them. An `interact`
 * event starts one play; every screen works the same thing out from the two positions, the action
 * and its age, so everyone sees the same hug. The two slide in beside each other, face one another,
 * act, and slide back: it only moves where they are drawn, never where they stand. Either of them
 * walking off ends it, eased out.
 */

const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;

type Spec = {
  /** How long it plays, ms. */
  ms: number;
  /** How far apart their feet end up; null when they stay where they are. */
  gap: number | null;
};

/** Arms reach about 13 units, heads are 13 across the radius: 28 apart is hands touching, faces clear. */
export const TOGETHER: Record<LobbyInteraction, Spec> = {
  wave: { ms: 1_900, gap: null },
  "high-five": { ms: 1_250, gap: 29 },
  pat: { ms: 1_700, gap: 28 },
  hug: { ms: 2_500, gap: 21 },
  "fist-bump": { ms: 1_350, gap: 30 },
  dance: { ms: 4_300, gap: 46 },
  poke: { ms: 1_400, gap: 30 },
  cheer: { ms: 2_400, gap: null },
  show: { ms: 2_900, gap: 38 },
};

/** Sliding in and out, ms. */
const IN_MS = 280;
const OUT_MS = 320;
/** Nobody is drawn further than this from where they stand. */
const SLIDE_MAX = 34;
/** Ended early (someone walked off): gone in this long. */
const LET_GO_MS = 170;
/** Hands meet at this moment. */
const FIST_MS = 560;
const FIVE_MS = 520;
const POKES = [430, 760] as const;
const BEAT_MS = 460;

/** What one of the two does with their body this frame, beyond where they are drawn and facing. */
export type PairPose = {
  lift: number;
  turn: number;
  crouch: number;
  hands: HandTargets | undefined;
  gesture: GestureKind | null;
  mood: FigureMood | null;
  /** Where the held item goes, from its place in the hand; null leaves it out of sight when the hands are busy. */
  item: { x: number; y: number } | null;
  /** Name tags part so two people this close stay readable: which way, how far apart they are, how much. */
  tag: { side: number; half: number; k: number };
  /** Where their emoji floats, from their own feet: one for the two of them, over the middle; null for none. */
  glyphX: number | null;
  /** The emoji when it is not the action's own (a finger pointing the other way), and how long it floats, ms. */
  glyph: string | null;
  glyphMs: number;
  /** Room for `hands` and `item`, so a frame allocates nothing. */
  readonly own: { hands: HandTargets; item: { x: number; y: number } };
};

type Role = "from" | "to";
type Play = {
  from: string;
  to: string;
  action: LobbyInteraction;
  at: number;
  /** Which side of the pair the sender is on: -1 left, 1 right. Fixed on the first frame drawn. */
  side: -1 | 1 | 0;
  ended: number | null;
  mid: { x: number; y: number };
  poses: Record<Role, PairPose>;
};

const pose = (): PairPose => ({
  lift: 0,
  turn: 0,
  crouch: 0,
  hands: undefined,
  gesture: null,
  mood: null,
  item: null,
  tag: { side: 0, half: 0, k: 0 },
  glyphX: null,
  glyph: null,
  glyphMs: 0,
  own: { hands: { lx: 0, ly: 0, rx: 0, ry: 0 }, item: { x: 0, y: 0 } },
});

const plays = new Map<string, Play>();

/** `from` did `action` to `to` at local time `now`. Whatever either was still playing is over. */
export function startTogether(from: string, to: string, action: LobbyInteraction, now: number): void {
  for (const sub of [from, to]) {
    const old = plays.get(sub);
    if (old) {
      plays.delete(old.from);
      plays.delete(old.to);
    }
  }
  const play: Play = {
    from,
    to,
    action,
    at: now,
    side: 0,
    ended: null,
    mid: { x: 0, y: 0 },
    poses: { from: pose(), to: pose() },
  };
  plays.set(from, play);
  plays.set(to, play);
}

/** Forgets every play (a new room, tests). */
export const clearTogether = (): void => plays.clear();

/** Their hands are on a machine (stations.ts). */
const atWork = (one: DrawPerson): boolean => one.station?.pose.hands ?? false;

/** On a chair, in bed, at a machine, on a back or carrying someone: they stay put, and only the other one moves. */
const fixed = (one: DrawPerson) =>
  one.entry.person.seat !== null || one.ride !== undefined || one.carrying !== undefined || atWork(one);

/** How much of the way to each other they are at `age` ms: 0 at both ends, 1 through the middle. */
export function closeness(action: LobbyInteraction, age: number): number {
  const { ms } = TOGETHER[action];
  if (age <= 0 || age >= ms) return 0;
  return Math.min(easeInOutSine(age / IN_MS), easeInOutSine((ms - age) / OUT_MS));
}

/**
 * Moves everyone who is doing something together to where they are drawn this frame, turns them to
 * each other and sets their `pair` pose. In place, after `placeRiders`.
 */
export function placeTogether(people: DrawPerson[], now: number, reducedMotion: boolean): void {
  if (plays.size === 0) return;
  for (const one of people) {
    const sub = one.entry.person.sub;
    const play = plays.get(sub);
    // Each play once, on its sender.
    if (!play || play.from !== sub) continue;
    const other = people.find((person) => person.entry.person.sub === play.to);
    const age = now - play.at;
    if (!other || age >= TOGETHER[play.action].ms || (play.ended !== null && now - play.ended >= LET_GO_MS)) {
      plays.delete(play.from);
      plays.delete(play.to);
      continue;
    }
    if (play.ended === null && (one.walking || other.walking) && age > 60) play.ended = now;
    placeOne(play, one, other, age, now, reducedMotion);
  }
}

function placeOne(play: Play, from: DrawPerson, to: DrawPerson, age: number, now: number, still: boolean): void {
  const { action, poses } = play;
  const dx = to.pos.x - from.pos.x;
  const dy = to.pos.y - from.pos.y;
  if (play.side === 0) play.side = dx >= -4 ? -1 : 1;
  const gap = TOGETHER[action].gap;
  const letGo = play.ended === null ? 1 : 1 - clamp01((now - play.ended) / LET_GO_MS);
  const k = gap === null || still ? 0 : closeness(action, age) * smoothstep(letGo);
  const stuckFrom = fixed(from);
  const stuckTo = fixed(to);
  // The spot between them: on whoever cannot move, else half way.
  const share = stuckTo ? 1 : stuckFrom ? 0 : 0.5;
  const midX = stuckTo
    ? to.pos.x + (play.side * (gap ?? 0)) / 2
    : stuckFrom
      ? from.pos.x - (play.side * (gap ?? 0)) / 2
      : from.pos.x + dx * share;
  const midY = from.pos.y + dy * share;
  play.mid.x = midX;
  play.mid.y = midY;
  const walkingIn = play.ended === null && !still && gap !== null;
  for (const role of ["from", "to"] as const) {
    const person = role === "from" ? from : to;
    const pair = poses[role];
    const side = role === "from" ? play.side : -play.side;
    // Who they face: each other across the pair, or along the line between them when they keep their place.
    const toward: LobbyFacing =
      gap !== null ? (side < 0 ? "right" : "left") : lookAt(role === "from" ? dx : -dx, role === "from" ? dy : -dy);
    act(pair, action, role, toward, age, now);
    if (play.ended !== null || still) rest(pair, still);
    const stuck = role === "from" ? stuckFrom : stuckTo;
    if (stuck) {
      // Their chair decides where they look: arms that reach across would point the wrong way.
      pair.hands = undefined;
      pair.crouch = 0;
      pair.item = null;
      // Hands on a machine stay there: they do not let go of a bar in mid air to wave back.
      if (atWork(person)) {
        pair.gesture = null;
        pair.lift = pair.turn = 0;
      }
    } else if (play.ended === null) person.facing = pairFacing ?? person.facing;
    pair.tag.side = side;
    pair.tag.half = (gap ?? 0) / 2;
    pair.tag.k = k;
    // Its usual place beside each head when they stay apart.
    pair.glyphX = gap === null ? R * 1.3 : role === "from" ? midX - person.pos.x : null;
    pair.glyph = action === "poke" && play.side > 0 ? "👈" : null;
    pair.glyphMs = Math.min(EMOTE_MS, TOGETHER[action].ms) * (play.ended === null ? 1 : letGo);
    person.pair = pair;
    if (stuck || gap === null || k === 0) continue;
    const goalX = midX + side * (gap / 2 + sway(action, age));
    let ox = goalX - person.pos.x;
    // A hair in front, so the arms of whoever started it stay on top.
    let oy = midY + (role === "from" ? 0.4 : 0) - person.pos.y;
    const far = Math.hypot(ox, oy);
    if (far > SLIDE_MAX) {
      ox *= SLIDE_MAX / far;
      oy *= SLIDE_MAX / far;
    }
    person.pos = { x: person.pos.x + ox * k, y: person.pos.y + oy * k };
    if (role === "from") pair.glyphX = midX - person.pos.x;
    // Feet that step when they really cover ground.
    if (walkingIn && far > 5 && (age < IN_MS || age > TOGETHER[action].ms - OUT_MS)) person.walking = true;
  }
}

/** Written by `act`: the way they face, or null to leave it. Module scratch, so a frame allocates nothing. */
let pairFacing: LobbyFacing | null = null;

const lookAt = (dx: number, dy: number): LobbyFacing =>
  Math.abs(dx) >= Math.abs(dy) * 0.7 ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "down" : "up";

function rest(p: PairPose, still: boolean) {
  p.lift = 0;
  p.turn = 0;
  p.crouch = 0;
  p.hands = undefined;
  p.item = null;
  if (!still) p.gesture = null;
}

/** Both hands (side on: `l` the far one, `r` the near one). */
function setHands(p: PairPose, lx: number, ly: number, rx: number, ry: number): HandTargets {
  const h = p.own.hands;
  h.lx = lx;
  h.ly = ly;
  h.rx = rx;
  h.ry = ry;
  return h;
}

/** Up, over and down again: 0 at 0 and `ms`, 1 in the middle. */
const hop = (age: number, start: number, ms: number) => {
  const t = (age - start) / ms;
  return t <= 0 || t >= 1 ? 0 : 4 * t * (1 - t);
};

const REST_Y = SHOULDER_Y + 9;

/** The dance steps apart and together on the beat; a hug squeezes a little closer. */
function sway(action: LobbyInteraction, age: number): number {
  if (action === "dance") return Math.sin((age / BEAT_MS) * Math.PI) * 3;
  if (action === "hug") return -1.6 * Math.max(0, Math.sin((age - 700) / 260)) * clamp01((age - 700) / 200);
  return 0;
}

/** What `role` does at `age` ms, facing `toward`, into `p` (and `pairFacing`). */
function act(p: PairPose, action: LobbyInteraction, role: Role, toward: LobbyFacing, age: number, now: number): void {
  const toe = toward === "left" ? -1 : 1;
  const giver = role === "from";
  pairFacing = toward;
  p.lift = 0;
  p.turn = 0;
  p.crouch = 0;
  p.hands = undefined;
  p.gesture = null;
  p.mood = "happy";
  p.item = null;
  switch (action) {
    case "wave": {
      // The other one waves back a moment later.
      if (giver || age > 380) p.gesture = "wave";
      p.turn = Math.sin(age / 210) * 0.05;
      return;
    }
    case "pat": {
      if (giver) p.gesture = "pat";
      else {
        // Pressed down a little with each pat, on the pat's own beat (figure-draw.ts).
        p.crouch = age > IN_MS ? Math.max(0, Math.sin(age / 130)) * 1.6 : 0;
        p.turn = toe * 0.05;
      }
      return;
    }
    case "high-five": {
      // Wind up behind, jump, and slap at the top of it.
      const wind = smoothstep(clamp01((age - 140) / 200)) * (1 - smoothstep(clamp01((age - 380) / 110)));
      const slap = easeOutCubic(clamp01((age - 380) / (FIVE_MS - 380)));
      const back = smoothstep(clamp01((age - 760) / 260));
      const x = toe * (4 - wind * 6 + slap * 9 * (1 - back));
      const y = SHOULDER_Y + 6 - (wind * 11 + slap * 13) * (1 - back);
      p.hands = age < 1_000 ? setHands(p, toe * 3, REST_Y - 2, x, y) : undefined;
      p.crouch = hop(age, 240, 180) * 2.4;
      p.lift = hop(age, 380, 300) * 9;
      p.turn = -toe * wind * 0.12 + toe * slap * 0.05 * (1 - back);
      p.mood = age > FIVE_MS ? "laugh" : "happy";
      return;
    }
    case "fist-bump": {
      const pull = smoothstep(clamp01((age - 240) / 190)) * (1 - clamp01((age - 440) / 60));
      const push = age < 440 ? 0 : easeOutBack(clamp01((age - 440) / (FIST_MS - 440)), 1.2);
      // Then the hand flies back, fingers wiggling: the bump "explodes".
      const boom = easeOutCubic(clamp01((age - FIST_MS - 90) / 260));
      const wiggle = Math.sin(age / 28) * boom * (1 - clamp01((age - 900) / 200)) * 1.1;
      p.hands =
        age < 1_080
          ? setHands(
              p,
              toe * 2,
              REST_Y - 1,
              toe * (6 - pull * 8 + push * 8.2 - boom * 6.5),
              SHOULDER_Y + 3 + pull * 1.5 - push * 1.5 - boom * 6 + wiggle,
            )
          : undefined;
      p.turn = toe * (-pull * 0.1 + push * 0.09 * (1 - boom) - boom * 0.07 * (1 - clamp01((age - 800) / 250)));
      p.lift = hop(age, FIST_MS + 60, 260) * 4;
      return;
    }
    case "hug": {
      const open = smoothstep(clamp01((age - 60) / 220)) * (1 - smoothstep(clamp01((age - 2_120) / 200)));
      const hold = smoothstep(clamp01((age - 280) / 200)) * open;
      // Arms wide on the way in, then round the other's back, with two soft pats.
      const pat = hold * Math.max(0, Math.sin((age - 900) / 90)) * (age > 900 && age < 1_470 ? 1.6 : 0);
      if (open > 0.02)
        p.hands = setHands(
          p,
          toe * (10 + hold * 2),
          SHOULDER_Y - 3 + hold * 4,
          toe * (9 + hold * 3.4),
          SHOULDER_Y - 1 + hold * 4.5 + pat,
        );
      // Rocking together: the same way in the room, not mirrored.
      p.turn = toe * 0.07 * hold + Math.sin((age - 480) / 330) * 0.055 * hold;
      p.crouch = hold * 0.8;
      return;
    }
    case "dance": {
      const beat = age / BEAT_MS;
      const step = Math.sin(beat * Math.PI);
      const up = step * (giver ? 1 : -1);
      const live = Math.min(1, clamp01((age - 200) / 250), clamp01((4_050 - age) / 250));
      p.lift = Math.abs(step) * 4.6 * live;
      p.turn = up * 0.13 * live;
      // One arm up, then the other, across the beat.
      p.hands = setHands(
        p,
        -(SHOULDER_X + 3.2),
        SHOULDER_Y + 1 - up * 8.4,
        SHOULDER_X + 3.2,
        SHOULDER_Y + 1 + up * 8.4,
      );
      if (live <= 0.01) p.hands = undefined;
      p.mood = "laugh";
      // Facing us, with a full twirl half way through and one at the end, each their own way round.
      const twirl =
        age >= 1_840 && age < 2_300 ? (age - 1_840) / 460 : age >= 3_220 && age < 3_680 ? (age - 3_220) / 460 : -1;
      pairFacing = age < 240 || age > 4_020 ? toward : "down";
      if (twirl >= 0) {
        pairFacing = TWIRL[(Math.min(3, Math.floor(twirl * 4)) * (giver ? 1 : 3)) % 4]!;
        // Arms out and up, whichever way they are turned.
        p.hands = setHands(p, -9.5, SHOULDER_Y - 6.5, 9.5, SHOULDER_Y - 6.5);
      }
      return;
    }
    case "poke": {
      let jab = 0;
      let hit = 0;
      for (const at of POKES) {
        jab = Math.max(
          jab,
          smoothstep(clamp01((age - at + 90) / 90)) * (1 - smoothstep(clamp01((age - at - 60) / 130))),
        );
        hit = Math.max(hit, hop(age, at, 260));
      }
      if (giver) {
        if (age > 200 && age < 1_080)
          p.hands = setHands(p, toe * 2, REST_Y, toe * (5.5 + jab * 8), SHOULDER_Y + 3.4 - jab);
        p.turn = toe * jab * 0.08;
        return;
      }
      // Not looking until the first one lands; then a start, away from the finger.
      if (age < POKES[0] + 120) pairFacing = null;
      p.lift = hit * 3.4;
      p.turn = -toe * hit * 0.13;
      p.mood = age > POKES[0] && age < 1_050 ? "surprised" : null;
      return;
    }
    case "cheer": {
      const mine = giver ? age : age - 420;
      const live = Math.min(clamp01(mine / 160), clamp01((1_900 - mine) / 300));
      if (live > 0) {
        const beat = Math.sin(mine / 165);
        const pump = Math.abs(beat) * 2.4 * live;
        p.lift = Math.abs(beat) * 6.5 * live;
        // The one cheering pumps both arms at the other; the one cheered on turns to us, arms up.
        if (giver) p.hands = setHands(p, toe * 8.5, SHOULDER_Y - 6 - pump, toe * 11, SHOULDER_Y - 3.5 - pump);
        else p.hands = setHands(p, -(SHOULDER_X + 3.4), SHOULDER_Y - 5 - pump, SHOULDER_X + 3.4, SHOULDER_Y - 5 - pump);
      }
      if (!giver && mine > 0 && mine < 1_800) pairFacing = "down";
      p.mood = "laugh";
      return;
    }
    case "show": {
      const out = smoothstep(clamp01((age - 260) / 300)) * (1 - smoothstep(clamp01((age - 2_380) / 260)));
      if (giver) {
        p.hands = setHands(p, toe * (4 + out * 6), REST_Y - out * 7, toe * (4 + out * 7.5), REST_Y - out * 6.5);
        // From its place at the hip to between the two of them, turned a little for a better look.
        p.item = p.own.item;
        p.item.x = toe * out * 6 + Math.sin(now / 260) * out * 0.8;
        p.item.y = -out * 8.5;
        p.turn = toe * out * 0.05;
        return;
      }
      const look = smoothstep(clamp01((age - 520) / 300)) * (1 - smoothstep(clamp01((age - 2_200) / 300)));
      p.crouch = look * 1.8;
      p.turn = toe * look * 0.1;
      // Taken with it: a nod or two.
      p.lift = age > 1_300 && age < 2_000 ? Math.max(0, Math.sin((age - 1_300) / 111)) * 2.2 : 0;
      p.mood = age > 560 && age < 1_300 ? "surprised" : "happy";
      return;
    }
  }
}

const TWIRL: readonly LobbyFacing[] = ["right", "up", "left", "down"];

// ---------------------------------------------------------------------------------------------
// The small effects between them
// ---------------------------------------------------------------------------------------------

/** Sparks, hearts, notes and confetti of what is playing, over the people. */
export function drawTogetherFx(ctx: CanvasRenderingContext2D, people: readonly DrawPerson[], now: number): void {
  if (plays.size === 0) return;
  for (const one of people) {
    const play = plays.get(one.entry.person.sub);
    if (!play || play.from !== one.entry.person.sub || play.ended !== null) continue;
    const other = people.find((person) => person.entry.person.sub === play.to);
    if (!other) continue;
    const age = now - play.at;
    const x = (one.pos.x + other.pos.x) / 2;
    const y = (one.pos.y + other.pos.y) / 2;
    ctx.save();
    ctx.lineCap = "round";
    switch (play.action) {
      case "high-five":
        burst(ctx, x, y + SHOULDER_Y - 14, (age - FIVE_MS) / 380, "#ffd34d", 9);
        break;
      case "fist-bump":
        burst(ctx, x, y + SHOULDER_Y + 1.5, (age - FIST_MS) / 380, "#ffd34d", 8);
        break;
      case "poke":
        for (const at of POKES)
          burst(
            ctx,
            other.pos.x + (one.pos.x - other.pos.x) * 0.28,
            y + SHOULDER_Y + 2,
            (age - at) / 240,
            "#ffffff",
            4,
          );
        break;
      case "hug":
        for (let i = 0; i < 4; i++) heart(ctx, x, y - R * 1.1, (age - 520 - i * 330) / 1_000, i);
        break;
      case "dance":
        for (let i = 0; i < 7; i++) note(ctx, x, y - R * 1.7, (age - 250 - i * 480) / 1_150, i);
        break;
      case "cheer":
        confetti(ctx, other.pos.x, other.pos.y - R * 2.4, (age - 420) / 1_700);
        break;
      case "show":
        for (let i = 0; i < 3; i++) twinkle(ctx, x, y + SHOULDER_Y + 1, (age - 700 - i * 420) / 520, i);
        break;
      case "wave":
      case "pat":
        break;
    }
    ctx.restore();
  }
}

type Ctx = CanvasRenderingContext2D;

function burst(ctx: Ctx, x: number, y: number, t: number, colour: string, reach: number) {
  if (t <= 0 || t >= 1) return;
  const out = easeOutCubic(t);
  ctx.globalAlpha = 1 - t * t;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.9 * (1 - t) + 0.3;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.39;
    const long = i % 2 === 0 ? 1 : 0.7;
    const r0 = reach * (0.3 + out * 0.75) * long;
    const r1 = reach * (0.55 + out * 0.95) * long;
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
  }
  ctx.stroke();
  if (t < 0.35) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, 3.2 * (1 - t / 0.35), 0, TAU);
    ctx.fill();
  }
}

/** Rising and fading: how far up and how solid at `t`. */
const fade = (t: number) => Math.min(1, t * 6, (1 - t) * 3);

function heart(ctx: Ctx, x: number, y: number, t: number, i: number) {
  if (t <= 0 || t >= 1) return;
  const s = 2.5 * easeOutBack(clamp01(t * 4)) * (i % 2 ? 0.8 : 1);
  // Up either side of them, clear of the faces and the tags.
  const cx = x + (i % 2 ? -1 : 1) * (25 + hash1(i, 5) * 7) + Math.sin(t * 5 + i) * 2;
  const cy = y - easeOutCubic(t) * 24;
  ctx.globalAlpha = fade(t);
  ctx.fillStyle = i % 2 ? "#ff8fa3" : "#ef476f";
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 1.2);
  ctx.bezierCurveTo(cx - s * 2.2, cy - s * 0.3, cx - s * 1.1, cy - s * 1.7, cx, cy - s * 0.6);
  ctx.bezierCurveTo(cx + s * 1.1, cy - s * 1.7, cx + s * 2.2, cy - s * 0.3, cx, cy + s * 1.2);
  ctx.fill();
}

const NOTES = ["#7b61ff", "#ff9f1c", "#2ec4b6"] as const;
function note(ctx: Ctx, x: number, y: number, t: number, i: number) {
  if (t <= 0 || t >= 1) return;
  const side = i % 2 ? 1 : -1;
  const cx = x + side * (12 + hash1(i, 9) * 22) + Math.sin(t * 6 + i) * 2.5;
  const cy = y - easeOutCubic(t) * 18;
  const colour = NOTES[i % 3]!;
  ctx.globalAlpha = fade(t);
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 2.3, 1.7, -0.4, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 1.9, cy - 0.4);
  ctx.lineTo(cx + 1.9, cy - 7.5);
  ctx.quadraticCurveTo(cx + 2.4, cy - 5.6, cx + 5, cy - 4.8);
  ctx.stroke();
}

const PAPER = ["#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#f78c6b"] as const;
function confetti(ctx: Ctx, x: number, y: number, t: number) {
  if (t <= 0 || t >= 1) return;
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + (hash1(i, 21) - 0.5) * 2.4;
    const v = 24 + hash1(i, 22) * 26;
    // Thrown up, slowed by the air, then drifting down.
    const out = easeOutCubic(Math.min(1, t * 1.6));
    const px = x + Math.cos(a) * v * out + Math.sin(t * 9 + i) * 2;
    const py = y + Math.sin(a) * v * out * 0.7 + t * t * 58;
    const spin = t * (8 + hash1(i, 23) * 8) + i;
    ctx.globalAlpha = Math.min(1, (1 - t) * 3);
    ctx.fillStyle = PAPER[i % 5]!;
    const w = 2.8 * Math.abs(Math.cos(spin)) + 0.6;
    ctx.fillRect(px - w / 2, py - 1.1, w, 2.2);
  }
}

function twinkle(ctx: Ctx, x: number, y: number, t: number, i: number) {
  if (t <= 0 || t >= 1) return;
  const s = Math.sin(t * Math.PI) * 3.6;
  const cx = x + (hash1(i, 31) - 0.5) * 18;
  const cy = y - 5 + (hash1(i, 32) - 0.5) * 14;
  ctx.globalAlpha = Math.sin(t * Math.PI);
  ctx.fillStyle = "#fff6c2";
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.quadraticCurveTo(cx, cy, cx + s, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + s);
  ctx.quadraticCurveTo(cx, cy, cx - s, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - s);
  ctx.fill();
}
