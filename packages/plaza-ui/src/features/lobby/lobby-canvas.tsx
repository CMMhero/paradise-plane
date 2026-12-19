import { areaAt, INTERACT_RANGE, seatOf, type LobbyFacing, type LobbyRoomDef } from "@plaza/contracts";
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { drawScene, type DrawPerson } from "./lobby-draw";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import {
  cameraFor,
  facingOf,
  isWalking,
  latestPosition,
  nearestFreeSeat,
  personAt,
  positionAt,
  reconcile,
  screenToRoom,
  seatAt,
  stepLocal,
  takenSeats,
  type Camera,
  type Entry,
  type LobbyState,
  type Point,
} from "./lobby-state";
import { photoCache } from "./photo-cache";
import { paintRoom } from "./room-art";

const MOVE_EVERY_MS = 66;
const MAX_FRAME_MS = 100;
/** Seats this close to you get a hint ring. */
const HINT_RANGE = 150;
/** Device pixels per CSS pixel, at most: a 3x phone screen draws at 2x and nobody sees the difference. */
const MAX_DPR = 2;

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

/** Input shared by the canvas, the joystick and the buttons over the room. Mutated outside React. */
export type Controls = {
  keys: Set<string>;
  /** The joystick, each axis -1 to 1. */
  joy: Point;
  target: Point | null;
  /** A seat we are walking to; claimed once we are close. */
  pendingSeat: string | null;
};

export const createControls = (): Controls => ({
  keys: new Set(),
  joy: { x: 0, y: 0 },
  target: null,
  pendingSeat: null,
});

/** Walk to the nearest free seat and sit, or stand up. For the Sit button and the E key. */
export function sitOrStand(state: LobbyState, controls: Controls, onStand: () => void): void {
  const you = state.you ? state.people.get(state.you) : undefined;
  if (!you) return;
  if (you.person.seat) return onStand();
  const seat = nearestFreeSeat(state, you.person);
  if (!seat) return;
  controls.pendingSeat = seat.id;
  controls.target = { x: seat.x, y: seat.y };
}

type Props = {
  room: LobbyRoomDef;
  /** Everything the server told us. Mutated outside React; this component only reads it. */
  stateRef: { readonly current: LobbyState };
  controls: Controls;
  /** False while the socket is not open: we still draw, but do not send anything. */
  canMove: boolean;
  onMove: (x: number, y: number) => void;
  onSit: (seat: string) => void;
  onStand: () => void;
  /** Someone else was tapped, at this point in the page. */
  onPersonTap: (sub: string, at: { x: number; y: number }) => void;
  /** Where you are: a free seat in reach (for the Sit button) and the area you stand in. Called only on change. */
  onSpot: (spot: Spot) => void;
};

export type Spot = { nearSeat: boolean; area: string | null };

/** Which way someone walks, from their last two samples. */
function remoteFacing(entry: Entry): LobbyFacing | null {
  const n = entry.samples.length;
  return n < 2 ? null : facingOf(entry.samples[n - 2]!, entry.samples[n - 1]!);
}

/**
 * The room, drawn on a canvas that fills its container (width and height). The camera zooms so the
 * room covers the stage and follows you when it does not fit. Per-frame data lives in refs; React
 * never re-renders for a frame. Drawing runs at most 30 times a second on touch screens and 60
 * elsewhere, and stops while the tab is hidden.
 */
export function LobbyCanvas({ room, stateRef, controls, canMove, onMove, onSit, onStand, onPersonTap, onSpot }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const camera = useRef<Camera>({ scale: 1, x: 0, y: 0 });
  const drawn = useRef<{ sub: string; pos: Point }[]>([]);
  const live = useRef({ canMove, onMove, onSit, onSpot });
  live.current = { canMove, onMove, onSit, onSpot };

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const art = paintRoom(room);
    let accent = "#3c64b1";
    const readAccent = () => {
      const value = probeRef.current ? getComputedStyle(probeRef.current).backgroundColor : "";
      if (value) accent = value;
    };
    readAccent();
    const themeWatcher = new MutationObserver(readAccent);
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const frameMs = () => (coarse.matches ? 1000 / 30 : 1000 / 60) - 2;

    let font = FALLBACK_FONT;
    const stopFont = watchFont(
      () => wrap,
      (family) => {
        font = family;
      },
    );

    let view = { width: 0, height: 0 };
    const measure = () => {
      view = { width: Math.floor(wrap.clientWidth), height: Math.floor(wrap.clientHeight) };
    };
    const resize = new ResizeObserver(measure);
    resize.observe(wrap);
    window.addEventListener("resize", measure);
    measure();

    let local: Point | null = null;
    let localFacing: LobbyFacing = "down";
    let lastSent: Point | null = null;
    let lastSentAt = 0;
    let lastFrame = 0;
    let spot = "";
    let raf = 0;

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (lastFrame && ts - lastFrame < frameMs()) return;
      const dt = Math.min(MAX_FRAME_MS, lastFrame ? ts - lastFrame : 16);
      lastFrame = ts;
      if (view.width === 0 || view.height === 0) return;
      const now = Date.now();
      const state = stateRef.current;
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      const pxW = Math.round(view.width * dpr);
      const pxH = Math.round(view.height * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
        canvas.style.width = `${view.width}px`;
        canvas.style.height = `${view.height}px`;
      }

      // Our own character: predict from input, then trust the server if it moved us.
      const you = state.you ? state.people.get(state.you) : undefined;
      const server = state.you ? latestPosition(state, state.you) : null;
      if (!you || !server) {
        local = null;
      } else {
        if (!local) {
          local = { ...server };
          localFacing = you.person.facing;
        }
        let dx = controls.joy.x;
        let dy = controls.joy.y;
        for (const key of controls.keys) {
          const direction = KEY_DIRECTION[key];
          if (direction) {
            dx += direction.x;
            dy += direction.y;
          }
        }
        const steering = dx !== 0 || dy !== 0 || controls.target !== null;
        const seat = seatOf(room, you.person.seat);
        if (seat && !steering) {
          local = { x: seat.x, y: seat.y };
        } else {
          const stepped = stepLocal(room, local, { dx, dy, target: controls.target }, dt);
          localFacing = facingOf(local, stepped.pos) ?? localFacing;
          controls.target = stepped.target;
          if (dx !== 0 || dy !== 0) controls.pendingSeat = null;
          local = reconcile(stepped.pos, server);
        }
        const pending = seatOf(room, controls.pendingSeat);
        const { canMove: open, onMove: send, onSit: sit } = live.current;
        // Claim on arrival, not before: a move sent after the claim would walk off the seat again.
        if (pending && local.x === pending.x && local.y === pending.y && open) {
          controls.pendingSeat = null;
          controls.target = null;
          sit(pending.id);
        }
        const changed = !lastSent || local.x !== lastSent.x || local.y !== lastSent.y;
        if (open && changed && now - lastSentAt >= MOVE_EVERY_MS) {
          lastSent = { ...local };
          lastSentAt = now;
          send(Math.round(local.x * 10) / 10, Math.round(local.y * 10) / 10);
        }
      }

      const next: Spot = {
        nearSeat: local !== null && !you?.person.seat && nearestFreeSeat(state, local) !== null,
        area: local ? (areaAt(room, local.x, local.y)?.id ?? null) : null,
      };
      if (`${next.nearSeat}:${next.area}` !== spot) {
        spot = `${next.nearSeat}:${next.area}`;
        live.current.onSpot(next);
      }

      camera.current = cameraFor(room, view, local);
      const people: DrawPerson[] = [...state.people.values()].map((entry) => {
        const isYou = entry.person.sub === state.you;
        const pos = (isYou ? local : positionAt(state, entry.person.sub, now)) ?? entry.person;
        const walking = isYou ? lastSentAt > now - 150 : isWalking(entry, now);
        const facing = isYou
          ? localFacing
          : walking
            ? (remoteFacing(entry) ?? entry.person.facing)
            : entry.person.facing;
        return { entry, pos, isYou, walking, facing };
      });
      drawn.current = people.map(({ entry, pos }) => ({ sub: entry.person.sub, pos }));
      const taken = takenSeats(state);
      const seats = room.seats
        .filter(
          (seat) =>
            !taken.has(seat.id) &&
            local !== null &&
            (seat.id === controls.pendingSeat || Math.hypot(seat.x - local.x, seat.y - local.y) <= HINT_RANGE),
        )
        .map((seat) => ({ seat, active: seat.id === controls.pendingSeat }));
      drawScene(ctx, {
        room,
        art,
        camera: camera.current,
        dpr,
        view,
        people,
        seats,
        target: controls.pendingSeat ? null : controls.target,
        accent,
        now,
        reducedMotion: motion.matches,
        font,
        photos: photoCache,
      });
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
      window.removeEventListener("resize", measure);
      themeWatcher.disconnect();
      resize.disconnect();
      stopFont();
    };
  }, [room, stateRef, controls]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === "e" || key === "Enter") {
      event.preventDefault();
      if (!event.repeat) sitOrStand(stateRef.current, controls, onStand);
      return;
    }
    if (!KEY_DIRECTION[key]) return;
    event.preventDefault();
    controls.keys.add(key);
  };
  const onKeyUp = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    controls.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  };

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <span ref={probeRef} aria-hidden className="pointer-events-none absolute size-0 bg-accent-primary" />
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label={`${room.name}. Walk with the arrow keys or W A S D, or tap a spot. Tap a seat to sit, E to sit or stand. Tap someone to wave.`}
        className="block touch-none focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none"
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={() => controls.keys.clear()}
        onPointerDown={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (rect.width === 0) return;
          const point = screenToRoom(camera.current, event.clientX - rect.left, event.clientY - rect.top);
          const state = stateRef.current;
          const sub = personAt(drawn.current, point, state.you);
          if (sub) {
            // Too far to reach them: walk up first, so the wave lands by the time it is picked.
            const them = drawn.current.find((person) => person.sub === sub)!.pos;
            const me = drawn.current.find((person) => person.sub === state.you)?.pos;
            const gap = me ? Math.hypot(them.x - me.x, them.y - me.y) : 0;
            if (me && gap > INTERACT_RANGE * 0.8) {
              const stop = (gap - INTERACT_RANGE * 0.5) / gap;
              controls.pendingSeat = null;
              controls.target = { x: me.x + (them.x - me.x) * stop, y: me.y + (them.y - me.y) * stop };
            }
            return onPersonTap(sub, { x: event.clientX - rect.left, y: event.clientY - rect.top });
          }
          const seat = seatAt(room, point);
          if (seat && !takenSeats(state).has(seat.id)) {
            controls.pendingSeat = seat.id;
            controls.target = { x: seat.x, y: seat.y };
            return;
          }
          controls.pendingSeat = null;
          controls.target = point;
        }}
      />
    </div>
  );
}
