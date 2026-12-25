import {
  AVATAR_RADIUS,
  heldCardOf,
  inventoryItem,
  type InventoryItemDef,
  type InventoryItemId,
  type ItemAct,
  type ItemPlay,
  type LobbyCardShowEvent,
  type LobbyFacing,
  type LobbyHeldCard,
  type LobbyItemEvent,
  type LobbyRoomDef,
} from "@plaza/contracts";
import type { AnimInput } from "./figure-anim";
import type { FigurePose } from "./figure-draw";
import { turnOf } from "./figure-turn";
import {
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
import { CARD_ITEM, CARD_SHOW_MS, cardToy, HELD_CARD_ID, type HeldCardState, phaseOf } from "./held-card-toy";
import { PACK_ITEM_ART } from "./item-art-packs";
import { TOY_ART } from "./item-art-toys";
import {
  CAR_MS,
  CAR_PLACE,
  carOut,
  type CarView,
  drawCarStill,
  hoopScores,
  MOVES,
  OWN_MOVES,
  planeThrow,
  WORD_AT,
  type Wind,
} from "./item-moves";
import {
  clearStamps,
  type Combo,
  type Ctx,
  hump,
  mix,
  packCombo,
  type Point,
  ramp,
  readCombo,
  Rig,
  SIZE,
  stamp,
  TAU,
  toy,
  type Toy,
} from "./item-rig";
import { click, pluck } from "./item-sound";
import { TOY_VERBS, TOYS, type Wrap } from "./item-toys";
import { easeInOutCubic, easeOutBack, type Spring, spring, stepSpring } from "./procedural";
import { CUBE_CYCLE, drawCubeState, nextCubeTwist, RubikCube, solvedState, storedTwist } from "./rubik-cube";
import type { throwPlane as ThrowPlane } from "./world-fx";
import { chance, heldRepeat, type PlayFrame, playFrame, readPlay, say, sendPlay, writePlay } from "./world-play";

export { CAR_MS, hoopScores };

/**
 * world-fx.ts imports room-art.ts, which would make this module part of an import cycle with it (the wall audit
 * test then paints a room before its decor is registered). lobby-draw.ts, which already imports both, hands the one
 * function in over at load time instead.
 */
export function bindItemFx({ throwPlane }: { throwPlane: typeof ThrowPlane }): void {
  planeThrow.go = (rig) => {
    if (rig.room) throwPlane(rig.room, { x: rig.x + rig.R.x, y: rig.y }, rig.facing, rig.press!.key, rig.now, -rig.R.y);
  };
}

/**
 * Inventory items in the room (contracts lobby-inventory.ts): who carries what, a press here and its
 * replay everywhere else, and the item's place in the drawing of a person. A press runs here at
 * once and is sent as `{kind: "item", item, act, seed, n?}`; everyone else in the room runs the same
 * press through `replayItem` (lobby-state.ts), like props do (prop-relay.ts). No free text travels.
 *
 * How an item moves is its toy (item-moves.ts, item-toys.ts) on that person's rig (item-rig.ts).
 * lobby-draw.ts calls, for each person holding something: `itemFrame` (physics and pose),
 * `poseItem` (into the figure's animation), draws the figure, then `drawHeldItem` at the hands as
 * drawn. What is on the floor (the RC car, the fan's wind) is `drawItemFloor`.
 */

const R = AVATAR_RADIUS;

/** How long an item is held up (a card's show lasts as long: `CARD_SHOW_MS`). */
export const SHOW_MS = 2_400;
/** The car's size on the floor, in room units per model unit (the lounge prop uses the same). */
export const CAR_SCALE = 0.72;
/** Twists to solve the cube again (the same as the lounge's cube). */
export const CUBE_SOLVE = CUBE_CYCLE;
/** Your own presses are at least this far apart (a toy may ask for more, `gap`). */
const LOCAL_GAP_MS = 120;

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
  ...TOY_VERBS,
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
const LIVE_MS = 8_000;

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
  clearStamps();
  rigs.clear();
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

const playListeners = new Set<() => void>();
/** Calls `listener` after each of your own plays (the panel repaints its cube and its bubbles). */
export function onOwnPlay(listener: () => void): () => void {
  playListeners.add(listener);
  return () => void playListeners.delete(listener);
}

/** The cube turns between both hands: they twist against each other, and the whole cube rolls with them. */
const cubeToy = toy<{ twist: Spring }>({
  ms: 1_500,
  gap: 300,
  make: () => ({ twist: spring(0) }),
  onPress: (rig, s) => {
    const n = rig.press!.n ?? 1;
    s.twist.v += n % 2 ? 11 : -11;
    click(rig.loud, 0.55);
    if (n % CUBE_SOLVE === 0) for (let i = 0; i < 4; i++) pluck(rig.loud, 523 * 2 ** (i / 3), 0.7, 0.07);
  },
  step: (rig, s) => void stepSpring(s.twist, 0, 170, 13, rig.dt),
  pose: (rig, s) => {
    const on = rig.on.x;
    const q = s.twist.x;
    rig.put(1, 11, 3.4);
    rig.put(0, -5.4 + Math.abs(q) * 0.8, 0.6 + q * 3.4, on);
    rig.put(1, 5.4 - Math.abs(q) * 0.8, 0.6 - q * 3.4, on);
    rig.look(0, 7, on);
    if ((rig.press?.n ?? 1) % CUBE_SOLVE !== 0) return;
    // Solved: up it goes.
    const up = hump(rig.since, 0.25, 0.5, 1, 1.4) * on;
    rig.put(0, -7, -7, up);
    rig.put(1, 7, -7, up);
    rig.bodyLift = 6 * hump(rig.since, 0.3, 0.45, 0.47, 0.66);
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const x = mix(rig.R.x + rig.dir * 0.3, (rig.L.x + rig.R.x) / 2, on);
    const y = mix(rig.R.y - 5, (rig.L.y + rig.R.y) / 2 - 1.4, on);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.twist.x * 0.22 + rig.swing.x * (1 - on));
    paintHeldCube(ctx, rig, 0, 0, SIZE * (0.92 + 0.25 * on));
    ctx.restore();
    if (on > 0.3) {
      rig.grip(ctx, 0, 2 * on);
      rig.grip(ctx, 1, 2 * on);
    }
  },
});
function paintHeldCube(ctx: Ctx, rig: Rig, x: number, y: number, size: number) {
  // Drawn at its largest, so growing between the hands does not repaint the sprite.
  const density = (playFrame()?.scale ?? 2) * (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / SIZE, size / SIZE);
  heldCube(rig.sub).draw(ctx, 0, 0, SIZE, rig.now, rig.reduced, density * 1.2);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Rigs: one per person holding something
// ---------------------------------------------------------------------------------------------

const toyOf = (item: InventoryItemDef): Toy =>
  item.id === HELD_CARD_ID
    ? cardToy
    : item.play === "cube"
      ? cubeToy
      : (OWN_MOVES[item.id] ?? MOVES[item.play] ?? TOYS[item.play])!;

const rigs = new Map<string, Rig>();
const RIG_FORGET_MS = 60_000;
function rigOf(sub: string, item: InventoryItemDef, now: number): Rig {
  let rig = rigs.get(sub);
  if (!rig || rig.item.id !== item.id) {
    rig = new Rig(sub, item);
    rig.state = toyOf(item).make();
    rigs.set(sub, rig);
    for (const [key, other] of rigs) if (key !== sub && now - other.now > RIG_FORGET_MS) rigs.delete(key);
  }
  return rig;
}
/** For tests. */
export const heldRig = (sub: string): Rig | null => rigs.get(sub) ?? null;
/** The bubbles popped so far on the sheet in your hand (one bit each), for the panel. */
export function yourWrap(): number {
  const rig = rigs.get(playFrame()?.you ?? "");
  return rig?.item.play === "wrap" ? (rig.state as Wrap).mask : 0;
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

/** What a play says over the head, or null (its motion is the whole effect, or its toy speaks for itself). */
function wordsOf({ item, sub, n }: Play, key: string): { text: string; ms: number } | null {
  if (item.lines && item.lines.length > 0)
    return { text: pick(item.lines, key), ms: item.play === "ball8" ? 2_800 : 1_800 };
  switch (item.play) {
    case "duck":
      return { text: item.id === "golden-duck" ? "🐤 Squeak! ✨" : "🦆 Squeak!", ms: 1_200 };
    case "cube": {
      if (heldCube(sub).solved()) return { text: "🧊 Solved!", ms: 2_400 };
      return { text: `Twist ${(n ?? 1) % CUBE_SOLVE}/${CUBE_SOLVE}`, ms: 1_000 };
    }
    case "snow":
      return { text: "❄️", ms: 1_400 };
    case "ball8":
      return { text: `🎱 ${pick(BALL_ANSWERS, key)}`, ms: 2_800 };
    case "pet":
      return { text: `💗 ${pick(PET_LINES, key)}`, ms: 1_600 };
    case "hoop":
      return { text: hoopScores(key) ? "🏀 Swish!" : "🏀 Clank!", ms: 1_800 };
    default:
      return null;
  }
}

/** What a play looks and sounds like, here and on every other screen. */
function run(play: Play) {
  const { item, act, sub, seed, n, from, facing, room, now } = play;
  live.set(sub, { item: item.id as InventoryItemId, act, at: now, seed, n, from, facing, room: room.id });
  const key = `${sub}:${seed}`;
  const rig = rigOf(sub, item, now);
  rig.room = room;
  rig.facing = facing;
  if (rig.now === 0) {
    rig.x = from.x;
    rig.y = from.y;
  }
  rig.loud = loudness(sub, from);
  if (act === "show") {
    rig.shownAt = now;
    rig.until = Math.min(rig.until, now);
    rig.word = null;
    const line = item.play === "paper" ? pick(PAD_LINES, key) : pick(SHOW_LINES, key);
    say(line, overHead(from), SHOW_MS, now);
    return;
  }
  const def = toyOf(item);
  // The bubbles' and the cube's count is their own; everyone else's says how far into a run this is.
  const own = def.count !== undefined || item.play === "cube";
  const running = inRun(rig, def, now);
  rig.combo = own ? { step: running ? rig.combo.step + 1 : 1, level: 1, grade: 1 } : readCombo(n);
  // A run keeps its clock, so the rhythm goes on; only its first press starts one.
  if (rig.press === null || (rig.combo.step === 1 && rig.combo.grade === 1)) {
    rig.start = now;
    rig.origin.x = from.x;
    rig.origin.y = from.y;
    rig.originKey = key;
    rig.originFacing = facing;
  }
  rig.shownAt = -Infinity;
  rig.press = { at: now, n, key, facing };
  rig.until = item.play === "car" ? rig.start + def.ms : now + def.ms;
  if (item.play === "cube") heldCube(sub).setTwist(seed, n ?? 1, now);
  rig.word = null;
  def.onPress?.(rig, rig.state);
  const words = rig.word ? null : wordsOf(play, key);
  if (words) rig.word = { ...words, at: WORD_AT[item.id] ?? 0 };
}

/** Whether a press at `now` goes on from the last one. */
const inRun = (rig: Rig, def: Toy, now: number): boolean =>
  rig.press !== null &&
  (rig.item.play === "car" ? now < rig.until : now - rig.press.at < (def.chain ?? def.ms) && now - rig.press.at >= 0);

/** A run keeps the action button this long after its last press, so whoever or whatever walks by never takes the next one. */
const RUN_KEEP_MS = 1_500;
/** At most this long, for a toy with a slower beat of its own. */
const RUN_KEEP_MAX_MS = 2_000;

/** Whether `sub` is in the middle of playing with what they hold: E and the big button stay with it. */
export function itemRunOn(sub: string, now = Date.now()): boolean {
  const rig = rigs.get(sub);
  if (!rig?.press || live.get(sub)?.act !== "use") return false;
  const age = now - rig.press.at;
  const def = toyOf(rig.item);
  return age >= 0 && age < Math.max(RUN_KEEP_MS, Math.min(RUN_KEEP_MAX_MS, def.chain ?? def.ms));
}

/** The toy in your hand is ready for the next press of a held E: `due` for one with its own beat. */
export function itemDue(now = Date.now()): boolean {
  const rig = rigs.get(playFrame()?.you ?? "");
  return !rig?.press || (toyOf(rig.item).due?.(rig, rig.state, now) ?? now >= rig.until);
}

/** Who plays on a preview stage (look-stage.tsx), out of any room: no sound, and no words over a real room. */
export const STAGE_SUB = "look-stage";

/** Yours is full loud; someone else's is quieter, and gone across a big room. */
function loudness(sub: string, at: Point): number {
  if (sub === STAGE_SUB) return 0;
  const frame = playFrame();
  if (!frame || frame.you === sub) return 1;
  if (!frame.self) return 0;
  return Math.max(0, 0.5 * (1 - Math.hypot(frame.self.x - at.x, frame.self.y - at.y) / 420));
}

let lastSent = -Infinity;

/**
 * Use (`act` "use") or hold up ("show") the item you carry: it plays here at once and goes to the
 * room. Returns "pad" when using a sketch pad (the page opens the drawing pad), "done" after any
 * other play, or null when nothing happened (no item, not in a room yet, too soon after the last).
 */
export function playCarried(
  id: string | null | undefined,
  act: ItemAct,
  now = Date.now(),
  /** The count to send instead of the next one: a bubble tapped in the panel (`popCell`). */
  exact?: number,
): "pad" | "done" | null {
  const frame = playFrame();
  // A card in the hand has one play, holding it up; "use" and "show" both do it.
  if (id === HELD_CARD_ID) return frame?.self && frame.you ? showHeldCard(frame, now) : null;
  const item = inventoryItem(id);
  if (!item || !frame?.self || !frame.you) return null;
  const def = toyOf(item);
  if (now - lastSent < (act === "use" ? (def.gap ?? LOCAL_GAP_MS) : LOCAL_GAP_MS)) return null;
  lastSent = now;
  let n = exact;
  let seed = String(now);
  const twist = act === "use" && item.play === "cube";
  if (twist) {
    // Your cube in hand is made from the stored count before it moves on, so the first twist turns too.
    heldCube(frame.you);
    // The cycle's seed travels with the count, so every screen turns the same layer.
    const next = nextCubeTwist("item.cube", now);
    seed = next.seed;
    n = next.twists;
  } else if (act === "use" && n === undefined) {
    const rig = rigOf(frame.you, item, now);
    if (def.count) n = def.count(rig, rig.state);
    else if (inRun(rig, def, now)) {
      // Judged here, once: what this press counted for goes out with it.
      const { step } = rig.combo;
      const combo: Combo = def.next?.(rig, rig.state, now) ?? { step: step + 1, level: 1, grade: 1 };
      n = packCombo(combo);
    }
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
  if (twist && !heldRepeat() && heldCube(frame.you).solved()) {
    // Your own tally of solves, kept in this browser like the lounge cube's twists.
    writePlay("item.cube.solves", readPlay<number>("item.cube.solves", 0) + 1);
  }
  for (const listener of playListeners) listener();
  sendPlay({ kind: "item", item: item.id, act, seed, ...(n === undefined ? {} : { n }) });
  return act === "use" && item.play === "paper" ? "pad" : "done";
}

/** Holds up the card in your hand: here at once, and to the room as `card_show`. Null when too soon after the last. */
function showHeldCard(frame: PlayFrame, now: number): "done" | null {
  const sub = frame.you!;
  const rig = rigOf(sub, CARD_ITEM, now);
  if (now - rig.shownAt < CARD_SHOW_MS + 100) return null;
  startCardShow(sub, frame.self!, frame.facing, frame.room, now);
  for (const listener of playListeners) listener();
  sendPlay({ kind: "card_show" });
  return "done";
}

function startCardShow(sub: string, from: Point, facing: LobbyFacing, room: LobbyRoomDef, now: number) {
  const rig = rigOf(sub, CARD_ITEM, now);
  rig.room = room;
  rig.facing = facing;
  if (rig.now === 0) {
    rig.x = from.x;
    rig.y = from.y;
  }
  rig.loud = loudness(sub, from);
  rig.shownAt = now;
  click(rig.loud, 0.5);
  pluck(rig.loud, 880, 0.5, 0.05);
}

/** Someone else's card held up (lobby-state.ts). False for your own (it already ran). */
export function replayCardShow(
  room: LobbyRoomDef,
  event: LobbyCardShowEvent,
  you: string | null,
  now: number,
  from: Point,
  facing: LobbyFacing,
): boolean {
  if (event.sub === you) return false;
  startCardShow(event.sub, from, facing, room, now);
  return true;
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

/** Paints `item`'s still art in a 24-unit box centred on the origin: the panel, the packs, the showcase. */
export function paintItem(ctx: Ctx, item: Pick<InventoryItemDef, "id" | "play">) {
  const own = PACK_ITEM_ART[item.id];
  if (own) return own(ctx, 0);
  const still = TOY_ART[item.id];
  if (still) return still(ctx);
  switch (item.play) {
    case "duck":
      return paintDuck(ctx, item.id === "golden-duck");
    case "cube":
      // The live cube in a hand is drawn by `heldCube`; this is the still art (a solved cube).
      return drawCubeState(ctx, (solvedCube ??= solvedState()), 0, 0, 22);
    case "car":
      return drawCarStill(ctx);
    case "fan":
      return paintFan(ctx);
    case "paper":
      return paintPad(ctx);
    case "plane":
      return paintPaperPlane(ctx);
    case "snow":
      return paintSnowGlobe(ctx);
    case "spin":
      return paintSpinner(ctx);
    case "yoyo":
      return paintYoyo(ctx);
    case "kite":
      return paintKite(ctx);
    case "ball8":
      return paintEightBall(ctx);
    case "crane":
      return paintCrane(ctx);
    case "bubbles":
      return paintBubbleWand(ctx);
    case "drone":
      return paintDrone(ctx);
    case "pet":
      return paintPocketPet(ctx);
    case "hoop":
      return paintHoop(ctx);
    default:
      return;
  }
}

// ---------------------------------------------------------------------------------------------
// The item in the hand
// ---------------------------------------------------------------------------------------------

/** Who holds what, where and how they stand this frame. */
export type HeldFrame = {
  sub: string;
  carry: string;
  /** The card in their hand, used when `carry` is `HELD_CARD_ID`. */
  card?: LobbyHeldCard | null;
  x: number;
  y: number;
  /** The way they face; a toy may turn them to the room (`Rig.face`). */
  facing: LobbyFacing;
  walking: boolean;
  /** figure-draw.ts `figureSeed`: the figure's turn is read by it. */
  seed: number;
  now: number;
  reduced: boolean;
};

/** Advances the toy in someone's hand by a frame and works out the pose it wants. Null for an unknown item. */
export function itemFrame(f: HeldFrame): Rig | null {
  const isCard = f.carry === HELD_CARD_ID;
  const printed = isCard ? heldCardOf(f.card) : null;
  const item = isCard ? (printed ? CARD_ITEM : null) : inventoryItem(f.carry);
  if (!item) return null;
  const rig = rigOf(f.sub, item, f.now);
  if (printed) {
    const state = rig.state as HeldCardState;
    state.card = printed.card;
    state.finish = printed.finish;
    state.phase = phaseOf(f.sub);
  }
  const def = toyOf(item);
  rig.facing = f.facing;
  const busy = rig.now > 0 && !f.reduced && (rig.playing || rig.on.x > 0.3 || f.now - rig.shownAt < SHOW_MS);
  rig.face = busy && !f.walking && (def.front !== false || f.now - rig.shownAt < SHOW_MS) ? "down" : null;
  const faced = rig.face ?? f.facing;
  const shown = turnOf(f.seed, faced, f.now, f.reduced)?.shown ?? faced;
  rig.toe = shown === "left" ? -1 : shown === "right" ? 1 : 0;
  rig.back = shown === "up";
  rig.walking = f.walking;
  rig.loud = loudness(f.sub, f);
  rig.tick(f.x, f.y, f.now, f.reduced, def.still === true);
  if (f.reduced && rig.playing) def.hold?.(rig, rig.state);
  def.step?.(rig, rig.state);
  rig.resetPose();
  def.pose(rig, rig.state);
  // A card's toy raises its own arm.
  if (!isCard) showPose(rig);
  const word = rig.word;
  if (word && (f.reduced || rig.since >= word.at)) {
    rig.word = null;
    if (f.sub !== STAGE_SUB) say(word.text, overHead(rig), word.ms, f.now);
  }
  return rig;
}

/** Hands the item's pose to the figure's animation: before `animateFigure`. */
export function poseItem(rig: Rig, input: AnimInput): void {
  input.hands = rig.hands;
  input.lift += rig.bodyLift;
  input.crouch = Math.max(input.crouch, rig.crouch);
  input.turn += rig.turn;
}
/** The parts of the pose the animation does not blend; `rig` null clears them. After `animateFigure`. */
export function poseItemHead(rig: Rig | null, pose: FigurePose): void {
  if (rig) rig.pose = pose;
  pose.over = rig !== null;
  pose.lookX = rig?.lookX ?? 0;
  pose.lookY = rig?.lookY ?? 0;
  pose.tilt = rig?.tilt ?? 0;
  pose.kick = rig?.kick ?? 0;
  pose.maskDown = rig?.maskDown ?? 0;
}

/** 0..1 how far up the item is held, with a pop at the top. */
function shownUp(rig: Rig): number {
  const t = (rig.now - rig.shownAt) / 1000;
  if (t < 0 || t > SHOW_MS / 1000) return 0;
  return rig.reduced ? 1 : ramp(t, 0.1, 0.32) * (1 - ramp(t, SHOW_MS / 1000 - 0.32, SHOW_MS / 1000));
}
function showPose(rig: Rig): void {
  const up = shownUp(rig);
  if (up <= 0) return;
  const t = (rig.now - rig.shownAt) / 1000;
  const h = rig.hands;
  const wave = rig.reduced ? 0 : Math.sin(t * 6) * 0.8;
  // One arm straight up beside the head, the knees dipping first.
  h.rx += ((rig.toe === 0 ? 13.6 : rig.toe * 9) + wave * 0.6 - h.rx) * up;
  h.ry += (-13 - h.ry) * up;
  rig.crouch = Math.max(rig.crouch, 1.8 * hump(t, 0, 0.1, 0.12, 0.26));
  rig.bodyLift += 3 * hump(t, 0.2, 0.32, 0.34, 0.5);
  rig.look(16, -34, up);
}

/**
 * Draws the item in someone's hand, in figure space (feet at the origin), over the figure, or behind
 * it for someone seen from the back (`rig.back`). `lift` is how far off the floor the figure is.
 */
export function drawHeldItem(ctx: Ctx, rig: Rig, lift = 0) {
  rig.lift = lift;
  const up = rig.item.id === HELD_CARD_ID ? 0 : shownUp(rig);
  if (up > 0.02) {
    const t = (rig.now - rig.shownAt) / 1000;
    const pop = rig.reduced ? 1 : easeOutBack(Math.min(1, Math.max(0, (t - 0.16) / 0.34)), 2.4);
    const size = SIZE * (1 + 0.65 * pop * up);
    const x = rig.R.x + rig.dir * (0.4 + 3.4 * up);
    const y = rig.R.y - size * 0.44;
    const rot = rig.reduced ? 0 : Math.sin(t * 6) * 0.07 * up;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (rig.item.play === "cube") paintHeldCube(ctx, rig, 0, 0, size * 0.92);
    else stamp(ctx, `still:${rig.item.id}`, (c) => paintItem(c, rig.item), 0, 0, size);
    ctx.restore();
    rig.grip(ctx, 1, 2.2);
    return;
  }
  ctx.save();
  toyOf(rig.item).draw(ctx, rig, rig.state);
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
function drawCar(ctx: Ctx, path: (k: number) => CarSpot, k: number, steer: number, spin: number, scale: number) {
  const p = path(k);
  const speed = Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
  paintTireMarks(ctx, (back) => (k - back * 0.008 >= 0 ? path(k - back * 0.008) : null), scale);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(p.x + 1, p.y + 2.5, 11 * scale, 6.5 * scale, p.heading + spin, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.heading + spin);
  ctx.scale(scale, scale);
  paintRcCar(ctx, { steer, speed, roll: k * 400 });
  ctx.restore();
}

/** Where the hand puts the car down and picks it up, from the driver's feet. */
const CAR_SPOT = { x: 11, y: 12 } as const;
/** The lap of the car `rig` drives: out of the hand, round, and back to wherever its driver is by then. */
function runCar(ctx: Ctx, rig: Rig, walk: LobbyRoomDef["walk"]) {
  const start = CAR_PLACE * 0.7;
  const total = CAR_MS / 1000 - CAR_PLACE * 0.6 - start;
  const t = (rig.time - start) / total;
  // Off at once, brisk through the middle, braking into the hand.
  const k = Math.min(0.985, mix(t, ramp(t, 0, 1), 0.65));
  const side = rig.originFacing === "left" ? -1 : 1;
  const spot = (u: number): Point => {
    const p = carAt(rig.origin, rig.originFacing, rig.originKey, u, walk);
    const out = ramp(u, 0, 0.1);
    const home = ramp(u, 0.7, 1);
    const x = mix(rig.origin.x + side * CAR_SPOT.x, p.x, out);
    const y = mix(rig.origin.y + CAR_SPOT.y, p.y, out);
    return { x: mix(x, rig.x + rig.dir * CAR_SPOT.x, home), y: mix(y, rig.y + CAR_SPOT.y, home) };
  };
  const path = (u: number): CarSpot => {
    const p = spot(u);
    const q = spot(Math.min(1, u + 0.012));
    return { ...p, heading: Math.atan2(q.y - p.y, q.x - p.x) };
  };
  const here = path(k);
  const ahead = path(Math.min(0.988, k + 0.015));
  const turn = Math.atan2(Math.sin(ahead.heading - here.heading), Math.cos(ahead.heading - here.heading));
  const view = rig.state as CarView;
  view.x = here.x - rig.x;
  view.y = here.y - rig.y;
  view.steer += (Math.max(-1, Math.min(1, turn * 6)) - view.steer) * (1 - Math.exp(-rig.dt / 0.08));
  // Pressed again on the way: one full spin.
  const spin = rig.combo.step > 1 ? TAU * easeInOutCubic(rig.since / 0.75) : 0;
  const scale = mix(SIZE / 24, CAR_SCALE, ramp(t, 0, 0.06) * (1 - ramp(t, 0.94, 1)));
  drawCar(ctx, path, k, view.steer, spin % TAU, scale);
}

/** The wind from a hand: streaks and a few scraps of paper, as strong as the blades are fast (`power` 0..1). */
function drawWind(ctx: Ctx, rig: Rig, power: number) {
  const dir = STEP[rig.facing];
  const side = { x: -dir.y, y: dir.x };
  const fade = Math.min(1, power * 1.6);
  const origin = { x: rig.x + rig.R.x * 0.6 + dir.x * 10, y: rig.y - R * 0.3 + dir.y * 14 };
  const t = rig.now / 1000;
  ctx.lineCap = "round";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const lane = (i - 3) * 9 + (chance(`${rig.sub}:${i}`) - 0.5) * 6;
    const along = (t * (0.7 + power * 0.7) + i * 0.37) % 1;
    const d = 12 + along * 190;
    const spread = lane * (1 + along * 1.5) + Math.sin(t * 3 + i + along * 5) * 3;
    const sx = origin.x + dir.x * d + side.x * spread;
    const sy = origin.y + dir.y * d + side.y * spread;
    // Each streak fades in at the blades and out at the end of its reach.
    ctx.strokeStyle = `rgba(220,236,250,${(0.6 * fade * Math.sin(along * Math.PI)).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dir.x * (10 + 16 * power), sy + dir.y * (10 + 16 * power));
    ctx.stroke();
  }
  if (power < 0.35) return;
  for (let i = 0; i < 5; i++) {
    const own = 0.32 + chance(`${rig.sub}:p${i}`) * 0.2;
    const along = (t * own + chance(`${rig.sub}:q${i}`)) % 1;
    const d = 20 + along * 220;
    const lane = (chance(`${rig.sub}:l${i}`) - 0.5) * 70 * (0.5 + along);
    ctx.fillStyle = `rgba(251,250,244,${(0.95 * fade * Math.min(1, along * 8, (1 - along) * 4)).toFixed(3)})`;
    ctx.save();
    ctx.translate(
      origin.x + dir.x * d + side.x * lane,
      origin.y + dir.y * d + side.y * lane + Math.sin(along * 9 + i) * 6,
    );
    ctx.rotate(along * 14 + i);
    ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(along * 20 + i)));
    ctx.fillRect(-2.6, -1.8, 5.2, 3.6);
    ctx.restore();
  }
}

/**
 * Draws the floor effects of plays in `room` (cars on their lap, wind), after the objects and
 * before the people. Nothing runs while no play is on.
 */
export function drawItemFloor(ctx: Ctx, room: Pick<LobbyRoomDef, "id" | "walk">, now: number) {
  for (const rig of rigs.values()) {
    // Put away, seated or gone: nobody has drawn them lately.
    if (rig.room?.id !== room.id || rig.reduced || now - rig.now > 400) continue;
    if (rig.item.play === "car") {
      if (carOut(rig)) runCar(ctx, rig, room.walk);
    } else if (rig.item.play === "fan") {
      const { spin } = rig.state as Wind;
      if (spin.speed > 6 && rig.press) drawWind(ctx, rig, Math.min(1, spin.speed / 48));
    }
  }
}
