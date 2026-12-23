import { AVATAR_RADIUS } from "@plaza/contracts";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { useInteractTargets, type InteractStore } from "./interact-store";
import type { InteractTarget } from "./interact-targets";

type Point = { x: number; y: number };

/** The prompt's rough size in CSS pixels, for keeping it on the stage and off name tags. */
const HALF_WIDTH = 80;
const BUTTON_H = 24;
/** The name tag over a head, in CSS pixels (person-pick.ts draws it the same): half width and height. */
const TAG_HALF = 44;
const TAG_H = 18;
const TAG_TOP_R = 2.05;
const TAG_BOTTOM_R = 1.75;
/** Kept clear at the bottom of the stage for the action bar. */
const BOTTOM_INSET = 72;
const EDGE = 8;
/** The prompt fades to a faint hint, then away, when you do not use it: how long it stays before that. */
const IDLE_MS = 3500;
/** Hovering (or touching) within this many CSS pixels of the target wakes the prompt again. */
const WAKE_PX = 72;

type Rect = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export type Placement = { x: number; y: number; side: "above" | "below" | "over-tag" };

/**
 * Where the prompt goes, in stage CSS pixels: `x` is its centre, `y` its top. It sits above the
 * target (`lift` clears the target's own name tag), moves under the target when that would cover
 * your own name tag (`selfTag`), and failing that sits above your tag. Always inside the stage.
 */
export function placePrompt(args: {
  anchor: Point;
  lift: number;
  /** How far under the anchor the prompt sits when flipped. */
  drop: number;
  height: number;
  selfTag: Rect | null;
  stage: { width: number; height: number };
}): Placement {
  const { anchor, lift, drop, height, selfTag, stage } = args;
  const x = Math.min(
    Math.max(anchor.x, HALF_WIDTH + EDGE),
    Math.max(HALF_WIDTH + EDGE, stage.width - HALF_WIDTH - EDGE),
  );
  const maxTop = Math.max(EDGE, stage.height - BOTTOM_INSET - height);
  const clampTop = (top: number) => Math.min(maxTop, Math.max(EDGE, top));
  const rect = (top: number): Rect => ({ x0: x - HALF_WIDTH, x1: x + HALF_WIDTH, y0: top, y1: top + height });
  const above = clampTop(anchor.y - lift - height);
  if (!selfTag || !overlaps(rect(above), selfTag)) return { x, y: above, side: "above" };
  const below = clampTop(anchor.y + drop);
  if (!overlaps(rect(below), selfTag)) return { x, y: below, side: "below" };
  return { x, y: clampTop(selfTag.y0 - 6 - height), side: "over-tag" };
}

/** How far above a target's anchor its own name tag reaches, so the prompt clears it. */
const liftOf = (kind: InteractTarget["kind"], scale: number): number => {
  if (kind === "person" || kind === "showcase") return AVATAR_RADIUS * TAG_TOP_R * scale + TAG_H + 8;
  if (kind === "pet") return AVATAR_RADIUS * 1.3 * scale + 10;
  if (kind === "seat") return AVATAR_RADIUS * 1.2 * scale + 8;
  return 10;
};

const useReducedMotion = (): boolean => {
  const [reduced, setReduced] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
};

type Props = {
  store: InteractStore;
  /** A dialog or panel is open, or you are travelling: show nothing. */
  hidden: boolean;
  /** Acts on a target (walks up first when it is out of reach). */
  onActivate: (target: InteractTarget) => void;
};

/**
 * The small tag over the selected target: the key to press and what it does; the target's own edge is
 * lit in the room (interact-outline.ts), so the tag covers as little as it can. Two or more in reach
 * add a count (Tab picks the next). It follows the target through the camera with a frame loop that
 * writes one transform and never re-renders. Keyboards only: on touch the action button under your
 * thumb says it (touch-actions.tsx).
 */
export function InteractPrompt({ store, hidden, onActivate }: Props) {
  const { targets, selectedId } = useInteractTargets(store);
  const selected = targets.find((target) => target.id === selectedId) ?? null;
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const shown = !hidden && selected !== null;
  const many = targets.length > 1;

  useEffect(() => {
    if (!shown) return;
    let raf = 0;
    // Quiet by default: faint while idle, gone after IDLE_MS without action, back when the target changes
    // or the pointer comes close to it again. The E key keeps working while it is hidden.
    let idleSince = performance.now();
    let lastId = "";
    let pointer: Point | null = null;
    const stage = ref.current?.parentElement ?? null;
    const track = (event: PointerEvent) => {
      const box = stage?.getBoundingClientRect();
      if (box) pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    stage?.addEventListener("pointermove", track);
    stage?.addEventListener("pointerdown", track);
    const place = () => {
      raf = requestAnimationFrame(place);
      const el = ref.current;
      const view = store.view();
      const target = store.selected();
      if (!el || !view || !target) {
        if (el) el.style.visibility = "hidden";
        return;
      }
      const anchor = view.project(target.pos);
      const now = performance.now();
      if (target.id !== lastId) {
        lastId = target.id;
        idleSince = now;
      }
      const near = pointer !== null && Math.hypot(pointer.x - anchor.x, pointer.y - anchor.y) < WAKE_PX;
      if (near || el.matches(":hover, :focus-within")) idleSince = now;
      const state = now - idleSince > IDLE_MS ? "dormant" : near ? "active" : "idle";
      el.dataset.state = state;
      store.setDormant(state === "dormant");
      const me = view.self ? view.project(view.self) : null;
      const selfTag: Rect | null = me
        ? {
            x0: me.x - TAG_HALF,
            x1: me.x + TAG_HALF,
            y0: me.y - AVATAR_RADIUS * TAG_TOP_R * view.scale - TAG_H,
            y1: me.y - AVATAR_RADIUS * TAG_BOTTOM_R * view.scale,
          }
        : null;
      const spot = placePrompt({
        anchor,
        lift: liftOf(target.kind, view.scale),
        drop:
          target.kind === "object" || target.kind === "door"
            ? (target.rect?.h ?? 0) * view.scale + 10
            : AVATAR_RADIUS * 0.9 * view.scale + 10,
        height: BUTTON_H,
        selfTag,
        stage: view.stage,
      });
      el.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px) translateX(-50%)`;
      el.style.visibility = "visible";
    };
    place();
    return () => {
      cancelAnimationFrame(raf);
      store.setDormant(false);
      stage?.removeEventListener("pointermove", track);
      stage?.removeEventListener("pointerdown", track);
    };
  }, [shown, store]);

  if (!shown || !selected) return null;
  const index = Math.max(0, targets.indexOf(selected));

  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      data-interact-prompt
      data-state="idle"
      style={{ visibility: "hidden" }}
      className={cn(
        "pointer-events-none absolute top-0 left-0 z-10 flex flex-col items-center gap-1",
        // Faint until you point at it, gone when ignored; a hidden prompt takes no taps.
        "data-[state=idle]:opacity-80 data-[state=dormant]:opacity-0 data-[state=dormant]:[&_*]:pointer-events-none",
        !reduced && "transition-opacity duration-300",
      )}
    >
      {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
      <button
        type="button"
        aria-keyshortcuts="E"
        aria-label={selected.label}
        onClick={() => onActivate(selected)}
        className="pointer-events-auto flex h-6 items-center gap-1 rounded-md bg-black/65 pr-2 pl-1 text-11 font-medium whitespace-nowrap text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      >
        <kbd aria-hidden className="rounded-sm bg-white/90 px-1 text-10 leading-4 font-bold text-black">
          E
        </kbd>
        <span>{selected.label}</span>
        {many && (
          <span data-interact-pager className="pl-0.5 text-10 text-white/70 tabular-nums">
            <span className="sr-only">{`${index + 1} of ${targets.length}. `}</span>
            <span aria-hidden>
              Tab {index + 1}/{targets.length}
            </span>
          </span>
        )}
      </button>
    </div>
  );
}
