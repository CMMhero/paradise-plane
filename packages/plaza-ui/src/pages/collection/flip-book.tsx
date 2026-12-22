import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { SkinButton } from "../../components/cards/skin-button";
import {
  canTurn,
  dragTurn,
  flipFaces,
  leafAngle,
  pagerLabel,
  settleTurn,
  viewStart,
  type SectionStart,
} from "./book-pages";
import "./flip-book.css";

/** One full turn of a leaf. */
export const FLIP_MS = 700;
const NARROW = "(max-width: 820px)";
const REDUCED = "(prefers-reduced-motion: reduce)";
/** A pointer that moves less than this is a click on the page edge, not a drag. */
const DRAG_SLOP = 6;

/** Tracks a media query; false where there is no `matchMedia` (server render, tests). */
function useMedia(query: string): boolean {
  const list = useMemo(
    () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query) : null),
    [query],
  );
  const [matches, setMatches] = useState(() => list?.matches ?? false);
  useEffect(() => {
    if (!list) return;
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [list]);
  return matches;
}

/** True on phone-width screens: the book shows one page at a time and the bookmarks run along its top. */
export const useNarrow = () => useMedia(NARROW);
export const useReducedMotion = () => useMedia(REDUCED);

/**
 * What every book's pager carries on its right (the hub's cover button). The pager is the same on every bookmark,
 * so a control that belongs to the binder as a whole lives here and never shifts a book's layout.
 */
export const BookPagerExtra = createContext<ReactNode>(null);

/** Gentle in and out for a full turn; a turn picked up mid-way (a drag let go, a reversal) only eases out. */
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const easeOut = (p: number) => 1 - (1 - p) ** 3;

type Flip = { dir: 1 | -1; id: number };
type Drag = { dir: 1 | -1; pointer: number; x0: number; started: boolean; t: number; at: number; v: number };

/**
 * A book of pages that turn like paper. Two pages side by side on a wide screen, one on a phone. A turn lifts one
 * leaf around the spine (CSS 3D, transform and opacity only, driven per frame so it can be dragged, reversed or
 * hurried mid-turn). Arrow keys, the pager buttons, a click on a page edge and a drag from a page edge all turn
 * it. Reduced motion swaps the turn for a quick fade.
 *
 * `pages` are built by the caller; only the pages in view (and the two a turning leaf shows) are mounted.
 * A new `resetKey` (another filter, another collection) opens the book at its first page again.
 *
 * The book is one fixed size per breakpoint (flip-book.css, `--cb-book-h`): the title row, the strip, the page and
 * the pager each have a set height, so a short page, an empty one or another bookmark never moves anything.
 */
export function FlipBook({
  label,
  pages,
  resetKey = "",
  head,
  strip,
  sections,
}: {
  /** Names the book for assistive tech: `Cards`, `Awards`. */
  label: string;
  pages: readonly ReactNode[];
  resetKey?: string;
  /** Inside the cover, above the pages: the title row (`BookHead`). */
  head?: ReactNode;
  /** The one-line strip under the title: the card book's collection chips. Wins over `sections`. */
  strip?: ReactNode;
  /** Shortcuts for the strip: one chip per section that opens the book where it starts. */
  sections?: readonly SectionStart[];
}) {
  const perView: 1 | 2 = useNarrow() ? 1 : 2;
  const pagerExtra = useContext(BookPagerExtra);
  const reduced = useReducedMotion();
  const count = Math.max(1, pages.length);
  const [view, setView] = useState({ key: resetKey, page: 0 });
  const wanted = view.key === resetKey ? view.page : 0;
  const start = Math.min(viewStart(wanted, perView), viewStart(count - 1, perView));
  const [flip, setFlip] = useState<Flip | null>(null);
  const [fade, setFade] = useState(0);

  const spreadRef = useRef<HTMLDivElement>(null);
  const leafRef = useRef<HTMLDivElement>(null);
  const frontShadeRef = useRef<HTMLDivElement>(null);
  const backShadeRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const castRef = useRef<HTMLDivElement>(null);
  const anim = useRef({ t: 0, target: 0 as 0 | 1, raf: 0 });
  const drag = useRef<Drag | null>(null);
  const faces = flip ? flipFaces(start, perView, count, flip.dir) : null;
  // The latest values for callbacks that outlive a render (animation frames, pointer moves).
  const live = useRef({ start, perView, count, resetKey, flip, faces });
  useLayoutEffect(() => {
    live.current = { ...live.current, start, perView, count, resetKey, flip, faces };
  });

  /** Draws the leaf at turn `t`: its angle, the shade on the face turned from the light, the sheen, the cast shadow. */
  const paint = useCallback((t: number) => {
    const current = live.current.faces;
    const leaf = leafRef.current;
    if (!current || !leaf) return;
    const angle = leafAngle(current, t);
    const lift = Math.abs(Math.sin((angle * Math.PI) / 180));
    leaf.style.transform = `rotateY(${angle}deg)`;
    if (frontShadeRef.current) frontShadeRef.current.style.opacity = String(lift * 0.6);
    if (backShadeRef.current) backShadeRef.current.style.opacity = String(lift * 0.6);
    if (sheenRef.current) {
      const along = current.incoming ? 1 - t : t;
      sheenRef.current.style.transform = `translateX(${(1 - along * 2.2) * 100}%)`;
      sheenRef.current.style.opacity = String(lift);
    }
    if (castRef.current) castRef.current.style.opacity = String(lift * 0.9);
  }, []);

  const commit = useCallback((dir: 1 | -1) => {
    const { start: from, perView: per, resetKey: key } = live.current;
    const next = from + dir * per;
    live.current.start = next;
    setView({ key, page: next });
  }, []);

  /** Runs the leaf toward `target` from wherever it is now, then lands it (turned over: the next view is shown). */
  const run = useCallback(
    (target: 0 | 1) => {
      const state = anim.current;
      cancelAnimationFrame(state.raf);
      state.target = target;
      const from = state.t;
      const distance = Math.abs(target - from);
      const duration = FLIP_MS * Math.max(0.3, distance);
      const ease = from === 0 && target === 1 ? easeInOut : easeOut;
      const begin = performance.now();
      const land = () => {
        state.t = 0;
        const current = live.current.flip;
        if (target === 1 && current) commit(current.dir);
        setFlip(null);
      };
      if (distance === 0) return land();
      const step = (now: number) => {
        const p = Math.min(1, (now - begin) / duration);
        state.t = from + (target - from) * ease(p);
        paint(state.t);
        if (p < 1) state.raf = requestAnimationFrame(step);
        else land();
      };
      state.raf = requestAnimationFrame(step);
    },
    [commit, paint],
  );

  const begin = useCallback((dir: 1 | -1) => {
    anim.current.t = 0;
    anim.current.target = 1;
    setFade(0);
    setFlip((current) => ({ dir, id: (current?.id ?? 0) + 1 }));
  }, []);

  // A new leaf: paint it flat before the browser shows it, then turn it (unless a finger is holding it).
  useLayoutEffect(() => {
    if (!flip) return;
    paint(anim.current.t);
    if (!drag.current?.started) run(1);
  }, [flip, paint, run]);

  useEffect(() => () => cancelAnimationFrame(anim.current.raf), []);

  /** Turn a page: the keyboard, the pager, a click on an edge. Mid-turn, the same way hurries on; the other way reverses. */
  const turn = useCallback(
    (dir: 1 | -1) => {
      const { start: from, perView: per, count: total, flip: current } = live.current;
      if (reduced) {
        if (!canTurn(from, per, total, dir)) return;
        commit(dir);
        setFade((n) => n + 1);
        return;
      }
      if (!current) {
        if (canTurn(from, per, total, dir)) begin(dir);
        return;
      }
      if (drag.current?.started) return;
      if (current.dir !== dir) return run(anim.current.target === 1 ? 0 : 1);
      if (anim.current.target === 0) return run(1);
      // Already turning this way: land this leaf now and lift the next one.
      cancelAnimationFrame(anim.current.raf);
      commit(dir);
      const after = from + dir * per;
      if (canTurn(after, per, total, dir)) begin(dir);
      else {
        anim.current.t = 0;
        setFlip(null);
      }
    },
    [reduced, begin, commit, run],
  );

  /** Opens the book at `page` straight away (a section shortcut): no leaf, a quick fade. */
  const goTo = useCallback((page: number) => {
    cancelAnimationFrame(anim.current.raf);
    anim.current.t = 0;
    drag.current = null;
    setFlip(null);
    const { resetKey: key, perView: per } = live.current;
    const next = viewStart(page, per);
    live.current.start = next;
    setView({ key, page: next });
    setFade((n) => n + 1);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") {
      event.preventDefault();
      turn(1);
    } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      turn(-1);
    }
  };

  /** The span a full turn covers under a dragging finger. */
  const span = () => spreadRef.current?.getBoundingClientRect().width ?? 0;

  const edge = (dir: 1 | -1) => ({
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || drag.current || live.current.flip) return;
      if (!canTurn(live.current.start, live.current.perView, live.current.count, dir)) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      drag.current = {
        dir,
        pointer: event.pointerId,
        x0: event.clientX,
        started: false,
        t: 0,
        at: event.timeStamp,
        v: 0,
      };
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      const held = drag.current;
      if (!held || held.pointer !== event.pointerId) return;
      if (!held.started) {
        if (reduced || Math.abs(event.clientX - held.x0) < DRAG_SLOP) return;
        held.started = true;
        begin(dir);
      }
      const t = dragTurn(held.x0, event.clientX, dir, span());
      const elapsed = Math.max(1, event.timeStamp - held.at);
      held.v = (t - held.t) / elapsed;
      held.t = t;
      held.at = event.timeStamp;
      anim.current.t = t;
      paint(t);
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
      const held = drag.current;
      if (!held || held.pointer !== event.pointerId) return;
      drag.current = null;
      if (!held.started) return turn(dir);
      run(settleTurn(held.t, held.v));
    },
    onPointerCancel: () => {
      const held = drag.current;
      drag.current = null;
      if (held?.started) run(0);
    },
  });

  const sheet = (index: number | null, side: "left" | "right" | "single", extra?: ReactNode) => (
    <div className="cb-page" data-side={side} data-testid={index === null ? undefined : `book-page-${index + 1}`}>
      {index !== null && pages[index]}
      {index !== null && <span className="cb-page-no">{index + 1}</span>}
      {extra}
    </div>
  );

  const still = faces ? faces.under : perView === 2 ? [start, start + 1 < count ? start + 1 : null] : [start];
  const sides: ("left" | "right" | "single")[] = perView === 2 ? ["left", "right"] : ["single"];
  const canBack = canTurn(start, perView, count, -1);
  const canNext = canTurn(start, perView, count, 1);
  const leafSide = faces?.side ?? "right";
  // The section in view: the first one that starts on a page in view, else the one running on from before.
  const currentSection = (
    sections?.find((section) => section.page >= start && section.page < start + perView) ??
    sections?.filter((section) => section.page < start).at(-1)
  )?.key;

  return (
    <div
      className="cb-book"
      role="group"
      aria-roledescription="book"
      aria-label={label}
      data-testid="flip-book"
      onKeyDown={onKeyDown}
    >
      <div className="cb-head">{head}</div>
      <div className="cb-strip" data-testid="book-strip">
        {strip ??
          (sections && sections.length > 1 && (
            <div className="cb-chips" role="group" aria-label={`${label} sections`}>
              {sections.map((section) => (
                <SkinButton
                  key={section.key}
                  className="cb-chip"
                  aria-current={section.key === currentSection ? "true" : undefined}
                  onClick={() => goTo(section.page)}
                >
                  {section.title}
                </SkinButton>
              ))}
            </div>
          ))}
      </div>
      <div
        ref={spreadRef}
        className="cb-spread"
        data-view={perView === 2 ? "spread" : "single"}
        data-turning={flip ? leafSide : undefined}
        data-fade={fade > 0 ? fade % 2 : undefined}
      >
        {still.map((index, slot) => (
          <div key={sides[slot]} className="cb-slot" data-col={sides[slot]}>
            {sheet(index, sides[slot]!)}
          </div>
        ))}
        {faces && (
          <>
            <div ref={castRef} className="cb-cast" data-side={faces.side} aria-hidden />
            <div ref={leafRef} className="cb-leaf" data-side={faces.side} aria-hidden>
              <div className="cb-face cb-front">
                {sheet(
                  faces.front,
                  faces.side,
                  <>
                    <div ref={sheenRef} className="cb-sheen" />
                    <div ref={frontShadeRef} className="cb-shade" data-face="front" />
                  </>,
                )}
              </div>
              <div className="cb-face cb-back">
                {sheet(
                  faces.back,
                  faces.side === "right" ? "left" : faces.side === "left" ? "right" : "single",
                  <div ref={backShadeRef} className="cb-shade" data-face="back" />,
                )}
              </div>
            </div>
          </>
        )}
        {canBack && <div className="cb-edge" data-dir="prev" aria-hidden {...edge(-1)} />}
        {canNext && <div className="cb-edge" data-dir="next" aria-hidden {...edge(1)} />}
      </div>
      <div className="cb-pager">
        <SkinButton className="cb-turn" disabled={!canBack} onClick={() => turn(-1)} aria-label="Previous page">
          ← <span className="cb-turn-word">Previous</span>
        </SkinButton>
        <span className="cb-pager-label" aria-live="polite" data-testid="book-pager">
          {pagerLabel(start, perView, count)}
        </span>
        <SkinButton className="cb-turn" disabled={!canNext} onClick={() => turn(1)} aria-label="Next page">
          <span className="cb-turn-word">Next</span> →
        </SkinButton>
        {pagerExtra && <div className="cb-pager-extra">{pagerExtra}</div>}
      </div>
    </div>
  );
}

/** The book's title strip: a name, a quiet line under it, and `owned / total` with a bar. */
export function BookHead({
  heading,
  subtitle,
  owned,
  total,
  extra,
  icon,
}: {
  heading: string;
  subtitle?: string;
  /** Left out while the list loads: the row keeps its height, without a count. */
  owned?: number;
  total?: number;
  extra?: string;
  icon?: ReactNode;
}) {
  const known = owned !== undefined && total !== undefined;
  const percent = !known || total === 0 ? 100 : Math.round((owned / total) * 100);
  return (
    <div className="cb-title-row">
      <div className="cb-brand">
        {icon && <span className="cb-mk">{icon}</span>}
        <div className="cb-title">
          {heading}
          {subtitle && <small>{subtitle}</small>}
        </div>
      </div>
      {known && (
        <div className="cb-prog" data-testid="book-progress">
          {owned} / {total} collected
          <span className="cb-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${percent}%` }} />
          </span>
          {extra && <span className="cb-prog-sub">{extra}</span>}
        </div>
      )}
    </div>
  );
}
