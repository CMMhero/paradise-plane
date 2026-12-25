import { shareScreenDef, shareViewerCap, type RoomObject } from "@plaza/contracts";
import { shareController } from "./share";
import { drawIdleScreen } from "./screen-idle";
import { playFrame } from "./world-play";
import { allShares, shareRoom, shareYou } from "./share-store";

/**
 * The meeting room's wall display, drawn on the room canvas (`draw` of the meeting screen handler).
 *
 * While someone presents and this browser receives the picture (or presents it), a frame of the
 * stream is copied into a small canvas a few times a second (`FRAME_MS`) and that copy is scaled
 * into the screen every frame, with a glass sheen, a LIVE badge and the presenter's name. Only
 * people in the meeting room ever hold the stream, so nobody elsewhere can see the picture. Someone
 * in the room who is not watching sees the LIVE card without a picture. With nobody presenting it
 * shows the bouncing mark and `SHARE_SCREENS` `idle` and that nothing is shared yet. The training room's big TV draws through `drawShareLive` and `drawShareIdle`
 * (training-tv.tsx) onto its glass.
 */

/** About six frames a second: enough for slides, cheap for the room canvas. */
export const FRAME_MS = 160;
/** The frame copy: sharp enough for the wall screens at a close zoom (v2.35: was 320x180). */
export const THUMB_W = 480;
export const THUMB_H = 270;

type Sampler = { stream: MediaStream; video: HTMLVideoElement; canvas: HTMLCanvasElement; at: number; ready: boolean };
let sampler: Sampler | null = null;

function samplerFor(stream: MediaStream | null): Sampler | null {
  if (sampler && sampler.stream !== stream) {
    sampler.video.srcObject = null;
    sampler = null;
  }
  if (!stream || typeof document === "undefined") return null;
  if (!sampler) {
    const video = document.createElement("video");
    // Silent and off screen: it only feeds frames to the wall.
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    void video.play().catch(() => {});
    const canvas = document.createElement("canvas");
    canvas.width = THUMB_W;
    canvas.height = THUMB_H;
    sampler = { stream, video, canvas, at: 0, ready: false };
  }
  return sampler;
}

/** Copies a new frame when one is due. Returns the copy, or null before the first frame. */
function frameOf(stream: MediaStream | null, now: number): HTMLCanvasElement | null {
  const current = samplerFor(stream);
  if (!current) return null;
  const { video, canvas } = current;
  const [tw, th] = [THUMB_W, THUMB_H];
  if (now - current.at >= FRAME_MS && video.readyState >= 2 && video.videoWidth > 0) {
    current.at = now;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      // Letterboxed into 16:9, so a portrait window is not stretched.
      const scale = Math.min(tw / video.videoWidth, th / video.videoHeight);
      const w = video.videoWidth * scale;
      const h = video.videoHeight * scale;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(video, (tw - w) / 2, (th - h) / 2, w, h);
      current.ready = true;
    }
  }
  return current.ready ? canvas : null;
}

/** Under the name of a screen nobody uses. */
const IDLE_LINE = "Nothing shared yet";

function sheen(ctx: CanvasRenderingContext2D, object: RoomObject) {
  // One hard-edged glint band, not a soft wash.
  const { x, y, w, h } = object;
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(x + w * 0.1, y);
  ctx.lineTo(x + w * 0.24, y);
  ctx.lineTo(x + w * 0.1, y + h);
  ctx.lineTo(x - w * 0.04, y + h);
  ctx.closePath();
  ctx.fill();
}

function caption(ctx: CanvasRenderingContext2D, object: RoomObject, text: string, live: boolean) {
  const size = Math.max(7, object.h * 0.11);
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  const pad = size * 0.5;
  if (live) {
    const label = "LIVE";
    const w = ctx.measureText(label).width + pad * 2;
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(object.x + pad, object.y + pad, w, size * 1.5);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.fillText(label, object.x + pad * 2, object.y + pad + size * 0.75);
  }
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(object.x, object.y + object.h - size * 1.7, object.w, size * 1.7);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.fillText(text, object.x + object.w / 2, object.y + object.h - size * 0.85, object.w - pad * 2);
}

/** The live share on screen `object`, or null when nobody presents there. */
export const liveShareOn = (object: string) =>
  allShares().find((heard) => heard.state.object === object && heard.state.sid)?.state ?? null;

/**
 * Nobody presents: the mark bounces over the glass (screen-idle.ts), with one quiet line along the bottom that
 * says what the screen is for and that it is free. Lets go of the frame copy.
 */
export function drawShareIdle(
  ctx: CanvasRenderingContext2D,
  object: Pick<RoomObject, "x" | "y" | "w" | "h">,
  now: number,
  title: string,
) {
  samplerFor(null);
  ctx.save();
  ctx.beginPath();
  ctx.rect(object.x, object.y, object.w, object.h);
  ctx.clip();
  drawIdleScreen(ctx, object, now, playFrame()?.reducedMotion ?? false);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#7f8da3";
  ctx.font = `600 ${Math.max(5, object.h * 0.075)}px system-ui, sans-serif`;
  ctx.fillText(`${title} · ${IDLE_LINE}`, object.x + object.w / 2, object.y + object.h * 0.95, object.w * 0.92);
  sheen(ctx, object as RoomObject);
  ctx.restore();
}

/** What a screen shows someone who holds no picture: paused, the room full, or a nudge to watch. */
export function noPictureText(
  state: { paused: boolean; viewers: readonly string[] },
  cap: number,
  you: string | null,
): string {
  if (state.paused) return "Paused";
  if (state.viewers.length >= cap && !(you && state.viewers.includes(you))) return `Screen full: ${cap} watching`;
  return "Open the screen to watch";
}

/** A live share on `object`'s rectangle: the picture, or a card, then the LIVE badge and who presents. */
export function drawShareLive(
  ctx: CanvasRenderingContext2D,
  object: RoomObject,
  state: NonNullable<ReturnType<typeof liveShareOn>>,
  now: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(object.x, object.y, object.w, object.h);
  ctx.clip();
  const local = shareController().local;
  const stream =
    local.phase === "presenting" && local.sid === state.sid
      ? local.localStream
      : local.viewer?.sid === state.sid
        ? local.viewer.stream
        : null;
  const frame = state.paused ? null : frameOf(stream, now);
  if (frame) {
    // Scaled into the screen, kept 16:9.
    const scale = Math.min(object.w / frame.width, object.h / frame.height);
    const w = frame.width * scale;
    const h = frame.height * scale;
    ctx.fillStyle = "#000";
    ctx.fillRect(object.x, object.y, object.w, object.h);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(frame, object.x + (object.w - w) / 2, object.y + (object.h - h) / 2, w, h);
  } else {
    ctx.fillStyle = "#111827";
    ctx.fillRect(object.x, object.y, object.w, object.h);
    ctx.fillStyle = "#cbd5e1";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${Math.max(7, object.h * 0.13)}px system-ui, sans-serif`;
    const room = shareRoom() ?? "";
    ctx.fillText(
      noPictureText(state, shareViewerCap(room, state.object), shareYou()),
      object.x + object.w / 2,
      object.y + object.h * 0.45,
      object.w * 0.9,
    );
  }
  sheen(ctx, object);
  caption(ctx, object, `${state.presenter_name ?? "Someone"} is presenting`, !state.paused);
  ctx.restore();
}

export function drawShareScreen(ctx: CanvasRenderingContext2D, object: RoomObject, now: number) {
  const state = liveShareOn(object.id);
  if (state) return drawShareLive(ctx, object, state, now);
  const title = shareScreenDef(shareRoom() ?? "", object.id)?.idle ?? "Meeting room";
  drawShareIdle(ctx, object, now, title);
}
