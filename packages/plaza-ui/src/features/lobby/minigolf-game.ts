import {
  GOLF_HOLE_COUNT,
  GOLF_MAX_STROKES,
  type GolfPhase,
  type LobbyFacing,
  type LobbyGolfEvent,
} from "@plaza/contracts";
import {
  angleTo,
  clubOffset,
  GOLF_HOLES,
  isFinal,
  MAX_ROLL_MS,
  MIN_POWER,
  normalAngle,
  NO_BESTS,
  puttPose,
  quantizePower,
  restBall,
  restingBall,
  roundSummary,
  scoreLabel,
  stanceFor,
  STEP_MS,
  stepBall,
  strike,
  STRIKE_MS,
  SWING_MS,
  updateBests,
  type Ball,
  type GolfBests,
  type ScoreTone,
  type Vec,
} from "./minigolf";
import { playFrame, readPlay, sendPlay, writePlay } from "./world-play";

/**
 * A round of mini golf in this browser: the state machine (walk to the ball, aim, swing, roll,
 * sink), the fixed-step physics clock, the relay that shows your ball to the room, and the other
 * players' balls as they arrive. The putter rack's draw handler calls `tickGolf` every frame the
 * garden is drawn; the overlay (panel-minigolf.tsx) reads `golfView` and calls the actions.
 */

export type GolfStep = "walk" | "aim" | "swing" | "roll" | "sink" | "result" | "done";

export type GolfPopup = { text: string; tone: ScoreTone | "out"; at: number };

type Game = {
  hole: number;
  /** Strokes per hole so far, penalties included. */
  strokes: number[];
  ball: Ball;
  /** Where the last putt was played from: out of bounds puts the ball back here. */
  rest: Vec;
  step: GolfStep;
  stepAt: number;
  aim: number;
  /** The guide's power while aiming, 0 to 1. */
  power: number;
  swingAt: number;
  swingPower: number;
  /** The physics clock: shared-clock time of the last integrated step. */
  physicsAt: number;
  /** When the ball left the club (a roll never runs past `MAX_ROLL_MS` from here). */
  rollStart: number;
  popup: GolfPopup | null;
  firstSwingAt: number | null;
  bests: GolfBests;
  /** A new best on the hole just finished, and on the round. */
  best: { hole: boolean; round: boolean };
  /** The walk to the ball was asked for (the canvas clears the target on arrival). */
  walking: boolean;
  /** Last relayed update, for throttling. */
  sentAt: number;
  sentAim: number;
};

/** What the overlay renders. A new object whenever something it shows changes. */
export type GolfView = {
  hole: number;
  strokes: readonly number[];
  step: GolfStep;
  aim: number;
  power: number;
  popup: GolfPopup | null;
  bests: GolfBests;
  best: { hole: boolean; round: boolean };
  sound: boolean;
  /** The beginner aim guide: the dotted line follows the real roll through the first bounce. */
  assist: boolean;
};

/** The canvas's walk target, set by the overlay (lobby-canvas `Controls`). */
/** What the golf round steers: the lobby's `Controls` (target, and the route and aim planned from it). */
export type GolfWalker = { target: { x: number; y: number } | null; route?: unknown; aim?: unknown };

let game: Game | null = null;
let view: GolfView | null = null;
let walker: GolfWalker | null = null;
let sound = false;
let assist = true;
const listeners = new Set<() => void>();

const BESTS_KEY = "golfBests";
const SOUND_KEY = "golfSound";
const ASSIST_KEY = "golfAssist";
/** Relay pacing: ball positions while rolling, aim changes while aiming. */
const ROLL_EVERY_MS = 100;
const AIM_EVERY_MS = 300;
const SINK_MS = 700;
const RESULT_MS = 1_900;
const OUT_MS = 1_200;
/** Give up waiting for the walk to the ball after this long and let them putt from where they are. */
const WALK_GIVE_UP_MS = 6_000;
/** At most this many physics steps per frame, so a stalled tab does not freeze catching up. */
const MAX_STEPS = 240;

function publish() {
  view = game
    ? {
        hole: game.hole,
        strokes: [...game.strokes],
        step: game.step,
        aim: game.aim,
        power: game.power,
        popup: game.popup,
        bests: game.bests,
        best: game.best,
        sound,
        assist,
      }
    : null;
  for (const listener of listeners) listener();
}

export const subscribeGolf = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const golfView = (): GolfView | null => view;
export const golfAssistOn = (): boolean => assist;
export const golfActive = (): boolean => game !== null;
/** The live round, for drawing (read only). */
export const golfGame = (): Readonly<Game> | null => game;

export const setGolfWalker = (next: GolfWalker | null) => {
  walker = next;
};

const still = () => playFrame()?.reducedMotion ?? false;

function relay(e: GolfPhase, now: number, power = 0) {
  if (!game) return;
  game.sentAt = now;
  game.sentAim = game.aim;
  sendPlay({
    kind: "golf",
    h: game.hole,
    e,
    x: Math.round(game.ball.x),
    y: Math.round(game.ball.y),
    a: Math.max(-315, Math.min(315, Math.round(game.aim * 100))),
    p: Math.round(Math.max(0, Math.min(1, power)) * 100),
    s: Math.min(GOLF_MAX_STROKES, game.strokes[game.hole] ?? 0),
  });
}

function setStep(step: GolfStep, now: number) {
  if (!game) return;
  game.step = step;
  game.stepAt = now;
  if (step === "walk") game.walking = false;
}

function placeOnTee(hole: number, now: number) {
  if (!game) return;
  const def = GOLF_HOLES[hole]!;
  game.hole = hole;
  game.ball = restingBall(def.tee, now);
  game.rest = def.tee;
  game.aim = angleTo(def.tee, def.cup);
  game.power = 0;
  game.popup = null;
  setStep("walk", now);
}

/** Starts a round at the first tee. Your bests are read from this browser. */
export function startRound(now = Date.now()) {
  sound = readPlay<boolean>(SOUND_KEY, false);
  assist = readPlay<boolean>(ASSIST_KEY, true) !== false;
  const stored = readPlay<GolfBests>(BESTS_KEY, NO_BESTS);
  game = {
    hole: 0,
    strokes: GOLF_HOLES.map(() => 0),
    ball: restingBall(GOLF_HOLES[0]!.tee, now),
    rest: GOLF_HOLES[0]!.tee,
    step: "walk",
    stepAt: now,
    aim: 0,
    power: 0,
    swingAt: 0,
    swingPower: 0,
    physicsAt: now,
    rollStart: now,
    popup: null,
    firstSwingAt: null,
    bests: { ...NO_BESTS, ...stored },
    best: { hole: false, round: false },
    walking: false,
    sentAt: 0,
    sentAim: 0,
  };
  placeOnTee(0, now);
  relay("aim", now);
  publish();
}

/** Leaves the round (the quit button, Escape, a new room). */
export function quitRound(now = Date.now()) {
  if (!game) return;
  relay("quit", now);
  game = null;
  if (walker) walker.target = null;
  publish();
}

/** Back to this hole's tee; the strokes already taken stay on the card (no mulligans). */
export function restartHole(now = Date.now()) {
  if (!game || game.step === "done" || game.step === "swing" || game.step === "roll") return;
  placeOnTee(game.hole, now);
  relay("aim", now);
  publish();
}

/** Another round from the first tee, after one finished. */
export const playAgain = (now = Date.now()) => startRound(now);

export function setGolfSound(on: boolean) {
  sound = on;
  writePlay(SOUND_KEY, on);
  publish();
}

/** The beginner aim guide, on by default; the choice is kept in this browser. */
export function setGolfAssist(on: boolean) {
  assist = on;
  writePlay(ASSIST_KEY, on);
  publish();
}

/** Turns the aim (radians, canvas axes) while aiming. */
export function setAim(angle: number) {
  if (!game || (game.step !== "aim" && game.step !== "walk")) return;
  game.aim = normalAngle(angle);
  publish();
}

/** The guide's power while dragging or charging: a whole percent, 0 to 1 (the number the shot will use). */
export function setPower(power: number) {
  if (!game || game.step !== "aim") return;
  game.power = quantizePower(power);
  publish();
}

/** Putts along the current aim at `power`: the backswing starts; the ball leaves at the strike. */
export function shoot(power: number, now = Date.now()) {
  const shot = quantizePower(power);
  if (!game || game.step !== "aim" || shot < MIN_POWER) return;
  game.swingAt = now;
  game.swingPower = shot;
  game.power = 0;
  setStep("swing", now);
  relay("swing", now, game.swingPower);
  publish();
}

function popup(text: string, tone: GolfPopup["tone"], now: number) {
  if (game) game.popup = { text, tone, at: now };
}

let audio: AudioContext | null = null;
/** A short two-note ding, only with the round's sound switched on. */
function ding() {
  if (!sound || typeof window === "undefined") return;
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audio ??= new Ctor();
    const at = audio.currentTime;
    for (const [freq, delay] of [
      [1318, 0],
      [1760, 0.09],
    ] as const) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at + delay);
      gain.gain.exponentialRampToValueAtTime(0.18, at + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + delay + 0.5);
      osc.connect(gain).connect(audio.destination);
      osc.start(at + delay);
      osc.stop(at + delay + 0.55);
    }
  } catch {
    // No audio here: the ding is a nicety.
  }
}

/** The hole is over with `strokes`: the label, the bests, and the next tee (or the end). */
function finishHole(now: number) {
  if (!game) return;
  const strokes = game.strokes[game.hole]!;
  const def = GOLF_HOLES[game.hole]!;
  const before = game.bests.holes[game.hole] ?? null;
  game.bests = updateBests(game.bests, game.hole, strokes, null);
  game.best = { hole: before === null || strokes < before, round: false };
  const { label, tone } = scoreLabel(strokes, def.par);
  popup(label, tone, now);
  setStep("result", now);
}

function finishRound(now: number) {
  if (!game) return;
  const summary = roundSummary(game.strokes);
  const before = game.bests.round;
  game.bests = updateBests(game.bests, game.hole, game.strokes[game.hole]!, summary.total);
  writePlay(BESTS_KEY, game.bests);
  game.best = { hole: false, round: before === null || summary.total < before };
  game.popup = null;
  setStep("done", now);
  relay("done", now);
  sendPlay({ kind: "golf_done", strokes: [...game.strokes] });
}

/** One frame of the round: walking up, the swing, the rolling ball and the pauses between. */
export function tickGolf(now = Date.now()) {
  if (!game) return;
  const g = game;
  const frame = playFrame();
  const self = frame?.self ?? null;
  const before = g.step;
  switch (g.step) {
    case "walk": {
      const stance = stanceFor(g.ball, g.aim);
      if (!g.walking && walker) {
        walker.target = { x: stance.x, y: stance.y };
        // A target set directly skips `walkTo`: drop the old route so it is planned afresh.
        walker.route = null;
        walker.aim = null;
        g.walking = true;
      }
      const there = self !== null && Math.hypot(self.x - stance.x, self.y - stance.y) < 6;
      const stuck =
        self !== null &&
        !frame?.moving &&
        now - g.stepAt > 500 &&
        Math.hypot(self.x - stance.x, self.y - stance.y) < 60;
      if (there || stuck || now - g.stepAt > WALK_GIVE_UP_MS) setStep("aim", now);
      break;
    }
    case "aim":
      if (Math.abs(g.aim - g.sentAim) > 0.02 && now - g.sentAt > AIM_EVERY_MS) relay("aim", now);
      break;
    case "swing":
      if (now - g.swingAt >= STRIKE_MS) {
        const at = g.swingAt + STRIKE_MS;
        g.rest = { x: g.ball.x, y: g.ball.y };
        g.ball = strike({ ...g.ball, t: at }, g.aim, g.swingPower);
        g.physicsAt = at;
        g.rollStart = at;
        g.strokes[g.hole]! += 1;
        g.firstSwingAt ??= now;
        setStep("roll", now);
      }
      break;
    case "roll": {
      const hole = GOLF_HOLES[g.hole]!;
      let steps = 0;
      while (g.physicsAt + STEP_MS <= now && steps < MAX_STEPS) {
        steps += 1;
        g.physicsAt += STEP_MS;
        let next = stepBall(hole, g.ball, still());
        // Safety net: friction ends every roll in seconds; none may run on past the limit.
        if (!isFinal(next.event) && g.physicsAt - g.rollStart > MAX_ROLL_MS)
          next = { ball: { ...next.ball, vx: 0, vy: 0 }, event: "stop" };
        g.ball = next.event === "stop" ? restBall(hole, next.ball) : next.ball;
        if (!isFinal(next.event)) continue;
        if (next.event === "sink") {
          setStep("sink", now);
          relay("sink", now);
        } else if (next.event === "water" || next.event === "out") {
          g.strokes[g.hole]! += 1;
          g.ball = restingBall(g.rest, now);
          popup(next.event === "water" ? "Splash! +1 stroke" : "Out of bounds, +1 stroke", "out", now);
          setStep("result", now);
          relay("out", now);
        } else {
          relay("aim", now);
          if (g.strokes[g.hole]! >= GOLF_MAX_STROKES) {
            g.strokes[g.hole] = GOLF_MAX_STROKES;
            finishHole(now);
          } else setStep("walk", now);
        }
        break;
      }
      if (g.step === "roll" && now - g.sentAt >= ROLL_EVERY_MS) relay("roll", now);
      break;
    }
    case "sink":
      if (now - g.stepAt >= SINK_MS) {
        ding();
        finishHole(now);
      }
      break;
    case "result": {
      const holeOver = g.popup?.tone !== "out" || g.strokes[g.hole]! >= GOLF_MAX_STROKES;
      if (now - g.stepAt < (holeOver ? RESULT_MS : OUT_MS)) break;
      if (!holeOver) {
        g.popup = null;
        setStep("walk", now);
      } else if (g.popup?.tone === "out") {
        // The penalty took the last stroke: picked up.
        g.strokes[g.hole] = GOLF_MAX_STROKES;
        finishHole(now);
      } else if (g.hole + 1 < GOLF_HOLE_COUNT) {
        placeOnTee(g.hole + 1, now);
        relay("aim", now);
      } else finishRound(now);
      break;
    }
    case "done":
      break;
  }
  if (game && game.step !== before) publish();
}

// ---------------------------------------------------------------------------------------------
// Poses and the camera
// ---------------------------------------------------------------------------------------------

export type GolfPose = { facing: LobbyFacing; grip: Vec; head: Vec; angle: number };

/** The putting pose for someone at `pos` putting `ball` along `angle`, `ms` into a swing (or null). */
function poseAt(pos: Vec, ball: Vec, angle: number, ms: number | null, power: number): GolfPose | null {
  const stance = stanceFor(ball, angle);
  // Only once they stand at the ball: walking up, they walk normally.
  if (Math.hypot(pos.x - stance.x, pos.y - stance.y) > 14) return null;
  const at = { x: pos.x, y: pos.y, facing: stance.facing };
  const { grip, head } = puttPose(at, ball, angle, clubOffset(ms, power));
  return { facing: stance.facing, grip, head, angle };
}

/** How `sub` (drawn at `pos`) stands this frame: putting (with the putter), or null for the usual figure. */
export function golfPose(sub: string, you: string | null, pos: Vec, now: number): GolfPose | null {
  if (sub === you) {
    const g = game;
    if (!g) return null;
    if (g.step === "aim") return poseAt(pos, g.ball, g.aim, null, 0);
    if (g.step === "swing" || (g.step === "roll" && now - g.swingAt < SWING_MS))
      return poseAt(pos, g.step === "swing" ? g.ball : g.rest, g.aim, now - g.swingAt, g.swingPower);
    return null;
  }
  const ghost = ghosts.get(sub);
  if (!ghost || ghost.e === "quit" || ghost.e === "done") return null;
  const angle = ghost.a / 100;
  if (ghost.swingAt !== null && now - ghost.swingAt < SWING_MS)
    return poseAt(pos, ghost.swingFrom, angle, now - ghost.swingAt, ghost.p / 100);
  if (ghost.e === "aim") return poseAt(pos, ghost, angle, null, 0);
  return null;
}

/** How far the camera looks from you towards the course, room units; eased, so a new hole never cuts. */
const lead = { x: 0, y: 0, at: 0 };
const LEAD_MS = 260;
/** You (or the ball) stay at least this far inside the view, room units. */
const LEAD_INSET = 68;

/**
 * Where the camera looks during a round: between you and the cup while you aim, after the ball while
 * it rolls, never so far that you (or then the ball) leave a `span` this size (room units, smaller
 * the more you zoom in). Null when there is no round.
 */
export function golfFocus(self: Vec | null, span: { width: number; height: number }, now = Date.now()): Vec | null {
  const g = game;
  const dt = Math.min(100, Math.max(0, now - lead.at));
  lead.at = now;
  if (!self || (!g && lead.x === 0 && lead.y === 0)) return null;
  let x = 0;
  let y = 0;
  if (g && g.step !== "done") {
    const roomX = Math.max(0, span.width / 2 - LEAD_INSET);
    const roomY = Math.max(0, span.height / 2 - LEAD_INSET);
    const rolling = g.step === "roll" || g.step === "sink";
    const to = rolling ? g.ball : GOLF_HOLES[g.hole]!.cup;
    const dx = to.x - self.x;
    const dy = to.y - self.y;
    const near = (d: number, room: number) =>
      rolling
        ? Math.sign(d) * Math.max(Math.abs(d) * 0.6, Math.abs(d) - room)
        : Math.sign(d) * Math.min(Math.abs(d) * 0.5, room);
    x = near(dx, roomX);
    y = near(dy, roomY);
  }
  const k = still() ? 1 : 1 - Math.exp(-dt / LEAD_MS);
  lead.x += (x - lead.x) * k;
  lead.y += (y - lead.y) * k;
  if (!g && Math.hypot(lead.x, lead.y) < 1) {
    lead.x = 0;
    lead.y = 0;
  }
  return { x: self.x + lead.x, y: self.y + lead.y };
}

/** Room for the walls and your own figure round a hole. */
const HOLE_MARGIN = 110;
const START_MIN = 0.8;
const START_MAX = 1.6;

/**
 * The zoom a round starts at: tee and cup of the longest hole fit a stage this size, `base` being the
 * camera's scale at zoom 1. A start only; the wheel, a pinch and the buttons take it from there.
 */
export function golfStartZoom(stage: { width: number; height: number }, base: number): number {
  let zoom = START_MAX;
  for (const { tee, cup } of GOLF_HOLES) {
    zoom = Math.min(
      zoom,
      stage.width / (Math.abs(cup.x - tee.x) + HOLE_MARGIN) / base,
      stage.height / (Math.abs(cup.y - tee.y) + HOLE_MARGIN * 2) / base,
    );
  }
  return Math.max(START_MIN, zoom);
}

// ---------------------------------------------------------------------------------------------
// Other players' balls
// ---------------------------------------------------------------------------------------------

export type Ghost = {
  sub: string;
  name: string;
  h: number;
  e: GolfPhase;
  x: number;
  y: number;
  a: number;
  p: number;
  s: number;
  at: number;
  /** Drawn position eases from here to `x`, `y` over `GHOST_EASE_MS`. */
  from: Vec;
  swingAt: number | null;
  swingFrom: Vec;
};

const ghosts = new Map<string, Ghost>();
const GHOST_EASE_MS = 110;
/** Nothing heard for this long: the ball goes. */
const GHOST_IDLE_MS = 15_000;

/** A relayed update from someone else in the room (lobby-state.ts). Your own echo is ignored. */
export function noteGolfEvent(event: LobbyGolfEvent, name: string, you: string | null, now = Date.now()) {
  if (event.sub === you) return;
  if (event.e === "quit") return void ghosts.delete(event.sub);
  const old = ghosts.get(event.sub);
  const shown = old ? ghostSpot(old, now) : { x: event.x, y: event.y };
  const swung = event.e === "swing";
  ghosts.set(event.sub, {
    sub: event.sub,
    name,
    h: event.h,
    e: event.e,
    x: event.x,
    y: event.y,
    a: event.a,
    p: event.p,
    s: event.s,
    at: now,
    from: old && old.h === event.h && event.e === "roll" ? shown : { x: event.x, y: event.y },
    swingAt: swung ? now : (old?.swingAt ?? null),
    swingFrom: swung ? { x: event.x, y: event.y } : (old?.swingFrom ?? { x: event.x, y: event.y }),
  });
}

function ghostSpot(ghost: Ghost, now: number): Vec {
  const k = Math.min(1, (now - ghost.at) / GHOST_EASE_MS);
  return { x: ghost.from.x + (ghost.x - ghost.from.x) * k, y: ghost.from.y + (ghost.y - ghost.from.y) * k };
}

/** Everyone else's ball this frame, eased between updates; idle and finished ones are dropped. */
export function ghostsAt(now: number): { ghost: Ghost; pos: Vec }[] {
  const out: { ghost: Ghost; pos: Vec }[] = [];
  for (const [sub, ghost] of ghosts) {
    if (now - ghost.at > GHOST_IDLE_MS || (ghost.e === "done" && now - ghost.at > 3_000)) {
      ghosts.delete(sub);
      continue;
    }
    out.push({ ghost, pos: ghostSpot(ghost, now) });
  }
  return out;
}

/** For tests and room changes. */
export function resetGolf() {
  game = null;
  view = null;
  walker = null;
  ghosts.clear();
  publish();
}
