import {
  AVATAR_RADIUS,
  inventoryItem,
  type InventoryItemDef,
  type InventoryItemId,
  type ItemAct,
  type ItemPlay,
  type LobbyFacing,
  type LobbyItemEvent,
  type LobbyRoomDef,
} from "@plaza/contracts";
import {
  paintBall,
  paintBubble,
  paintBubbleWand,
  paintCrane,
  paintDrone,
  paintDuck,
  paintEightBall,
  paintFan,
  paintHoop,
  paintKite,
  paintPad,
  paintPaperPlane,
  paintPocketPet,
  paintRcCar,
  paintSnowGlobe,
  paintSpinner,
  paintTireMarks,
  paintYoyo,
} from "./item-art";
import { easeInOutCubic, easeOutBack } from "./procedural";
import { HAND_REST_X, HAND_REST_Y } from "./figure-draw";
import type { throwPlane as ThrowPlane } from "./world-fx";
import { CUBE_CYCLE, drawCubeState, nextCubeTwist, RubikCube, solvedState, storedTwist } from "./rubik-cube";
import { chance, playFrame, readPlay, say, sendPlay, writePlay } from "./world-play";
import { PACK_ITEM_ART } from "./item-art-packs";

/**
 * world-fx.ts imports room-art.ts, which would make this module part of an import cycle with it (the wall audit
 * test then paints a room before its decor is registered). lobby-draw.ts, which already imports both, hands the one
 * function in over at load time instead.
 */
const fx: { throwPlane?: typeof ThrowPlane } = {};
export function bindItemFx(bound: { throwPlane: typeof ThrowPlane }): void {
  fx.throwPlane = bound.throwPlane;
}

/**
 * Inventory items in the room (contracts lobby-inventory.ts): the item in someone's hand, what
 * using or showing it does, and the replay of other people's plays. A play runs here at once and is
 * sent as `{kind: "item", item, act, seed, n?}`; everyone else in the room replays it from the seed
 * through `replayItem` (lobby-state.ts), like props do (prop-relay.ts). No free text travels: every
 * word comes from the tables below.
 *
 * Drawing is cheap: each item's art is painted once into a small cached canvas (`spriteOf`) and
 * blitted at the hand; only an item mid-play (a twist, a squeeze, a spin) is drawn live for its few
 * hundred milliseconds. The floor effects (the RC car's lap, the fan's wind) draw only while one runs.
 */

type Point = { x: number; y: number };
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const R = AVATAR_RADIUS;

/** How long each play shows. */
export const SHOW_MS = 2_400;
export const CAR_MS = 6_000;
export const FAN_MS = 5_000;
const SQUEEZE_MS = 500;
const SPIN_MS = 3_000;
const SHAKE_MS = 1_600;
const DOODLE_MS = 4_000;
const PLANE_GONE_MS = 1_600;
export const YOYO_MS = 2_400;
export const KITE_MS = 6_000;
const BALL8_MS = 1_100;
export const CRANE_MS = 3_200;
export const BUBBLES_MS = 4_000;
export const DRONE_MS = 5_000;
const PET_MS = 2_400;
export const HOOP_MS = 1_500;
/** The car's size on the floor, in room units per model unit (the lounge prop uses the same). */
export const CAR_SCALE = 0.72;
/** Twists to solve the cube again (the same as the lounge's cube). */
export const CUBE_SOLVE = CUBE_CYCLE;
/** Your own plays are spaced at least this far apart (the server allows one a second after a burst). */
const LOCAL_GAP_MS = 400;

/** Words shown with "Show" (picked by the seed, so the room reads the same line). */
export const SHOW_LINES = ["Look at this!", "Check it out!", "Ta-da!", "Mine!", "Isn't it nice?", "New in my pocket!"];
/** What a sketch pad says when it is held up (the drawing itself stays yours; see lobby-paper.ts). */
const PAD_LINES = ["Look what I drew!", "A masterpiece.", "Guess what it is!", "Art!"];

const VERBS: Record<ItemPlay, string> = {
  duck: "Squeeze the duck",
  cube: "Twist the cube",
  car: "Drive the RC car",
  fan: "Switch the fan on",
  paper: "Doodle on the pad",
  plane: "Throw the plane",
  snow: "Shake the snow globe",
  spin: "Spin it",
  yoyo: "Throw the yo-yo",
  kite: "Fly the kite",
  ball8: "Shake the 8-ball",
  crane: "Let the crane flap",
  bubbles: "Blow bubbles",
  drone: "Launch the drone",
  pet: "Pet your pocket pet",
  hoop: "Take a shot",
};
/** What the 8-ball answers, and what the pocket pet says (picked by the seed). */
export const BALL_ANSWERS = [
  "Yes, definitely",
  "Ask again after coffee",
  "Outlook not so good",
  "Signs point to yes",
  "My sources say no",
  "It is certain",
  "Better not tell you now",
  "Ship it",
];
const PET_LINES = ["Yum!", "Purr...", "Again!", "Level up!", "Hi!", "Zzz... huh?"];
/** Whether the shot from `seed` drops in (about three in four). */
export const hoopScores = (seed: string): boolean => chance(`${seed}:hoop`) < 0.75;

/** The prompt's verb for using the item in hand. */
export const itemVerb = (item: Pick<InventoryItemDef, "play" | "verb">): string => item.verb ?? VERBS[item.play];

const pick = <T>(list: readonly T[], seed: string): T => list[Math.floor(chance(seed) * list.length) % list.length]!;

// ---------------------------------------------------------------------------------------------
// What is playing, per person
// ---------------------------------------------------------------------------------------------

type Live = {
  item: InventoryItemId;
  act: ItemAct;
  at: number;
  seed: string;
  n: number | undefined;
  from: Point;
  facing: LobbyFacing;
  room: string;
};
const live = new Map<string, Live>();
const LIVE_MS = Math.max(SHOW_MS, CAR_MS, FAN_MS, DOODLE_MS, KITE_MS, DRONE_MS);

/** The play `sub` has on now, or null once it is over. */
function liveOf(sub: string, now: number): Live | null {
  const entry = live.get(sub);
  if (!entry) return null;
  if (now - entry.at > LIVE_MS) {
    live.delete(sub);
    return null;
  }
  return entry;
}

/** For tests. */
export const liveItem = (sub: string, now = Date.now()) => liveOf(sub, now);
export const resetItems = () => {
  live.clear();
  lastSent = -Infinity;
  sprites.clear();
  cubes.clear();
};

// ---------------------------------------------------------------------------------------------
// Cubes in hand (rubik-cube.ts): one per person, kept between plays
// ---------------------------------------------------------------------------------------------

const cubes = new Map<string, RubikCube>();
/** The cube `sub` holds; yours starts from this browser's count, someone else's solved until they twist. */
export function heldCube(sub: string): RubikCube {
  let cube = cubes.get(sub);
  if (!cube) {
    cube = new RubikCube();
    if (sub === playFrame()?.you) {
      const { seed, twists } = storedTwist("item.cube");
      cube.setTwist(seed, twists);
    }
    cubes.set(sub, cube);
  }
  return cube;
}
/** Your cube, for the inventory panel (before you are in a room it is the one in this browser). */
export const yourCube = (): RubikCube => heldCube(playFrame()?.you ?? "you");

const twistListeners = new Set<() => void>();
/** Calls `listener` after each of your own twists (the panel repaints its preview). */
export function onCubeTwist(listener: () => void): () => void {
  twistListeners.add(listener);
  return () => void twistListeners.delete(listener);
}

// ---------------------------------------------------------------------------------------------
// Sound: one short squeak, synthesised (no files). Sound is a bonus, never a requirement.
// ---------------------------------------------------------------------------------------------

let audio: AudioContext | null = null;
export function squeak(golden = false): void {
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audio ??= new Ctor();
    const ctx = audio;
    if (ctx.state === "suspended") void ctx.resume();
    const t = ctx.currentTime;
    for (const [start, from, to] of [
      [0, 900, 1500],
      [0.11, 1100, 1700],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(golden ? from * 1.25 : from, t + start);
      osc.frequency.exponentialRampToValueAtTime(golden ? to * 1.25 : to, t + start + 0.08);
      gain.gain.setValueAtTime(0.0001, t + start);
      gain.gain.exponentialRampToValueAtTime(0.07, t + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + start + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + start);
      osc.stop(t + start + 0.12);
    }
  } catch {
    // No audio is not an error.
  }
}

// ---------------------------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------------------------

type Play = {
  item: InventoryItemDef;
  act: ItemAct;
  sub: string;
  seed: string;
  n: number | undefined;
  from: Point;
  facing: LobbyFacing;
  room: LobbyRoomDef;
  now: number;
};

/** Above someone's head, where their sayings float. */
const overHead = (p: Point): Point => ({ x: p.x, y: p.y - R * 3.4 });

/** What a play looks and sounds like, here and on every other screen. */
function run(play: Play) {
  const { item, act, sub, seed, n, from, facing, room, now } = play;
  live.set(sub, { item: item.id as InventoryItemId, act, at: now, seed, n, from, facing, room: room.id });
  const key = `${sub}:${seed}`;
  if (act === "show") {
    const line = item.play === "paper" ? pick(PAD_LINES, key) : pick(SHOW_LINES, key);
    say(`${item.emoji} ${line}`, overHead(from), SHOW_MS, now);
    return;
  }
  if (item.lines && item.lines.length > 0) {
    // Pack items (p244) with their own words: the play's motion still runs from `live`.
    if (item.play === "duck") squeak();
    say(pick(item.lines, key), overHead(from), item.play === "ball8" ? 2_800 : 1_800, now);
    return;
  }
  switch (item.play) {
    case "duck":
      squeak(item.id === "golden-duck");
      say(item.id === "golden-duck" ? "🐤 Squeak! ✨" : "🦆 Squeak!", overHead(from), 1_400, now);
      return;
    case "cube": {
      const twists = n ?? 1;
      const cube = heldCube(sub);
      cube.setTwist(seed, twists, now);
      if (cube.solved()) say("🧊 Solved!", overHead(from), 2_400, now);
      else say(`Twist ${twists % CUBE_SOLVE}/${CUBE_SOLVE}`, overHead(from), 1_000, now);
      return;
    }
    case "plane":
      fx.throwPlane?.(room, from, facing, key, now);
      return;
    case "snow":
      say("❄️", overHead(from), 1_400, now);
      return;
    case "ball8":
      say(`🎱 ${pick(BALL_ANSWERS, key)}`, overHead(from), 2_800, now);
      return;
    case "pet":
      say(`💗 ${pick(PET_LINES, key)}`, overHead(from), 1_800, now);
      return;
    case "hoop":
      // The word lands when the ball does.
      say(hoopScores(key) ? "🏀 Swish!" : "🏀 Clank!", overHead(from), 2_200, now);
      return;
    case "car":
    case "fan":
    case "paper":
    case "spin":
    case "yoyo":
    case "kite":
    case "crane":
    case "bubbles":
    case "drone":
      // Their motion is the whole effect (drawn from `live`).
      return;
  }
}

let lastSent = -Infinity;

/**
 * Use (`act` "use") or hold up ("show") the item you carry: it plays here at once and goes to the
 * room. Returns "pad" when using a sketch pad (the page opens the drawing pad), "done" after any
 * other play, or null when nothing happened (no item, not in a room yet, too soon after the last).
 */
export function playCarried(id: string | null | undefined, act: ItemAct, now = Date.now()): "pad" | "done" | null {
  const item = inventoryItem(id);
  const frame = playFrame();
  if (!item || !frame?.self || !frame.you) return null;
  if (now - lastSent < LOCAL_GAP_MS) return null;
  lastSent = now;
  let n: number | undefined;
  let seed = String(now);
  const twist = act === "use" && item.play === "cube";
  if (twist) {
    // Your cube in hand is made from the stored count before it moves on, so the first twist turns too.
    heldCube(frame.you);
    // The cycle's seed travels with the count, so every screen turns the same layer.
    const next = nextCubeTwist("item.cube", now);
    seed = next.seed;
    n = next.twists;
  }
  run({
    item,
    act,
    sub: frame.you,
    seed,
    n,
    from: frame.self,
    facing: frame.facing,
    room: frame.room,
    now,
  });
  if (twist && heldCube(frame.you).solved()) {
    // Your own tally of solves, kept in this browser like the lounge cube's twists.
    writePlay("item.cube.solves", readPlay<number>("item.cube.solves", 0) + 1);
  }
  if (twist) for (const listener of twistListeners) listener();
  sendPlay({ kind: "item", item: item.id, act, seed, ...(n === undefined ? {} : { n }) });
  return act === "use" && item.play === "paper" ? "pad" : "done";
}

/** Someone else's play from `event` (lobby-state.ts). False for your own (it already ran) or an unknown item. */
export function replayItem(room: LobbyRoomDef, event: LobbyItemEvent, you: string | null, now: number): boolean {
  if (event.sub === you) return false;
  const item = inventoryItem(event.item);
  if (!item) return false;
  run({
    item,
    act: event.act,
    sub: event.sub,
    seed: event.seed,
    n: event.n,
    from: { x: event.x, y: event.y },
    facing: event.f,
    room,
    now,
  });
  return true;
}

/** Your cube's solves in this browser, for the panel. */
export const cubeSolves = (): number => readPlay<number>("item.cube.solves", 0);

// ---------------------------------------------------------------------------------------------
// Art: each item in a 24-unit box centred on (0, 0)
// ---------------------------------------------------------------------------------------------

/** A solved cube, for the item's still art (made on first use: rubik-cube.ts sits in an import cycle via world-play.ts). */
let solvedCube: Uint8Array | null = null;

/**
 * Paints `item` in a 24-unit box centred on the origin. `t` is 0..1 through a play (a squeeze, a
 * spin) or 0 at rest. Used for the sprites, the live frames and the panel's previews.
 */
export function paintItem(ctx: Ctx, item: Pick<InventoryItemDef, "id" | "play">, t = 0) {
  const own = PACK_ITEM_ART[item.id];
  if (own) {
    own(ctx, t);
    return;
  }
  const wave = t > 0 ? Math.sin(t * Math.PI) : 0;
  switch (item.play) {
    case "duck":
      paintDuck(ctx, item.id === "golden-duck", wave);
      return;
    case "cube":
      // The live cube in a hand is drawn by `heldCube`; this is the still art (a solved cube).
      drawCubeState(ctx, (solvedCube ??= solvedState()), 0, 0, 22);
      return;
    case "car":
      // Parked at an angle, wheels turned, so it reads as a car at any size.
      ctx.save();
      ctx.rotate(-0.55);
      ctx.scale(0.98, 0.98);
      ctx.translate(-1, 0);
      paintRcCar(ctx, { steer: 0.45, beam: false });
      ctx.restore();
      return;
    case "fan":
      paintFan(ctx, t * TAU * 14, t > 0);
      return;
    case "paper":
      paintPad(ctx, t);
      return;
    case "plane":
      paintPaperPlane(ctx);
      return;
    case "snow":
      paintSnowGlobe(ctx, t);
      return;
    case "spin":
      paintSpinner(ctx, t > 0 ? (1 - (1 - t) ** 3) * TAU * 9 : 0, t > 0 ? 1 - t : 0);
      return;
    case "yoyo":
      paintYoyo(ctx, t * TAU * 8);
      return;
    case "kite":
      paintKite(ctx, t * TAU * 5);
      return;
    case "ball8":
      paintEightBall(ctx, t >= 0.7);
      return;
    case "crane":
      paintCrane(ctx, Math.sin(t * TAU * 5));
      return;
    case "bubbles":
      paintBubbleWand(ctx);
      return;
    case "drone":
      paintDrone(ctx, t * TAU * 40, t === 0 || Math.floor(t * 20) % 2 === 0);
      return;
    case "pet":
      paintPocketPet(ctx, -Math.abs(Math.sin(t * TAU * 3)) * 1.4, t > 0);
      return;
    case "hoop":
      paintHoop(ctx);
      return;
  }
}

// ---------------------------------------------------------------------------------------------
// The item in the hand
// ---------------------------------------------------------------------------------------------

/** The sprite's size in room units, and its pixels across (crisp up to about 6x zoom). */
const SIZE = 12;
const SPRITE_PX = 96;
const sprites = new Map<string, HTMLCanvasElement | null>();

/** The item's art at rest, painted once. Null where there is no canvas (tests, a lost context). */
function spriteOf(item: InventoryItemDef): HTMLCanvasElement | null {
  if (sprites.has(item.id)) return sprites.get(item.id)!;
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (typeof document !== "undefined") {
      canvas = document.createElement("canvas");
      canvas.width = SPRITE_PX;
      canvas.height = SPRITE_PX;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.translate(SPRITE_PX / 2, SPRITE_PX / 2);
        ctx.scale(SPRITE_PX / 24, SPRITE_PX / 24);
        paintItem(ctx, item);
      } else canvas = null;
    }
  } catch {
    canvas = null;
  }
  sprites.set(item.id, canvas);
  return canvas;
}

/** How long a play's own motion runs, for the plays that animate in the hand or around it. */
const MOTION_MS: Partial<Record<ItemPlay, number>> = {
  duck: SQUEEZE_MS,
  spin: SPIN_MS,
  snow: SHAKE_MS,
  fan: FAN_MS,
  paper: DOODLE_MS,
  yoyo: YOYO_MS,
  kite: KITE_MS,
  ball8: BALL8_MS,
  crane: CRANE_MS,
  bubbles: BUBBLES_MS,
  drone: DRONE_MS,
  pet: PET_MS,
  hoop: HOOP_MS,
};
/** Plays that are drawn around the hand, not only in it. */
const AIRBORNE: ReadonlySet<ItemPlay> = new Set(["yoyo", "kite", "crane", "bubbles", "drone", "hoop"]);

/**
 * 0..1 through a play's own motion, or 0 when none runs. Under reduced motion nothing moves, but a
 * play that changes what is there (the kite up, the bubbles out) holds one still frame of it.
 */
function motionOf(entry: Live | null, item: InventoryItemDef, now: number, reduced: boolean): number {
  if (!entry || entry.act !== "use" || entry.item !== item.id) return 0;
  const span = MOTION_MS[item.play] ?? 0;
  const since = now - entry.at;
  if (span === 0 || since >= span) return 0;
  if (reduced) return AIRBORNE.has(item.play) || item.play === "ball8" ? 0.75 : 0;
  return Math.max(0.001, since / span);
}

/** 0 → 1 → 0: up over the first `rise` of the play, down over the last. */
const outAndBack = (t: number, rise = 0.2) => easeInOutCubic(Math.max(0, Math.min(1, t / rise, (1 - t) / rise)));

/**
 * An airborne play around the hand at (x, y), `t` through it, `side` -1 when facing left. Drawn in
 * figure space (feet at the origin), so it follows the person.
 */
function drawAirborne(ctx: Ctx, play: ItemPlay, x: number, y: number, side: number, t: number, seed: string) {
  const at = (px: number, py: number, size: number, paint: () => void) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(size / 24, size / 24);
    paint();
    ctx.restore();
  };
  const string = (tx: number, ty: number) => {
    ctx.strokeStyle = "rgba(240,240,235,0.9)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + tx) / 2 + side * 3, (y + ty) / 2 + 4, tx, ty);
    ctx.stroke();
  };
  switch (play) {
    case "yoyo": {
      // Down, a sleeper at the bottom, back up: twice.
      const k = outAndBack((t * 2) % 1, 0.35);
      // Down to just off the floor, never through it.
      const py = y + k * Math.max(6, -y - 4);
      string(x, py);
      at(x, py, SIZE * 0.8, () => paintYoyo(ctx, t * TAU * 24));
      return;
    }
    case "kite": {
      const k = outAndBack(t, 0.22);
      const sway = Math.sin(t * TAU * 3);
      const px = x + side * k * (R * 2.2 + sway * 5);
      const py = y - k * (R * 3.4 + Math.cos(t * TAU * 4) * 3);
      string(px, py);
      at(px, py, SIZE * (1 + k * 0.7), () => paintKite(ctx, t * TAU * 8));
      return;
    }
    case "crane": {
      const k = outAndBack(t, 0.25);
      const px = x + side * Math.sin(t * TAU) * R * 1.2;
      at(px, y - k * R * 2.6, SIZE, () => {
        ctx.scale(Math.cos(t * TAU) < 0 ? -side : side, 1);
        paintCrane(ctx, Math.sin(t * TAU * 8));
      });
      return;
    }
    case "drone": {
      const k = outAndBack(t, 0.18);
      const a = t * TAU * 2;
      // Off the hand, up, a circle over the head, and home.
      const px = x * (1 - k) + Math.cos(a) * R * 1.8 * k;
      const py = y - k * (R * 3.4 - Math.sin(a) * R * 0.5);
      ctx.fillStyle = `rgba(0,0,0,${0.18 * k})`;
      ctx.beginPath();
      ctx.ellipse(px, 2, 5, 2, 0, 0, TAU);
      ctx.fill();
      at(px, py, SIZE * (1 + 0.25 * k), () => paintDrone(ctx, t * TAU * 60, Math.floor(t * 24) % 2 === 0));
      return;
    }
    case "bubbles": {
      at(x, y, SIZE, () => paintBubbleWand(ctx));
      for (let i = 0; i < 9; i++) {
        // Each bubble leaves the ring in turn, drifts off, rises and pops.
        const age = (t - i * 0.07) * 2.2;
        if (age <= 0 || age >= 1) continue;
        const wobble = Math.sin(age * 9 + i) * 2;
        const px = x + side * (4 + age * (26 + chance(`${seed}:${i}`) * 26));
        const py = y - 3 - age * (14 + chance(`${seed}:y${i}`) * 26) + wobble;
        paintBubble(ctx, px, py, 1.6 + chance(`${seed}:r${i}`) * 2.2 + age, Math.min(1, (1 - age) * 3));
      }
      return;
    }
    case "hoop": {
      at(x, y, SIZE * 1.5, () => paintHoop(ctx, null));
      // The shot: an arc into the rim; a miss bounces off and falls.
      const unit = (SIZE * 1.5) / 24;
      const rim = { x: x + 2.4 * unit, y: y - 5 * unit };
      const start = { x: x - side * 7, y: y + 3 };
      const flight = Math.min(1, t / 0.6);
      let px = start.x + (rim.x - start.x) * flight;
      let py = start.y + (rim.y - start.y) * flight - Math.sin(flight * Math.PI) * R * 1.4;
      if (t > 0.6) {
        const fall = (t - 0.6) / 0.4;
        px = rim.x + (hoopScores(seed) ? 0 : side * fall * 12);
        py = rim.y + fall * fall * 16 - (hoopScores(seed) ? 0 : Math.sin(fall * Math.PI) * 7);
      }
      paintBall(ctx, px, py, 2.6, t * TAU * 2);
      return;
    }
  }
}

/**
 * Draws the item `sub` carries at their hand, in figure space (feet at the origin), after the
 * figure. Held up over the head with a pop while they show it. An RC car out on its lap or a plane
 * just thrown leaves the hand empty for a moment.
 */
export function drawHeldItem(ctx: Ctx, sub: string, carry: string, facing: LobbyFacing, now: number, reduced: boolean) {
  const item = inventoryItem(carry);
  if (!item) return;
  const entry = liveOf(sub, now);
  const playing = entry && entry.item === item.id ? entry : null;
  const since = playing ? now - playing.at : Infinity;
  if (playing?.act === "use" && item.play === "car" && since < CAR_MS) return;
  if (playing?.act === "use" && item.play === "plane" && since < PLANE_GONE_MS) return;
  const side = facing === "left" ? -1 : 1;
  let x = side * (HAND_REST_X + 3);
  let y = HAND_REST_Y - 2;
  let scale = 1;
  if (facing === "up") x = HAND_REST_X + 2;
  if (playing?.act === "show" && since < SHOW_MS) {
    // Up over the head with a pop, held there, then lowered.
    const up = reduced ? 1 : Math.min(1, since / 260, (SHOW_MS - since) / 300);
    const pop = reduced ? 1 : easeOutBack(Math.min(1, since / 380), 2.2);
    x *= 1 - up * 0.8;
    y += (-R * 2.9 - y) * up;
    scale = 1 + 0.6 * pop * up;
  }
  const size = SIZE * scale;
  if (item.play === "cube") {
    // The cube is a real one (rubik-cube.ts): a cached sprite at rest, the layer turning live. The
    // sprite's density ignores the show pop's scale, so the pop does not rebuild it.
    const density = (playFrame()?.scale ?? 2) * (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
    heldCube(sub).draw(ctx, x, y, size * 0.92, now, reduced, density / scale);
    return;
  }
  const t = motionOf(playing, item, now, reduced);
  ctx.save();
  if (t > 0 && AIRBORNE.has(item.play)) {
    drawAirborne(ctx, item.play, x, y, side, t, `${sub}:${playing!.seed}`);
    ctx.restore();
    return;
  }
  ctx.translate(x, y);
  // Shaken side to side.
  if (t > 0 && (item.play === "snow" || (item.play === "ball8" && t < 0.7)))
    ctx.translate(Math.sin(t * TAU * 5) * 1.6, 0);
  if (t > 0) {
    // Mid-play: drawn live for its few seconds at most.
    ctx.scale(size / 24, size / 24);
    paintItem(ctx, item, t);
  } else {
    const sprite = spriteOf(item);
    if (sprite) ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
    else {
      ctx.scale(size / 24, size / 24);
      paintItem(ctx, item);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// On the floor: the RC car's lap and the fan's wind
// ---------------------------------------------------------------------------------------------

const STEP: Record<LobbyFacing, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Where a car started by a play is at `k` (0..1 through `CAR_MS`): out in the facing direction with a
 * seeded swerve, round a loop and back to the hand. Pure, so every screen drives the same lap.
 */
export function carAt(
  from: Point,
  facing: LobbyFacing,
  seed: string,
  k: number,
  walk: LobbyRoomDef["walk"],
): Point & { heading: number } {
  const dir = STEP[facing];
  const reach = 150 + chance(`${seed}:reach`) * 130;
  const swerve = (chance(`${seed}:swerve`) - 0.5) * 2 * 40;
  const side = { x: -dir.y, y: dir.x };
  const at = (u: number) => {
    // u 0..1: out along a curve and back, a loop at the far end.
    const out = Math.sin(u * Math.PI);
    const loop = Math.sin(u * TAU) * swerve;
    return {
      x: Math.min(walk.maxX, Math.max(walk.minX, from.x + dir.x * (16 + out * reach) + side.x * loop)),
      y: Math.min(walk.maxY, Math.max(walk.minY, from.y + R * 0.6 + dir.y * (16 + out * reach) + side.y * loop)),
    };
  };
  const p = at(k);
  const q = at(Math.min(1, k + 0.01));
  return { ...p, heading: Math.atan2(q.y - p.y, q.x - p.x) };
}

type CarSpot = Point & { heading: number };

/** The car at `k` of its lap (from `carAt`), with the marks behind it and its steering. */
function drawCar(ctx: Ctx, path: (k: number) => CarSpot, k: number, moving: boolean) {
  const p = path(k);
  const ahead = path(Math.min(1, k + 0.015));
  const turn = Math.atan2(Math.sin(ahead.heading - p.heading), Math.cos(ahead.heading - p.heading));
  const speed = moving ? Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) : 0;
  const steer = moving ? Math.max(-1, Math.min(1, turn * 6)) : 0;
  if (moving) paintTireMarks(ctx, (back) => (k - back * 0.008 >= 0 ? path(k - back * 0.008) : null), CAR_SCALE);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(p.x + 1, p.y + 2.5, 11 * CAR_SCALE, 6.5 * CAR_SCALE, p.heading, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.heading);
  ctx.scale(CAR_SCALE, CAR_SCALE);
  paintRcCar(ctx, { steer, speed, roll: k * 400 });
  ctx.restore();
}

/** The fan's wind: streaks and a few scraps of paper blowing away from the hand. */
function drawWind(ctx: Ctx, entry: Live, since: number, reduced: boolean) {
  const dir = STEP[entry.facing];
  const side = { x: -dir.y, y: dir.x };
  const fade = Math.min(1, since / 300, (FAN_MS - since) / 500);
  const origin = { x: entry.from.x + dir.x * 14, y: entry.from.y - R * 0.9 + dir.y * 10 };
  ctx.lineCap = "round";
  ctx.strokeStyle = `rgba(220,236,250,${0.55 * fade})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const lane = (i - 3) * 9 + (chance(`${entry.seed}:${i}`) - 0.5) * 6;
    const run = reduced ? 0.5 : (((since / 900 + i / 7) % 1) + 1) % 1;
    const d = 20 + run * 200;
    const spread = lane * (1 + run * 1.5);
    const sx = origin.x + dir.x * d + side.x * spread;
    const sy = origin.y + dir.y * d + side.y * spread;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dir.x * 22, sy + dir.y * 22);
  }
  ctx.stroke();
  // Four scraps of paper tumbling with the wind.
  ctx.fillStyle = `rgba(251,250,244,${0.95 * fade})`;
  for (let i = 0; i < 4; i++) {
    const run = reduced ? 0.4 + i * 0.1 : Math.min(1, (since / FAN_MS) * (1.4 + chance(`${entry.seed}:p${i}`)));
    const d = 30 + run * 240;
    const lane = (chance(`${entry.seed}:l${i}`) - 0.5) * 70 * (0.5 + run);
    const px = origin.x + dir.x * d + side.x * lane;
    const py = origin.y + dir.y * d + side.y * lane + Math.sin(run * 9 + i) * 6;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(reduced ? 0.3 * i : run * 14 + i);
    ctx.fillRect(-2.6, -1.8, 5.2, 3.6);
    ctx.restore();
  }
}

/**
 * Draws the floor effects of plays in `room` (cars on their lap, wind), after the objects and
 * before the people. Nothing runs while no play is on.
 */
export function drawItemFloor(ctx: Ctx, room: Pick<LobbyRoomDef, "id" | "walk">, now: number, reduced: boolean) {
  if (live.size === 0) return;
  for (const [sub, entry] of live) {
    if (!liveOf(sub, now) || entry.room !== room.id || entry.act !== "use") continue;
    const since = now - entry.at;
    const play = inventoryItem(entry.item)?.play;
    if (play === "car" && since < CAR_MS) {
      const k = reduced ? 0.5 : easeInOutCubic(since / CAR_MS);
      drawCar(ctx, (at) => carAt(entry.from, entry.facing, `${sub}:${entry.seed}`, at, room.walk), k, !reduced);
    } else if (play === "fan" && since < FAN_MS) drawWind(ctx, entry, since, reduced);
  }
}
