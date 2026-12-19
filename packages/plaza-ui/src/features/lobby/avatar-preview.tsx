import { AVATAR_RADIUS, type LobbyAvatar, type LobbyFacing } from "@plaza/contracts";
import { useEffect, useRef } from "react";
import { drawFigure } from "./figure-draw";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import { photoCache } from "./photo-cache";

/** The preview turns to show every side: front, right, back, left. */
const TURN: LobbyFacing[] = ["down", "right", "up", "left"];
const TURN_MS = 1_600;

/**
 * The character as the room draws it, turning slowly and walking on the spot, for the customiser.
 * It draws with the same `drawFigure` as the room, so the preview is exactly what others see.
 */
export function AvatarPreview({
  avatar,
  initials,
  photo,
  size = 160,
}: {
  avatar: LobbyAvatar;
  initials: string;
  photo: string | null;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ avatar, initials, photo });
  live.current = { avatar, initials, photo };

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
    const frame = () => {
      raf = requestAnimationFrame(frame);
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
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath();
      ctx.ellipse(0, AVATAR_RADIUS * 0.75, AVATAR_RADIUS * 0.8, AVATAR_RADIUS * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      drawFigure(ctx, {
        ...live.current,
        facing: still ? "down" : TURN[Math.floor(now / TURN_MS) % TURN.length]!,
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
      className="shrink-0 rounded-xl bg-layer-2"
      style={{ width: size, height: size }}
    />
  );
}
