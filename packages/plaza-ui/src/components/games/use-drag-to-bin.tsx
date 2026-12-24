import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "../../standby/hooks";
import { binUnder, landed, newFlight, scrollSpeed, stepFlight, type Flight, type Point } from "./drag-motion";

/** How far a press may wander and still be a tap. */
const TAP_SLOP = 6;
/** A finger covers what it holds, so the part floats this far above it. */
const TOUCH_LIFT = 30;

type Carried = {
  key: number;
  item: string;
  bin: string | null;
  flight: Flight;
  pointer: Point;
  /** From the pointer to the part's middle, taken when it was picked up. */
  grip: Point;
  size: { width: number; height: number };
  node: HTMLDivElement | null;
};

type Options = {
  /** Sends the placement. False (or a failure) means the part does not belong there and goes back. */
  onDrop: (item: string, bin: string) => Promise<boolean>;
  canDrop: (item: string, bin: string) => boolean;
  /** Called when the wrong part is back in its place. */
  onReturned?: (item: string) => void;
  /** Called when a part is picked up, so a tap selection can be dropped. */
  onLift?: (item: string) => void;
  render: (item: string) => ReactNode;
  disabled: boolean;
};

const scrollParentOf = (node: Element | null): Element => {
  for (let at = node?.parentElement; at; at = at.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight) return at;
  }
  return document.scrollingElement ?? document.documentElement;
};

/**
 * Carries parts into bins with a mouse, a pen or a finger. The part lifts off its place, follows the
 * pointer with a little weight and swing, and lands in the bin or springs back. Parts are plain
 * buttons: a press that does not move stays a click, so tap-then-tap and the keyboard work beside
 * it, and `send` flies a part over the same way. One frame loop drives every part in the air.
 *
 * Spread `itemProps(id)` on the part and `binRef(key)` on the bin, and render `layer`.
 */
export function useDragToBin({ onDrop, canDrop, onReturned, onLift, render, disabled }: Options) {
  const reduced = useReducedMotion();
  const [flights, setFlights] = useState<Carried[]>([]);
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const air = useRef<Carried[]>([]);
  const items = useRef(new Map<string, HTMLElement>());
  const bins = useRef(new Map<string, HTMLElement>());
  const frame = useRef(0);
  const nextKey = useRef(1);
  const overRef = useRef<string | null>(null);
  /** Placements go out one at a time, so answers come back in order however fast the parts are dropped. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const dragged = useRef(false);
  const endPress = useRef<(() => void) | null>(null);
  const latest = useRef({ onDrop, canDrop, onReturned, onLift, disabled, reduced });
  useLayoutEffect(() => {
    latest.current = { onDrop, canDrop, onReturned, onLift, disabled, reduced };
  });

  const sync = () => setFlights([...air.current]);
  const hover = (key: string | null) => {
    if (overRef.current === key) return;
    overRef.current = key;
    setOver(key);
  };
  const middleOf = (node: HTMLElement | undefined): Point | null => {
    if (!node?.isConnected) return null;
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };

  function targetOf(part: Carried): Point {
    if (part.flight.mode === "held") return { x: part.pointer.x + part.grip.x, y: part.pointer.y + part.grip.y };
    const node = part.flight.mode === "home" ? items.current.get(part.item) : bins.current.get(part.bin ?? "");
    return middleOf(node) ?? part.flight;
  }

  function remove(part: Carried) {
    air.current = air.current.filter((other) => other !== part);
    sync();
  }

  function paint(part: Carried) {
    const { flight, node, size } = part;
    if (!node) return;
    node.style.transform = `translate3d(${flight.x - size.width / 2}px, ${flight.y - size.height / 2}px, 0) rotate(${flight.tilt}deg) scale(${flight.scale})`;
    node.style.opacity = flight.mode === "in" ? String(Math.max(0, 1 - flight.age / 0.2)) : "1";
  }

  function run() {
    if (frame.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / 1000;
      last = now;
      for (const part of air.current) {
        const { flight } = part;
        if (flight.mode === "held") {
          const boxes = [...bins.current].map(([key, node]) => [key, node.getBoundingClientRect()] as const);
          const found = binUnder(boxes, part.pointer, flight);
          hover(found && latest.current.canDrop(part.item, found) ? found : null);
          const scroller = scrollParentOf(bins.current.values().next().value ?? null);
          const root = scroller === document.scrollingElement;
          const view = root ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
          const speed = scrollSpeed(
            part.pointer.y,
            view,
            boxes.map(([, box]) => box),
          );
          if (speed) scroller.scrollTop += speed * dt;
        }
        const target = targetOf(part);
        if (latest.current.reduced) {
          Object.assign(flight, target);
          flight.age = 1;
        } else stepFlight(flight, target, dt);
        paint(part);
        if (landed(flight, target)) {
          const home = flight.mode === "home";
          remove(part);
          if (home && part.bin) latest.current.onReturned?.(part.item);
        }
      }
      frame.current = air.current.length > 0 ? requestAnimationFrame(tick) : 0;
    };
    frame.current = requestAnimationFrame(tick);
  }

  function setMode(part: Carried, mode: Flight["mode"]) {
    part.flight.mode = mode;
    part.flight.age = 0;
  }

  function deliver(part: Carried, bin: string) {
    part.bin = bin;
    setMode(part, "settling");
    sync();
    const answer = line.current.then(() => latest.current.onDrop(part.item, bin));
    line.current = answer.catch(() => undefined);
    void answer
      .catch(() => false)
      .then((ok) => {
        setMode(part, ok ? "in" : "home");
        run();
      });
  }

  function lift(item: string, pointer: Point, touch: boolean): Carried | null {
    const node = items.current.get(item);
    const middle = middleOf(node);
    if (!node || !middle) return null;
    const box = node.getBoundingClientRect();
    const part: Carried = {
      key: nextKey.current++,
      item,
      bin: null,
      flight: newFlight(middle),
      pointer,
      grip: { x: (middle.x - pointer.x) * 0.5, y: (middle.y - pointer.y) * 0.5 - (touch ? TOUCH_LIFT : 0) },
      size: { width: box.width, height: box.height },
      node: null,
    };
    air.current = [...air.current, part];
    sync();
    run();
    return part;
  }

  const inAir = (item: string) => air.current.some((part) => part.item === item);

  function press(item: string, event: React.PointerEvent) {
    if (event.button !== 0 || !event.isPrimary || latest.current.disabled || inAir(item)) return;
    endPress.current?.();
    const start = { x: event.clientX, y: event.clientY };
    const id = event.pointerId;
    const touch = event.pointerType !== "mouse";
    let part: Carried | null = null;
    dragged.current = false;

    const move = (next: PointerEvent) => {
      if (next.pointerId !== id) return;
      const pointer = { x: next.clientX, y: next.clientY };
      if (!part) {
        if (Math.hypot(pointer.x - start.x, pointer.y - start.y) < TAP_SLOP) return;
        part = lift(item, pointer, touch);
        if (!part) return stop();
        dragged.current = true;
        setHeld(item);
        latest.current.onLift?.(item);
        if (touch) navigator.vibrate?.(8);
      }
      part.pointer = pointer;
      next.preventDefault();
    };
    const release = (drop: boolean) => {
      const bin = overRef.current;
      stop();
      if (!part) return;
      if (drop && bin) {
        if (touch) navigator.vibrate?.(12);
        deliver(part, bin);
      } else setMode(part, "home");
      // The click that ends a drag comes right after this; it must not select the part.
      setTimeout(() => (dragged.current = false), 0);
    };
    const up = (next: PointerEvent) => next.pointerId === id && release(true);
    const cancel = (next: PointerEvent) => next.pointerId === id && release(false);
    const key = (next: KeyboardEvent) => {
      if (next.key !== "Escape" || !part) return;
      next.stopPropagation();
      release(false);
    };
    const blur = () => release(false);
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", blur);
      endPress.current = null;
      setHeld(null);
      hover(null);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", blur);
    endPress.current = () => release(false);
  }

  /** Flies a part to a bin without a drag, for a tap on the bin or a key. */
  function send(item: string, bin: string) {
    if (latest.current.disabled || inAir(item) || !latest.current.canDrop(item, bin)) return;
    const middle = middleOf(items.current.get(item));
    if (!middle) return;
    const part = lift(item, middle, false);
    if (part) deliver(part, bin);
  }

  useEffect(
    () => () => {
      endPress.current?.();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      air.current = [];
    },
    [],
  );

  const itemProps = (item: string) => ({
    ref: (node: HTMLElement | null) => {
      if (node) items.current.set(item, node);
      else items.current.delete(item);
    },
    onPointerDown: (event: React.PointerEvent) => press(item, event),
    onClickCapture: (event: React.MouseEvent) => {
      if (!dragged.current) return;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu: (event: React.MouseEvent) => {
      // A long press on a picture would open the browser's image menu under the finger.
      if (dragged.current || (event.nativeEvent as PointerEvent).pointerType === "touch") event.preventDefault();
    },
    onDragStart: (event: React.DragEvent) => event.preventDefault(),
  });
  const binRef = (key: string) => (node: HTMLElement | null) => {
    if (node) bins.current.set(key, node);
    else bins.current.delete(key);
  };

  const layer = createPortal(
    flights.map((part) => (
      <div
        key={part.key}
        ref={(node) => {
          part.node = node;
          paint(part);
        }}
        className="pz-carried"
        style={{ width: part.size.width, height: part.size.height }}
        aria-hidden
      >
        <span className="pz-carried-shadow" />
        {render(part.item)}
      </div>
    )),
    document.body,
  );

  return {
    itemProps,
    binRef,
    layer,
    send,
    /** The part under the pointer, and the bin it would drop in. */
    held,
    over,
    /** Parts off their place: drawn by `layer`, so their place shows as empty. */
    flying: new Set(flights.map((part) => part.item)),
    /** Bins with a part waiting over them. */
    landing: new Set(flights.flatMap((part) => part.bin ?? [])),
  };
}
