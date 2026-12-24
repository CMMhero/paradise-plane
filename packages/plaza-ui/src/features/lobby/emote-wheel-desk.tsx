import type { LobbyEmote } from "@plaza/contracts";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { emoteInfo } from "./emotes";
import { CLOSE_MS, EDGE, springOpen, swallowNextClick, Wheel, type OpenWheel } from "./emote-wheel";
import { deskWheelIndexAt, deskWheelLayout, type Point, type Rect } from "./emote-wheel-layout";
import { reducedMotion } from "./use-hold-press";

/** X (or the mouse button on the bar's Emote) down this long opens the wheel; a shorter press the picker. */
export const DESK_HOLD_MS = 200;

type Args = {
  stage: RefObject<HTMLElement | null>;
  favourites: readonly LobbyEmote[];
  /** Muted, or not in the room: the wheel stays shut, as on a phone. */
  disabled: boolean;
  /** Where your character is on the screen, for when the mouse is not over the room. */
  around: () => Point | null;
  onPlay: (emote: LobbyEmote) => void;
  /** "More": the full picker. */
  onMore: () => void;
};

type Held = { from: Point; by: "key" | "button" };

/**
 * The emote wheel with a mouse and keyboard, the phone's (emote-wheel.tsx) by other means: hold X and
 * your favourites open round the pointer, or round your character when the pointer is off the room. Move
 * towards one and let go of X to play it; let go in the middle, or Escape, to leave it. The mouse button,
 * the number keys, and the arrows with Enter do the same. Walking on with W A S D goes on underneath.
 */
export function useDeskWheel(args: Args) {
  const live = useRef(args);
  live.current = args;
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<OpenWheel | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const now = useRef<{ open: (OpenWheel & Held) | null; at: number | null }>({ open: null, at: null });
  /** The press that may become a hold: its timer, and what a tap does. */
  const press = useRef<{ timer: number; tap: () => void } | null>(null);
  const closeTimer = useRef(0);
  /** The mouse, in the window, and whether it is over the room itself. */
  const mouse = useRef<(Point & { onRoom: boolean }) | null>(null);

  useEffect(() => {
    const track = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const onRoom = event.target instanceof Element && event.target.matches("[data-lobby-room]");
      mouse.current = { x: event.clientX, y: event.clientY, onRoom };
    };
    const gone = () => {
      if (mouse.current) mouse.current.onRoom = false;
    };
    window.addEventListener("pointermove", track, true);
    document.documentElement.addEventListener("pointerleave", gone);
    return () => {
      window.removeEventListener("pointermove", track, true);
      document.documentElement.removeEventListener("pointerleave", gone);
    };
  }, []);

  const point = useCallback((index: number | null) => {
    if (now.current.at === index) return;
    now.current.at = index;
    setAt(index);
  }, []);

  const close = useCallback(() => {
    const was = now.current.open;
    if (!was) return;
    now.current.open = null;
    setOpen({ ...was, closing: true });
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(null), CLOSE_MS);
  }, []);

  const cancel = useCallback(() => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
    close();
  }, [close]);

  /** Plays what is pointed at (or slot `index`) and closes; nothing in the middle. */
  const finish = useCallback(
    (index: number | null = now.current.at) => {
      if (!now.current.open) return;
      const { favourites, onPlay, onMore } = live.current;
      cancel();
      if (index === null) return;
      if (index >= favourites.length) onMore();
      else onPlay(favourites[index]!);
    },
    [cancel],
  );

  const openAt = useCallback((by: Held["by"]) => {
    const { stage, favourites, around } = live.current;
    const frame = stage.current?.getBoundingClientRect();
    if (!frame) return;
    // The panels stand beside the room: the wheel stays over the room itself.
    const room = (stage.current?.querySelector("[data-lobby-room]")?.parentElement ??
      stage.current)!.getBoundingClientRect();
    const pointer = mouse.current;
    const centre =
      pointer && (pointer.onRoom || by === "button")
        ? { x: pointer.x, y: pointer.y }
        : (around() ?? { x: room.left + room.width / 2, y: room.top + room.height / 2 });
    const bounds: Rect = {
      left: Math.max(room.left, 0) + EDGE,
      top: Math.max(room.top, 0) + EDGE,
      right: Math.min(room.right, window.innerWidth) - EDGE,
      bottom: Math.min(room.bottom, window.innerHeight) - EDGE,
    };
    const layout = deskWheelLayout(favourites.length + 1, bounds, centre);
    const left = layout.cx - layout.outer;
    const top = layout.cy - layout.outer;
    window.clearTimeout(closeTimer.current);
    const next: OpenWheel & Held = {
      layout,
      left: left - frame.left,
      top: top - frame.top,
      from: pointer ? { x: pointer.x, y: pointer.y } : centre,
      screen: bounds,
      closing: false,
      by,
    };
    now.current = { open: next, at: null };
    setAt(null);
    // The disc springs from where the pointer is; `from` is the pointer in the window for picking.
    setOpen({ ...next, from: { x: centre.x - left, y: centre.y - top } });
  }, []);

  const start = useCallback(
    (by: Held["by"], tap: () => void) => {
      cancel();
      const timer = window.setTimeout(() => {
        // Held with emotes off: neither the wheel nor, on letting go, the picker.
        press.current = null;
        if (!live.current.disabled) openAt(by);
      }, DESK_HOLD_MS);
      press.current = { timer, tap };
    },
    [cancel, openAt],
  );

  /** The key or button is up: a tap, or the pick. */
  const up = useCallback(() => {
    const pending = press.current;
    if (!pending) return finish();
    window.clearTimeout(pending.timer);
    press.current = null;
    pending.tap();
  }, [finish]);

  const opened = open !== null && !open.closing;
  useEffect(() => {
    if (!opened) return;
    const count = live.current.favourites.length + 1;
    const onMove = (event: PointerEvent) => {
      const was = now.current.open;
      if (!was || event.pointerType !== "mouse") return;
      point(deskWheelIndexAt(was.layout, was.from, { x: event.clientX, y: event.clientY }, now.current.at));
    };
    // The wheel has the mouse: a click picks, and never reaches the room or the bar under it.
    const onDown = (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      swallowNextClick();
      if (event.button === 0) finish();
      else cancel();
    };
    const onUp = (event: PointerEvent) => {
      if (now.current.open?.by !== "button" || event.button !== 0) return;
      event.stopPropagation();
      swallowNextClick();
      finish();
    };
    const onKey = (event: KeyboardEvent) => {
      const slot = "123456789".indexOf(event.key);
      const { at: picked } = now.current;
      const step =
        event.key === "ArrowRight" || event.key === "ArrowDown"
          ? 1
          : event.key === "ArrowLeft" || event.key === "ArrowUp"
            ? -1
            : 0;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key.length === 1 && slot >= 0) {
        if (!event.repeat && slot < count - 1) finish(slot);
      } else if (step) point(picked === null ? (step > 0 ? 0 : count - 1) : (picked + step + count) % count);
      else if (event.key === "Enter") finish();
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const hidden = () => document.hidden && cancel();
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [opened, point, finish, cancel]);

  useLayoutEffect(() => {
    const disc = box.current;
    if (opened && disc && !reducedMotion() && typeof disc.animate === "function") springOpen(disc);
  }, [opened]);
  useEffect(
    () => () => {
      window.clearTimeout(press.current?.timer);
      window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const { favourites } = args;
  const said = at === null ? "Emote wheel" : at >= favourites.length ? "More emotes" : emoteInfo(favourites[at]!).label;
  const view: ReactNode = open && (
    <>
      <Wheel open={open} at={at} favourites={favourites} wheelRef={box} keys />
      <span role="status" aria-live="polite" className="sr-only">
        {opened ? said : ""}
      </span>
    </>
  );
  return {
    view,
    open: opened,
    /** X went down; `tap` is what letting go at once does. */
    keyDown: (tap: () => void) => start("key", tap),
    keyUp: up,
    cancel,
    /** The mouse button went down on the bar's Emote button. Its own click is the tap. */
    pressButton: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      mouse.current = { x: event.clientX, y: event.clientY, onRoom: false };
      start("button", () => {});
      window.addEventListener("pointerup", () => press.current && cancel(), { once: true });
    },
  };
}
