import { LOBBY_SIZE } from "@plaza/contracts";
import { useEffect, useRef, type MutableRefObject, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { drawPerson, drawRoom, type Palette } from "./lobby-draw";
import { latestPosition, positionAt, reconcile, stepLocal, type LobbyState, type Point } from "./lobby-state";

const MOVE_EVERY_MS = 66;
const MAX_FRAME_MS = 100;

const FALLBACK: Palette = {
  floor: "#ffffff",
  zone: "#eeeeee",
  furniture: "#d4d4d4",
  line: "#a3a3a3",
  text: "#171717",
  textSoft: "#525252",
  accent: "#3c64b1",
};

/** One hidden swatch per palette colour: the class on it is what Space's theme resolves. */
const PROBES: { key: keyof Palette; className: string; property: "backgroundColor" | "color" | "borderTopColor" }[] = [
  { key: "floor", className: "bg-surface-1", property: "backgroundColor" },
  { key: "zone", className: "bg-layer-2", property: "backgroundColor" },
  { key: "furniture", className: "border-subtle", property: "borderTopColor" },
  { key: "line", className: "border-strong", property: "borderTopColor" },
  { key: "text", className: "text-primary", property: "color" },
  { key: "textSoft", className: "text-secondary", property: "color" },
  { key: "accent", className: "bg-accent-primary", property: "backgroundColor" },
];

const KEY_DIRECTION: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  a: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  d: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  w: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  s: { x: 0, y: 1 },
};

type Props = {
  /** Everything the server told us. Mutated outside React; this component only reads it. */
  stateRef: MutableRefObject<LobbyState>;
  /** False while the socket is not open: we still draw, but do not send moves. */
  canMove: boolean;
  onMove: (x: number, y: number) => void;
};

/** The room, drawn on a canvas. Per-frame data lives in refs; React never re-renders for a frame. */
export function LobbyCanvas({ stateRef, canMove, onMove }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const keys = useRef(new Set<string>());
  const target = useRef<Point | null>(null);
  const live = useRef({ canMove, onMove });
  live.current = { canMove, onMove };

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const probe = probeRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !probe || !ctx) return;

    let palette = FALLBACK;
    const readPalette = () => {
      const next = { ...FALLBACK };
      for (const { key, property } of PROBES) {
        const node = probe.querySelector<HTMLElement>(`[data-probe="${key}"]`);
        const value = node ? getComputedStyle(node)[property] : "";
        if (value) next[key] = value;
      }
      palette = next;
    };
    readPalette();
    const themeWatcher = new MutationObserver(readPalette);
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motion.matches;
    const onMotion = () => {
      reduced = motion.matches;
    };
    motion.addEventListener("change", onMotion);

    let cssWidth = 0;
    const resize = new ResizeObserver(([entry]) => {
      cssWidth = Math.floor(entry?.contentRect.width ?? 0);
    });
    resize.observe(wrap);
    cssWidth = Math.floor(wrap.clientWidth);

    let local: Point | null = null;
    let lastSent: Point | null = null;
    let lastSentAt = 0;
    let lastFrame = 0;
    let raf = 0;

    const frame = () => {
      const now = Date.now();
      const dt = Math.min(MAX_FRAME_MS, lastFrame ? now - lastFrame : 16);
      lastFrame = now;
      const state = stateRef.current;

      if (cssWidth > 0) {
        const dpr = window.devicePixelRatio || 1;
        const pxW = Math.round(cssWidth * dpr);
        const pxH = Math.round(((cssWidth * LOBBY_SIZE.height) / LOBBY_SIZE.width) * dpr);
        if (canvas.width !== pxW || canvas.height !== pxH) {
          canvas.width = pxW;
          canvas.height = pxH;
          canvas.style.width = `${cssWidth}px`;
          canvas.style.height = `${pxH / dpr}px`;
        }
        const scale = pxW / LOBBY_SIZE.width;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        const cssScale = scale / dpr;

        // Our own avatar: predict from input, then trust the server if it moved us.
        const you = state.you;
        const server = you ? latestPosition(state, you) : null;
        if (!you || !server) {
          local = null;
        } else {
          local ??= { ...server };
          let dx = 0;
          let dy = 0;
          for (const key of keys.current) {
            const direction = KEY_DIRECTION[key];
            if (direction) {
              dx += direction.x;
              dy += direction.y;
            }
          }
          const stepped = stepLocal(local, { dx: Math.sign(dx), dy: Math.sign(dy), target: target.current }, dt);
          target.current = stepped.target;
          const moved = stepped.pos.x !== local.x || stepped.pos.y !== local.y;
          local = reconcile(stepped.pos, server);
          const { canMove: open, onMove: send } = live.current;
          const changed = !lastSent || local.x !== lastSent.x || local.y !== lastSent.y;
          if (open && changed && (!moved || now - lastSentAt >= MOVE_EVERY_MS)) {
            lastSent = { ...local };
            lastSentAt = now;
            send(Math.round(local.x * 10) / 10, Math.round(local.y * 10) / 10);
          }
        }

        drawRoom(ctx, palette, cssScale);
        const drawn = [...state.people.values()].map((entry) => {
          const isYou = entry.person.sub === state.you;
          const pos = (isYou ? local : positionAt(state, entry.person.sub, now)) ?? {
            x: entry.person.x,
            y: entry.person.y,
          };
          return { entry, pos, isYou };
        });
        drawn.sort((a, b) => a.pos.y - b.pos.y);
        for (const person of drawn) drawPerson(ctx, person, palette, cssScale, now, reduced);
      }
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else start();
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) start();

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      themeWatcher.disconnect();
      motion.removeEventListener("change", onMotion);
      resize.disconnect();
    };
  }, [stateRef]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (!KEY_DIRECTION[key]) return;
    event.preventDefault();
    keys.current.add(key);
  };
  const onKeyUp = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    keys.current.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  };

  return (
    <div ref={wrapRef} className="relative w-full overflow-hidden rounded-xl border bg-layer-1">
      <div ref={probeRef} aria-hidden className="pointer-events-none absolute size-0 overflow-hidden">
        {PROBES.map(({ key, className }) => (
          <span key={key} data-probe={key} className={`${className} border`} />
        ))}
      </div>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Lobby room. Walk with the arrow keys or W A S D, or click or tap a spot to walk there."
        className="block touch-none focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none"
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={() => keys.current.clear()}
        onPointerDown={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (rect.width === 0) return;
          target.current = {
            x: ((event.clientX - rect.left) / rect.width) * LOBBY_SIZE.width,
            y: ((event.clientY - rect.top) / rect.height) * LOBBY_SIZE.height,
          };
        }}
      />
    </div>
  );
}
