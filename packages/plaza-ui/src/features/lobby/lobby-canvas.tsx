import {
  AVATAR_RADIUS,
  areaAt,
  clampToWalk,
  doorAt,
  INTERACT_RANGE,
  seatOf,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomDoor,
} from "@plaza/contracts";
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { easeZoom, pinchZoom, wheelZoom, type ZoomStore } from "./camera";
import type { CardAnchor } from "./dm/person-card";
import { poseAt, renderTime } from "./interp";
import { drawScene, type DoorSign, type DrawPerson } from "./lobby-draw";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import {
  cameraFor,
  nearestFreeSeat,
  roomToScreen,
  screenToRoom,
  seatAt,
  takenSeats,
  type Camera,
  type LobbyState,
  type Point,
} from "./lobby-state";
import { shownAt, type Intent } from "./motion";
import { isTap, personHit, type Placed } from "./person-pick";
import { photoCache } from "./photo-cache";
import { paintRoom } from "./room-art";
import { WALK_KEYS } from "./shortcuts";

const MAX_FRAME_MS = 100;
/** Seats this close to you get a hint ring. */
const HINT_RANGE = 150;
/** E goes through a door this close to you. */
const DOOR_RANGE = 70;
/** CSS pixels at the bottom of the stage under the floating action bar: the camera keeps the room above it. */
const BAR_INSET = 68;
/** Device pixels per CSS pixel, at most: a 3x phone screen draws at 2x and nobody sees the difference. */
const MAX_DPR = 2;

/** Input shared by the canvas, the joystick, the keyboard and the buttons over the room. Mutated outside React. */
export type Controls = {
  /** Walking keys held, as `WALK_KEYS` keys. */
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

/** The door you stand at or next to, for E. */
export function doorNear(state: LobbyState): RoomDoor | null {
  const self = state.self;
  return self ? doorAt(state.room, self.pos, DOOR_RANGE) : null;
}

/** Walk to the nearest free seat and sit, or stand up. For the Sit button and the E key. */
export function sitOrStand(state: LobbyState, controls: Controls, onStand: () => void): void {
  const you = state.you ? state.people.get(state.you) : undefined;
  if (!you || !state.self) return;
  if (you.person.seat) return onStand();
  const seat = nearestFreeSeat(state, state.self.pos);
  if (!seat) return;
  controls.pendingSeat = seat.id;
  controls.target = { x: seat.x, y: seat.y };
}

/** What the person is pressing, as one intent: keys and the joystick beat a tapped spot. */
export function intentOf(controls: Controls): Intent {
  let dx = controls.joy.x;
  let dy = controls.joy.y;
  for (const key of controls.keys) {
    const direction = WALK_KEYS[key];
    if (direction) {
      dx += direction.x;
      dy += direction.y;
    }
  }
  if (dx !== 0 || dy !== 0) return { dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)) };
  return controls.target ? { tx: controls.target.x, ty: controls.target.y } : null;
}

export type Spot = { nearSeat: boolean; area: string | null; door: RoomDoor | null };

/** A frame as the lobby's trace hook records it (`window.__lobbyTrace`, set by measurement scripts). */
type TraceFrame = { t: number; p: [string, number, number][] };

type Props = {
  room: LobbyRoomDef;
  /** Everything the server told us, and you predicted. Mutated outside React; this component only reads it. */
  stateRef: { readonly current: LobbyState };
  controls: Controls;
  /** People per room, for the signs over the Hallway's doors. */
  counts: Partial<Record<LobbyRoomId, number>>;
  /** One frame of your walking (see `LobbySession.walk`). */
  onWalk: (intent: Intent, dtMs: number) => void;
  onSit: (seat: string) => void;
  /** You walked into a door. */
  onDoor: (door: RoomDoor) => void;
  /** Someone else was tapped: where they stand on screen, in stage CSS pixels. */
  onPersonTap: (sub: string, at: CardAnchor) => void;
  /** The zoom the person asked for; the canvas eases towards it and writes wheel and pinch into it. */
  zoom: ZoomStore;
  /** Where you are: a free seat in reach, the area and the door you stand at. Called only on change. */
  onSpot: (spot: Spot) => void;
};

/**
 * The room, drawn on a canvas that fills its container. Drawing runs on its own clock
 * (requestAnimationFrame with the real frame time), apart from the network: you walk by
 * prediction, others are drawn from their tracks at the timeline's render time. Per-frame data
 * lives in refs; React never re-renders for a frame. At most 30 frames a second on touch screens
 * and 60 elsewhere; stops while the tab is hidden.
 */
export function LobbyCanvas({
  room,
  stateRef,
  controls,
  counts,
  onWalk,
  onSit,
  onDoor,
  onPersonTap,
  onSpot,
  zoom,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const camera = useRef<Camera>({ scale: 1, x: 0, y: 0 });
  const drawn = useRef<Placed[]>([]);
  /** Fingers (and the mouse) down on the canvas, by pointer id: where each started and is now. */
  const pointers = useRef(new Map<number, { start: Point; at: Point }>());
  /** A two-finger pinch in progress; its fingers never count as a tap. */
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const live = useRef({ counts, onWalk, onSit, onDoor, onSpot });
  live.current = { counts, onWalk, onSit, onDoor, onSpot };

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

    /** Wheel and trackpad pinch over the room zoom it: always in full screen or with Ctrl (a
     * trackpad pinch), otherwise once the room has focus (clicked or tabbed to), so scrolling the
     * page past the lobby is never caught. Non-passive, so preventDefault keeps the page still. */
    const onWheel = (event: WheelEvent) => {
      const fullscreen = wrap.closest("[data-fullscreen]") !== null;
      if (!fullscreen && !event.ctrlKey && document.activeElement !== canvas) return;
      event.preventDefault();
      zoom.set(wheelZoom(zoom.get(), event.deltaY, event.deltaMode, event.ctrlKey), { instant: event.ctrlKey });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    let shownZoom = zoom.get();
    let lastFrame = 0;
    let spot = "";
    /** The door you stood in last frame: walking into one counts, standing in it after arriving does not. */
    let inDoor: string | null = null;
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

      const you = state.you ? state.people.get(state.you) : undefined;
      const self = state.self;
      let local: Point | null = null;
      if (you && self) {
        const intent = intentOf(controls);
        const seated = seatOf(room, you.person.seat) !== null;
        // Seated and not steering: stay put. Any key, stick or tap walks off the seat.
        live.current.onWalk(seated && !intent ? null : intent, dt);
        if ("dx" in (intent ?? {})) controls.pendingSeat = null;
        if (controls.target) {
          const goal = clampToWalk(room, controls.target);
          if (Math.hypot(goal.x - self.pos.x, goal.y - self.pos.y) < 0.01) controls.target = null;
        }
        const pending = seatOf(room, controls.pendingSeat);
        // Claim on arrival, not before: a step sent after the claim would walk off the seat again.
        if (pending && self.pos.x === pending.x && self.pos.y === pending.y) {
          controls.pendingSeat = null;
          controls.target = null;
          live.current.onSit(pending.id);
        }
        const door = doorAt(room, self.pos);
        if (door && door.id !== inDoor && self.moving) live.current.onDoor(door);
        inDoor = door?.id ?? null;
        local = shownAt(self, dt);
      }

      const next: Spot = {
        nearSeat: self !== null && !you?.person.seat && nearestFreeSeat(state, self.pos) !== null,
        area: self ? (areaAt(room, self.pos.x, self.pos.y)?.id ?? null) : null,
        door: self ? doorAt(room, self.pos, DOOR_RANGE) : null,
      };
      const key = `${next.nearSeat}:${next.area}:${next.door?.id}`;
      if (key !== spot) {
        spot = key;
        live.current.onSpot(next);
      }

      shownZoom = zoom.takeInstant() ? zoom.get() : easeZoom(shownZoom, zoom.get(), dt, motion.matches);
      camera.current = cameraFor(room, view, local, BAR_INSET, shownZoom);
      const renderT = renderTime(state.timeline, now);
      const people: DrawPerson[] = [...state.people.values()].map((entry) => {
        if (entry.person.sub === state.you && self && local)
          return { entry, pos: local, isYou: true, walking: self.moving, facing: self.facing };
        const pose = poseAt(entry.track, renderT, dt);
        return {
          entry,
          pos: pose,
          isYou: false,
          walking: pose.moving,
          facing: pose.moving ? pose.facing : entry.person.facing,
        };
      });
      drawn.current = people.map(({ entry, pos }) => ({ sub: entry.person.sub, pos }));
      const trace = (window as { __lobbyTrace?: TraceFrame[] }).__lobbyTrace;
      if (trace)
        trace.push({ t: performance.now(), p: people.map(({ entry, pos }) => [entry.person.sub, pos.x, pos.y]) });

      const taken = takenSeats(state);
      const seats = room.seats
        .filter(
          (seat) =>
            !taken.has(seat.id) &&
            self !== null &&
            (seat.id === controls.pendingSeat || Math.hypot(seat.x - self.pos.x, seat.y - self.pos.y) <= HINT_RANGE),
        )
        .map((seat) => ({ seat, active: seat.id === controls.pendingSeat }));
      const doors: DoorSign[] = room.doors.map((door) => ({ door, count: live.current.counts[door.to] ?? null }));
      drawScene(ctx, {
        room,
        art,
        camera: camera.current,
        dpr,
        view,
        people,
        seats,
        doors,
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
      canvas.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", measure);
      themeWatcher.disconnect();
      resize.disconnect();
      stopFont();
    };
  }, [room, stateRef, controls, zoom]);

  /** A tap (not a drag, not part of a pinch) at a point in the canvas, CSS pixels. */
  const tap = (px: number, py: number) => {
    const cam = camera.current;
    const point = screenToRoom(cam, px, py);
    const state = stateRef.current;
    const sub = personHit(drawn.current, point, state.you, cam.scale);
    if (sub) {
      const them = drawn.current.find((person) => person.sub === sub)!.pos;
      // Too far to reach them: walk up first, so the wave lands by the time it is picked.
      const me = drawn.current.find((person) => person.sub === state.you)?.pos;
      const gap = me ? Math.hypot(them.x - me.x, them.y - me.y) : 0;
      if (me && gap > INTERACT_RANGE * 0.8) {
        const stop = (gap - INTERACT_RANGE * 0.5) / gap;
        controls.pendingSeat = null;
        controls.target = { x: me.x + (them.x - me.x) * stop, y: me.y + (them.y - me.y) * stop };
      }
      // The card goes over their name tag (drawn at screen size, about 18px tall) or under their feet.
      const tag = roomToScreen(cam, them.x, them.y - AVATAR_RADIUS * 2.05);
      const feet = roomToScreen(cam, them.x, them.y + AVATAR_RADIUS * 0.8);
      return onPersonTap(sub, { x: tag.x, y: tag.y - 20, feet: feet.y });
    }
    const seat = seatAt(room, point);
    if (seat && !takenSeats(state).has(seat.id)) {
      controls.pendingSeat = seat.id;
      controls.target = { x: seat.x, y: seat.y };
      return;
    }
    // A tap on a door (or on its frame in the wall) walks into it.
    const door = doorAt(room, point, 40);
    controls.pendingSeat = null;
    controls.target = door ? { x: door.x + door.w / 2, y: door.y + door.h / 2 } : point;
  };

  const local = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) : 0;
  };

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <span ref={probeRef} aria-hidden className="pointer-events-none absolute size-0 bg-accent-primary" />
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label={`${room.name}. Walk with the arrow keys or W A S D, or tap a spot. Tap a seat to sit, E to sit, stand or go through a door. Tap someone to say hi, view their profile or message them. Plus and minus zoom, 0 resets. Press ? for every shortcut.`}
        className="block touch-none focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none focus-visible:ring-inset"
        onBlur={() => controls.keys.clear()}
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" && event.button !== 0) return;
          if (event.currentTarget.getBoundingClientRect().width === 0) return;
          const at = local(event);
          pointers.current.set(event.pointerId, { start: at, at });
          try {
            // Moves keep coming when a finger slides off the canvas onto the HUD.
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // A pointer the browser no longer knows: the moves over the canvas still arrive.
          }
          if (pointers.current.size === 2) pinch.current = { distance: spread(), zoom: zoom.get() };
        }}
        onPointerMove={(event) => {
          const finger = pointers.current.get(event.pointerId);
          if (!finger) return;
          finger.at = local(event);
          if (pinch.current && pointers.current.size >= 2)
            zoom.set(pinchZoom(pinch.current.zoom, pinch.current.distance, spread()), { instant: true });
        }}
        onPointerUp={(event) => {
          const finger = pointers.current.get(event.pointerId);
          pointers.current.delete(event.pointerId);
          const pinching = pinch.current !== null;
          if (pointers.current.size === 0) pinch.current = null;
          // Taps act on release: a finger that moved, or was part of a pinch, picks nothing.
          if (finger && !pinching && isTap(finger.start, local(event))) tap(finger.start.x, finger.start.y);
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          if (pointers.current.size === 0) pinch.current = null;
        }}
      />
    </div>
  );
}
