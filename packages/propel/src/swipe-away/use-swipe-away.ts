/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: buang pemberitahuan dengan usapan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type MutableRefObject,
  type RefCallback,
  type RefObject,
} from "react";
import {
  axisOfWay,
  flightMs,
  followed,
  signOfWay,
  SLOP_PX,
  springBack,
  SPRING_STEP_MS,
  swipeAxis,
  thrown,
  type SwipeAxis,
  type SwipeWay,
} from "./swipe-away";

/** The speed of the hand is read from its last moments only. */
const SPEED_MS = 80;
const CLOSE_UP_MS = 200;
const CLOSE_UP_EASE = "cubic-bezier(0.3, 0.7, 0.2, 1)";

export type SwipeAwayOptions = {
  /** The ways it can leave; a function when that depends on the screen. The first is where the close button sends it. */
  ways: readonly SwipeWay[] | (() => readonly SwipeWay[]);
  /** It is off the screen: take it out. Called once. */
  onAway: () => void;
  /** A finger or the mouse has it (its own clock should wait), and has let go. */
  onHold?: (held: boolean) => void;
  /** `false` when whoever draws it closes the gap itself; then `onAway` comes as the flight starts. */
  closeUp?: boolean;
  /** `false` leaves Escape alone. */
  escape?: boolean;
  /** The box that closes up when the moving part is only the inside of a row. */
  box?: RefObject<HTMLElement | null>;
  /** `false` keeps it solid all the way, over something that shows under it. */
  fade?: boolean;
  /** `false` leaves the mouse alone: a swipe for fingers only. */
  mouse?: boolean;
  /** `true` when leaving does something: `onAway` then comes even if the card is taken down in mid flight. */
  always?: boolean;
  /** What a finger may still do natively. A row in a scrolling list wants `pan-y`. */
  touchAction?: "none" | "pan-y";
};

/** Less motion, asked of the system or of Space's own setting (`data-gerak`). */
const calm = () =>
  document.documentElement.dataset["gerak"] === "kurangi" ||
  (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

const moved = (axis: SwipeAxis, along: number) => (axis === "x" ? `${along}px 0px` : `0px ${along}px`);

const waysOf = ({ ways }: SwipeAwayOptions) => (typeof ways === "function" ? ways() : ways);

/** Where the individual `translate` has it now, in the middle of an animation too. */
function shiftOf(el: HTMLElement, axis: SwipeAxis): number {
  const parts = getComputedStyle(el).translate?.split(" ") ?? [];
  const value = Number.parseFloat(parts[axis === "x" ? 0 : 1] ?? "0");
  return Number.isFinite(value) ? value : 0;
}

type Gesture = {
  latest: MutableRefObject<SwipeAwayOptions>;
  leaving: MutableRefObject<boolean>;
  running: MutableRefObject<Animation[]>;
  leave: (way?: SwipeWay, speed?: number) => void;
};

/** The gesture itself, on the element. Returns how to stop listening. */
function listen(el: HTMLElement, { latest, leaving, running, leave }: Gesture): () => void {
  el.style.touchAction = latest.current.touchAction ?? "none";
  let press: { id: number; x: number; y: number; ways: readonly SwipeWay[]; base: number; seen: number } | null = null;
  let axis: SwipeAxis | "none" | null = null;
  let along = 0;
  let trail: { at: number; to: number }[] = [];
  let dragged = false;

  const place = (axisNow: SwipeAxis) => {
    const size = axisNow === "x" ? el.offsetWidth : el.offsetHeight;
    el.style.translate = moved(axisNow, along);
    if (latest.current.fade !== false)
      el.style.opacity = String(Math.max(0.35, 1 - (Math.abs(along) / Math.max(size, 80)) * 0.6));
  };
  const settle = (axisNow: SwipeAxis, speed: number) => {
    el.style.removeProperty("translate");
    el.style.removeProperty("opacity");
    if (calm() || typeof el.animate !== "function" || Math.abs(along) < 0.5) return;
    const path = springBack(along, speed);
    running.current = [
      el.animate(
        path.map((to) => ({ translate: moved(axisNow, to) })),
        { duration: path.length * SPRING_STEP_MS }
      ),
    ];
  };

  const onDown = (event: PointerEvent) => {
    if (leaving.current || event.button !== 0 || !event.isPrimary) return;
    if (event.pointerType === "mouse" && latest.current.mouse === false) return;
    dragged = false;
    press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      ways: waysOf(latest.current),
      base: 0,
      seen: event.timeStamp,
    };
    axis = null;
    along = 0;
    trail = [];
  };
  /** One point of the hand's way. `true` once the card has moved. */
  const follow = (point: PointerEvent): boolean => {
    if (!press) return false;
    const dx = point.clientX - press.x;
    const dy = point.clientY - press.y;
    if (axis === null) {
      axis = swipeAxis(dx, dy, press.ways);
      if (axis === null) return false;
      dragged = true;
      if (axis === "none") return false;
      // Caught on its way back: go on from where it is.
      press.base = shiftOf(el, axis);
      for (const animation of running.current) animation.cancel();
      running.current = [];
      // Only the slop is left out, so a flick that comes as one single event still counts.
      const passed = Math.min(1, SLOP_PX / Math.hypot(dx, dy));
      press.x += dx * passed;
      press.y += dy * passed;
      trail.push({ at: press.seen, to: press.base });
      try {
        el.setPointerCapture(point.pointerId);
      } catch {
        // The pointer is gone already: `pointercancel` follows.
      }
      latest.current.onHold?.(true);
    }
    if (axis === "none") return false;
    const to = press.base + (axis === "x" ? point.clientX - press.x : point.clientY - press.y);
    along = followed(axis, to, press.ways);
    trail.push({ at: point.timeStamp, to });
    while (trail.length > 2 && point.timeStamp - trail[0]!.at > SPEED_MS) trail.shift();
    return true;
  };
  const onMove = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id || leaving.current) return;
    // A busy page gets several moves as one: the points between tell how fast the hand was.
    const between = event.getCoalescedEvents?.() ?? [];
    let shifted = false;
    for (const point of between.length > 0 ? between : [event]) {
      shifted = follow(point) || shifted;
      press.seen = point.timeStamp;
    }
    if (shifted && axis !== null && axis !== "none") place(axis);
  };
  const finish = (event: PointerEvent, letGo: boolean) => {
    if (!press || event.pointerId !== press.id) return;
    const { ways } = press;
    const axisNow = axis;
    press = null;
    axis = null;
    if (axisNow === null || axisNow === "none") return;
    if (leaving.current) {
      latest.current.onHold?.(false);
      return;
    }
    const first = trail[0];
    const last = trail[trail.length - 1];
    // A hand that stopped before it let go throws nothing.
    const speed =
      first && last && last.at > first.at && event.timeStamp - last.at < SPEED_MS
        ? (last.to - first.to) / (last.at - first.at)
        : 0;
    latest.current.onHold?.(false);
    const size = axisNow === "x" ? el.offsetWidth : el.offsetHeight;
    const way = letGo ? thrown(axisNow, along, speed, size, ways) : null;
    if (way) leave(way, speed || 0.9 * signOfWay(way));
    // On the rubber band the hand was faster than the card.
    else settle(axisNow, along === last?.to ? speed : 0);
  };
  const onUp = (event: PointerEvent) => finish(event, true);
  const onCancel = (event: PointerEvent) => finish(event, false);
  // The click at the end of a drag belongs to nobody. A click from the keyboard has no `detail`.
  const onClick = (event: MouseEvent) => {
    if (!dragged || event.detail === 0) return;
    dragged = false;
    event.preventDefault();
    event.stopPropagation();
  };
  // The browser's own dragging of links and pictures would take the pointer away.
  const onDrag = (event: DragEvent) => {
    if (latest.current.mouse !== false) event.preventDefault();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || latest.current.escape === false) return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  };
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onCancel);
  el.addEventListener("click", onClick, true);
  el.addEventListener("dragstart", onDrag);
  el.addEventListener("keydown", onKey);
  return () => {
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onCancel);
    el.removeEventListener("click", onClick, true);
    el.removeEventListener("dragstart", onDrag);
    el.removeEventListener("keydown", onKey);
  };
}

/**
 * Makes a notification something you can throw off the screen: it follows a finger or the mouse, springs back
 * when let go early, flies out with its own speed, and the ones around it close up. It moves by the CSS
 * `translate` property alone, so the element's own `transform` stays its own; give a card that is centered
 * with a `translate` class a wrapper. A drag never clicks what is under it. `away()` is the same exit for a
 * close button; Escape does it from inside. Plaza has the same file in plaza-ui src/lib.
 */
export function useSwipeAway<T extends HTMLElement>(options: SwipeAwayOptions) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const node = useRef<T | null>(null);
  const running = useRef<Animation[]>([]);
  const leaving = useRef(false);
  const mounted = useRef(true);
  /** It has started to leave and `onAway` has not been told yet. */
  const owed = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (owed.current && latest.current.always) latest.current.onAway();
      owed.current = false;
    };
  }, []);

  /** Puts it back as it was, for a row whose action failed. */
  const restore = useCallback(() => {
    leaving.current = false;
    for (const animation of running.current) animation.cancel();
    running.current = [];
    for (const part of [node.current, latest.current.box?.current])
      for (const name of ["translate", "opacity", "overflow", "min-height", "pointer-events"])
        part?.style.removeProperty(name);
  }, []);

  const leave = useCallback((way?: SwipeWay, speed = 0) => {
    if (leaving.current) return;
    leaving.current = true;
    owed.current = true;
    const card = node.current;
    const { closeUp = true, fade = true } = latest.current;
    const tell = () => {
      if (!owed.current) return;
      owed.current = false;
      latest.current.onAway();
    };
    if (!card || calm() || typeof card.animate !== "function") return tell();
    const to = way ?? waysOf(latest.current)[0] ?? "right";
    const axis = axisOfWay(to);
    const from = shiftOf(card, axis);
    const size = axis === "x" ? card.offsetWidth : card.offsetHeight;
    const end = signOfWay(to) * (Math.max(size, Math.abs(from)) + 32);
    const opacity = getComputedStyle(card).opacity;
    for (const animation of running.current) animation.cancel();
    card.style.pointerEvents = "none";
    const flight = card.animate(
      [
        { translate: moved(axis, from), opacity },
        { translate: moved(axis, end), opacity: fade ? 0 : 1 },
      ],
      {
        duration: flightMs(Math.abs(end - from), speed),
        easing: speed === 0 ? "cubic-bezier(0.4, 0, 0.7, 0.6)" : "linear",
        fill: "forwards",
      }
    );
    running.current = [flight];
    if (!closeUp) return tell();
    flight.finished.then(
      () => {
        if (!mounted.current) return;
        const box = latest.current.box?.current ?? card;
        const { height, marginTop, marginBottom, paddingTop, paddingBottom } = getComputedStyle(box);
        // What is left of it is an empty box: that shrinks, and the neighbors slide together.
        box.style.overflow = "hidden";
        box.style.minHeight = "0";
        const shrink = box.animate(
          [
            { height, marginTop, marginBottom, paddingTop, paddingBottom },
            { height: "0px", marginTop: "0px", marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px" },
          ],
          { duration: CLOSE_UP_MS, easing: CLOSE_UP_EASE, fill: "forwards" }
        );
        running.current = [flight, shrink];
        return shrink.finished.then(
          () => tell(),
          () => {}
        );
      },
      // Canceled by `restore`.
      () => {}
    );
  }, []);

  /** The exit for a button, a timer or a key. */
  const away = useCallback(() => leave(), [leave]);

  const gesture = useRef({ latest, leaving, running, leave });
  const detach = useRef<(() => void) | null>(null);
  const ref: RefCallback<T> = useCallback((next: T | null) => {
    detach.current?.();
    detach.current = next && listen(next, gesture.current);
    node.current = next;
  }, []);

  return { ref, away, restore };
}
