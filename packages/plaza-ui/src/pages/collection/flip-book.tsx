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
import { canTurn, dragTurn, flipFaces, pagerLabel, settleTurn, viewStart, type SectionStart } from "./book-pages";
import { perViewOf, useBookMode } from "./book-mode";
import { ChipStrip } from "./chip-strip";
import { bandCss, cornerXAt, cornerYAt, createCurlFrame, matrixCss, polygonCss, solveCurl } from "./page-curl";
import "./flip-book.css";

/** The longest automatic turn of a leaf; each one runs 72-100% of it (650-900ms), so no two turns are identical. */
export const FLIP_MS = 900;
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

/**
 * True when the hub is narrow (a phone, the lobby's side panel): the book shows one page at a time and the bookmarks
 * run along its top. Decided by the hub's width, not the screen's (book-mode.ts).
 */
export const useNarrow = () => useBookMode() === "single";
export const useReducedMotion = () => useMedia(REDUCED);

/**
 * What every book's pager carries on its right (the hub's cover button). The pager is the same on every bookmark,
 * so a control that belongs to the binder as a whole lives here and never shifts a book's layout.
 */
export const BookPagerExtra = createContext<ReactNode>(null);

/** Gentle in and out for a full turn. */
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
/**
 * A turn let go mid-way (a drag released, a reversal) springs home: it carries on fast, passes the rest point a
 * little and settles. Past a resting point the paper simply lies flat, so the overshoot reads as a small bounce.
 */
const springOut = (p: number) => 1 - (1 - p) * Math.exp(-5 * p) * Math.cos(2.2 * Math.PI * p);

/**
 * The corner's height under a finger at `handY`: the finger's, eased in over the first and last bit of the turn so
 * the corner leaves and reaches the page's edge smoothly instead of jumping to the finger.
 */
const heldCornerY = (p: number, h: number, handY: number) =>
  h - (h - handY) * Math.max(0, Math.min(1, p * 6, (1 - p) * 6));

/** The finger's height (`y` down the page) as the corner's, in the turn's own frame (the corner starts at y = h). */
const fingerY = ({ h, top }: Pick<Turn, "h" | "top">, y: number) => Math.min(h, Math.max(h * 0.5, top ? h - y : y));

/**
 * One frame of curl geometry, shared by every book: `paint` solves and applies it in one synchronous step, so no
 * two books can interleave, and an animation frame allocates nothing for it.
 */
const curl = createCurlFrame();

type Flip = { dir: 1 | -1; id: number };
type Drag = {
  dir: 1 | -1;
  pointer: number;
  x0: number;
  /** The page box's top on screen, read once when the finger lands. */
  top0: number;
  started: boolean;
  t: number;
  at: number;
  v: number;
};
/** One turn's character: the page size it was measured at, which corner leads, how high it lifts, how long. */
type Turn = { w: number; h: number; top: boolean; lift: number; duration: number; handY: number | null };

/**
 * A book of pages that turn like paper. Two pages side by side in a wide hub, one in a narrow one (a phone, the
 * lobby's side panel): the hub's width decides, through `BookModeContext`. A turn peels the page from its corner
 * (page-curl.ts): the corner lifts and sweeps over the spine, the paper folds along an angled crease, the folded
 * part shows the back of the page with a bend highlight, and the page under it is shaded along the crease. Driven
 * per frame with clip-path and transform only (no layout reads in the loop), so a finger on the corner drags it,
 * and a turn can be reversed or hurried mid-way. Arrow keys, the pager buttons, a click on a page edge and a drag
 * from a page edge all turn it. Reduced motion swaps the turn for a quick fade.
 *
 * `pages` are built by the caller; only the pages in view (and the two a turning leaf shows) are mounted.
 * A new `resetKey` (another filter, another collection) opens the book at its first page again.
 *
 * The book is one fixed size per mode (flip-book.css, `--cb-book-h`): the title row, the strip, the page and
 * the pager each have a set height, so a short page, an empty one or another bookmark never moves anything.
 */
/** Key events the book's own handler already turned a page for, so the window listener does not turn it twice. */
const turned = new WeakSet<Event>();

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
  const perView = perViewOf(useBookMode());
  const pagerExtra = useContext(BookPagerExtra);
  const reduced = useReducedMotion();
  const count = Math.max(1, pages.length);
  const [view, setView] = useState({ key: resetKey, page: 0 });
  const wanted = view.key === resetKey ? view.page : 0;
  const start = Math.min(viewStart(wanted, perView), viewStart(count - 1, perView));
  const [flip, setFlip] = useState<Flip | null>(null);
  const [fade, setFade] = useState(0);

  const bookRef = useRef<HTMLDivElement>(null);
  const spreadRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const shineRef = useRef<HTMLDivElement>(null);
  const castRef = useRef<HTMLDivElement>(null);
  const castBandRef = useRef<HTMLDivElement>(null);
  const anim = useRef({ t: 0, target: 0 as 0 | 1, raf: 0 });
  const shape = useRef<Turn>({ w: 0, h: 0, top: false, lift: 0.15, duration: FLIP_MS, handY: null });
  const drag = useRef<Drag | null>(null);
  const faces = flip ? flipFaces(start, perView, count, flip.dir) : null;
  // The latest values for callbacks that outlive a render (animation frames, pointer moves).
  const live = useRef({ start, perView, count, resetKey, flip, faces });
  useLayoutEffect(() => {
    live.current = { ...live.current, start, perView, count, resetKey, flip, faces };
  });

  /**
   * Draws the turning page at `t`: the flat part clipped at the crease, the back of the folded part carried over
   * it, the bend highlight on the fold and the shadow it casts on the page beneath. Writes styles only.
   */
  const paint = useCallback((t: number) => {
    const current = live.current.faces;
    const front = frontRef.current;
    const back = backRef.current;
    if (!current || !front || !back) return;
    const { w, h, top, lift, handY } = shape.current;
    const p = current.incoming ? 1 - t : t;
    const y = handY === null ? cornerYAt(p, h, lift) : heldCornerY(p, h, handY);
    solveCurl(curl, cornerXAt(p, w), y, w, h, current.side, top);
    front.style.clipPath = polygonCss(curl.front);
    back.style.clipPath = polygonCss(curl.back);
    back.style.transform = matrixCss(curl.matrix);
    // Strongest mid-turn, gone as the page lands flat either way.
    const raised = Math.sin(Math.PI * Math.min(1, Math.max(0, p)));
    if (shineRef.current) {
      shineRef.current.style.transform = bandCss(curl.backX, curl.backY, curl.backNormalX, curl.backNormalY);
      shineRef.current.style.opacity = String(0.4 + 0.6 * raised);
    }
    if (castRef.current) {
      castRef.current.style.clipPath = polygonCss(curl.flap);
      castRef.current.style.opacity = String(raised);
    }
    if (castBandRef.current)
      castBandRef.current.style.transform = bandCss(curl.creaseX, curl.creaseY, -curl.normalX, -curl.normalY);
  }, []);

  const commit = useCallback(
    (dir: 1 | -1) => {
      const { start: from, perView: per, resetKey: key } = live.current;
      const next = from + dir * per;
      live.current.start = next;
      setView({ key, page: next });
    },
    [setView],
  );

  /** Runs the leaf toward `target` from wherever it is now, then lands it (turned over: the next view is shown). */
  const run = useCallback(
    (target: 0 | 1) => {
      const state = anim.current;
      cancelAnimationFrame(state.raf);
      state.target = target;
      const from = state.t;
      const distance = Math.abs(target - from);
      const whole = from === 0 && target === 1;
      const duration = whole ? shape.current.duration : FLIP_MS * Math.max(0.4, distance);
      const ease = whole ? easeInOut : springOut;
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
    [commit, paint, setFlip],
  );

  /**
   * Lifts a leaf. The page is measured here (a layout read per turn, never per frame); a top-corner peel and the
   * lift height and pace vary a little so no two turns look stamped out.
   */
  const begin = useCallback(
    (dir: 1 | -1, corner?: { top?: boolean; handY?: number | null }) => {
      const box = spreadRef.current?.getBoundingClientRect();
      const per = live.current.perView;
      shape.current = {
        w: box ? box.width / per : 0,
        h: box?.height ?? 0,
        top: corner?.top ?? false,
        lift: 0.1 + Math.random() * 0.1,
        duration: FLIP_MS * (0.72 + Math.random() * 0.28),
        handY: corner?.handY ?? null,
      };
      anim.current.t = 0;
      anim.current.target = 1;
      setFade(0);
      setFlip((current) => ({ dir, id: (current?.id ?? 0) + 1 }));
    },
    [setFade, setFlip],
  );

  // A new leaf: paint it flat before the browser shows it, then turn it (unless a finger is holding it).
  useLayoutEffect(() => {
    if (!flip) return;
    paint(anim.current.t);
    if (!drag.current?.started) run(1);
  }, [flip, paint, run]);

  useEffect(() => () => cancelAnimationFrame(anim.current.raf), []);

  // The hub crossed the breakpoint (a resized window or panel): a leaf lifted for the old layout is dropped.
  const lastPerView = useRef(perView);
  useLayoutEffect(() => {
    if (lastPerView.current === perView) return;
    lastPerView.current = perView;
    cancelAnimationFrame(anim.current.raf);
    anim.current.t = 0;
    drag.current = null;
    setFlip(null);
  }, [perView]);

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
    [reduced, begin, commit, run, setFade, setFlip],
  );

  /** Opens the book at `page` straight away (a section shortcut): no leaf, a quick fade. */
  const goTo = useCallback(
    (page: number) => {
      cancelAnimationFrame(anim.current.raf);
      anim.current.t = 0;
      drag.current = null;
      setFlip(null);
      const { resetKey: key, perView: per } = live.current;
      const next = viewStart(page, per);
      live.current.start = next;
      setView({ key, page: next });
      setFade((n) => n + 1);
    },
    [setFade, setFlip, setView],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") {
      event.preventDefault();
      turned.add(event.nativeEvent);
      turn(1);
    } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      turned.add(event.nativeEvent);
      turn(-1);
    }
  };

  // Arrow keys turn the page from anywhere on the page, not only after the book itself was clicked: the keys are read
  // on the window while focus is on the page body or inside the book. A text field, a bookmark tab (which uses the
  // arrows itself), an open dialog, and the lobby room (whose arrows walk) are left alone.
  useEffect(() => {
    const onWindowKey = (event: globalThis.KeyboardEvent) => {
      if (
        turned.has(event) ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const inside = bookRef.current?.contains(target) ?? false;
      if (!inside && target !== document.body) return;
      if (target.closest?.("input, textarea, select, [contenteditable='true'], [role='tablist'], [role='slider']"))
        return;
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"]')) return;
      event.preventDefault();
      turn(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onWindowKey);
    return () => window.removeEventListener("keydown", onWindowKey);
  }, [turn]);

  /** The span a full turn covers under a dragging finger. */
  const span = () => spreadRef.current?.getBoundingClientRect().width ?? 0;

  const edge = (dir: 1 | -1) => ({
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || drag.current || live.current.flip) return;
      if (!canTurn(live.current.start, live.current.perView, live.current.count, dir)) return;
      // A pointer the browser no longer tracks (a synthetic one, a cancelled touch) cannot be captured; the drag
      // still works without it while the pointer stays over the edge.
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // not capturable
      }
      drag.current = {
        dir,
        pointer: event.pointerId,
        x0: event.clientX,
        top0: spreadRef.current?.getBoundingClientRect().top ?? 0,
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
        const height = spreadRef.current?.clientHeight ?? 0;
        // The corner nearer the finger leads: grabbed in the top half, the top corner peels.
        const top = event.clientY - held.top0 < height / 2;
        begin(dir, { top });
      }
      shape.current.handY = fingerY(shape.current, event.clientY - held.top0);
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
      if (!held.started) {
        // A click on the edge peels from the corner nearer it.
        const height = spreadRef.current?.clientHeight ?? 0;
        if (height && event.clientY - held.top0 < height / 2 && !live.current.flip && !reduced)
          begin(dir, { top: true });
        else turn(dir);
        return;
      }
      // Let go: the corner springs on from where the finger left it, along an automatic path through that point.
      const turnShape = shape.current;
      if (turnShape.handY !== null && turnShape.h > 0) {
        const p = live.current.faces?.incoming ? 1 - held.t : held.t;
        const raisedBy = turnShape.h - heldCornerY(p, turnShape.h, turnShape.handY);
        turnShape.lift = Math.min(0.4, raisedBy / (turnShape.h * Math.max(0.15, Math.sin(Math.PI * p))));
      }
      turnShape.handY = null;
      run(settleTurn(held.t, held.v));
    },
    onPointerCancel: () => {
      const held = drag.current;
      drag.current = null;
      shape.current.handY = null;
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
      ref={bookRef}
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
            <ChipStrip role="group" aria-label={`${label} sections`} active={currentSection}>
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
            </ChipStrip>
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
          <div className="cb-leaf" data-side={faces.side} aria-hidden>
            {/* The page under the fold, shaded along the crease; then the flat part; then the folded back. */}
            <div ref={castRef} className="cb-curl-cast">
              <div ref={castBandRef} className="cb-curl-band" data-band="cast" />
            </div>
            <div ref={frontRef} className="cb-face cb-front">
              {sheet(faces.front, faces.side)}
            </div>
            <div ref={backRef} className="cb-face cb-back">
              {sheet(faces.back, faces.side === "right" ? "left" : faces.side === "left" ? "right" : "single")}
              <div ref={shineRef} className="cb-curl-band" data-band="shine" />
            </div>
          </div>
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
