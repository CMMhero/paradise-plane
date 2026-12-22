import type { LobbyRoomDef } from "@plaza/contracts";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { onCanvasReset } from "./canvas-reset";
import { thumbs, THUMB_MAX_DPR, type ThumbCache, type ThumbRequest } from "./room-thumb";
import { cloudCover, currentWeather } from "./weather";

/**
 * A small picture of a real room (see `room-thumb.ts`) drawn into its own canvas, sized in CSS
 * pixels. It asks for the picture only once it is on screen, copies it in when it is painted, and
 * paints again if the GPU wiped the canvases. Until then the canvas is empty and the tile's tint
 * shows. The canvas holds its own copy, so the cache may free its picture whenever it likes.
 */

export type RoomThumbProps = {
  room: LobbyRoomDef;
  width: number;
  height: number;
  className?: string;
  /** The cache to paint through (the shared one unless a test brings its own). */
  cache?: ThumbCache;
};

export function RoomThumb({ room, width, height, className, cache = thumbs }: RoomThumbProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  // Bumped when the GPU wiped the canvases: the copy in this one is blank.
  const [wipes, setWipes] = useState(0);

  useEffect(() => {
    const canvas = ref.current;
    if (seen || !canvas || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [seen]);

  useEffect(() => onCanvasReset(() => setWipes((n) => n + 1)), []);

  useEffect(() => {
    const canvas = ref.current;
    if (!seen || !canvas || width <= 0 || height <= 0) return;
    const dpr = Math.min(THUMB_MAX_DPR, window.devicePixelRatio || 1);
    const request: ThumbRequest = {
      room,
      width,
      height,
      dpr,
      now: Date.now(),
      weather: { cloud: cloudCover(currentWeather()) },
    };
    return cache.request(request, (image) => {
      const ctx = canvas.getContext("2d");
      if (!image || !ctx) return;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    });
  }, [seen, room, width, height, wipes, cache]);

  // Free the pixels when the tile goes away.
  useEffect(
    () => () => {
      const canvas = ref.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    },
    [],
  );

  return (
    <canvas
      ref={ref}
      aria-hidden
      data-room-thumb={room.id}
      className={cn("pointer-events-none block", className)}
      style={{ width, height }}
    />
  );
}
