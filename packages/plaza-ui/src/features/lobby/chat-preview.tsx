import { AVATAR_RADIUS, type LobbyArrival, type LobbyAvatar, type LobbyChatBubble } from "@plaza/contracts";
import { useEffect, useLayoutEffect, useRef } from "react";
import { arrivalMs, arrivalPhase, drawArriving } from "./arrival-fx";
import { drawChatBubble, isLiveBubble, type BubbleScene } from "./bubble-styles";
import { drawContactShadow, drawFigure } from "./figure-draw";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import { photoCache } from "./photo-cache";

const R = AVATAR_RADIUS;

// ---------------------------------------------------------------------------------------------
// Stills, for the pickers' and the Collection's tiles

const stillScene: BubbleScene = { size: 12, width: 400, font: FALLBACK_FONT, now: 0, reducedMotion: true };

/** A swatch of the bubble, centred on the origin in a box about 62 units wide. */
export function paintBubbleThumb(ctx: CanvasRenderingContext2D, a: LobbyAvatar, now = 0, reducedMotion = true) {
  stillScene.now = now;
  stillScene.reducedMotion = reducedMotion;
  ctx.translate(-200, 0);
  drawChatBubble(ctx, stillScene, a.chat_bubble, a.color, "Hi!", 200, 25);
}

/** The moment that tells each effect best, and how much of the scene it needs: `span` units tall, centred `cy`. */
const STILL: Record<LobbyArrival, { p: number; span: number; cy: number }> = {
  none: { p: 0, span: R * 4.6, cy: -R * 0.83 },
  poof: { p: 0.34, span: R * 5, cy: -R * 0.6 },
  splash: { p: 0.36, span: R * 5.4, cy: -R * 0.9 },
  parcel: { p: 0.55, span: R * 5.8, cy: -R * 1.3 },
  lift: { p: 0.42, span: R * 5.4, cy: -R * 1.25 },
  beam: { p: 0.62, span: R * 9, cy: -R * 2.9 },
  fireworks: { p: 0.62, span: R * 10.6, cy: -R * 3.9 },
  stomp: { p: 0.32, span: R * 6, cy: -R * 0.8 },
  portal: { p: 0.42, span: R * 5.2, cy: -R * 0.7 },
  pipe: { p: 0.44, span: R * 6.4, cy: -R * 1.3 },
  crane: { p: 0.4, span: R * 8, cy: -R * 2.2 },
  blueprint: { p: 0.5, span: R * 5.2, cy: -R * 1.1 },
  gunungan: { p: 0.55, span: R * 5.6, cy: -R * 1.1 },
  balloons: { p: 0.62, span: R * 7.6, cy: -R * 2 },
  glitch: { p: 0.45, span: R * 5, cy: -R * 0.8 },
  whirlwind: { p: 0.56, span: R * 5.2, cy: -R * 0.9 },
  ice: { p: 0.4, span: R * 5.2, cy: -R * 1 },
  curtain: { p: 0.5, span: R * 5.6, cy: -R * 1.1 },
  weld: { p: 0.42, span: R * 5.2, cy: -R * 0.9 },
};

type Who = { avatar: LobbyAvatar; photo: string | null };

/** One still of the figure mid-arrival, in a canvas `side` device pixels square. */
export function paintArrivalThumb(ctx: CanvasRenderingContext2D, side: number, who: Who) {
  const { arrival } = who.avatar;
  // A choice that is no effect of its own ("same as arriving") shows the person alone.
  const { p, span, cy } = STILL[arrival] ?? STILL.none;
  const k = side / span;
  ctx.setTransform(k, 0, 0, k, side / 2, side / 2 - cy * k);
  const figure = () => paintFigure(ctx, who, 0, true, FALLBACK_FONT, "thumb");
  if (arrival === "none" || !(arrival in STILL)) figure();
  else drawArriving(ctx, arrival, p, ORIGIN, ORIGIN, figure);
}
const ORIGIN = { x: 0, y: 0 };

function paintFigure(
  ctx: CanvasRenderingContext2D,
  who: Who,
  now: number,
  reducedMotion: boolean,
  font: string,
  pool?: "thumb",
) {
  drawContactShadow(ctx);
  drawFigure(ctx, {
    ...who,
    facing: "down",
    seated: false,
    walking: false,
    now,
    reducedMotion,
    font,
    photos: photoCache,
    ...(pool ? { pool } : {}),
  });
}

// ---------------------------------------------------------------------------------------------
// Live

/** A frame loop that runs only while `canvas` is on screen and the page is visible, about 30 a second. */
function loopWhileSeen(canvas: HTMLCanvasElement, frame: (now: number) => void): () => void {
  let raf = 0;
  let last = -Infinity;
  let seen = typeof IntersectionObserver !== "function";
  const tick = (ts: number) => {
    raf = requestAnimationFrame(tick);
    if (ts - last < 1000 / 30 - 4) return;
    last = ts;
    frame(Date.now());
  };
  const sync = () => {
    cancelAnimationFrame(raf);
    if (seen && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const io =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
          seen = entries[entries.length - 1]?.isIntersecting ?? false;
          sync();
        })
      : null;
  io?.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  sync();
  return () => {
    cancelAnimationFrame(raf);
    io?.disconnect();
    document.removeEventListener("visibilitychange", sync);
  };
}

/** Sizes the canvas to its box at up to 2x; returns the pixel ratio. */
function fit(canvas: HTMLCanvasElement): number {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return dpr;
}

/** One bubble style on its tile, moving when the style does (and motion is welcome). */
export function BubbleSwatch({
  avatar,
  value,
  size = 56,
}: {
  avatar: LobbyAvatar;
  value: LobbyChatBubble;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { color } = avatar;
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = !isLiveBubble(value) || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const look = { ...avatar, color, chat_bubble: value };
    const draw = (now: number) => {
      fit(canvas);
      const k = canvas.width / 62;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
      paintBubbleThumb(ctx, look, now, still);
    };
    if (still) {
      draw(0);
      return;
    }
    return loopWhileSeen(canvas, draw);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only the colour of the look shows here
  }, [value, color]);
  return (
    <canvas ref={canvasRef} aria-hidden className="aspect-square shrink-0" style={{ width: size, height: size }} />
  );
}

const LINE = "Lunch at 12? Coffee is on me today, bring a friend.";
/** The preview's little play: arrive, type, say it, and again. */
const EMPTY_MS = 350;
const TYPE_AT = EMPTY_MS + 1_800;
const SAY_AT = TYPE_AT + 1_300;
const PLAY_MS = SAY_AT + 4_200;

/**
 * You in the room as others see it: arriving with the picked effect, the typing dots, then a line in the
 * picked bubble, round and round. A new pick starts the play where that pick shows. Reduced motion
 * shows the bubble alone.
 */
export function ChatPreview({ avatar, photo }: Who) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<Who>({ avatar, photo });
  const start = useRef(0);
  useLayoutEffect(() => {
    live.current = { avatar, photo };
  });
  const { chat_bubble: style, arrival } = avatar;
  const first = useRef({ style, arrival });
  useEffect(() => {
    const was = first.current;
    if (was.arrival !== arrival) start.current = Date.now();
    else if (was.style !== style) start.current = Date.now() - TYPE_AT;
    first.current = { style, arrival };
  }, [style, arrival]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (start.current === 0) start.current = Date.now() - TYPE_AT;
    let font = FALLBACK_FONT;
    const stopFont = watchFont(
      () => canvas,
      (family) => {
        font = family;
      },
    );
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scene: BubbleScene = { size: 12, width: 0, font, now: 0, reducedMotion: false };
    const stop = loopWhileSeen(canvas, (now) => {
      const dpr = fit(canvas);
      const still = motion.matches;
      const who = live.current;
      const effect = who.avatar.arrival;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const x = canvas.clientWidth / 2;
      const y = canvas.clientHeight - R * 1.7;
      const at = still ? SAY_AT + 500 : (now - start.current) % PLAY_MS;
      const spot = { x, y };
      const figure = () => {
        ctx.save();
        ctx.translate(x, y);
        paintFigure(ctx, who, now, still, font);
        ctx.restore();
      };
      const p = arrivalPhase({ at: EMPTY_MS }, effect, at, still);
      // Nobody there yet, then in they come.
      if (p !== null && effect !== "none") drawArriving(ctx, effect, p, spot, spot, figure);
      else if (effect === "none" || at >= EMPTY_MS + arrivalMs(effect)) figure();
      if (at < TYPE_AT) return;
      scene.width = canvas.clientWidth;
      scene.font = font;
      scene.now = now;
      scene.reducedMotion = still;
      const { chat_bubble, color } = who.avatar;
      drawChatBubble(ctx, scene, chat_bubble, color, at < SAY_AT ? null : LINE, x, y - R * 2.1);
    });
    return () => {
      stop();
      stopFont();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Preview of your chat bubble and arrival"
      className="block h-40 w-full rounded-xl bg-layer-2"
    />
  );
}
