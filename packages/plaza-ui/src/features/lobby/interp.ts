import { TICK_HZ, WALK_SPEED, type LobbyFacing, type Point } from "@plaza/contracts";

/**
 * Other people, drawn a little in the past so there is always a known position on each side.
 *
 * Every position from the server carries the server's clock (`t`). A `Timeline` learns how far
 * behind the server this browser hears it: the fastest delivery seen lately, plus a cushion sized
 * to the recent spread (jitter) and one tick. Each frame asks it for a render time on the server's
 * clock; a `Track` per person then blends the two positions around that time. Bursts, late
 * packets and reordering only change which samples exist, never when they count, so movement
 * keeps an even pace. When samples run out, the last motion carries on for up to
 * `EXTRAPOLATE_MS`; when a sample lands that changes the picture, the difference fades out.
 *
 * The server sends a tick at least every quarter second even when nobody moves, so the timeline
 * always knows how far the server's clock has got. If nothing arrives at all (a stall), the render
 * time stops `EXTRAPOLATE_MS` past the newest tick instead of running on into the unknown; when
 * the backlog arrives it plays on from there and catches up faster than real time, within about a
 * second. Further behind than `SKIP_MS` (the tab or the phone slept) nothing is replayed: everyone
 * is shown where they are now.
 */

const TICK_MS = 1000 / TICK_HZ;

/**
 * `current` eased towards `target` over `dtMs`: it closes `1 - e^(-rate·t)` of the gap, `rate` per
 * second, so the result is the same at 30 and 60 frames a second. Used for the camera and for
 * the characters' lean.
 */
export const damp = (current: number, target: number, rate: number, dtMs: number): number =>
  target + (current - target) * Math.exp((-rate * Math.max(0, dtMs)) / 1000);
/** The render delay never drops below this, nor rises above `MAX_DELAY_MS`. */
export const MIN_DELAY_MS = 100;
export const MAX_DELAY_MS = 400;
/** The render clock speeds up or slows down by at most this share while the delay adapts... */
const SLEW = 0.08;
/** ...and by up to this much more while it catches up after a stall, growing with how far behind it is. */
const CATCH_UP_SLEW = 1.5;
const CATCH_UP_SPAN_MS = 700;
/** Behind by less than this is jitter, not a stall: only `SLEW` applies. */
const CATCH_UP_FROM_MS = 150;
/** Behind by more than this, the past is skipped. */
const SKIP_MS = 1_200;
/** Deliveries remembered for the delay estimate. */
const WINDOW = 90;
export const EXTRAPOLATE_MS = 250;
/** A new position that changes the drawn one by more than this is a teleport: shown at once. */
const SNAP_ERROR = 96;
const ERROR_HALF_LIFE_MS = 110;
const MAX_SAMPLES = 60;

export type Timeline = {
  /** `arrival - t` of recent deliveries: how late each was, plus the clock difference. */
  lags: number[];
  /** Applied lag: render time is `now - lag`. Moves toward the target slowly. */
  lag: number;
  ready: boolean;
  /** The newest server time heard. */
  newest: number;
  /** The last render time handed out; never goes back. */
  renderT: number;
  lastNow: number;
};

export const createTimeline = (): Timeline => ({
  lags: [],
  lag: 0,
  ready: false,
  newest: -Infinity,
  renderT: 0,
  lastNow: 0,
});

/** A delivery of server time `t` arrived at local time `now`. */
export function observe(timeline: Timeline, t: number, now: number): void {
  timeline.newest = Math.max(timeline.newest, t);
  timeline.lags.push(now - t);
  if (timeline.lags.length > WINDOW) timeline.lags.splice(0, timeline.lags.length - WINDOW);
}

function spread(lags: readonly number[]): { fastest: number; jitter: number } {
  const sorted = [...lags].sort((a, b) => a - b);
  const fastest = sorted[0]!;
  return { fastest, jitter: sorted[Math.floor((sorted.length - 1) * 0.9)]! - fastest };
}

/** The render delay the timeline aims for, given what it heard. */
export function targetDelay(timeline: Timeline): number {
  if (timeline.lags.length === 0) return MIN_DELAY_MS;
  const { jitter } = spread(timeline.lags);
  return Math.min(MAX_DELAY_MS, Math.max(MIN_DELAY_MS, jitter + TICK_MS + 15));
}

/** The server time to draw others at, for local time `now`. Monotonic, and never faster or slower than `SLEW` allows. */
export function renderTime(timeline: Timeline, now: number): number {
  if (timeline.lags.length === 0) return timeline.renderT;
  const target = spread(timeline.lags).fastest + targetDelay(timeline);
  const dt = timeline.lastNow ? Math.max(0, now - timeline.lastNow) : 0;
  timeline.lastNow = now;
  if (!timeline.ready) {
    timeline.lag = target;
    timeline.ready = true;
  } else {
    const behind = timeline.lag - target;
    if (behind > SKIP_MS) timeline.lag = target;
    else {
      const late = Math.max(0, behind - CATCH_UP_FROM_MS);
      const slew = SLEW + CATCH_UP_SLEW * Math.min(1, late / CATCH_UP_SPAN_MS);
      timeline.lag += Math.min(SLEW * dt, Math.max(-slew * dt, target - timeline.lag));
    }
  }
  // Starved (a stall): wait at the edge of what is known instead of running past it.
  const edge = timeline.newest + EXTRAPOLATE_MS;
  if (now - timeline.lag > edge) timeline.lag = now - edge;
  timeline.renderT = Math.max(timeline.renderT, now - timeline.lag);
  return timeline.renderT;
}

/** The delay others are drawn with right now, in ms (for the debug readout and tests). */
export const currentDelay = (timeline: Timeline) =>
  timeline.lags.length === 0 ? MIN_DELAY_MS : timeline.lag - spread(timeline.lags).fastest;

export type Sample = { t: number; x: number; y: number; f: LobbyFacing };
export type Pose = { x: number; y: number; facing: LobbyFacing; moving: boolean };
/** `lag`: drawn this much further in the past, ms (someone still in their arrival effect: arrival-fx.ts). */
export type Track = { samples: Sample[]; err: Point; lag?: number | null };

export const createTrack = (sample: Sample): Track => ({ samples: [sample], err: { x: 0, y: 0 } });

/** The position on a track at server time `t`, without the fading correction. */
export function sampleAt({ samples }: Track, t: number): Pose {
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  if (t <= first.t) return { x: first.x, y: first.y, facing: first.f, moving: false };
  if (t >= last.t) {
    const prev = samples[samples.length - 2];
    const gap = prev ? last.t - prev.t : 0;
    const moved = prev !== undefined && (prev.x !== last.x || prev.y !== last.y);
    const ahead = t - last.t;
    if (!prev || !moved || gap <= 0 || gap > EXTRAPOLATE_MS || ahead > EXTRAPOLATE_MS)
      return { x: last.x, y: last.y, facing: last.f, moving: false };
    const k = ahead / gap;
    return { x: last.x + (last.x - prev.x) * k, y: last.y + (last.y - prev.y) * k, facing: last.f, moving: true };
  }
  let i = samples.length - 1;
  while (i > 0 && samples[i - 1]!.t > t) i -= 1;
  const a = samples[i - 1]!;
  const b = samples[i]!;
  const f = (t - a.t) / (b.t - a.t || 1);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, facing: b.f, moving: a.x !== b.x || a.y !== b.y };
}

/**
 * Adds a position heard from the server. `renderT` is the time currently drawn: whatever the new
 * sample changes about that moment becomes a fading correction, not a jump. A sample further from
 * its neighbour than walking allows is a teleport (a seat, a door): the track starts over there.
 */
export function insertSample(track: Track, sample: Sample, roomT: number): void {
  const renderT = roomT - (track.lag ?? 0);
  const { samples } = track;
  if (samples.some((s) => s.t === sample.t)) return;
  const before = sampleAt(track, renderT);
  let at = samples.length;
  while (at > 0 && samples[at - 1]!.t > sample.t) at -= 1;
  const neighbour = samples[at - 1] ?? samples[at];
  if (neighbour) {
    const gap = Math.abs(sample.t - neighbour.t);
    const reach = (WALK_SPEED * 1.6 * gap) / 1000 + 48;
    if (Math.hypot(sample.x - neighbour.x, sample.y - neighbour.y) > reach) {
      track.samples = [sample];
      track.err = { x: 0, y: 0 };
      return;
    }
  }
  samples.splice(at, 0, sample);
  // Keep what the render time may still need: the newest sample at or before it, and everything after.
  let keep = 0;
  while (keep + 1 < samples.length && samples[keep + 1]!.t <= renderT - 1000) keep += 1;
  if (keep > 0) samples.splice(0, keep);
  if (samples.length > MAX_SAMPLES) samples.splice(0, samples.length - MAX_SAMPLES);
  const after = sampleAt(track, renderT);
  const err = { x: track.err.x + before.x - after.x, y: track.err.y + before.y - after.y };
  track.err = Math.hypot(err.x, err.y) > SNAP_ERROR ? { x: 0, y: 0 } : err;
}

/** Starts the track over at one position (someone sat down or arrived). */
export function resetTrack(track: Track, sample: Sample): void {
  track.samples = [sample];
  track.err = { x: 0, y: 0 };
}

/** Where to draw the person at `renderT`; fades the correction by `dtMs`. */
export function poseAt(track: Track, renderT: number, dtMs: number): Pose {
  const k = 0.5 ** (Math.max(0, dtMs) / ERROR_HALF_LIFE_MS);
  const { err } = track;
  track.err = Math.hypot(err.x, err.y) * k < 0.05 ? { x: 0, y: 0 } : { x: err.x * k, y: err.y * k };
  const pose = sampleAt(track, renderT - (track.lag ?? 0));
  return { ...pose, x: pose.x + track.err.x, y: pose.y + track.err.y };
}
