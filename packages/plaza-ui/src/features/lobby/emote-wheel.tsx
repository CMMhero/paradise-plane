import type { LobbyEmote } from "@plaza/contracts";
import { Ellipsis, Smile, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { cn } from "../../lib/utils";
import { emoteInfo } from "./emotes";
import { farOutside, wheelIndexAt, wheelLayout, type Rect, type WheelLayout } from "./emote-wheel-layout";
import { reducedMotion, tick, useHoldPress } from "./use-hold-press";

export const CLOSE_MS = 110;
const SPRING = "cubic-bezier(0.3, 1.5, 0.5, 1)";
/** Between the wheel and the edge of the screen. */
export const EDGE = 8;
/** How far the pointed-at emote steps out of the ring. */
const LIFT = 10;

/**
 * The click a browser sends after a tap lands where the finger is, and the picker this tap opens is
 * there by then: it would play whatever sits under the thumb. The next click is dropped.
 */
export function swallowNextClick() {
  const stop = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
    window.removeEventListener("click", stop, true);
  };
  window.addEventListener("click", stop, true);
  window.setTimeout(() => window.removeEventListener("click", stop, true), 400);
}

export type OpenWheel = {
  layout: WheelLayout;
  /** The wheel's top left, in the button frame the wheel is drawn in. */
  left: number;
  top: number;
  /** The button's middle inside the wheel's box: it springs out from there. */
  from: { x: number; y: number };
  /** Past this far off the screen, letting go does nothing. */
  screen: Rect;
  closing: boolean;
};

/** The screen's own insets (notch, home bar, rounded corners), read once from the CSS env(). */
function safeInsets() {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const inset = {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  };
  probe.remove();
  return inset;
}

/** The disc grows from under the thumb or the pointer, the emotes follow in turn. */
export function springOpen(box: HTMLElement) {
  box.animate(
    [
      { transform: "scale(0.5)", opacity: 0 },
      { transform: "scale(1)", opacity: 1 },
    ],
    { duration: 210, easing: SPRING },
  );
  box.querySelectorAll<HTMLElement>("[data-wheel-slot]").forEach((slot, i) =>
    slot.firstElementChild?.animate(
      [
        { transform: "scale(0.4)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 200, delay: i * 14, easing: SPRING, fill: "backwards" },
    ),
  );
}

type Props = {
  size: number;
  style: CSSProperties;
  /** Muted, sitting, on cooldown: the same rule as the picker's `disabled`. The wheel stays shut. */
  disabled: boolean;
  favourites: readonly LobbyEmote[];
  onPlay: (emote: LobbyEmote) => void;
  /** A tap, or "More" on the wheel: the full picker. */
  onMore: () => void;
};

/**
 * The Emote button. A tap opens the full picker. Hold it and your favourites open as a wheel round
 * your thumb: point at one by direction (a flick is enough), let go to play it, go back to the
 * middle or off the screen to leave it. The last wedge is "More", the full picker. The wheel is
 * pushed inside the screen when the button sits near an edge, with the arc round the thumb left empty.
 *
 * A screen reader or a keyboard uses the tap: the picker is a labelled dialog with a search box and
 * the number keys, so the wheel is a touch shortcut only and is hidden from them.
 */
export function EmoteWheel({ size, style, disabled, favourites, onPlay, onMore }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const wheel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<OpenWheel | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const live = useRef<{ open: OpenWheel | null; at: number | null }>({ open: null, at: null });
  const closeTimer = useRef(0);
  const count = favourites.length + 1;

  const point = (index: number | null) => {
    if (live.current.at === index) return;
    live.current.at = index;
    setAt(index);
    if (index !== null) tick(6);
  };
  const track = (x: number, y: number) => {
    const now = live.current.open;
    if (!now) return;
    if (farOutside({ x, y }, now.screen)) return point(null);
    point(wheelIndexAt(now.layout, x - now.layout.cx, y - now.layout.cy, live.current.at));
  };
  const close = () => {
    const now = live.current.open;
    if (!now || now.closing) return;
    live.current.open = null;
    setOpen({ ...now, closing: true });
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(null), CLOSE_MS);
  };
  const press = useHoldPress({
    onHold: (x, y) => {
      const box = button.current?.getBoundingClientRect();
      const frame = button.current?.parentElement;
      if (disabled || !box || !frame) return false;
      const stage = (frame.offsetParent ?? frame).getBoundingClientRect();
      const inset = safeInsets();
      const screen: Rect = {
        left: Math.max(stage.left, 0),
        top: Math.max(stage.top, 0),
        right: Math.min(stage.right, window.innerWidth),
        bottom: Math.min(stage.bottom, window.innerHeight),
      };
      const bounds: Rect = {
        left: screen.left + Math.max(inset.left, EDGE),
        top: screen.top + Math.max(inset.top, EDGE),
        right: screen.right - Math.max(inset.right, EDGE),
        bottom: screen.bottom - Math.max(inset.bottom, EDGE),
      };
      const layout = wheelLayout(count, bounds, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
      window.clearTimeout(closeTimer.current);
      const left = layout.cx - layout.outer;
      const top = layout.cy - layout.outer;
      const frameBox = frame.getBoundingClientRect();
      live.current.at = null;
      setAt(null);
      const next: OpenWheel = {
        layout,
        left: left - frameBox.left,
        top: top - frameBox.top,
        from: { x: box.left + box.width / 2 - left, y: box.top + box.height / 2 - top },
        screen,
        closing: false,
      };
      live.current.open = next;
      setOpen(next);
      tick(14);
      track(x, y);
      return true;
    },
    onMove: track,
    onRelease: (x, y) => {
      track(x, y);
      const index = live.current.at;
      close();
      if (index === null) return;
      tick(12);
      swallowNextClick();
      if (index >= favourites.length) onMore();
      else onPlay(favourites[index]!);
    },
    onTap: () => {
      swallowNextClick();
      onMore();
    },
    onAbort: close,
  });

  useLayoutEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // Out of the button like a drop: the disc grows from under the thumb, the emotes follow in turn.
  const opened = open !== null && !open.closing;
  useLayoutEffect(() => {
    const box = wheel.current;
    if (!opened || !box || reducedMotion() || typeof box.animate !== "function") return;
    springOpen(box);
  }, [opened]);

  const icon = size * 0.46;

  return (
    <>
      {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
      <button
        ref={button}
        type="button"
        tabIndex={-1}
        aria-label="Emote"
        data-emote-wheel-button
        className={cn(
          "pointer-events-auto absolute flex touch-none flex-col items-center justify-center gap-0.5 rounded-full select-none [-webkit-touch-callout:none]",
          "bg-surface-1/75 text-primary shadow-raised-100 transition-transform duration-75 active:scale-90 motion-reduce:transition-none",
          disabled && "opacity-50",
        )}
        style={{ width: size, height: size, ...style }}
        onContextMenu={(event) => event.preventDefault()}
        {...press}
        onClick={(event) => {
          // A click without a pointer: a screen reader.
          if (event.detail === 0) onMore();
        }}
      >
        <Smile aria-hidden style={{ width: icon, height: icon }} />
        {!disabled && !open && (
          <span
            aria-hidden
            className="absolute -top-2 left-1/2 flex h-3.5 -translate-x-1/2 items-center gap-0.5 rounded-full bg-surface-1 px-1.5 shadow-overlay-100"
          >
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="size-1 rounded-full bg-accent-primary" />
            ))}
          </span>
        )}
      </button>
      {open && <Wheel open={open} at={at} favourites={favourites} wheelRef={wheel} />}
    </>
  );
}

type WheelProps = {
  open: OpenWheel;
  at: number | null;
  favourites: readonly LobbyEmote[];
  wheelRef: Ref<HTMLDivElement>;
  /** Shows the number key on each. */
  keys?: boolean;
};

/** The disc itself; it never takes a touch. */
export function Wheel({ open, at, favourites, wheelRef, keys }: WheelProps) {
  const { layout, closing } = open;
  const diameter = layout.outer * 2;
  const name = at === null ? null : at >= favourites.length ? "More" : emoteInfo(favourites[at]!).label;
  const glyph = at === null || at >= favourites.length ? null : emoteInfo(favourites[at]!).glyph;
  return (
    <div
      ref={wheelRef}
      aria-hidden
      data-emote-wheel
      data-cinema-keep
      className={cn(
        "pointer-events-none absolute z-30 rounded-full bg-surface-1/90 shadow-overlay-200 select-none [-webkit-touch-callout:none]",
        closing && "scale-90 opacity-0 transition duration-100 ease-in motion-reduce:transition-none",
      )}
      style={{
        width: diameter,
        height: diameter,
        left: open.left,
        top: open.top,
        transformOrigin: `${open.from.x}px ${open.from.y}px`,
      }}
    >
      {[...favourites, null].map((emote, i) => {
        const slot = layout.slots[i]!;
        const on = !closing && at === i;
        return (
          <div
            key={emote ?? "more"}
            data-wheel-slot
            data-on={on || undefined}
            className={cn("absolute grid place-items-center", on && "z-10")}
            style={{
              width: layout.item,
              height: layout.item,
              left: layout.outer + slot.x - layout.item / 2,
              top: layout.outer + slot.y - layout.item / 2,
            }}
          >
            <span
              className={cn(
                "grid size-full place-items-center rounded-full text-24 leading-none",
                "transition-[transform,background-color,color,box-shadow] duration-150 motion-reduce:transition-none",
                on ? "bg-accent-primary text-on-color shadow-overlay-200" : "bg-layer-1 text-primary",
              )}
              style={{
                transform: on
                  ? `translate(${Math.cos(slot.angle) * LIFT}px, ${Math.sin(slot.angle) * LIFT}px) scale(1.3)`
                  : "none",
                transitionTimingFunction: SPRING,
              }}
            >
              {emote ? emoteInfo(emote).glyph : <Ellipsis aria-hidden className="size-6" />}
            </span>
            {keys && emote && !on && (
              <kbd className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-surface-1 text-10 leading-none font-semibold text-secondary shadow-raised-100">
                {i + 1}
              </kbd>
            )}
          </div>
        );
      })}
      <div
        className="absolute grid place-items-center rounded-full text-center"
        style={{
          width: layout.dead * 2 - 8,
          height: layout.dead * 2 - 8,
          left: layout.outer - layout.dead + 4,
          top: layout.outer - layout.dead + 4,
        }}
      >
        {name === null ? (
          <span className="flex flex-col items-center gap-0.5 text-secondary">
            <X aria-hidden className="size-5" />
            <span className="text-10 leading-none font-semibold">Cancel</span>
          </span>
        ) : (
          <span className="flex flex-col items-center gap-0.5 px-1">
            {glyph && (
              <span aria-hidden className="text-24 leading-none">
                {glyph}
              </span>
            )}
            <span className="line-clamp-2 text-12 leading-tight font-semibold text-primary">{name}</span>
          </span>
        )}
      </div>
    </div>
  );
}
