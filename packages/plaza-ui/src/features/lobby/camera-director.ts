import type { LobbyRoomDef } from "@plaza/contracts";
import { clampLook, leadLimit } from "./camera";
import { frameRect, type FrameId, type Rect, type Size } from "./cinema-frame";
import { damp } from "./interp";
import { cameraFor, type Camera, type Point } from "./lobby-state";

/**
 * The camera of cinematic mode and of watching someone (camera-watch.ts). It takes over from the
 * usual one where that stands, moves on springs, and hands back once it has glided home: while
 * neither is on `frame` returns null and costs a comparison.
 *
 * A critically damped spring runs in the frame of whatever it follows (it knows their smoothed
 * speed), so it eases in and out of a walk without trailing behind, and the exact solution is used,
 * so 30 and 120 frames a second take the same path. The goal is kept inside the room before the
 * spring sees it: the camera slows down into a wall instead of hitting it.
 */

/** Spring stiffness (per second) of the usual camera, the smooth one, and the way home. */
const FOLLOW_W = 5.5;
const SMOOTH_W = 2.6;
const HOME_W = 6;
/** The way home gets stiffer by this much per second, so it always arrives, also while you walk. */
const HOME_GAIN = 9;
/** Seconds of walking the camera looks ahead. */
const LEAD_S = 0.35;
/** How quickly the measured speed of whom it follows reacts, per second. */
const SPEED_RATE = 7;
/** A jump this far in one frame is no walk (a seat, a teleport): glide there without its speed. */
const JUMP = 120;
/** People are drawn standing on their spot: the camera looks at their middle. */
const WAIST = 14;
/** Room units before the wall over which the camera slows to a stop there. */
const WALL_EASE = 60;
/** Easing of the bars, the space under the bar and the zoom, per second. */
const BAR_RATE = 8;
const ZOOM_RATE = 7;
const SMOOTH_ZOOM_RATE = 3.5;
/** Home when this close: CSS pixels, and share of the zoom. */
const HOME_PX = 0.6;
const HOME_ZOOM = 0.0015;

export type Spring = { x: number; v: number };

/**
 * One critically damped step of `s` towards `goal`, which itself moves at `speed`: exact, so the step
 * size does not matter and it never overshoots a goal that keeps its speed.
 */
export function springTo(s: Spring, goal: number, speed: number, w: number, dtMs: number): void {
  const dt = Math.max(0, dtMs) / 1000;
  if (dt === 0) return;
  // The goal is where it is at the end of this step.
  const d = s.x - (goal - speed * dt);
  const rv = s.v - speed;
  const e = Math.exp(-w * dt);
  const c = rv + w * d;
  s.x = goal + (d + c * dt) * e;
  s.v = speed + (rv - w * c * dt) * e;
}

export type Shot = {
  room: LobbyRoomDef;
  view: Size;
  dt: number;
  reducedMotion: boolean;
  /** The usual camera this frame, and the space it keeps free under the room for the action bar. */
  base: Camera;
  inset: number;
  /** Taken on the right by docked panels (stage-regions.ts), eased by the caller. */
  insetRight?: number;
  /** The zoom asked for; `pinching`: it tracks two fingers, so it is not eased. */
  zoom: number;
  pinching: boolean;
  cinema: { frame: FrameId; smooth: boolean } | null;
  /** Whom to watch, where they are drawn. */
  watched: { sub: string; pos: Point } | null;
  me: Point | null;
  /** Where the free camera looks (the pan store): the middle of the view above `inset`. */
  look: Point | null;
};

export type Director = {
  /** The camera for this frame, or null: the usual one stands. */
  frame(shot: Shot): Camera | null;
  /** The part of the stage in the frame while there are bars, else null. */
  bars(): Rect | null;
};

export function createDirector(): Director {
  let active = false;
  /** Its first frame in a room is a cut, never a glide in from nowhere. */
  let fresh = true;
  const x: Spring = { x: 0, v: 0 };
  const y: Spring = { x: 0, v: 0 };
  /** Whom it follows now, where they were last frame and how fast they go. */
  const target = { key: "", x: 0, y: 0, vx: 0, vy: 0 };
  const rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  const seen = { width: 0, height: 0 };
  let inset = 0;
  let zoom = 1;
  let home = 0;

  /** Follows `at`: updates its smoothed speed, none right after a change of whom, or a jump. */
  const track = (key: string, at: Point, dt: number) => {
    const dx = at.x - target.x;
    const dy = at.y - target.y;
    if (key !== target.key || Math.hypot(dx, dy) > JUMP) {
      target.key = key;
      target.vx = 0;
      target.vy = 0;
    } else {
      const seconds = Math.max(1, dt) / 1000;
      target.vx = damp(target.vx, dx / seconds, SPEED_RATE, dt);
      target.vy = damp(target.vy, dy / seconds, SPEED_RATE, dt);
    }
    target.x = at.x;
    target.y = at.y;
  };

  return {
    bars: () => (active && (rect.w < seen.width - 0.5 || rect.h < seen.height - 0.5) ? rect : null),
    frame(shot) {
      const { room, view, dt, base, cinema, watched } = shot;
      const wanted = cinema !== null || watched !== null;
      const first = fresh;
      fresh = false;
      if (!active && !wanted) return null;
      const cut = shot.reducedMotion || (first && wanted);
      const starting = !active;
      if (starting) {
        active = true;
        inset = shot.inset;
        zoom = shot.zoom;
        rect.x = rect.y = 0;
        rect.w = view.width;
        rect.h = view.height;
        target.key = "";
        x.v = y.v = 0;
      }
      home = wanted ? 0 : home + dt / 1000;

      // The frame, the space at the bottom and the zoom, each eased.
      const want = frameRect(view, cinema?.frame ?? "off");
      if (cut || seen.width !== view.width || seen.height !== view.height) Object.assign(rect, want);
      else
        for (const side of ["x", "y", "w", "h"] as const)
          rect[side] = settle(rect[side], want[side], BAR_RATE, dt, 0.4);
      seen.width = view.width;
      seen.height = view.height;
      const space = cinema ? 0 : shot.inset;
      inset = cut ? space : settle(inset, space, BAR_RATE, dt, 0.4);
      zoom =
        cut || shot.pinching
          ? shot.zoom
          : Math.exp(
              settle(Math.log(zoom), Math.log(shot.zoom), cinema?.smooth ? SMOOTH_ZOOM_RATE : ZOOM_RATE, dt, 0.0005),
            );
      const { scale } = cameraFor(room, view, null, inset, zoom);

      // What is in the frame, and its middle: the springs move the room point that lies there.
      const right = shot.insetRight ?? 0;
      const shown = { width: Math.max(1, rect.w - right), height: Math.max(1, rect.h - inset) };
      const midX = rect.x + shown.width / 2;
      const midY = rect.y + shown.height / 2;
      if (starting) {
        x.x = base.x + midX / base.scale;
        y.x = base.y + midY / base.scale;
      }
      const inside = (p: Point) => clampLook(room.size, shown, scale, 0, p);

      if (cinema && !watched && shot.look) {
        // Free: the look moves smoothly already (a finger, a flick, `roam`), so the camera is on it.
        const at = inside({
          x: shot.look.x + (midX - (view.width - right) / 2) / scale,
          y: shot.look.y + (midY - (view.height - shot.inset) / 2) / scale,
        });
        x.x = at.x;
        y.x = at.y;
        x.v = y.v = 0;
        target.key = "free";
      } else {
        let goal: Point;
        let w = cinema?.smooth ? SMOOTH_W : FOLLOW_W;
        const who = watched?.pos ?? (cinema ? shot.me : null);
        if (who) {
          track(watched ? `watch:${watched.sub}` : "me", who, dt);
          const most = leadLimit(shown, 0, scale);
          const lead = (v: number) => (shot.reducedMotion ? 0 : Math.max(-most, Math.min(most, v * LEAD_S)));
          goal = { x: who.x + lead(target.vx), y: who.y - WAIST + lead(target.vy) };
        } else if (!wanted) {
          // On the way home: to wherever the usual camera looks by now.
          goal = { x: base.x + midX / base.scale, y: base.y + midY / base.scale };
          track("home", goal, dt);
          w = HOME_W + home * HOME_GAIN;
        } else goal = { x: x.x, y: y.x };
        // Whom it follows walks on to the wall, the camera slows down before its own limit.
        const low = inside({ x: -Infinity, y: -Infinity });
        const high = inside({ x: Infinity, y: Infinity });
        const [toX, slowX] = who ? softEdge(goal.x, low.x, high.x) : [inside(goal).x, 1];
        const [toY, slowY] = who ? softEdge(goal.y, low.y, high.y) : [inside(goal).y, 1];
        if (cut) {
          x.x = toX;
          y.x = toY;
          x.v = y.v = 0;
        } else {
          const follows = who !== null || !wanted;
          springTo(x, toX, follows ? target.vx * slowX : 0, w, dt);
          springTo(y, toY, follows ? target.vy * slowY : 0, w, dt);
        }
        if (
          !wanted &&
          (cut ||
            (Math.hypot(x.x - goal.x, y.x - goal.y) * scale < HOME_PX &&
              Math.abs(scale / base.scale - 1) < HOME_ZOOM &&
              inset === space &&
              rect.w === view.width &&
              rect.h === view.height))
        ) {
          active = false;
          return null;
        }
      }
      const at = inside({ x: x.x, y: y.x });
      return { scale, x: at.x - midX / scale, y: at.y - midY / scale };
    },
  };
}

/**
 * `at` kept between `low` and `high`, flattening out over the last `WALL_EASE` units instead of
 * stopping dead there, and how much of its speed is left (1 in the open, 0 at the wall).
 */
export function softEdge(at: number, low: number, high: number): [number, number] {
  const ease = Math.min(WALL_EASE, (high - low) / 2);
  if (!(ease > 0)) return [low, 0];
  const over = Math.max(at - (high - ease), low + ease - at);
  if (over <= 0) return [at, 1];
  const left = Math.exp(-over / ease);
  return [at > (low + high) / 2 ? high - ease * left : low + ease * left, left];
}

/** `damp`, landing on the target once within `near`. */
function settle(now: number, target: number, rate: number, dtMs: number, near: number): number {
  return Math.abs(target - now) < near ? target : damp(now, target, rate, dtMs);
}

// ---------------------------------------------------------------------------------------------
// The free camera's own motion
// ---------------------------------------------------------------------------------------------

/** CSS pixels a second the arrow keys pan at, and the slow drift goes at. */
const PAN_SPEED = 520;
const DRIFT_SPEED = 26;
/** How quickly each takes hold and lets go, per second: the glide after a key. */
const PAN_RATE = 4.5;
const DRIFT_RATE = 1.1;

/** The free camera's speed (room units a second) and which way it drifts. */
export type Roam = { vx: number; vy: number; dx: number; dy: number };
export const createRoam = (): Roam => ({ vx: 0, vy: 0, dx: 0.95, dy: 0.31 });

/**
 * The look one frame later, pushed by the arrow keys (`push`, each axis -1 to 1) or drifting slowly;
 * null when nothing moves it. At the edge of the room (`keep`) the drift turns round gently.
 */
export function roam(
  r: Roam,
  look: Point,
  push: { x: number; y: number },
  drift: boolean,
  dtMs: number,
  scale: number,
  keep: (p: Point) => Point,
): Point | null {
  const pushed = push.x !== 0 || push.y !== 0;
  const speed = (pushed ? PAN_SPEED / Math.max(1, Math.hypot(push.x, push.y)) : drift ? DRIFT_SPEED : 0) / scale;
  const rate = pushed || !drift ? PAN_RATE : DRIFT_RATE;
  r.vx = damp(r.vx, (pushed ? push.x : r.dx) * speed, rate, dtMs);
  r.vy = damp(r.vy, (pushed ? push.y : r.dy) * speed, rate, dtMs);
  // Only once let go: the drift takes hold so gently that its first frames are slower than this.
  if (speed === 0 && Math.hypot(r.vx, r.vy) * scale < 0.5) {
    r.vx = r.vy = 0;
    return null;
  }
  const dt = Math.max(0, dtMs) / 1000;
  const next = { x: look.x + r.vx * dt, y: look.y + r.vy * dt };
  const kept = keep(next);
  if (kept.x !== next.x) {
    r.vx = 0;
    if (kept.x < next.x ? r.dx > 0 : r.dx < 0) r.dx = -r.dx;
  }
  if (kept.y !== next.y) {
    r.vy = 0;
    if (kept.y < next.y ? r.dy > 0 : r.dy < 0) r.dy = -r.dy;
  }
  return kept;
}
