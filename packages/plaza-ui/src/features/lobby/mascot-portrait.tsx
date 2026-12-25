import type { MascotId } from "@plaza/contracts";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { BotFace } from "./mascot-art";
import { paintBust } from "./mascots";

/** A mascot's head and shoulders, alive: it blinks, moves its mouth while it says something, and can wave. */
export function MascotPortrait({
  id,
  face,
  saying = "",
  wave = false,
  size = 84,
}: {
  id: MascotId;
  face: BotFace;
  /** What it says beside the picture: its mouth goes for as long as that takes. */
  saying?: string;
  /** Raises a hand once, as it comes in. */
  wave?: boolean;
  size?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ face, saying, since: 0 });
  useLayoutEffect(() => {
    live.current = { face, saying, since: performance.now() };
  }, [face, saying]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const from = performance.now();
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const px = Math.round(size * dpr);
      if (ctx.canvas.width !== px) ctx.canvas.width = ctx.canvas.height = px;
      const { face: now, saying: text, since } = live.current;
      const at = performance.now();
      paintBust(ctx, id, {
        px,
        now: Date.now(),
        still: motion.matches,
        face: now,
        talking: at - since < text.length * 42,
        // Up, a wave of two seconds, and down for good.
        wave: wave ? Math.min(1, (at - from) / 300, Math.max(0, (2_600 - (at - from)) / 300)) : 0,
      });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [id, size, wave]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="shrink-0 rounded-2xl bg-layer-2"
      style={{ width: size, height: size }}
    />
  );
}
