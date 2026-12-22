import type { RoomObject } from "@plaza/contracts";
import { arcade } from "./arcade-bridge";
import { feedBirds, feedPond, feedTank } from "./critters";
import { drawCafeTank } from "./aquarium";
import { canvasFont } from "./lobby-font";
import { boardFeed } from "./boards/board-feed";
import { badgeLabel } from "./boards/inbox-format";
import { PhotoBoothPanel } from "./world-photo-booth";
import { clockSaying, drawAnalogClock, drawDigitalClock, wishTime } from "./world-clocks";
import { burst, personalBest, reveal, throwPlane } from "./world-fx";
import { TV_CHANNELS as CHANNELS } from "./watch-draw";
import {
  chance,
  foundFeat,
  foundSecret,
  localDay,
  markUse,
  over,
  playFrame,
  readPlay,
  say,
  sendPlay,
  sinceUse,
  stepFeat,
  switched,
  writePlay,
} from "./world-play";
import * as gadgets from "./world-gadgets";
import { rcCarAt } from "./world-gadgets";
import { CUBE_CYCLE, nextCubeTwist, RubikCube, storedTwist } from "./rubik-cube";
import { registerObjectHandler, type ObjectHandler, type ObjectRunContext } from "./world-objects";
import { registerPropReplay, type PropPlay } from "./prop-relay";
import {
  deskRadio,
  deskRadioLine,
  deskRadioVerb,
  jukeboxNow,
  jukeboxPaused,
  jukeboxVerb,
  pressDeskRadio,
  pressJukebox,
} from "./radio-pause";

/**
 * The playful objects of v2.33, by `kind:bind`: what E or a tap does, the verb on the button, and
 * what moves on them every frame (their still art is in room-art-props.ts). The switches, gym kit
 * and game tables are server objects everyone sees (see lobby-objects.ts). The rest run here at
 * once and are shared (contracts lobby-props.ts): a play sends a `prop` event with its seed, and
 * everyone else in the room replays the same effect from `propReplays` (the same plane flight,
 * squeak, dart or city). Only what is yours alone stays private: the mail, the pretend TV
 * channels, the radio "only for you", the labels you read. World-objects.ts calls
 * `registerPropHandlers` once.
 *
 * Secrets are listed in docs/lobby-design.md for maintainers; the page only says secrets exist.
 */

type Key = Parameters<typeof registerObjectHandler>[0];
type Draw = NonNullable<ObjectHandler["draw"]>;

const reduced = () => playFrame()?.reducedMotion ?? false;
/** Animation time: frozen under reduced motion. */
const anim = (now: number) => (reduced() ? 0 : now);
const you = () => playFrame()?.you ?? "anon";
/** Running effect of a server object (a treadmill in use) as 0..1 progress, or null. */
function running(object: RoomObject, now: number, busyMs: number): number | null {
  const use = playFrame()?.objects?.get(object.id);
  if (!use || use.until <= now) return null;
  return Math.min(1, Math.max(0, 1 - (use.until - now) / busyMs));
}

/** How hard the room's nearest running desk fan blows on `object`, 0..1 (by its rotor speed). */
function fanNear(object: RoomObject, now: number): number {
  let best = 0;
  for (const other of playFrame()?.room.objects ?? []) {
    if (other.bind !== "fan") continue;
    const d = Math.hypot(other.x - object.x, other.y - object.y);
    if (d < 160) best = Math.max(best, gadgets.fanPower(other.id) * (1 - d / 160));
  }
  void now;
  return best;
}

const since = sinceUse;
const start = markUse;

/** Uses within a window, for combos (three arcade presses in six seconds). */
const presses = new Map<string, number[]>();
function combo(id: string, now: number, count: number, windowMs: number): boolean {
  const list = (presses.get(id) ?? []).filter((at) => now - at < windowMs);
  list.push(now);
  presses.set(id, list);
  if (list.length < count) return false;
  presses.set(id, []);
  return true;
}

const text = (
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  weight = 700,
) => {
  ctx.font = canvasFont(playFrame()?.font ?? "sans-serif", size, weight);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
};

const pick = <T>(list: readonly T[], seed: string): T => list[Math.floor(chance(seed) * list.length) % list.length]!;

// ---------------------------------------------------------------------------------------------
// Tables of words (no free text: everything said is from here)
// ---------------------------------------------------------------------------------------------

export const TIPS = [
  "Stand up and stretch every hour.",
  "Drink a glass of water before your next coffee.",
  "Name your focus block before you start it.",
  "Tidy one thing on your desk today.",
  "Say thanks to someone who helped you this week.",
  "Look 20 metres away for 20 seconds.",
  "Close the tabs you will not read.",
  "Write tomorrow's first task before you leave.",
];
const MAIL = [
  "A postcard from the warehouse: all racks accounted for.",
  "A note: someone left biscuits in the pantry.",
  "A flyer: Friday's training starts at 2.",
  "A letter for 'whoever waters the planter'. Thank you!",
  "Nothing but a lost button. Odd.",
  "A coupon: one free smile at the cafe.",
];
const FERN = [
  "The fern rustles happily.",
  "The fern leans towards you.",
  "The fern seems to listen.",
  "The fern looks greener.",
  "The fern says nothing, politely.",
];
const DIRECTIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const CITIES = ["Jakarta", "Surabaya", "Medan", "Makassar", "Tokyo", "Lagos", "Lima", "Oslo", "Cairo", "Perth"];

// ---------------------------------------------------------------------------------------------
// Live drawing on the objects
// ---------------------------------------------------------------------------------------------

const drawFan: Draw = gadgets.drawFan;

const drawLightSwitch: Draw = gadgets.drawLightSwitch;

const drawTreadmill: Draw = (ctx, o, now) => gadgets.drawTreadmill(ctx, o, now, running(o, now, 8_000) !== null);

const drawPunchbag: Draw = (ctx, o, now) => gadgets.drawPunchbag(ctx, o, now, running(o, now, 8_000) !== null);

const drawPingpong: Draw = (ctx, o, now) => gadgets.drawPingpong(ctx, o, now, running(o, now, 8_000) !== null);

const drawFoosball: Draw = (ctx, o, now) => gadgets.drawFoosball(ctx, o, now, running(o, now, 8_000) !== null);

/** The arcade cabinet's screen: an attract mode, and fireworks after the secret combo. */
const drawArcade: Draw = (ctx, o, now) => {
  const t = anim(now);
  const sx = o.x + 6;
  const sy = o.y + 8;
  const sw = 32;
  const sh = 26;
  ctx.fillStyle = "#0c0c22";
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 6; i++) ctx.fillRect(sx + ((i * 13 + t / 60) % sw), sy + ((i * 7) % sh), 1, 1);
  const invader = sx + 4 + ((Math.floor(t / 400) * 3) % (sw - 10));
  ctx.fillStyle = "#3fb68b";
  ctx.fillRect(invader, sy + 6, 6, 3);
  ctx.fillRect(invader + 1, sy + 9, 1, 2);
  ctx.fillRect(invader + 4, sy + 9, 1, 2);
  if (since(o.id, now) < 4_000) {
    text(ctx, "HI-SCORE!", sx + sw / 2, sy + sh - 6, 5, Math.floor(t / 150) % 2 ? "#f2d06b" : "#e5533d");
  } else if (Math.floor(t / 600) % 2 === 0) {
    text(ctx, "INSERT COIN", sx + sw / 2, sy + sh - 5, 4, "#f2d06b");
  }
};

const drawJukebox: Draw = (ctx, o, now) => gadgets.drawJukebox(ctx, o, now, jukeboxPaused());

type Dart = { dx: number; dy: number; at: number };
/** The last dart thrown at each board this visit, by anyone in the room (yours or a replay). */
const darts = new Map<string, Dart>();
const drawDartboard: Draw = (ctx, o, now) =>
  gadgets.drawDart(ctx, o, darts.get(o.id) ?? readPlay<Dart | null>("dart", null), now);

const drawPhotoBooth: Draw = gadgets.drawPhotoBooth;

/** Twists in a scramble-and-solve cycle of the lounge cube (rubik-cube.ts). */
const RUBIK_SOLVE = CUBE_CYCLE;
/** Feeds (fish, birds) that earn a feat. */
const FEEDS = 5;
/** A paper plane this far is a long haul (the farthest throw is about 620). */
const LONG_FLIGHT = 500;

/** Remembers which of the wish minutes you checked a clock at; all three is the Clockwork feat. */
function noteWishTime(at: Date, where: { x: number; y: number }, now: number) {
  const minute = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
  const seen = readPlay<string[]>("wishes", []);
  if (!seen.includes(minute)) {
    seen.push(minute);
    writePlay("wishes", seen);
  }
  if (seen.length >= 3) foundFeat("clockwork", where, now);
}
/**
 * The lounge cube as last twisted by anyone in the room (you, or a replay). Before anyone twists it
 * this visit it shows your own cube from this browser.
 */
const rubiks = new Map<string, RubikCube>();
function rubikOf(id: string): RubikCube {
  let cube = rubiks.get(id);
  if (!cube) {
    cube = new RubikCube();
    const { seed, twists } = storedTwist("rubik");
    cube.setTwist(seed, twists);
    rubiks.set(id, cube);
  }
  return cube;
}
/** Device pixels per room unit this frame, for the cube's sprite. */
const pixelsPerUnit = () =>
  (playFrame()?.scale ?? 2) * (typeof window === "undefined" ? 1 : Math.min(3, window.devicePixelRatio || 1));
const drawRubik: Draw = (ctx, o, now) =>
  rubikOf(o.id).draw(ctx, o.x + o.w / 2, o.y + o.h / 2 - 1, o.h * 0.95, now, reduced(), pixelsPerUnit());

/** The RC car: parked at the mat's corner, or driving its loop for six seconds after a use. */
/** The RC car drives its rounded loop (world-gadgets.ts). */
export { rcCarAt };
const drawRcCar: Draw = gadgets.drawRcCar;

const drawBook: Draw = (ctx, o, now) => {
  const open = since(o.id, now) < 20_000;
  if (!open) return;
  // The shelf beside the book swings open a crack and a warm light spills out.
  const glow = reduced() ? 0.5 : 0.4 + Math.sin(now / 300) * 0.1;
  ctx.fillStyle = `rgba(255,214,120,${glow})`;
  ctx.fillRect(o.x + 12, o.y - 22, 26, 62);
  ctx.strokeStyle = "rgba(255,214,120,0.9)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(o.x + 12, o.y - 22, 26, 62);
  ctx.fillStyle = `rgba(255,230,150,${glow * 0.5})`;
  ctx.beginPath();
  ctx.moveTo(o.x + 12, o.y + 40);
  ctx.lineTo(o.x + 38, o.y + 40);
  ctx.lineTo(o.x + 70, o.y + 130);
  ctx.lineTo(o.x - 20, o.y + 130);
  ctx.closePath();
  ctx.fill();
};

const drawGlobe: Draw = gadgets.drawGlobe;

/** The host's unread inbox count, or null when the host serves no inbox here. */
const inboxUnread = (): number | null => {
  const slot = boardFeed.read("inbox");
  return slot.status === "off" ? null : (slot.data?.unread ?? 0);
};

/** A red count badge over the top-right corner of `o`, drawn in the moving layer. */
function drawInboxBadge(ctx: CanvasRenderingContext2D, o: RoomObject, count: number) {
  const label = badgeLabel(count);
  if (!label) return;
  const r = label.length > 1 ? 8 : 6;
  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.arc(o.x + o.w, o.y, r, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, label, o.x + o.w, o.y + 0.5, label.length > 2 ? 5 : 7, "#ffffff");
}

const drawMailbox: Draw = (ctx, o, now) => {
  const unread = inboxUnread();
  if (unread !== null) {
    // The host's mail: the flag is up while there is unread mail, with its count on top.
    gadgets.drawMailFlag(ctx, o, unread > 0, now);
    drawInboxBadge(ctx, o, unread);
    return;
  }
  // The red flag is up until you check today's mail.
  gadgets.drawMailFlag(ctx, o, readPlay<string>("mail", "") !== localDay(now), now);
};

const drawInboxTray: Draw = (ctx, o) => {
  const unread = inboxUnread();
  if (unread !== null) drawInboxBadge(ctx, o, unread);
};

/** Opens the Inbox panel when the host serves one; true when it did. */
function openInbox({ openTool }: ObjectRunContext): boolean {
  if (inboxUnread() === null) return false;
  openTool("inbox");
  return true;
}

const drawPainting: Draw = (ctx, o, now) => {
  const shown = now - reveal.painting;
  if (shown > 8_000) return;
  ctx.globalAlpha = Math.min(1, shown / 600, (8_000 - shown) / 600);
  text(ctx, "terima kasih ♥", o.x + o.w / 2, o.y + o.h - 8, 6, "#8a5a2b", 600);
  ctx.globalAlpha = 1;
};

const drawTips: Draw = (ctx, o, now) => {
  const tip = TIPS[Math.floor(Date.parse(`${localDay(now)}T00:00:00Z`) / 86_400_000) % TIPS.length]!;
  text(ctx, "TIP", o.x + 10, o.y + 8, 5, "#2d3557");
  text(ctx, tip.length > 26 ? `${tip.slice(0, 25)}…` : tip, o.x + o.w / 2 + 4, o.y + o.h - 9, 4.2, "#2d3557", 600);
};

const drawPiggy: Draw = gadgets.drawCoin;

/** The planter's three herbs: taller with every day watered (up to five), drooping and brown after two dry days. */
type Garden = { days: string[] };
export function plantState(garden: Garden, today: string): { stage: number; wilted: boolean } {
  const days = new Set(garden.days);
  const last = garden.days.length > 0 ? garden.days[garden.days.length - 1]! : null;
  const dry = last
    ? Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000)
    : Infinity;
  // A long dry spell costs a stage every three days past the second.
  const lost = dry > 2 && Number.isFinite(dry) ? Math.floor((dry - 2) / 3) : 0;
  return { stage: Math.max(0, Math.min(5, days.size) - lost), wilted: dry > 2 };
}
const drawPlanter: Draw = (ctx, o, now) => {
  const { stage, wilted } = plantState(readPlay<Garden>("planter", { days: [] }), localDay(now));
  gadgets.drawHerbs(ctx, o, stage, wilted, now);
  const drip = since(o.id, now);
  if (drip < 1_600) {
    // Water from the can: drops falling with gravity onto the soil.
    ctx.fillStyle = "#7cc4ea";
    for (let i = 0; i < 4; i++) {
      const k = (((drip / 520 + i * 0.27) % 1) + 1) % 1;
      ctx.beginPath();
      ctx.ellipse(o.x + 30 + i * 18, o.y - 10 + k * k * 26, 1, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

const drawDuck: Draw = gadgets.drawDuck;

/** The vane turns once every ten minutes with a little gusting: north lines up for about 20 s a turn. */
export const vaneAngle = (now: number): number => ((now / 600_000) % 1) * Math.PI * 2 + Math.sin(now / 7_000) * 0.08;
const drawVane: Draw = (ctx, o, now) => {
  gadgets.drawVane(ctx, o, vaneAngle(reduced() ? 0 : now), now);
  text(ctx, "N", o.x + o.w / 2, o.y + 2, 5, "#c81e2c");
};

const drawFern: Draw = (ctx, o, now) => gadgets.drawFern(ctx, o, now, fanNear(o, now));

const drawLavaLamp: Draw = gadgets.drawLavaLamp;

const drawNewton: Draw = gadgets.drawNewton;

const drawSpinner: Draw = gadgets.drawSpinner;

const drawCalendar: Draw = (ctx, o, now) => {
  const d = new Date(now);
  text(ctx, String(d.getDate()), o.x + o.w / 2, o.y + o.h * 0.68, 7, "#2b2b33");
};

/** The hallway's wall calendar: the month on its red band and today's date, from the device's clock. */
const drawWallCalendar: Draw = (ctx, o, now) => {
  const d = new Date(now);
  text(ctx, d.toLocaleDateString("en", { month: "short" }).toUpperCase(), o.x + o.w / 2, o.y + o.h * 0.2, 6, "#ffffff");
  text(ctx, String(d.getDate()), o.x + o.w / 2, o.y + o.h * 0.64, 14, "#2b2b33");
};

/** Both calendars open the Calendar panel (the same as Apps > Calendar). */
const calendarHandler = (draw: Draw): ObjectHandler => ({
  verb: () => "Open the calendar",
  run: ({ openTool }) => openTool("calendar"),
  draw,
});

const drawSnowGlobe: Draw = gadgets.drawSnowGlobe;

const drawRadio: Draw = (ctx, o, now) => {
  const state = deskRadio();
  gadgets.drawRadio(ctx, o, state !== "off", now, state === "paused");
};

/** The mini plant needs light: upright in a lit room, drooping with the lights off. */
const drawMiniPlant: Draw = (ctx, o, now) => {
  const lights = playFrame()?.room.objects.find((object) => object.bind === "lights");
  gadgets.drawMiniPlant(ctx, o, lights ? switched(lights.id, now) : false, now);
};

// ---------------------------------------------------------------------------------------------
// What using them does
// ---------------------------------------------------------------------------------------------

type Run = (context: ObjectRunContext, now: number) => void;

/** Tells the room you played with `object` (lobby-props.ts); others replay it from `seed` and `n`. */
function share(object: RoomObject, seed: string, n?: number) {
  sendPlay({ kind: "prop", object: object.id, seed, ...(n === undefined ? {} : { n }) });
}

/** The arcade's score for a play by `sub` with `seed`, and the fireworks of the secret combo. */
function showArcade(object: RoomObject, sub: string, seed: string, combo: boolean, now: number) {
  say(`🕹️ Score ${Math.floor(chance(`${sub}:${seed}`) * 9000) + 1000}`, over(object), 1_800, now);
  if (!combo) return;
  start(object.id, now);
  burst(over(object), now, 30);
}

/** A round of the arcade game starts: three in six seconds is the secret combo (fireworks, a feat, for the room). */
function playArcade(object: RoomObject, now = Date.now()) {
  if (!combo(object.id, now, 3, 6_000)) return;
  showArcade(object, you(), String(now), true, now);
  share(object, String(now), 1);
  foundSecret("arcade-combo", over(object), now);
}

/** A round ends: your score floats over the cabinet. */
function finishArcade(object: RoomObject, score: number, now = Date.now()) {
  say(`🕹️ Score ${score}`, over(object), 2_400, now);
}

/** Where a dart thrown by `sub` with `seed` lands (stuck in the board for everyone) and what it scores. */
function showDart(object: RoomObject, sub: string, seed: string, now: number): boolean {
  const key = `${sub}:${seed}`;
  const bull = chance(key) < 0.125;
  const a = chance(`${key}:a`) * Math.PI * 2;
  const r = bull ? 0 : 4 + chance(`${key}:r`) * 12;
  darts.set(object.id, { dx: Math.cos(a) * r, dy: Math.sin(a) * r, at: now });
  const score = bull ? 50 : Math.max(1, Math.round(20 - r));
  say(bull ? "🎯 Bullseye!" : `🎯 ${score}`, over(object), 2_000, now);
  return bull;
}

const runDarts: Run = ({ object }, now) => {
  const seed = String(Math.floor(now / 1000));
  const bull = showDart(object, you(), seed, now);
  writePlay("dart", darts.get(object.id));
  share(object, seed);
  if (bull) foundSecret("bullseye", over(object), now);
};

/**
 * Twist `twists` of the cycle from `seed` (yours, or whoever twisted it): the layer turns on the
 * table and the saying reads the model. Returns whether the cube is solved now.
 */
function showTwist(object: RoomObject, seed: string, twists: number, now: number): boolean {
  start(object.id, now);
  const cube = rubikOf(object.id);
  cube.setTwist(seed, twists, now);
  const solved = twists > 0 && cube.solved();
  if (solved) say("🧊 Solved!", over(object), 2_400, now);
  else say(`Twist ${twists % RUBIK_SOLVE}/${RUBIK_SOLVE}`, over(object), 1_000, now);
  return solved;
}

const runRubik: Run = ({ object }, now) => {
  rubikOf(object.id); // From the stored count, before it moves on.
  const { seed, twists } = nextCubeTwist("rubik", now);
  const solved = showTwist(object, seed, twists, now);
  share(object, seed, twists);
  if (solved) foundSecret("rubik-solved", over(object), now);
};

/** The remote flips through the pretend channels for you alone: off, 1 to 5, off. A video for the room shows over them. */
const runRemote: Run = ({ object, room }, now) => {
  const tv = room.objects.find((candidate) => candidate.kind === "tv") ?? object;
  const on = readPlay<boolean>("tvOn", false);
  const channel = on ? readPlay<number>("tvChannel", 0) + 1 : 0;
  if (channel >= CHANNELS.length) {
    writePlay("tvOn", false);
    return say("📺 Off.", over(tv), 1_400, now);
  }
  writePlay("tvOn", true);
  writePlay("tvChannel", channel);
  say(`📺 ${channel + 1}: ${CHANNELS[channel]}`, over(tv), 1_800, now);
};

/** A coin dropped in: `coins` in the piggy now (ten fills it). */
function showCoin(object: RoomObject, coins: number, now: number) {
  start(object.id, now);
  if (coins >= 10) say("🐷 Oink! The piggy is full.", over(object), 2_400, now);
  else say(`🪙 ${coins}/10`, over(object), 1_200, now);
}

const runPiggy: Run = ({ object }, now) => {
  // The coins are capped: the piggy is full at ten and starts again.
  const coins = readPlay<number>("piggy", 0) + 1;
  writePlay("piggy", coins >= 10 ? 0 : coins);
  showCoin(object, coins, now);
  share(object, String(now), Math.min(coins, 10));
  if (coins >= 10) foundSecret("piggy-full", over(object), now);
};

const runPlanter: Run = ({ object }, now) => {
  const garden = readPlay<Garden>("planter", { days: [] });
  const today = localDay(now);
  if (garden.days[garden.days.length - 1] === today) return say("🌱 Already watered today.", over(object), 1_800, now);
  const days = [...garden.days, today].slice(-30);
  writePlay("planter", { days });
  const { stage } = plantState({ days }, today);
  showWatered(object, stage, now);
  share(object, today.replaceAll("-", ""), stage);
  if (stage >= 5) foundFeat("full-bloom", over(object), now);
};

/** Water from the can, and how far the herbs have grown (`stage` of five). */
function showWatered(object: RoomObject, stage: number, now: number) {
  start(object.id, now);
  say(stage >= 5 ? "🌼 In full bloom!" : `💧 Watered. Growth ${stage}/5`, over(object), 2_000, now);
}

const runPlanes: Run = ({ object, room }, now) => {
  const frame = playFrame();
  if (!frame?.self) return;
  const { distance } = throwPlane(room, frame.self, frame.facing, `${you()}:${now}`, now);
  // Others see the same flight: the same seed, from where the server says you stand and face.
  share(object, String(now));
  const record = personalBest("planeBest", distance);
  say(record ? `✈️ ${distance} — new record!` : `✈️ ${distance}`, over(object), 2_200, now);
  if (distance >= LONG_FLIGHT) foundFeat("long-flight", over(object), now);
};

/** Water and pellets for the cafe tank, the pond and the bird feeder: what everyone sees of a feed. */
const FEEDS_SHOWN: Record<string, { words: string; feed: (object: RoomObject, now: number) => void }> = {
  fishtank: { words: "🐠 Dinner time!", feed: (_object, now) => feedTank(now) },
  pondfeed: { words: "🐟 Pellets in!", feed: (object, now) => feedPond({ x: object.x - 50, y: object.y + 30 }, now) },
  feeder: { words: "🐦 Seeds out!", feed: (_object, now) => feedBirds(now) },
};
function showFeed(object: RoomObject, now: number) {
  const shown = object.bind ? FEEDS_SHOWN[object.bind] : undefined;
  if (!shown) return;
  start(object.id, now);
  shown.feed(object, now);
  say(shown.words, over(object), 1_600, now);
}

/** Just the object's own motion (the RC car's lap, the cradle's swing, the snow). */
function showMotion({ object, now }: PropPlay) {
  start(object.id, now);
}
function showSaying(words: (play: PropPlay) => string, ms = 2_000, moves = true) {
  return (play: PropPlay) => {
    if (moves) start(play.object.id, play.now);
    say(words(play), over(play.object), ms, play.now);
  };
}

/**
 * What everyone else in the room sees when someone plays with a prop, by `kind:bind` (prop-relay.ts).
 * The words come from the same tables, the outcome from the same seed, so it matches their screen.
 * Built inside a function for the same import-cycle reason as `propHandlers`.
 */
export const propReplays = (): Record<string, (play: PropPlay) => void> => ({
  "prop:arcade": ({ object, sub, seed, n, now }) => showArcade(object, sub, seed, n === 1, now),
  "prop:dartboard": ({ object, sub, seed, now }) => void showDart(object, sub, seed, now),
  "prop:rubik": ({ object, seed, n, now }) => void showTwist(object, seed, n ?? 1, now),
  "prop:piggy": ({ object, n, now }) => showCoin(object, n ?? 1, now),
  "prop:planter": ({ object, n, now }) => showWatered(object, n ?? 1, now),
  "prop:planes": ({ room, sub, seed, from, facing, now }) => void throwPlane(room, from, facing, `${sub}:${seed}`, now),
  "prop:fishtank": ({ object, now }) => showFeed(object, now),
  "prop:pondfeed": ({ object, now }) => showFeed(object, now),
  "prop:feeder": ({ object, now }) => showFeed(object, now),
  "prop:rccar": showMotion,
  "prop:newton": showMotion,
  "prop:spinner": showMotion,
  "prop:snowglobe": showMotion,
  "prop:book": showSaying(() => "📕 Click. Something moved…", 2_400),
  "prop:duck": showSaying(() => "🦆 Squeak!", 1_400),
  "prop:gnome": showSaying(() => "🧙 …it winked.", 2_000, false),
  "prop:globe": showSaying(({ sub, seed }) => `🌍 It stops on ${pick(CITIES, `${sub}:${seed}`)}`, 2_200),
  "prop:fern": showSaying(({ seed }) => `🌿 ${pick(FERN, seed)}`),
});

const sayAt =
  (words: (object: RoomObject, now: number) => string, ms = 2_400): Run =>
  ({ object }, now) =>
    say(words(object, now), over(object), ms, now);

/** A toy's own motion here, shared with the room. */
function motion(object: RoomObject, now: number) {
  start(object.id, now);
  share(object, String(now));
}

/** Handlers by key. Built inside a function: the import cycle with world-objects.ts may call it before this module's top level ran. */
function propHandlers(): [Key, ObjectHandler][] {
  arcade.set({ play: (o) => playArcade(o), finish: (o, score) => finishArcade(o, score), draw: drawArcade });
  const local = (verb: string, run: Run, draw?: Draw): ObjectHandler => ({
    verb: () => verb,
    run: (context) => run(context, Date.now()),
    draw,
  });
  const toggle = (on: string, off: string, draw?: Draw): ObjectHandler => ({
    verb: (object) => (switched(object.id) ? off : on),
    draw,
  });
  return [
    [
      "clock",
      {
        verb: () => "Check the time",
        run: ({ object }) => {
          const now = Date.now();
          const at = new Date(now);
          say(clockSaying(at), over(object), 4_000, now);
          if (wishTime(at)) {
            foundSecret("make-a-wish", over(object), now);
            noteWishTime(at, over(object), now);
          }
        },
        draw: (ctx, object, now) =>
          object.bind === "digital"
            ? drawDigitalClock(ctx, object, new Date(now), !reduced())
            : drawAnalogClock(ctx, object, new Date(now), reduced()),
      },
    ],
    [
      "toggle:lights",
      { verb: (o) => (switched(o.id) ? "Turn the lights on" : "Turn the lights off"), draw: drawLightSwitch },
    ],
    ["toggle:blinds", toggle("Close the blinds", "Open the blinds")],
    ["toggle:fan", toggle("Turn the fan on", "Turn the fan off", drawFan)],
    ["exercise:treadmill", { verb: () => "Run on the treadmill", draw: drawTreadmill }],
    ["exercise:punchbag", { verb: () => "Punch the bag", draw: drawPunchbag }],
    ["exercise:yoga", { verb: () => "Do some yoga" }],
    ["exercise:pullup", { verb: () => "Do pull-ups" }],
    ["play:pingpong", { verb: () => "Play ping-pong", draw: drawPingpong }],
    ["play:foosball", { verb: () => "Play foosball", draw: drawFoosball }],
    [
      "prop:jukebox",
      {
        // While the radio plays the jukebox pauses it; then it resumes what it paused (radio-pause.ts).
        verb: () => jukeboxVerb(jukeboxNow()),
        run: ({ object, openPath }) => {
          const now = Date.now();
          const did = pressJukebox();
          if (did === "pause") say("⏸ Radio paused.", over(object), 1_600, now);
          else if (did === "resume") say("🎵 Back on air.", over(object), 1_600, now);
          else {
            say("🎵 Tuning in…", over(object), 1_400, now);
            openPath("/radio");
          }
        },
        draw: drawJukebox,
      },
    ],
    ["prop:dartboard", local("Throw a dart", runDarts, drawDartboard)],
    ["prop:photobooth", { verb: () => "Take a photo", Panel: PhotoBoothPanel, draw: drawPhotoBooth }],
    ["prop:vitrine", { verb: () => "Open your showcase", run: ({ openPanel }) => openPanel?.("showcase") }],
    ["prop:albumshelf", { verb: () => "Browse your collection", run: ({ openPanel }) => openPanel?.("collection") }],
    ["prop:packbox", { verb: () => "Open packs", run: ({ openPanel }) => openPanel?.("packs") }],
    ["prop:cabinet", { verb: () => "Open your inventory", run: ({ openPanel }) => openPanel?.("inventory") }],
    ["prop:rubik", local("Twist the cube", runRubik, drawRubik)],
    ["prop:rccar", local("Drive the RC car", ({ object }, now) => motion(object, now), drawRcCar)],
    ["prop:remote", local("Use the remote", runRemote)],
    [
      "prop:book",
      local(
        "Pull the red book",
        ({ object }, now) => {
          start(object.id, now);
          say("📕 Click. Something moved…", over(object), 2_400, now);
          share(object, String(now));
          foundSecret("secret-shelf", over(object), now);
        },
        drawBook,
      ),
    ],
    [
      "prop:globe",
      local(
        "Spin the globe",
        ({ object }, now) => {
          const seed = String(Math.floor(now / 1000));
          start(object.id, now);
          say(`🌍 It stops on ${pick(CITIES, `${you()}:${seed}`)}`, over(object), 2_200, now);
          share(object, seed);
        },
        drawGlobe,
      ),
    ],
    [
      "prop:mailbox",
      local(
        "Check the mail",
        (context, now) => {
          // With a host inbox the mailbox opens it; otherwise it is the daily flavour line.
          if (openInbox(context)) return;
          const { object } = context;
          writePlay("mail", localDay(now));
          say(`📬 ${pick(MAIL, `${you()}:${localDay(now)}`)}`, over(object), 3_600, now);
        },
        drawMailbox,
      ),
    ],
    [
      "prop:inbox",
      local(
        "Check the inbox",
        (context) => {
          if (!openInbox(context)) say("📥 Nothing to check here.", over(context.object), 2_000, Date.now());
        },
        drawInboxTray,
      ),
    ],
    [
      "prop:painting",
      local(
        "Look at the painting",
        sayAt(() => "🖼️ A sunny landscape. Look a little longer…"),
        drawPainting,
      ),
    ],
    [
      "prop:tips",
      local(
        "Read the tip",
        sayAt(
          (_o, now) => `💡 ${TIPS[Math.floor(Date.parse(`${localDay(now)}T00:00:00Z`) / 86_400_000) % TIPS.length]}`,
          4_000,
        ),
        drawTips,
      ),
    ],
    ["prop:piggy", local("Drop a coin", runPiggy, drawPiggy)],
    [
      "prop:fishtank",
      local(
        "Feed the fish",
        ({ object }, now) => {
          if (since(object.id, now) < 5_000) return;
          showFeed(object, now);
          share(object, String(now));
          stepFeat("feed-fish", FEEDS, over(object), now);
        },
        drawCafeTank,
      ),
    ],
    ["prop:planter", local("Water the herbs", runPlanter, drawPlanter)],
    [
      "prop:pondfeed",
      local("Feed the fish", ({ object }, now) => {
        if (since(object.id, now) < 5_000) return;
        showFeed(object, now);
        share(object, String(now));
        stepFeat("feed-fish", FEEDS, over(object), now);
      }),
    ],
    [
      "prop:duck",
      local(
        "Squeeze the duck",
        ({ object }, now) => {
          start(object.id, now);
          say("🦆 Squeak!", over(object), 1_400, now);
          share(object, String(now));
          foundSecret("rubber-duck", over(object), now);
        },
        drawDuck,
      ),
    ],
    [
      "prop:feeder",
      local("Fill the feeder", ({ object }, now) => {
        if (since(object.id, now) < 8_000) return;
        showFeed(object, now);
        share(object, String(now));
        stepFeat("feed-birds", FEEDS, over(object), now);
      }),
    ],
    [
      "prop:gnome",
      local("Say hi to the gnome", ({ object }, now) => {
        say("🧙 …it winked.", over(object), 2_000, now);
        share(object, String(now));
        foundSecret("garden-gnome", over(object), now);
      }),
    ],
    [
      "prop:vane",
      local(
        "Check the wind",
        ({ object }, now) => {
          const turn = (((vaneAngle(now) / (Math.PI * 2)) % 1) + 1) % 1;
          const dir = DIRECTIONS[Math.round(turn * 8) % 8]!;
          say(`🧭 The vane points ${dir}`, over(object), 2_000, now);
          if (turn < 0.035 || turn > 0.965) foundSecret("true-north", over(object), now);
        },
        drawVane,
      ),
    ],
    [
      "prop:fern",
      local(
        "Talk to the plant",
        ({ object }, now) => {
          start(object.id, now);
          say(`🌿 ${pick(FERN, `${now}`)}`, over(object), 2_000, now);
          share(object, String(now));
          if (combo(`${object.id}:talk`, now, 5, 60_000)) foundSecret("plant-whisperer", over(object), now);
        },
        drawFern,
      ),
    ],
    [
      "prop:lavalamp",
      local(
        "Watch the lava lamp",
        sayAt(() => "🫧 Blub… blub…", 1_400),
        drawLavaLamp,
      ),
    ],
    ["prop:newton", local("Swing the balls", ({ object }, now) => motion(object, now), drawNewton)],
    ["prop:spinner", local("Spin it", ({ object }, now) => motion(object, now), drawSpinner)],
    ["prop:calendar", calendarHandler(drawCalendar)],
    ["prop:wallcalendar", calendarHandler(drawWallCalendar)],
    ["prop:snowglobe", local("Shake the snow globe", ({ object }, now) => motion(object, now), drawSnowGlobe)],
    [
      "prop:radio",
      {
        // Off turns on, then each press pauses or resumes; paused lasts the session (radio-pause.ts).
        verb: () => deskRadioVerb(deskRadio()),
        run: ({ object }) => {
          const now = Date.now();
          say(deskRadioLine(pressDeskRadio()), over(object), 1_800, now);
        },
        draw: drawRadio,
      },
    ],
    [
      "prop:miniplant",
      local(
        "Check the mini plant",
        ({ object, room }, now) => {
          const lights = room.objects.find((candidate) => candidate.bind === "lights");
          say(
            lights && switched(lights.id, now) ? "🪴 It's too dark in here." : "🪴 Happy in the light ☀️",
            over(object),
            1_800,
            now,
          );
        },
        drawMiniPlant,
      ),
    ],
    ["prop:planes", local("Throw a paper plane", runPlanes)],
  ];
}

export function registerPropHandlers() {
  for (const [key, handler] of propHandlers()) registerObjectHandler(key, handler);
  for (const [key, replay] of Object.entries(propReplays())) registerPropReplay(key, replay);
}

/** For tests. */
export const resetProps = () => {
  presses.clear();
  darts.clear();
};
