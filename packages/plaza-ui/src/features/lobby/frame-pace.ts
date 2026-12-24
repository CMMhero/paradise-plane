/**
 * When the room is drawn, and at how many pixels. The browser calls back once per screen refresh
 * (60, 90, 120 or 144 a second, 30 in a phone's battery saver); the room is drawn on every n-th of
 * those, a whole number, so the gaps between frames are all the same length.
 *
 * On a phone the room runs at about 30 frames a second while nothing on screen walks, which is what
 * its swaying plants need, and at about 60 while someone does or the camera moves. A phone that
 * cannot hold that gets a steady 30 instead of an uneven 45, and is asked again later, less and
 * less often. Only one that is late at 30 because of pixels, not of script, draws fewer of them.
 */

/** Drawing for motion, and for a room where nobody moves. */
export const FAST_MS = 1000 / 60;
export const CALM_MS = 1000 / 30;
/** Under a sheet that hides it, the room only has to stay in step. */
export const COVERED_MS = 100;
/** Full pace is held this long after the last movement, so short stops do not change it. */
export const LINGER_MS = 700;
/** Device pixels per CSS pixel, at most: a 3x phone screen draws at 2x and nobody sees the difference. */
export const FULL_DPR = 2;
/** The least a struggling phone goes down to; an 11 px name is still 16 real pixels tall. */
export const LOW_DPR = 1.5;

/** How long frames are watched before they are judged. */
const WINDOW_MS = 1_500;
/** Nothing is judged this long after a start: a new room paints its picture and its sprites then. */
const SETTLE_MS = 2_500;
/** This share of frames late is a phone that cannot keep up. */
const LATE_SHARE = 0.25;
/** The wait before the higher setting is tried again; doubles every time it fails. */
const RETRY_MS = 20_000;
const RETRY_MAX_MS = 320_000;
/** A gap this long is a stall (a tab switch, a panel opening), not the pace of drawing. */
const STALL_MS = 400;
const SAMPLES = 24;

export type Want = "fast" | "calm" | "covered";

/** Every how many refreshes to draw for a frame each `targetMs`; on a tie (90 Hz) the longer gap. */
export const everyNth = (refreshMs: number, targetMs: number): number =>
  Math.max(1, Math.round(targetMs / Math.max(1, refreshMs) + 0.05));

type Trial = { held: boolean; until: number; wait: number };
const trial = (): Trial => ({ held: false, until: 0, wait: RETRY_MS });

export class FramePacer {
  /** Only phones and tablets adapt; a desktop always draws at full pace and full pixels. */
  private readonly coarse: () => boolean;
  private readonly gaps = new Float64Array(SAMPLES);
  private readonly sorted = new Float64Array(SAMPLES);
  private seen = 0;
  private refreshMs = FAST_MS;
  private lastTick = 0;
  private lastDraw = 0;
  private lastMove = -Infinity;
  private startedAt = 0;
  /** The gap frames are drawn at now, a whole number of refreshes. */
  private gapMs = FAST_MS;
  private fast = false;
  private watched = { since: 0, frames: 0, late: 0, cost: 0 };
  /** Held back from the full pace, and from full pixels, until a retry. */
  private readonly pace = trial();
  private readonly pixels = trial();

  constructor(coarse: () => boolean) {
    this.coarse = coarse;
  }

  /** Forget the clock (the tab was hidden), not what was learnt about the device. */
  restart(): void {
    this.lastTick = this.lastDraw = this.startedAt = 0;
    this.lastMove = -Infinity;
    this.clear(0);
  }

  private clear(at: number): void {
    const w = this.watched;
    w.since = at;
    w.frames = w.late = w.cost = 0;
  }

  /** The screen's refresh time: a low quartile, since a busy page only ever makes gaps longer. */
  private measure(gap: number): void {
    if (gap <= 0 || gap > 60) return;
    this.gaps[this.seen % SAMPLES] = gap;
    this.seen += 1;
    if (this.seen % SAMPLES !== 0) return;
    this.sorted.set(this.gaps);
    this.sorted.sort();
    this.refreshMs = this.sorted[SAMPLES >> 2]!;
  }

  /** At a screen refresh: whether to draw this one. `want` is what the last frame showed. */
  due(ts: number, want: Want): boolean {
    if (this.lastTick) this.measure(ts - this.lastTick);
    else this.startedAt = ts;
    this.lastTick = ts;
    if (want === "fast") this.lastMove = ts;
    const coarse = this.coarse();
    const moving = ts - this.lastMove < LINGER_MS;
    if (this.pace.held && ts >= this.pace.until) this.pace.held = false;
    const fast = want !== "covered" && (!coarse || (moving && !this.pace.held));
    if (fast !== this.fast) {
      this.fast = fast;
      this.clear(ts);
    }
    const target = want === "covered" ? COVERED_MS : fast ? FAST_MS : CALM_MS;
    this.gapMs = everyNth(this.refreshMs, target) * this.refreshMs;
    if (this.lastDraw && ts - this.lastDraw < this.gapMs - this.refreshMs / 2) return false;
    if (coarse && want !== "covered" && this.lastDraw) this.watch(ts, ts - this.lastDraw);
    this.lastDraw = ts;
    return true;
  }

  /** What the script part of the frame just drawn cost. */
  drew(costMs: number): void {
    this.watched.cost += costMs;
  }

  private watch(ts: number, gap: number): void {
    const w = this.watched;
    if (gap > STALL_MS || ts - this.startedAt < SETTLE_MS) return this.clear(ts);
    if (w.since === 0) w.since = ts;
    w.frames += 1;
    if (gap > this.gapMs + this.refreshMs * 0.7) w.late += 1;
    if (ts - w.since < WINDOW_MS) return;
    const late = w.late / w.frames >= LATE_SHARE;
    const scriptMs = w.cost / w.frames;
    this.clear(ts);
    if (!late) {
      // Room to spare at the calm pace: full pixels may be tried again once their wait is over.
      if (this.pixels.held && ts >= this.pixels.until) this.pixels.held = false;
      return;
    }
    if (this.fast) this.hold(this.pace, ts);
    // Late on pixels: script took less than half the time there was.
    else if (!this.pixels.held && scriptMs < this.gapMs / 2) this.hold(this.pixels, ts);
  }

  private hold(one: Trial, ts: number): void {
    one.held = true;
    one.until = ts + one.wait;
    one.wait = Math.min(RETRY_MAX_MS, one.wait * 2);
  }

  /** Held back right now: leave out what is only there to look nice (light-frame.ts). */
  get strained(): boolean {
    return this.pixels.held || this.pace.held;
  }

  /** Canvas pixels per CSS pixel on a screen of `device` pixels per CSS pixel. */
  dpr(device: number): number {
    return Math.min(this.pixels.held ? LOW_DPR : FULL_DPR, device || 1);
  }
}
