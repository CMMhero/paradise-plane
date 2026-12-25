import { AVATAR_RADIUS, type LobbyAvatar, type LobbyFacing } from "@plaza/contracts";
import { useEffect, useLayoutEffect, useRef } from "react";
import { requestThumb, thumbKey, type ThumbZoom } from "./avatar-thumbs";
import { paintArrivalThumb, paintBubbleThumb } from "./chat-preview";
import { drawContactShadow, drawFigure } from "./figure-draw";
import { fineSprites } from "./figure-kit";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import { photoCache } from "./photo-cache";
import { whenNear } from "./near-view";
import { petOnItsWay } from "./figure-pets-all";
import { paintPetThumb } from "./pet-preview";

/** The preview turns to show every side: front, right, back, left. */
const TURN: LobbyFacing[] = ["down", "right", "up", "left"];
const TURN_MS = 1_600;
/** Thirty frames a second are plenty for a walk on the spot, on a 120 Hz phone too. */
const FRAME_MS = 1000 / 30 - 4;

/**
 * The character as the room draws it, turning slowly and walking on the spot, for the customiser.
 * It draws with the same `drawFigure` as the room, so the preview is exactly what others see.
 */
export function AvatarPreview({
  avatar,
  photo,
  size = 160,
  facing = null,
}: {
  avatar: LobbyAvatar;
  photo: string | null;
  size?: number;
  /** Hold this side to the viewer; null turns through all four. */
  facing?: LobbyFacing | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ avatar, photo, facing });
  useLayoutEffect(() => {
    live.current = { avatar, photo, facing };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let font = FALLBACK_FONT;
    const stopFont = watchFont(
      () => canvas,
      (family) => {
        font = family;
      },
    );
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let last = -Infinity;
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (ts - last < FRAME_MS) return;
      last = ts;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const px = Math.round(size * dpr);
      if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      const now = Date.now();
      const still = motion.matches;
      // The figure spans about 4.5 radii tall with a hat and aura; fit that in the box.
      const k = (size / (AVATAR_RADIUS * 4.6)) * dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, px, px);
      ctx.setTransform(k, 0, 0, k, px / 2, px * 0.68);
      drawContactShadow(ctx);
      const { facing: held, ...look } = live.current;
      drawFigure(ctx, {
        ...look,
        facing: held ?? (still ? "down" : TURN[Math.floor(now / TURN_MS) % TURN.length]!),
        seated: false,
        walking: !still,
        now,
        reducedMotion: still,
        font,
        photos: photoCache,
      });
    };
    const start = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      stopFont();
    };
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Preview of your character"
      className="aspect-square shrink-0 rounded-xl bg-layer-2"
      style={{ width: size, height: size }}
    />
  );
}

/** How much of the figure a thumbnail frames: `span` lobby units tall, centred `cy` units above the feet. */
const ZOOM: Record<ThumbZoom, { span: number; cy: number }> = {
  all: { span: AVATAR_RADIUS * 4.6, cy: -AVATAR_RADIUS * 0.83 },
  body: { span: AVATAR_RADIUS * 3.4, cy: -AVATAR_RADIUS * 0.7 },
  /** Clothes and things worn or carried: the chin down to the shoes, so the garment fills the tile. */
  wear: { span: AVATAR_RADIUS * 2.5, cy: -AVATAR_RADIUS * 0.2 },
  /** The hem, pants and shoes, for the pants and shoes pickers. */
  legs: { span: AVATAR_RADIUS * 1.6, cy: AVATAR_RADIUS * 0.4 },
  head: { span: AVATAR_RADIUS * 2.8, cy: -AVATAR_RADIUS * 1.2 },
  /** The head filling a round avatar, a hat just inside. */
  portrait: { span: AVATAR_RADIUS * 2.15, cy: -AVATAR_RADIUS * 0.98 },
  face: { span: AVATAR_RADIUS * 1.9, cy: -AVATAR_RADIUS * 0.85 },
  /** The companion alone (`paintPetThumb`). */
  pet: { span: AVATAR_RADIUS * 1.62, cy: AVATAR_RADIUS * 0.42 },
  /** The chat bubble alone (`paintBubbleThumb`), and the figure mid-arrival, which frames itself (`paintArrivalThumb`). */
  bubble: { span: 62, cy: 0 },
  arrival: { span: AVATAR_RADIUS * 4.6, cy: 0 },
};
export type { ThumbZoom };

/**
 * One still frame of the figure, framed on the part being chosen. It is painted once per look,
 * framing and size into the shared thumbnail cache (`avatar-thumbs.ts`), in short slices and only
 * once the tile scrolls into view, then copied into this canvas. A tab of thirty-six hats costs
 * nothing until it is seen, and nothing again when reopened. Without a canvas (tests) it stays an
 * empty box.
 */
export function AvatarThumb({
  avatar,
  photo,
  zoom = "all",
  size = 44,
}: {
  avatar: LobbyAvatar;
  photo: string | null;
  zoom?: ThumbZoom;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Once near the screen it stays so: a new look is painted straight away. */
  const seen = useRef(false);
  // Two pixels per point keeps a tab of tiles light; one large still gets the phone's full three.
  const dpr = typeof window === "undefined" ? 1 : Math.min(size > 100 ? 3 : 2, window.devicePixelRatio || 1);
  const px = Math.round(size * dpr);
  const key = thumbKey(avatar, zoom, size, dpr);
  const live = useRef({ avatar, photo });
  useLayoutEffect(() => {
    live.current = { avatar, photo };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancel = () => {};
    const paint = () => {
      cancel = requestThumb(
        key,
        px,
        (ctx, side) =>
          fineSprites(() => {
            const { span, cy } = ZOOM[zoom];
            const k = side / span;
            ctx.setTransform(k, 0, 0, k, side / 2, side / 2 - cy * k);
            if (zoom === "pet") {
              paintPetThumb(ctx, live.current.avatar);
              return;
            }
            if (zoom === "bubble") return paintBubbleThumb(ctx, live.current.avatar);
            if (zoom === "arrival") return paintArrivalThumb(ctx, side, live.current);
            drawFigure(ctx, {
              ...live.current,
              facing: "down",
              seated: false,
              walking: false,
              now: 0,
              reducedMotion: true,
              font: FALLBACK_FONT,
              photos: photoCache,
              pool: "thumb",
            });
          }),
        (image) => {
          const ctx = image ? canvas.getContext("2d") : null;
          if (!ctx || !image) return;
          canvas.width = px;
          canvas.height = px;
          ctx.drawImage(image, 0, 0);
        },
      );
    };
    const ask = () => {
      seen.current = true;
      // A picture is painted once and kept, so one with a pet in it waits for the pet's drawing.
      const wait = zoom === "pet" || zoom === "all" ? petOnItsWay(live.current.avatar.pet) : null;
      if (!wait) return paint();
      let gone = false;
      cancel = () => {
        gone = true;
      };
      void wait.then(() => {
        if (!gone) paint();
      });
    };
    if (seen.current) {
      ask();
      return () => cancel();
    }
    const stop = whenNear(canvas, ask);
    return () => {
      stop();
      cancel();
    };
  }, [key, px, zoom]);

  return (
    <canvas ref={canvasRef} aria-hidden className="aspect-square shrink-0" style={{ width: size, height: size }} />
  );
}
