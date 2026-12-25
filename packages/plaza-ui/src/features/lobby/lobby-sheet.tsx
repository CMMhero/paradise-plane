import { APP_WINDOW } from "./app-window";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";
import {
  drawerStops,
  glideTo,
  isDrawer,
  KEYBOARD_MIN,
  settle,
  sheetStops,
  stretch,
  takesDrag,
  type Snap,
  type Stops,
} from "./sheet-snap";
import { TOUCH_PANEL } from "./touch-panel";

/** The part of the window you can see: less the on-screen keyboard and the browser's own bars. */
type Visible = { width: number; height: number; below: number; keyboard: boolean };

function readVisible(): Visible {
  if (typeof window === "undefined") return { width: 390, height: 800, below: 0, keyboard: false };
  const view = window.visualViewport;
  const height = view ? view.height : window.innerHeight;
  const below = view ? Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)) : 0;
  return { width: window.innerWidth, height: Math.round(height), below, keyboard: below > KEYBOARD_MIN };
}

function useVisible(active: boolean): Visible {
  const [visible, setVisible] = useState(readVisible);
  useEffect(() => {
    if (!active) return;
    const read = () =>
      setVisible((old) => {
        const next = readVisible();
        const same = old.width === next.width && old.height === next.height && old.below === next.below;
        return same ? old : next;
      });
    read();
    window.addEventListener("resize", read);
    window.visualViewport?.addEventListener("resize", read);
    window.visualViewport?.addEventListener("scroll", read);
    return () => {
      window.removeEventListener("resize", read);
      window.visualViewport?.removeEventListener("resize", read);
      window.visualViewport?.removeEventListener("scroll", read);
    };
  }, [active]);
  return visible;
}

const calm = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** What a finger on it moves by itself: a drawing board, a slider, a piano, a game. */
const OWN_GESTURE = "canvas, iframe, input[type='range'], [role='slider'], [data-sheet-still]";

/** Whether `target` keeps its own drags, and the list the finger would scroll there. */
function underFinger(target: EventTarget | null, sheet: HTMLElement): { own: boolean; scroller: HTMLElement | null } {
  if (target instanceof Element && target.closest("[data-sheet-handle]")) return { own: false, scroller: null };
  if (!(target instanceof Element) || target.closest(OWN_GESTURE)) return { own: true, scroller: null };
  for (let node: Element | null = target; node && node !== sheet; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.touchAction === "none") return { own: true, scroller: null };
    if (/auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1)
      return { own: false, scroller: node as HTMLElement };
  }
  return { own: false, scroller: null };
}

/** The slide in and out, when no finger throws it. */
const SLIDE_MS = 300;
const SLIDE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const FOCUSABLE =
  "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex='-1']), [contenteditable='true']";

type Props = {
  open: boolean;
  /** Which panel is in it: another one opens at its own stop again. */
  panelKey: string;
  label: string;
  /** Where it opens: `half` keeps the room in view (chat, a thing you used), `full` for an app. */
  start: Snap;
  onClose: () => void;
  /** Told when it settles, so the room knows whether any of it still shows. */
  onSnap?: (snap: Snap) => void;
  children: ReactNode;
};

/**
 * A lobby panel on a phone or tablet: a sheet from the bottom with a handle, a half and a full stop,
 * or, on a phone held sideways, a drawer from the right. Pull it by its handle, its header or, from
 * the top of the list, its content; flick down (or right) to close. It stays above the on-screen
 * keyboard, clear of the safe areas, holds Tab inside while it is open, and slides out with what it
 * showed. In a portal, over the action bar and the host's own bars, so it gets the whole screen.
 */
export function LobbySheet({ open, panelKey, label, start, onClose, onSnap, children }: Props) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const shown = useRef<ReactNode>(children);
  if (open) shown.current = children;

  const view = useVisible(mounted);
  const drawer = isDrawer(view.width, view.height + view.below);
  const stops: Stops = drawer ? drawerStops(view.width) : sheetStops(view.height);
  const [snap, setSnap] = useState<Snap>(start);
  const [key, setKey] = useState(panelKey);
  if (open && key !== panelKey) {
    setKey(panelKey);
    setSnap(start);
  }

  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const live = useRef({ open, stops, snap, drawer, onClose });
  useLayoutEffect(() => {
    live.current = { open, stops, snap, drawer, onClose };
  });
  /** How much of the sheet shows now, its speed, and the frame that moves it. */
  /** The last press on the handle was a drag, not a tap. */
  const dragged = useRef(false);
  const motion = useRef({
    visible: 0,
    velocity: 0,
    raf: 0,
    slide: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  /** Ends a slide under way where it is now, for whoever moves the sheet next. */
  const halt = useCallback(() => {
    const state = motion.current;
    cancelAnimationFrame(state.raf);
    if (state.slide === undefined) return;
    clearTimeout(state.slide);
    state.slide = undefined;
    const sheet = sheetRef.current;
    if (!sheet) return;
    const at = new DOMMatrixReadOnly(getComputedStyle(sheet).transform);
    state.visible = live.current.drawer ? sheet.offsetWidth - at.m41 : sheet.offsetHeight - at.m42;
    sheet.style.transition = "";
    if (backdropRef.current) backdropRef.current.style.transition = "";
  }, []);

  /** Puts `visible` pixels of the sheet on screen: above half it grows, below half it slides away. */
  const place = useCallback((visible: number) => {
    const sheet = sheetRef.current;
    const { stops: at, drawer: sideways } = live.current;
    motion.current.visible = visible;
    if (!sheet) return;
    const size = Math.max(at.half, visible);
    if (sideways) {
      sheet.style.width = `${size}px`;
      sheet.style.height = "";
      sheet.style.transform = `translate3d(${size - visible}px,0,0)`;
    } else {
      sheet.style.height = `${size}px`;
      sheet.style.width = "";
      sheet.style.transform = `translate3d(0,${size - visible}px,0)`;
    }
    if (backdropRef.current) backdropRef.current.style.opacity = String(Math.min(1, visible / Math.max(1, at.half)));
  }, []);

  const glide = useCallback(
    (target: number, done?: () => void) => {
      halt();
      const state = motion.current;
      const from = state.visible;
      const speed = state.velocity;
      state.velocity = 0;
      if (calm() || Math.abs(from - target) < 0.5) {
        place(target);
        done?.();
        return;
      }
      const sheet = sheetRef.current;
      if (speed === 0 && sheet) {
        // No finger's speed to carry on: the browser slides it by itself. A panel that keeps the page busy while it
        // is built (the look editor on a phone) then no longer holds the sheet back below the screen.
        const size = Math.max(live.current.stops.half, from, target);
        const slide = `${SLIDE_MS}ms ${SLIDE_EASE}`;
        const to = (visible: number) => {
          if (live.current.drawer) {
            sheet.style.width = `${size}px`;
            sheet.style.transform = `translate3d(${size - visible}px,0,0)`;
          } else {
            sheet.style.height = `${size}px`;
            sheet.style.transform = `translate3d(0,${size - visible}px,0)`;
          }
        };
        to(from);
        // Laid out where it is, so there is a way to go.
        void sheet.offsetHeight;
        sheet.style.transition = `transform ${slide}`;
        to(target);
        const backdrop = backdropRef.current;
        if (backdrop) {
          backdrop.style.transition = `opacity ${slide}`;
          backdrop.style.opacity = String(Math.min(1, target / Math.max(1, live.current.stops.half)));
        }
        state.slide = setTimeout(() => {
          state.slide = undefined;
          sheet.style.transition = "";
          if (backdrop) backdrop.style.transition = "";
          place(target);
          done?.();
        }, SLIDE_MS + 40);
        return;
      }
      let began = 0;
      const frame = (now: number) => {
        began ||= now;
        const at = Math.max(0, glideTo(from, target, speed, now - began + 16));
        if (Math.abs(at - target) < 0.6 || now - began > 700) {
          place(target);
          done?.();
          return;
        }
        place(at);
        state.raf = requestAnimationFrame(frame);
      };
      state.raf = requestAnimationFrame(frame);
    },
    [place, halt],
  );

  // Opening, another panel, a new stop, a turned phone, the keyboard: glide to where it belongs.
  const goal = open ? stops[view.keyboard ? "full" : snap] : 0;
  useLayoutEffect(() => {
    if (!mounted) return;
    halt();
    place(motion.current.visible);
    glide(goal, open ? undefined : () => setMounted(false));
    return halt;
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `drawer` and `half` change how it is placed
  }, [mounted, open, goal, drawer, stops.half, glide, place, halt]);
  useEffect(() => {
    // A drawer never covers the whole room.
    if (open) onSnap?.(drawer ? "half" : snap);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only a new stop is news
  }, [open, snap, drawer]);

  // Focus comes in with the sheet, unless the panel put it somewhere itself (a chat box).
  useEffect(() => {
    const sheet = sheetRef.current;
    if (open && sheet && !sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true });
  }, [open, key]);
  const trapTab = (event: KeyboardEvent) => {
    const sheet = sheetRef.current;
    if (event.key !== "Tab" || event.defaultPrevented || !sheet || !sheet.contains(event.target as Node)) return;
    const stopsInside = [...sheet.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (node) => node.tabIndex >= 0 && node.getClientRects().length > 0,
    );
    const first = stopsInside[0];
    const last = stopsInside[stopsInside.length - 1];
    if (!first || !last) return event.preventDefault();
    const at = document.activeElement;
    if (event.shiftKey ? at === first || at === sheet : at === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };

  // The finger: real touch events, because only a non-passive `touchmove` may keep the list from scrolling.
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!mounted || !sheet) return;
    type Drag = {
      x: number;
      y: number;
      from: number;
      own: boolean;
      scroller: HTMLElement | null;
      taken: boolean | null;
      last: { at: number; t: number };
    };
    let drag: Drag | null = null;
    const begin = (x: number, y: number, target: EventTarget | null, t: number) => {
      halt();
      motion.current.velocity = 0;
      const from = motion.current.visible;
      const last = { at: live.current.drawer ? x : y, t };
      drag = { x, y, from, ...underFinger(target, sheet), taken: null, last };
    };
    const move = (x: number, y: number, now: number): boolean => {
      if (!drag || drag.own || !live.current.open) return false;
      const { drawer: sideways, stops: at } = live.current;
      const dx = x - drag.x;
      const dy = y - drag.y;
      if (drag.taken === null) {
        if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return false;
        drag.taken = sideways
          ? dx > Math.abs(dy) * 1.5
          : takesDrag(dx, dy, drag.scroller?.scrollTop ?? null, drag.from < at.full - 1);
      }
      if (!drag.taken) return false;
      const along = sideways ? x : y;
      const dt = Math.max(1, now - drag.last.t);
      // Smoothed, so one late event does not make a flick.
      motion.current.velocity = motion.current.velocity * 0.4 + ((drag.last.at - along) / dt) * 0.6;
      drag.last = { at: along, t: now };
      place(stretch(drag.from - (sideways ? dx : dy), at.full));
      return true;
    };
    const release = (event: Event) => {
      const was = drag;
      dragged.current = was?.taken === true;
      drag = null;
      const { stops: at, snap: before } = live.current;
      if (!live.current.open) return;
      if (!was?.taken) {
        if (was && Math.abs(motion.current.visible - at[before]) > 0.5) glide(at[before]);
        return;
      }
      // A finger that stopped before it let go is not a flick.
      if (event.timeStamp - was.last.t > 90) motion.current.velocity = 0;
      const next = settle(motion.current.visible, motion.current.velocity, at);
      if (next !== "shut") {
        setSnap(next);
        glide(at[next]);
        return;
      }
      const speed = motion.current.velocity;
      // Refused (unsaved changes): it comes back to its stop. Closed: the effect sends it out.
      glide(at[before]);
      motion.current.velocity = speed;
      live.current.onClose();
    };
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (event.touches.length !== 1 || !touch) return void (drag = null);
      begin(touch.clientX, touch.clientY, event.target, event.timeStamp);
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch && move(touch.clientX, touch.clientY, event.timeStamp) && event.cancelable) event.preventDefault();
    };
    sheet.addEventListener("touchstart", onStart, { passive: true });
    sheet.addEventListener("touchmove", onMove, { passive: false });
    sheet.addEventListener("touchend", release);
    sheet.addEventListener("touchcancel", release);
    // A mouse (a narrow window) drags the handle only; text in the panel stays selectable.
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (!(event.target instanceof Element) || !event.target.closest("[data-sheet-handle]")) return;
      event.preventDefault();
      begin(event.clientX, event.clientY, sheet, event.timeStamp);
      const onPointerMove = (e: PointerEvent) => void move(e.clientX, e.clientY, e.timeStamp);
      const onPointerUp = (e: PointerEvent) => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        release(e);
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    };
    sheet.addEventListener("pointerdown", onPointerDown);
    return () => {
      sheet.removeEventListener("touchstart", onStart);
      sheet.removeEventListener("touchmove", onMove);
      sheet.removeEventListener("touchend", release);
      sheet.removeEventListener("touchcancel", release);
      sheet.removeEventListener("pointerdown", onPointerDown);
    };
  }, [mounted, glide, place, halt]);

  if (!mounted || typeof document === "undefined") return null;
  const twoStops = stops.half < stops.full && !view.keyboard;
  return createPortal(
    <div
      className={cn("fixed inset-0 z-[45] overflow-hidden text-primary", !open && "pointer-events-none")}
      style={{ bottom: view.below }}
    >
      <div
        ref={backdropRef}
        aria-hidden
        data-lobby-backdrop
        className="absolute inset-0 touch-none bg-black/35 opacity-0"
        // A second, impatient tap while it still slides in is not a wish to close it.
        onClick={() => {
          if (motion.current.slide === undefined) onClose();
        }}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal={open}
        aria-label={label}
        aria-hidden={!open}
        tabIndex={-1}
        data-lobby-sheet={drawer ? "drawer" : "sheet"}
        className={cn(
          "absolute flex flex-col overflow-visible bg-surface-1 shadow-overlay-200 outline-none",
          "[&_.overflow-y-auto]:overscroll-contain",
          TOUCH_PANEL,
          drawer
            ? "inset-y-0 right-0 rounded-l-2xl pr-[env(safe-area-inset-right)]"
            : "inset-x-0 bottom-0 mx-auto max-w-2xl rounded-t-2xl",
        )}
        onKeyDown={trapTab}
      >
        {drawer ? (
          <span
            aria-hidden
            data-sheet-handle
            className="absolute inset-y-0 -left-7 grid w-8 cursor-grab touch-none place-items-center"
          >
            <span className="h-12 w-1.5 rounded-full bg-white/80 shadow-raised-100" />
          </span>
        ) : (
          // oxlint-disable-next-line react/forbid-elements -- a bare grip: its hit area reaches above the sheet
          <button
            type="button"
            data-sheet-handle
            aria-label={snap === "full" ? "Make the panel smaller" : "Make the panel bigger"}
            aria-expanded={snap === "full"}
            disabled={!twoStops}
            className="group relative -mb-1.5 flex h-5 w-full shrink-0 cursor-grab touch-none items-center justify-center rounded-t-2xl outline-none before:absolute before:inset-x-0 before:-top-6 before:bottom-0 before:content-['']"
            onClick={() => {
              if (!dragged.current) setSnap(snap === "full" ? "half" : "full");
              dragged.current = false;
            }}
          >
            <span className="h-1.5 w-10 rounded-full bg-layer-3 group-focus-visible:ring-2 group-focus-visible:ring-accent-strong" />
          </button>
        )}
        <div
          {...APP_WINDOW}
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-hidden",
            drawer ? "rounded-l-2xl" : !view.keyboard && "pb-[env(safe-area-inset-bottom)]",
          )}
        >
          {shown.current}
        </div>
      </div>
    </div>,
    document.body,
  );
}
