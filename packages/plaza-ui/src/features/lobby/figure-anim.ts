import { WALK_SPEED } from "@plaza/contracts";
import { restPose, type FigurePose, type GestureKind } from "./figure-draw";
import type { StationPose } from "./stations";
import { gait, smoothDamp, spring, stepGait, type Gait, type Spring } from "./procedural";

/**
 * The animation layer between "what a person is doing" and `drawFigure`: it turns state that
 * changes in steps (walking or not, a seat taken, an emote, a machine in use) into a pose that
 * moves continuously. One small state per person, keyed by their `sub`, holds critically damped
 * springs for every pose number, a walk cycle whose phase never resets, and a glide that hides
 * the jump when the server puts someone on a seat.
 *
 * It never fights interp.ts: positions come in already interpolated and are passed straight
 * through, except for a short glide that starts only on the frame a seat (or bed) is taken or
 * left, so it cannot pile onto the interpolation's own smoothing.
 *
 * Deterministic for the same sequence of frames; no clock of its own. Under reduced motion every
 * spring snaps to its target. A frame allocates nothing: the result object is reused per person.
 * States not drawn for `FORGET_MS` are dropped (people who left the room), or at once with
 * `forgetFigureAnim`.
 */

/** A bed or hammock someone lies on, as the bed drawing needs it. */
export type RestSpot = { x: number; y: number; kind: "bed" | "hammock"; index: number };

/** Hand targets in figure space (feet at the origin). */
export type HandTargets = { lx: number; ly: number; rx: number; ry: number };

export type AnimInput = {
  /** Where the person is this frame (already interpolated or predicted). */
  x: number;
  y: number;
  walking: boolean;
  /** On a seat, sitting (not lying, not the presenter's spot). */
  seated: boolean;
  /** On a bed or hammock. */
  rest: RestSpot | null;
  /** The seat id, or null: a change starts the glide. */
  seat: string | null;
  gesture: GestureKind | null;
  /** How long the gesture has played, ms (its own clock, so a wave starts at the start). */
  gestureMs: number;
  hands: HandTargets | null;
  crouch: number;
  /** On a station (stations.ts): its pose is already blended, so it is taken as it is. */
  station: StationPose | null;
  /** The whole body lifted (units up) and turned (radians), as emotes and machines move it. */
  lift: number;
  turn: number;
  now: number;
  dtMs: number;
  reducedMotion: boolean;
};

export type FigureAnim = {
  pose: FigurePose;
  /** Where to draw the figure: the position plus the fading glide. */
  x: number;
  y: number;
  lift: number;
  turn: number;
  /** 0 up and about .. 1 lying in `rest`. */
  lie: number;
  rest: RestSpot | null;
};

type State = {
  out: FigureAnim;
  gait: Gait;
  lastX: number;
  lastY: number;
  drawnX: number;
  drawnY: number;
  speed: Spring;
  sit: Spring;
  lie: Spring;
  seat: string | null;
  glideX: Spring;
  glideY: Spring;
  gestureK: Spring;
  reach: Spring;
  crouch: Spring;
  lift: Spring;
  turn: Spring;
  seen: number;
};

/** Smoothing times, seconds: about how long each takes to (nearly) arrive. */
const SIT_S = 0.09;
const LIE_S = 0.14;
const GLIDE_S = 0.08;
const GESTURE_IN_S = 0.05;
const GESTURE_OUT_S = 0.08;
const REACH_S = 0.06;
/** Body motion follows its target within a frame or two: enough to smooth stepped motion. */
const MOTION_S = 0.03;
const MOTION_OUT_S = 0.08;
/** A seat change further than this is a teleport (a door): no glide. */
const GLIDE_MAX = 150;
/** A frame-to-frame move further than this is a jump, not speed. */
const JUMP = 40;
/** Units walked per radian of stride at the usual pace (about 11 rad/s at walking speed). */
const UNITS_PER_RADIAN = WALK_SPEED / 11;
const FORGET_MS = 10_000;

const states = new Map<string, State>();
let sweepAt = 0;

function create(input: AnimInput, seed: number): State {
  const out: FigureAnim = { pose: restPose(), x: input.x, y: input.y, lift: 0, turn: 0, lie: 0, rest: null };
  return {
    out,
    // Each person's stride starts at a phase of their own, like `walkStep`.
    gait: gait((seed % 628) / 100),
    lastX: input.x,
    lastY: input.y,
    drawnX: input.x,
    drawnY: input.y,
    speed: spring(0),
    // A new state starts in its pose: no blend from nothing on the first frame (a room just entered).
    sit: spring(input.seated ? 1 : 0),
    lie: spring(input.rest ? 1 : 0),
    seat: input.seat,
    glideX: spring(0),
    glideY: spring(0),
    gestureK: spring(0),
    reach: spring(input.hands ? 1 : 0),
    crouch: spring(input.crouch),
    lift: spring(input.lift),
    turn: spring(input.turn),
    seen: input.now,
  };
}

const settle = (s: Spring, target: number) => {
  s.x = target;
  s.v = 0;
};

/**
 * Advances `key`'s animation one frame and returns the pose to draw. `seed` (figureSeed) only
 * sets a new person's starting stride phase. The returned object is reused for this person.
 */
export function animateFigure(key: string, input: AnimInput, seed = 0): FigureAnim {
  let st = states.get(key);
  if (!st) {
    st = create(input, seed);
    states.set(key, st);
  }
  // A bad or stalled frame time must not poison the springs with NaN (smoothDamp caps the step itself).
  const frameMs = Number.isFinite(input.dtMs) ? Math.max(0, input.dtMs) : 0;
  const dt = frameMs / 1000;
  const still = input.reducedMotion;
  const out = st.out;
  const pose = out.pose;

  // Speed from how far they moved (a jump through a door is not speed).
  const mx = input.x - st.lastX;
  const my = input.y - st.lastY;
  const jumped = Math.abs(mx) > JUMP || Math.abs(my) > JUMP;
  const raw = jumped || dt <= 0 ? 0 : Math.sqrt(mx * mx + my * my) / dt;
  smoothDamp(st.speed, raw, 0.1, dt);
  st.lastX = input.x;
  st.lastY = input.y;

  // The walk cycle, also for the few steps onto and off a station.
  const moving = (input.walking || input.station?.stepping === true) && !input.seated && !input.rest;
  const speed = Math.max(st.speed.x, WALK_SPEED * 0.6);
  if (still) {
    settle(st.gait.amount, 0);
  } else stepGait(st.gait, speed, moving, dt, UNITS_PER_RADIAN);
  pose.stride = st.gait.amount.x;
  pose.phase = st.gait.phase;

  // A seat (or bed) taken or left: glide from where they were drawn. On that frame the figure is
  // drawn exactly where it was; the glide eases out from the next.
  let switched = false;
  if (input.seat !== st.seat) {
    st.seat = input.seat;
    switched = true;
    const gx = st.drawnX - input.x;
    const gy = st.drawnY - input.y;
    if (!still && Math.sqrt(gx * gx + gy * gy) < GLIDE_MAX) {
      settle(st.glideX, gx);
      settle(st.glideY, gy);
    } else {
      settle(st.glideX, 0);
      settle(st.glideY, 0);
    }
  }
  if (still) {
    settle(st.glideX, 0);
    settle(st.glideY, 0);
  } else if (!switched) {
    smoothDamp(st.glideX, 0, GLIDE_S, dt);
    smoothDamp(st.glideY, 0, GLIDE_S, dt);
    if (Math.abs(st.glideX.x) + Math.abs(st.glideY.x) < 0.02) {
      settle(st.glideX, 0);
      settle(st.glideY, 0);
    }
  }
  out.x = input.x + st.glideX.x;
  out.y = input.y + st.glideY.x;
  st.drawnX = out.x;
  st.drawnY = out.y;

  // Sitting and lying.
  ease(st.sit, input.seated ? 1 : 0, SIT_S, dt, still);
  ease(st.lie, input.rest ? 1 : 0, LIE_S, dt, still);
  pose.sit = st.sit.x;
  out.lie = st.lie.x;
  if (input.rest) out.rest = input.rest;
  else if (out.lie <= 0) out.rest = null;

  // A gesture blends in; a different one waits until the last has blended out.
  let gestureTarget = 0;
  if (input.gesture) {
    if (input.gesture === pose.gesture || pose.gesture === null || st.gestureK.x < 0.05) {
      if (input.gesture !== pose.gesture) pose.gestureMs = input.gestureMs;
      pose.gesture = input.gesture;
      gestureTarget = 1;
    }
  }
  if (input.gesture && input.gesture === pose.gesture) pose.gestureMs = input.gestureMs;
  else pose.gestureMs += frameMs;
  ease(st.gestureK, gestureTarget, gestureTarget ? GESTURE_IN_S : GESTURE_OUT_S, dt, still);
  pose.gestureK = st.gestureK.x;
  if (pose.gestureK <= 0 && !input.gesture) pose.gesture = null;

  // Hands reaching for a target; the last targets stay while the hands go back.
  if (input.hands) {
    pose.lx = input.hands.lx;
    pose.ly = input.hands.ly;
    pose.rx = input.hands.rx;
    pose.ry = input.hands.ry;
  }
  ease(st.reach, input.hands ? 1 : 0, REACH_S, dt, still);
  pose.reach = st.reach.x;

  // Crouch and the whole body's lift and turn.
  ease(st.crouch, input.crouch, input.crouch ? MOTION_S : MOTION_OUT_S, dt, still);
  pose.crouch = st.crouch.x;
  ease(st.lift, input.lift, input.lift ? MOTION_S : MOTION_OUT_S, dt, still);
  ease(st.turn, input.turn, input.turn ? MOTION_S : MOTION_OUT_S, dt, still);
  out.lift = st.lift.x;
  out.turn = st.turn.x;
  if (input.station) hold(st, input.station);
  else {
    pose.feet = 0;
    pose.between = null;
    pose.bow = 0;
    pose.armsFar = false;
    pose.look = null;
    pose.armStretch = 1.5;
    pose.legStretch = 1.15;
  }

  st.seen = input.now;
  if (input.now >= sweepAt) {
    sweepAt = input.now + FORGET_MS / 2;
    for (const [k, other] of states) if (input.now - other.seen > FORGET_MS) states.delete(k);
  }
  return out;
}

/**
 * Takes a station's pose as it is: it is blended in and out there, and a second smoothing here would
 * let the hands trail the bar. The springs follow along so nothing jumps when it ends.
 */
function hold(st: State, s: StationPose) {
  const { out } = st;
  const { pose } = out;
  settle(st.lift, (out.lift = s.lift));
  settle(st.turn, (out.turn = s.turn));
  settle(st.crouch, (pose.crouch = s.crouch));
  settle(st.sit, (pose.sit = s.ownSit ? s.sit : Math.max(pose.sit, s.sit)));
  pose.bow = s.bow;
  pose.armsFar = s.armsFar;
  pose.look = s.look;
  pose.lookK = s.lookK * s.hold;
  if (s.hands) {
    pose.lx = s.lx;
    pose.ly = s.ly;
    pose.rx = s.rx;
    pose.ry = s.ry;
    settle(st.reach, (pose.reach = s.hold));
  }
  pose.feet = s.feet ? s.hold : 0;
  pose.lfx = s.lfx;
  pose.lfy = s.lfy;
  pose.rfx = s.rfx;
  pose.rfy = s.rfy;
  pose.armStretch = 1.5 + (s.armStretch - 1.5) * s.hold;
  pose.legStretch = 1.15 + (s.legStretch - 1.15) * s.hold;
  pose.between = s.between;
}

/** Eases a spring to `target`, snapping under reduced motion and once it is close enough. */
function ease(s: Spring, target: number, smoothTime: number, dt: number, still: boolean) {
  if (still) {
    settle(s, target);
    return;
  }
  smoothDamp(s, target, smoothTime, dt);
  if (Math.abs(s.x - target) < 1e-3 && Math.abs(s.v) < 1e-2) settle(s, target);
}

/** How far into lying down `key` is drawn, 0..1 (`fallback` for someone not animated yet). */
export function lieShown(key: string, fallback: number): number {
  return states.get(key)?.out.lie ?? fallback;
}

/** Drops `key`'s animation (they left). */
export function forgetFigureAnim(key: string): void {
  states.delete(key);
}

/** How many people have animation state (tests). */
export const figureAnimCount = (): number => states.size;

/**
 * Resets `input` to a neutral frame at (x, y) and returns it; callers then fill in what applies.
 * One input object can serve every person in a frame (`animateFigure` reads it and keeps nothing).
 */
export function animInput(
  x: number,
  y: number,
  now: number,
  dtMs: number,
  reducedMotion: boolean,
  input: AnimInput = sharedInput,
): AnimInput {
  input.x = x;
  input.y = y;
  input.walking = false;
  input.seated = false;
  input.rest = null;
  input.seat = null;
  input.gesture = null;
  input.gestureMs = 0;
  input.hands = null;
  input.crouch = 0;
  input.station = null;
  input.lift = 0;
  input.turn = 0;
  input.now = now;
  input.dtMs = dtMs;
  input.reducedMotion = reducedMotion;
  return input;
}

const sharedInput: AnimInput = {
  x: 0,
  y: 0,
  walking: false,
  seated: false,
  rest: null,
  seat: null,
  gesture: null,
  gestureMs: 0,
  hands: null,
  crouch: 0,
  station: null,
  lift: 0,
  turn: 0,
  now: 0,
  dtMs: 0,
  reducedMotion: false,
};
