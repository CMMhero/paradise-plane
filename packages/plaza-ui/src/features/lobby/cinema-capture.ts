import { canvasFor, cinemaFileName, clipScale, clipType, pictureScale, type Rect, type Size } from "./cinema-frame";
import { releaseCanvas } from "./canvas-reset";
import { setDrawingClean } from "./clean-draw";
import { reportOnce } from "./draw-guard";
import type { Camera } from "./lobby-state";
import type { RoomArt } from "./room-layer";

/**
 * Pictures and clips of the room in cinematic mode. The frame that is taken is drawn once, on a
 * canvas of our own that only ever sees the scene (no other site's image, see clean-draw.ts), and
 * copied from there to the screen: so it is sharp at its own resolution, holds nothing but the
 * scene inside the frame, and can always be saved. Files go straight to this device's downloads;
 * nothing is sent anywhere.
 */

/** The longest clip. */
export const CLIP_MS = 60_000;

export type CaptureState = {
  /** When the clip being recorded began (Date.now), or null. */
  recordingSince: number | null;
  /** A picture or clip is being written. */
  saving: boolean;
  /** How the last one went, for a line in the control; `id` counts up. */
  done: { id: number; ok: boolean; text: string } | null;
};
let state: CaptureState = { recordingSince: null, saving: false, done: null };
const listeners = new Set<() => void>();
const set = (next: Partial<CaptureState>) => {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
};
const tell = (ok: boolean, text: string) => set({ saving: false, done: { id: (state.done?.id ?? 0) + 1, ok, text } });
export const captureState = (): CaptureState => state;
export const subscribeCapture = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Resolution of the picture the next frame takes; null when none was asked for. */
let picture: 1 | 2 | null = null;

type Clip = {
  type: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** The part of the stage it shows: another shape (a turned phone) ends it. */
  size: Size | null;
  recorder: MediaRecorder | null;
  chunks: Blob[];
  timer: number;
};
let clip: Clip | null = null;

let allowed = true;
/** Off in the restrooms (lobby-page.tsx): no picture or clip starts there, and one that runs is thrown away. */
export function allowCapture(ok: boolean): void {
  allowed = ok;
  if (ok) return;
  picture = null;
  if (clip) {
    clip.chunks.length = 0;
    const { recorder, timer } = clip;
    clip = null;
    window.clearTimeout(timer);
    if (recorder) {
      recorder.ondataavailable = recorder.onstop = null;
      if (recorder.state !== "inactive") recorder.stop();
    }
  }
  set({ recordingSince: null, saving: false });
}

export function takePicture(times: 1 | 2): void {
  if (!allowed || picture !== null || state.saving) return;
  picture = times;
  set({ saving: true });
}

/** What this browser records, or null: the button is not there then. */
export function clipSupport(): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined") return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  return clipType((type) => MediaRecorder.isTypeSupported(type));
}

export function startClip(now = Date.now()): void {
  const type = clipSupport();
  if (!allowed || clip || !type) return;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return tell(false, "This device has no room for a clip right now.");
  clip = { type, canvas, ctx, size: null, recorder: null, chunks: [], timer: window.setTimeout(stopClip, CLIP_MS) };
  set({ recordingSince: now });
}

export function stopClip(): void {
  const ending = clip;
  if (!ending) return;
  clip = null;
  window.clearTimeout(ending.timer);
  set({ recordingSince: null, saving: ending.recorder !== null });
  if (ending.recorder && ending.recorder.state !== "inactive") ending.recorder.stop();
  else releaseCanvas(ending.canvas);
}

function startRecorder(one: Clip): void {
  const { canvas } = one;
  try {
    const recorder = new MediaRecorder(canvas.captureStream(30), {
      mimeType: one.type,
      // About 0.12 bits a pixel at 30 frames: flat colours stay clean, a minute stays under 60 MB.
      videoBitsPerSecond: Math.min(8_000_000, Math.max(2_500_000, canvas.width * canvas.height * 30 * 0.12)),
    });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) one.chunks.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(one.chunks, { type: one.type.split(";")[0] });
      releaseCanvas(canvas);
      if (blob.size === 0) return tell(false, "The clip came out empty. Try again.");
      save(blob, "Clip saved to your downloads.");
    };
    recorder.onerror = () => {
      if (clip === one) stopClip();
    };
    recorder.start(1_000);
    one.recorder = recorder;
  } catch (error) {
    reportOnce("lobby clip", error);
    window.clearTimeout(one.timer);
    if (clip === one) clip = null;
    releaseCanvas(canvas);
    set({ recordingSince: null });
    tell(false, "This browser could not record the room. Take a picture instead.");
  }
}

function save(blob: Blob, text: string): void {
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = cinemaFileName(blob.type);
    document.body.appendChild(link);
    link.click();
    link.remove();
    // The download has its own copy of the address by then; a clip can take a moment to be read.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    tell(true, text);
  } catch (error) {
    reportOnce("lobby capture save", error);
    tell(false, "The browser did not let the file be saved. Take a screenshot instead.");
  }
}

/** A frame being taken: where to draw it, and `finish`, once it is drawn. */
export type Take = {
  ctx: CanvasRenderingContext2D;
  camera: Camera;
  dpr: number;
  view: Size;
  art: RoomArt;
  /** One picture, not a frame of a clip. */
  still: boolean;
  /** Copies it to the screen, inside the frame, and saves a picture. */
  finish: (screen: CanvasRenderingContext2D, screenDpr: number) => void;
};

type Ask = {
  /** The part of the stage in the frame, CSS pixels. */
  rect: Rect;
  camera: Camera;
  /** What the screen's canvas is drawn at, and the screen itself. */
  dpr: number;
  screenDpr: number;
  art: RoomArt;
  /** The room's still layer painted for one picture at its own scale. */
  sharpArt: () => RoomArt & { dispose(): void };
};

/** This frame's take, when a picture was asked for or a clip runs; else null, for free. */
export function takeFrame(ask: Ask): Take | null {
  if (picture === null && !clip) {
    setDrawingClean(false);
    return null;
  }
  const { rect, camera } = ask;
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  const part = { w: Math.round(rect.w), h: Math.round(rect.h) };
  const cam = { scale: camera.scale, x: camera.x + x / camera.scale, y: camera.y + y / camera.scale };
  const copy = (source: HTMLCanvasElement) => (screen: CanvasRenderingContext2D, dpr: number) => {
    screen.setTransform(1, 0, 0, 1, 0, 0);
    screen.globalAlpha = 1;
    screen.imageSmoothingEnabled = true;
    screen.drawImage(
      source,
      Math.round(x * dpr),
      Math.round(y * dpr),
      Math.round(part.w * dpr),
      Math.round(part.h * dpr),
    );
  };

  if (picture !== null) {
    const scale = pictureScale(part, ask.screenDpr, picture);
    picture = null;
    const canvas = document.createElement("canvas");
    Object.assign(canvas, canvasFor(part, scale));
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      tell(false, "This device has no room for a picture that size. Turn off double size and try again.");
      return null;
    }
    const sharp = Math.abs(scale - ask.dpr) > 0.001 ? ask.sharpArt() : null;
    setDrawingClean(true);
    return {
      ctx,
      camera: cam,
      dpr: scale,
      view: { width: canvas.width / scale, height: canvas.height / scale },
      // Without memory for a sharp room the one on screen is scaled up.
      art: sharp
        ? {
            frame: (k, now) => (sharp.frame(k, now).image ? sharp.frame(k, now) : ask.art.frame(k, now)),
            detail: (v, now) => sharp.detail?.(v, now) ?? { copies: [], covers: false },
          }
        : ask.art,
      still: true,
      finish: (screen, dpr) => {
        setDrawingClean(false);
        copy(canvas)(screen, dpr);
        sharp?.dispose();
        try {
          canvas.toBlob((blob) => {
            releaseCanvas(canvas);
            if (blob) save(blob, "Picture saved to your downloads.");
            else tell(false, "The picture did not fit in memory. Turn off double size and try again.");
          }, "image/png");
        } catch (error) {
          reportOnce("lobby picture", error);
          releaseCanvas(canvas);
          tell(false, "The browser did not let the picture be saved. Take a screenshot instead.");
        }
      },
    };
  }

  const one = clip!;
  if (!one.size) {
    one.size = { width: part.w, height: part.h };
    Object.assign(one.canvas, canvasFor(part, clipScale(part, ask.dpr), true));
  } else if (Math.abs(one.size.width - part.w) > 1 || Math.abs(one.size.height - part.h) > 1) {
    // Turned the phone, or resized the window: what there is, is the clip.
    stopClip();
    setDrawingClean(false);
    return null;
  }
  const scale = one.canvas.width / part.w;
  setDrawingClean(true);
  return {
    ctx: one.ctx,
    camera: cam,
    dpr: scale,
    view: { width: part.w, height: one.canvas.height / scale },
    art: ask.art,
    still: false,
    finish: (screen, dpr) => {
      setDrawingClean(false);
      copy(one.canvas)(screen, dpr);
      if (!one.recorder) startRecorder(one);
    },
  };
}
