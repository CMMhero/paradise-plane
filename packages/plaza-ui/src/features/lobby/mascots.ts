import {
  AVATAR_RADIUS as R,
  MASCOT_IDS,
  mascotOf,
  MASCOTS,
  type LobbyRoomDef,
  type Mascot,
  type MascotId,
  type RoomObject,
} from "@plaza/contracts";
import { drawChatBubble, type BubbleScene } from "./bubble-styles";
import { celShadow } from "./cel";
import { clampDt, dampTo } from "./ease";
import type { BotColours, BotFace, BotPose, BotProp } from "./mascot-art";
import { clamp, smoothstep } from "./procedural";

/**
 * Pipo as a character: he stands in the main lobby (contracts `lobby-mascots.ts`), has a round of small things
 * he does by the clock, turns to whoever comes near and waves. What he does is worked out from the time and
 * where people stand (`mascotAct`), so every screen shows the same; only the easing between two poses is kept
 * here. E opens his guide (guide-panel.tsx); a line he says there is in his speech bubble too, for whoever
 * asked. Written for any mascot with a place in `MASCOTS`.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };

/** Its size against the companion of the same name: up to a person's shoulder with the helmet at their eyes. */
export const MASCOT_SIZE = 1.5;
/** This close it turns to you, and closer still it waves. */
const NOTICE = 170;
const WAVE = 120;
const ROUND_MS = 32_000;
const HELLO_MS = 9_000;
const WAVING_MS = 2_300;

/** What a mascot is doing: where its head points, its screen, its hands. */
export type MascotAct = {
  yaw: number;
  look: number;
  face: BotFace;
  /** How far through what the screen shows, 0..1. */
  k: number;
  prop: BotProp;
  hold: number;
  wave: number;
  cheer: number;
  tilt: number;
};

const READS: Record<MascotId, BotProp> = { pipo: "clip", flo: "book", flavo: "wrench" };
const START: Record<MascotId, number> = { pipo: 0, flo: 11_000, flavo: 21_000 };

/** In and out of a part of the round that lasts `ms`, `t` into it: 0..1. */
const part = (t: number, ms: number): number => smoothstep(t / 450) * smoothstep((ms - t) / 450);

/** What `m` does at `now` with people standing at `people`. Pure: two browsers agree. */
export function mascotAct(
  m: Pick<Mascot, "id" | "x" | "y">,
  now: number,
  people: readonly Point[],
  still: boolean,
): MascotAct {
  const act: MascotAct = { yaw: 0.3, look: 0, face: "eyes", k: 0, prop: null, hold: 0, wave: 0, cheer: 0, tilt: 0 };
  if (still) return act;
  let near: Point | null = null;
  let best = NOTICE;
  for (const p of people) {
    // Someone behind it is not seen; it hears them a little.
    const d = Math.hypot(p.x - m.x, p.y - m.y) * (p.y < m.y - 12 ? 1.5 : 1);
    if (d < best) {
      best = d;
      near = p;
    }
  }
  const t = now + START[m.id];
  if (near) {
    const toward = clamp((near.x - m.x) / 80, -1, 1);
    act.yaw = toward * 0.72;
    act.look = toward * 0.5;
    act.tilt = toward * 0.05;
    const hello = t % HELLO_MS;
    if (best < WAVE && hello < WAVING_MS) {
      act.wave = part(hello, WAVING_MS);
      act.face = "happy";
    }
    return act;
  }
  const at = t % ROUND_MS;
  const from = (start: number, ms: number): number => (at >= start && at < start + ms ? at - start : -1);
  // Round it goes: a look about, something to read, a think, a coffee, a cheer, and stands easy between.
  act.yaw = 0.42 * Math.sin((t / ROUND_MS) * Math.PI * 4 + 0.6);
  act.look = Math.sin(t / 2_300) * 0.4;
  let s = from(4_000, 5_000);
  if (s >= 0) {
    act.prop = READS[m.id];
    act.hold = part(s, 5_000);
    act.face = "think";
    act.yaw = -0.3;
    act.look = -0.7;
  }
  s = from(10_500, 3_600);
  if (s >= 0) {
    act.face = "loading";
    act.k = s / 3_600;
    act.yaw = 0.1;
  }
  s = from(16_000, 6_500);
  if (s >= 0) {
    act.prop = "mug";
    act.hold = part(s, 6_500);
    act.face = "calm";
    act.yaw = 0.25;
  }
  s = from(25_000, 3_200);
  if (s >= 0) {
    act.face = s < 1_500 ? "full" : "shades";
    act.k = s < 1_500 ? s / 1_500 : (s - 1_500) / 1_700;
    act.cheer = s < 1_500 ? part(s, 1_500) : 0;
    act.yaw = 0.2;
  }
  return act;
}

/** A blink now and then, on the shared clock: 0 open .. 1 shut. */
const blink = (now: number, id: MascotId): number => {
  const k = (now + START[id] * 1.7) % 3_700;
  return k < 170 ? Math.sin((k / 170) * Math.PI) : 0;
};

// ---------------------------------------------------------------------------------------------
// What it says

type Talk = { id: MascotId; text: string; at: number; ms: number };
let talk: Talk | null = null;
/** Which line each is at: it goes round, so nothing is heard twice before all of it was. */
const turn = new Map<MascotId, number>();

/** How long a line stays up: time to read it, and a little. */
export const lineMs = (text: string): number => Math.min(9_000, 2_600 + text.length * 58);
/** `id` says `text` in its bubble. */
export function sayAs(id: MascotId, text: string, now: number): string {
  talk = { id, text, at: now, ms: lineMs(text) };
  return text;
}
/** It starts talking: its next line. */
export function talkTo(id: MascotId, now: number): string {
  const lines = MASCOTS[id]?.lines ?? [];
  const i = (turn.get(id) ?? 0) % lines.length;
  turn.set(id, i + 1);
  return sayAs(id, lines[i]!, now);
}
/** What `id` is saying at `now`, or null. */
export const talkOf = (id: MascotId, now: number): Talk | null =>
  talk && talk.id === id && now >= talk.at && now - talk.at < talk.ms ? talk : null;

// ---------------------------------------------------------------------------------------------
// Drawing

type Art = typeof import("./mascot-art");
let art: Art | null = null;
let loading: Promise<void> | null = null;
/** Its drawing comes with the first room that has one. */
export function loadMascots(): Promise<void> {
  loading ??= import("./mascot-art").then(
    (m) => {
      art = m;
    },
    () => {
      // Try again at the next room.
      loading = null;
    },
  );
  return loading;
}

const COLOURS: Record<MascotId, BotColours> = {
  pipo: { steel: "#9aa0a8", cloth: "#22426f", deep: "#5d636c", light: "#f2e34a" },
  flo: { steel: "#9aa0a8", cloth: "#e4ea35", deep: "#5d636c", light: "#f2e34a" },
  flavo: { steel: "#9aa0a8", cloth: "#ff8a1f", deep: "#5d636c", light: "#f2e34a" },
};
const FEET = [-1.7, 0.4, 0, 1.7, 0.4, 0] as const;

const fresh = (id: MascotId): BotPose => ({
  who: id,
  t: 0,
  yaw: 0.3,
  f: 0,
  e: 1,
  feet: FEET,
  bob: 0,
  lean: 0,
  tilt: 0,
  sit: 0,
  upL: 0,
  upR: 0,
  swing: 0,
  prop: null,
  hold: 0,
  face: "eyes",
  k: 0,
  look: 0,
  shut: 0,
  talk: 0,
});
type Live = { pose: BotPose; last: number };
const live = new Map<MascotId, Live>();

/** Moves `m` on to `now`: eased from where it was, so it never snaps round. */
function step(m: Mascot, now: number, people: readonly Point[], still: boolean): BotPose {
  let one = live.get(m.id);
  if (!one) live.set(m.id, (one = { pose: fresh(m.id), last: -1e9 }));
  const { pose } = one;
  const act = mascotAct(m, now, people, still);
  const dt = clampDt(now - one.last);
  // Out of sight for a while, it is found as it is by now.
  const jump = still || now - one.last > 1_000 || now < one.last;
  one.last = now;
  const ease = (from: number, to: number, rate: number) => (jump ? to : dampTo(from, to, rate, dt));
  const said = talkOf(m.id, now);
  pose.t = still ? 0 : now;
  pose.yaw = ease(pose.yaw, act.yaw, 6);
  pose.look = ease(pose.look, act.look, 8);
  pose.tilt = ease(pose.tilt, act.tilt + (said && !still ? Math.sin((now - said.at) / 260) * 0.05 : 0), 9);
  // Hands down again before the next thing comes up.
  if (act.prop !== null) pose.prop = act.prop;
  pose.hold = ease(pose.hold, said ? 0 : act.hold, 9);
  if (pose.hold < 0.02 && act.prop === null) pose.prop = null;
  pose.upR = ease(pose.upR, Math.max(act.wave, act.cheer), 11);
  pose.upL = ease(pose.upL, act.cheer, 11);
  pose.face = said ? (now - said.at > said.ms - 1_300 ? "happy" : "eyes") : act.face;
  pose.k = act.k;
  pose.shut = still ? 0 : blink(now, m.id);
  // Its mouth goes while the words come, then it waits for you to finish reading.
  const speaking = said && now - said.at < said.text.length * 42;
  pose.talk = speaking && !still ? 0.35 + 0.65 * Math.abs(Math.sin(now / 74) * Math.sin(now / 171)) : 0;
  const sway = still ? 0 : Math.sin((now + START[m.id]) / 900);
  pose.bob = sway * 0.12 - pose.upL * 0.6;
  pose.lean = still ? 0 : Math.sin((now + START[m.id]) / 1_900) * 0.012 + pose.yaw * 0.03;
  return pose;
}

function paint(ctx: Ctx, m: Mascot, pose: BotPose) {
  if (!art) return void loadMascots();
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.scale(MASCOT_SIZE, MASCOT_SIZE);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  art.drawBot(ctx, pose, COLOURS[m.id]);
  ctx.restore();
}

let here: readonly Mascot[] = [];
let hereRoom: LobbyRoomDef["id"] | null = null;
let screen: Ctx | null = null;

/** The mascots of `room`, front ones last. */
export function mascotsIn(room: Pick<LobbyRoomDef, "id">): readonly Mascot[] {
  if (hereRoom !== room.id) {
    hereRoom = room.id;
    here = MASCOT_IDS.flatMap((id) => MASCOTS[id] ?? [])
      .filter((m) => m.room === room.id)
      .sort((a, b) => a.y - b.y);
    if (here.length > 0) void loadMascots();
  }
  return here;
}

export type MascotScene = {
  room: LobbyRoomDef;
  now: number;
  reducedMotion: boolean;
  people: readonly { pos: Point }[];
};

/** Draws the mascots from index `from` that stand no nearer to us than `maxY`, among the people; the next index. */
export function drawMascotsUntil(ctx: Ctx, scene: MascotScene, from: number, maxY: number): number {
  screen = ctx;
  const all = mascotsIn(scene.room);
  let i = from;
  for (; i < all.length && all[i]!.y <= maxY; i++) {
    const m = all[i]!;
    celShadow(ctx, m.x, m.y + 1, 11, 4.2, 0.2, 26);
    paint(
      ctx,
      m,
      step(
        m,
        scene.now,
        scene.people.map((p) => p.pos),
        scene.reducedMotion,
      ),
    );
  }
  return i;
}

/** What they are saying, over everyone. */
export function drawMascotBubbles(ctx: Ctx, room: LobbyRoomDef, bubble: BubbleScene): void {
  for (const m of mascotsIn(room)) {
    const said = talkOf(m.id, bubble.now);
    if (said) drawChatBubble(ctx, bubble, "classic", "#ed1c24", said.text, m.x, m.y - R * 2.5);
  }
}

/** The still drawing of a mascot alone, for its outline under the pointer: in the room it is among the people. */
export function drawMascotAlone(ctx: Ctx, object: RoomObject): void {
  const m = mascotOf(object);
  const pose = m && live.get(m.id)?.pose;
  if (m && pose && ctx !== screen) paint(ctx, m, pose);
}

/** Head and shoulders in a square of `px` canvas pixels, for a panel (mascot-portrait.tsx). */
export function paintBust(
  ctx: Ctx,
  id: MascotId,
  o: { px: number; now: number; still: boolean; face: BotFace; talking: boolean; wave: number },
): void {
  if (!art) return void loadMascots();
  const { px, now, still, face, talking } = o;
  const pose: BotPose = {
    ...fresh(id),
    t: still ? 0 : now,
    yaw: 0.22 + (still ? 0 : Math.sin(now / 1_700) * 0.1),
    tilt: talking && !still ? Math.sin(now / 260) * 0.04 : 0,
    bob: still ? 0 : Math.sin(now / 900) * 0.12,
    face,
    k: still ? 1 : (now % 3_000) / 3_000,
    shut: still ? 0 : blink(now, id),
    talk: talking && !still ? 0.35 + 0.65 * Math.abs(Math.sin(now / 74) * Math.sin(now / 171)) : 0,
    upR: o.wave,
  };
  const k = px / 29;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, px, px);
  ctx.setTransform(k, 0, 0, k, px / 2, px * 0.99);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  art.drawBot(ctx, pose, COLOURS[id]);
}

/** For tests. */
export function resetMascots() {
  talk = null;
  turn.clear();
  live.clear();
}
