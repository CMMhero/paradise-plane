import { X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import type { HoldChoice } from "./interact-choices";
import {
  choiceAt,
  HOLD_GAP,
  HOLD_PAD,
  HOLD_ROW,
  holdMenuLayout,
  type ActionsLayout,
  type HoldMenuLayout,
  type StageSize,
} from "./touch-layout";

/** Held this long, the bubble opens. */
export const HOLD_MS = 250;
const CLOSE_MS = 130;
const SPRING = "cubic-bezier(0.3, 1.5, 0.5, 1)";

/** A tick under the thumb where the phone has one. */
const tick = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Not allowed here: it is only a nicety.
  }
};

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type Open = {
  choices: readonly HoldChoice[];
  layout: HoldMenuLayout;
  /** Opened by a keyboard or a screen reader: a menu with focus in it, not a slide. */
  menu: boolean;
  closing: boolean;
};

type Props = {
  /** What a tap does, as the button's name. */
  label: string;
  main: boolean;
  dim: boolean;
  layout: ActionsLayout;
  stage: StageSize;
  onTap: () => void;
  /** Everything on offer right now, the main one first; read when the bubble opens. */
  choicesNow: () => HoldChoice[];
  /** How many there are, for the small mark that says the button can be held. */
  count: number;
  children: ReactNode;
};

/**
 * The big action button. A tap does what it says. Hold it and everything you can do here opens in a
 * bubble over the thumb, as the accents do on a phone keyboard: slide to one, let go to do it, slide
 * away to leave it. Pointer events with capture, so it works while the other thumb steers. With a
 * keyboard or a screen reader the "More actions" button beside it opens the same list as a menu.
 */
export function HoldButton({ label, main, dim, layout, stage, onTap, choicesNow, count, children }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const hold = useRef<{ id: number; timer: number; x: number; y: number } | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [at, setAt] = useState<number | null>(0);
  const live = useRef<{ open: Open | null; at: number | null }>({ open: null, at: 0 });
  const closeTimer = useRef(0);

  const show = (next: Open | null) => {
    live.current.open = next;
    setOpen(next);
  };
  const point = (index: number | null) => {
    if (live.current.at === index) return;
    live.current.at = index;
    setAt(index);
    if (index !== null) tick(6);
  };
  const openWith = (menu: boolean): boolean => {
    const all = choicesNow();
    if (all.length === 0) return false;
    window.clearTimeout(closeTimer.current);
    const box = holdMenuLayout(all.length, stage, layout);
    live.current.at = 0;
    setAt(0);
    show({ choices: all.slice(0, box.count), layout: box, menu, closing: false });
    return true;
  };
  const close = useCallback(() => {
    const now = live.current.open;
    if (!now || now.closing) return;
    if (now.menu) more.current?.focus({ preventScroll: true });
    live.current.open = null;
    setOpen({ ...now, closing: true });
    closeTimer.current = window.setTimeout(() => setOpen(null), CLOSE_MS);
  }, []);

  /** Which choice a finger at (`x`, `y`) on the page is on. */
  const track = (x: number, y: number) => {
    const now = live.current.open;
    const box = button.current?.getBoundingClientRect();
    if (!now || !box) return;
    point(choiceAt(now.layout, layout.main, box.right - x, box.top - HOLD_GAP - y));
  };
  const drop = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  // Taken away mid-hold (a sheet opened): nothing fires later.
  useEffect(
    () => () => {
      drop();
      window.clearTimeout(closeTimer.current);
    },
    [],
  );

  // Out of the button like a drop: the rows spring up one after another, nearest the thumb first.
  const opened = open !== null && !open.closing;
  useLayoutEffect(() => {
    const box = bubble.current;
    if (!opened || !box || reducedMotion() || typeof box.animate !== "function") return;
    box.animate(
      [
        { transform: "scale(0.72)", opacity: 0 },
        { transform: "scale(1)", opacity: 1 },
      ],
      {
        duration: 210,
        easing: SPRING,
      },
    );
    box.querySelectorAll<HTMLElement>("[data-hold-choice]").forEach((row, i) =>
      row.firstElementChild?.animate(
        [
          { transform: "translateY(14px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 200, delay: i * 16, easing: SPRING, fill: "backwards" },
      ),
    );
  }, [opened]);

  // As a menu: focus goes to the row it is on; a press anywhere else puts it away.
  const asMenu = opened && open.menu;
  useEffect(() => {
    if (asMenu)
      bubble.current?.querySelectorAll<HTMLElement>("[data-hold-choice]")[at ?? 0]?.focus({ preventScroll: true });
  }, [asMenu, at]);
  useEffect(() => {
    if (!asMenu) return;
    const away = (event: PointerEvent) => {
      if (!bubble.current?.contains(event.target as Node)) close();
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [asMenu, close]);

  const run = (index: number | null) => {
    const choice = index === null ? undefined : live.current.open?.choices[index];
    close();
    if (!choice) return;
    tick(12);
    choice.run();
  };
  const picked = opened && at !== null ? open.choices[at] : undefined;

  return (
    <>
      {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
      <button
        ref={button}
        type="button"
        tabIndex={-1}
        aria-label={label}
        data-hold-button
        className={cn(
          "pointer-events-auto absolute right-0 bottom-0 z-10 flex touch-none flex-col items-center justify-center gap-0.5 rounded-full select-none [-webkit-touch-callout:none]",
          "shadow-raised-100 transition-transform duration-100 active:scale-92 motion-reduce:transition-none",
          main ? "bg-accent-primary/90 text-on-color" : "bg-surface-1/75 text-primary",
          dim && "opacity-50",
        )}
        style={{ width: layout.main, height: layout.main }}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          // The room keeps the keys and focus.
          event.preventDefault();
          if (hold.current || (event.pointerType === "mouse" && event.button !== 0)) return;
          const { pointerId, clientX, clientY } = event;
          try {
            event.currentTarget.setPointerCapture(pointerId);
          } catch {
            // The moves over the button still arrive.
          }
          const timer = window.setTimeout(() => {
            if (!hold.current || !openWith(false)) return;
            tick(14);
            track(hold.current.x, hold.current.y);
          }, HOLD_MS);
          hold.current = { id: pointerId, timer, x: clientX, y: clientY };
        }}
        onPointerMove={(event) => {
          if (hold.current?.id !== event.pointerId) return;
          hold.current.x = event.clientX;
          hold.current.y = event.clientY;
          if (live.current.open) track(event.clientX, event.clientY);
        }}
        onPointerUp={(event) => {
          if (hold.current?.id !== event.pointerId) return;
          drop();
          if (live.current.open) {
            track(event.clientX, event.clientY);
            return run(live.current.at);
          }
          // Slid off it before letting go: a change of mind.
          const box = event.currentTarget.getBoundingClientRect();
          const inside =
            event.clientX >= box.left &&
            event.clientX <= box.right &&
            event.clientY >= box.top &&
            event.clientY <= box.bottom;
          if (inside) onTap();
        }}
        onPointerCancel={(event) => {
          if (hold.current?.id !== event.pointerId) return;
          drop();
          close();
        }}
        onClick={(event) => {
          // A click without a pointer: a screen reader.
          if (event.detail === 0) onTap();
        }}
      >
        {!opened || open.menu ? (
          children
        ) : picked ? (
          <span aria-hidden className="leading-none" style={{ fontSize: layout.main * 0.42 }}>
            {picked.emoji}
          </span>
        ) : (
          <>
            <X aria-hidden style={{ width: layout.main * 0.34, height: layout.main * 0.34 }} />
            <span className="text-10 leading-none font-semibold">Cancel</span>
          </>
        )}
        {count > 1 && !opened && (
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
      {/* For a keyboard or a screen reader, which cannot hold and slide: seen only with focus on it. */}
      {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
      <button
        ref={more}
        type="button"
        aria-haspopup="menu"
        aria-expanded={asMenu}
        disabled={count === 0}
        className="pointer-events-auto sr-only absolute rounded-full bg-surface-1 text-12 font-medium text-primary focus-visible:not-sr-only focus-visible:absolute focus-visible:right-0 focus-visible:-bottom-9 focus-visible:px-3 focus-visible:py-1.5 focus-visible:ring-2 focus-visible:ring-accent-strong"
        onClick={() => (asMenu ? close() : openWith(true))}
      >
        More actions
      </button>
      {open && (
        <div
          ref={bubble}
          role="menu"
          aria-label="What you can do here"
          data-hold-menu
          className={cn(
            "absolute z-20 rounded-3xl bg-surface-1/95 shadow-overlay-200 select-none",
            open.menu && !open.closing ? "pointer-events-auto" : "pointer-events-none",
            open.closing && "scale-95 opacity-0 transition duration-100 ease-in motion-reduce:transition-none",
          )}
          style={{
            right: 0,
            bottom: layout.main + HOLD_GAP,
            width: open.layout.width,
            height: open.layout.height,
            transformOrigin: `calc(100% - ${layout.main / 2}px) 100%`,
          }}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            const last = open.choices.length - 1;
            const now = at ?? 0;
            // The first row is at the bottom, so Up goes up the list.
            const next =
              event.key === "ArrowUp"
                ? Math.min(last, now + 1)
                : event.key === "ArrowDown"
                  ? Math.max(0, now - 1)
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? last
                      : null;
            if (next !== null) point(next);
            else if (event.key === "Escape" || event.key === "Tab") close();
            else return;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          {open.choices.map((choice, i) => (
            <Row
              key={choice.id}
              choice={choice}
              on={!open.closing && at === i}
              style={{
                right: HOLD_PAD + Math.floor(i / open.layout.rows) * open.layout.colWidth,
                bottom: HOLD_PAD + (i % open.layout.rows) * HOLD_ROW,
                width: open.layout.colWidth,
                height: HOLD_ROW,
              }}
              onClick={() => {
                live.current.at = i;
                run(i);
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** One choice: its picture and words. The one under the thumb steps out to the left of it, larger. */
function Row({
  choice,
  on,
  style,
  onClick,
}: {
  choice: HoldChoice;
  on: boolean;
  style: CSSProperties;
  onClick: () => void;
}) {
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      data-hold-choice
      data-on={on || undefined}
      className={cn("absolute outline-none", on && "z-10")}
      style={style}
      onClick={onClick}
    >
      <span className="block h-full p-0.5">
        <span
          className={cn(
            "flex h-full origin-right items-center gap-2.5 rounded-full pr-4 pl-3 text-left text-14 font-medium",
            "transition-[transform,background-color,color,box-shadow] duration-150 motion-reduce:transition-none",
            on ? "bg-accent-primary text-on-color shadow-overlay-200" : "text-primary",
          )}
          style={{ transform: on ? "translateX(-14px) scale(1.1)" : "none", transitionTimingFunction: SPRING }}
        >
          <span aria-hidden className="grid w-7 shrink-0 place-items-center text-20 leading-none">
            {choice.emoji}
          </span>
          <span className="min-w-0 truncate">{choice.label}</span>
        </span>
      </span>
    </button>
  );
}
