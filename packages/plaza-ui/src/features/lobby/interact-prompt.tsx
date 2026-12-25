import { AVATAR_RADIUS } from "@plaza/contracts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { damp } from "./interp";
import { learnHint, useHintLearned } from "./interact-hints";
import { holdRule } from "./interact-hold";
import { useInteractTargets, type Foot, type InteractStore } from "./interact-store";
import { isSelfTarget, type InteractTarget } from "./interact-targets";

type Point = { x: number; y: number };

/** The prompt's size in CSS pixels before it is measured, for keeping it on the stage and off name tags. */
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
/** How long the tip about the item in hand stays before it counts as read. */
const TIP_MS = 8_000;
/** Hovering (or touching) within this many CSS pixels of the target wakes the prompt again. */
const WAKE_PX = 72;

type Rect = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** A chair with its back, round its seat, in room units. */
const CHAIR = { half: 13, up: 24, down: 10 };
/** How much of `seats`, but for the `target`, lies under a box, in square CSS pixels. */
export function seatsUnder(
  box: Rect,
  seats: readonly Point[],
  target: Point | null,
  view: { project: (p: Point) => Point; scale: number },
): number {
  let area = 0;
  for (const seat of seats) {
    if (seat === target) continue;
    const { x, y } = view.project(seat);
    const w = Math.min(box.x1, x + CHAIR.half * view.scale) - Math.max(box.x0, x - CHAIR.half * view.scale);
    const h = Math.min(box.y1, y + CHAIR.down * view.scale) - Math.max(box.y0, y - CHAIR.up * view.scale);
    if (w > 0 && h > 0) area += w * h;
  }
  return area;
}

export type Placement = { x: number; y: number; side: "above" | "below" | "over-tag" | "under-you" };

/**
 * Where the prompt goes, in stage CSS pixels: `x` is its centre, `y` its top. It sits above the
 * target (`lift` clears the target's own name tag), moves under the target when that would cover
 * your own name tag (`selfTag`), and failing that sits above your tag. It takes clicks, so of these (and
 * under your feet, `feetY`) it takes the first that covers no other seat, or the least of one. Always
 * inside the stage.
 */
export function placePrompt(args: {
  anchor: Point;
  lift: number;
  /** How far under the anchor the prompt sits when flipped. */
  drop: number;
  height: number;
  half?: number;
  selfTag: Rect | null;
  feetY?: number;
  /** How much of the seats that are not the target lies under a box (`seatsUnder`). */
  covers?: (box: Rect) => number;
  stage: { width: number; height: number };
}): Placement {
  const { anchor, lift, drop, height, half = HALF_WIDTH, selfTag, feetY, covers, stage } = args;
  const x = Math.min(Math.max(anchor.x, half + EDGE), Math.max(half + EDGE, stage.width - half - EDGE));
  const maxTop = Math.max(EDGE, stage.height - BOTTOM_INSET - height);
  const clampTop = (top: number) => Math.min(maxTop, Math.max(EDGE, top));
  const rect = (top: number): Rect => ({ x0: x - half, x1: x + half, y0: top, y1: top + height });
  const spots: Placement[] = [];
  const add = (top: number, side: Placement["side"]) => {
    const y = clampTop(top);
    if (side === "over-tag" || !selfTag || !overlaps(rect(y), selfTag)) spots.push({ x, y, side });
  };
  add(anchor.y - lift - height, "above");
  add(anchor.y + drop, "below");
  if (selfTag) add(selfTag.y0 - 6 - height, "over-tag");
  const usual = spots[0]!;
  let least = covers?.(rect(usual.y)) ?? 0;
  if (!covers || least === 0) return usual;
  if (feetY !== undefined) add(feetY, "under-you");
  let best = usual;
  for (const spot of spots) {
    const under = covers(rect(spot.y));
    if (under < least) [best, least] = [spot, under];
  }
  return best;
}

/** Under the feet, in avatar radii: clear of the ring round them. */
const FEET_R = 1.15;
/** Beds and hammocks from the seat to their lower edge, and half their width, in room units (when the art does not say). */
const LYING = { bed: { drop: 74, half: 34 }, hammock: { drop: 22, half: 50 } } as const;

/**
 * Where a hint about you hangs, in room units: under your feet as you are drawn (on a chair, at a
 * machine, on the ground under whoever carries you), or under the lower edge of the bed or hammock you
 * lie in (`bottom`, when the art knows it), always in the middle.
 */
export function footOf(
  drawn: Point,
  rest: { kind: "bed" | "hammock"; x: number; y: number; bottom: number | null } | null,
): Foot {
  if (!rest) return { x: drawn.x, y: drawn.y + AVATAR_RADIUS * FEET_R, half: AVATAR_RADIUS };
  const { drop, half } = LYING[rest.kind];
  return { x: rest.x, y: rest.bottom ?? rest.y + drop, half };
}

/** A face, for the hint to keep off: its half width and where it sits over the feet, in avatar radii. */
const FACE_HALF_R = 0.85;
const FACE_TOP_R = 1.95;
const FACE_BOTTOM_R = 0.25;

/**
 * Where a hint about you goes: just under your own feet (`foot`, on the stage), centred. When someone's
 * face or name tag is there it steps lower or aside, whichever is clear first; at the bottom of the stage,
 * where there is no room under you, it stands beside you above the bar, never over you. Null (no hint)
 * when nothing is clear, unless it is `needed`: how to get up is always said, straight under you.
 */
export function placeFeetHint(args: {
  foot: Foot;
  others: readonly Point[];
  scale: number;
  half: number;
  height: number;
  /** Your own name tag is under your feet. */
  tagBelow: boolean;
  needed?: boolean;
  stage: { width: number; height: number };
}): Point | null {
  const { foot, others, scale, half, height, tagBelow, needed = false, stage } = args;
  const top = foot.y + 3 + (tagBelow ? TAG_H + 4 : 0);
  const r = AVATAR_RADIUS * scale;
  const aside = half + r * 0.6;
  const lower = height + 6;
  const lowest = stage.height - BOTTOM_INSET + 4 - height;
  const beside = half + foot.half + 8;
  const right = foot.x < stage.width / 2 ? 1 : -1;
  const spots: readonly Point[] = [
    { x: 0, y: top },
    { x: 0, y: top + lower },
    { x: aside, y: top },
    { x: -aside, y: top },
    { x: aside, y: top + lower },
    { x: -aside, y: top + lower },
    { x: beside * right, y: Math.min(top, lowest) },
    { x: -beside * right, y: Math.min(top, lowest) },
  ];
  const covers = (box: Rect) =>
    others.some(
      (them) =>
        overlaps(box, {
          x0: them.x - r * FACE_HALF_R,
          x1: them.x + r * FACE_HALF_R,
          y0: them.y - r * FACE_TOP_R,
          y1: them.y - r * FACE_BOTTOM_R,
        }) ||
        overlaps(box, {
          x0: them.x - TAG_HALF,
          x1: them.x + TAG_HALF,
          y0: them.y - r * TAG_TOP_R - TAG_H,
          y1: them.y - r * TAG_BOTTOM_R,
        }),
    );
  const place = ({ x: dx, y }: Point): Point | null => {
    if (y > lowest) return null;
    const x = Math.min(Math.max(foot.x + dx, half + EDGE), Math.max(half + EDGE, stage.width - half - EDGE));
    // Pushed in from the stage's edge, one beside you would lie over you.
    if (y < top && Math.abs(x - foot.x) < half + foot.half) return null;
    return { x, y };
  };
  for (const spot of spots) {
    const at = place(spot);
    if (at && !covers({ x0: at.x - half, x1: at.x + half, y0: at.y, y1: at.y + height })) return at;
  }
  if (!needed) return null;
  for (const spot of spots) {
    const at = place(spot);
    if (at) return at;
  }
  return null;
}

/** How quickly the hint slides to another spot when one is taken, per second. */
const STEP_RATE = 14;

/** How far above a target's anchor its own name tag reaches, so the prompt clears it. */
const liftOf = ({ kind, ...target }: InteractTarget, scale: number): number => {
  if (kind === "person" || kind === "showcase") return AVATAR_RADIUS * TAG_TOP_R * scale + TAG_H + 8;
  if (kind === "pet") return AVATAR_RADIUS * 1.3 * scale + 10;
  // Clear of the sign with the room's name: over it at a door in the bottom wall, under the doorway at the top.
  if ("door" in target && target.door.facing === "up") return 40;
  if ("door" in target && target.door.facing === "down") return -(target.door.h * scale + 10 + BUTTON_H);
  // Under the free place on the floor, not over it.
  if (kind === "train") return -(AVATAR_RADIUS * 1.2 * scale + 8 + BUTTON_H);
  if (kind === "seat") return AVATAR_RADIUS * 1.2 * scale + 8;
  return 10;
};

/** How long the prompt takes to fade in, and its last words to fade out. */
const FADE_MS = 140;

/** What the prompt said last, for as long as it takes to fade: walking past a row of things it comes and goes softly. */
function Leaving({ label, at }: { label: string; at: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Faded by hand: a class would need a frame of its own to start from.
    const run = ref.current?.animate?.([{ opacity: 0.8 }, { opacity: 0 }], { duration: FADE_MS, fill: "forwards" });
    return () => run?.cancel();
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden
      style={{ transform: at, opacity: 0 }}
      className="pointer-events-none absolute top-0 left-0 z-10 flex h-6 items-center gap-1 rounded-md bg-black/65 pr-2 pl-1 text-11 font-medium whitespace-nowrap text-white"
    >
      <span className="rounded-sm bg-white/90 px-1 text-10 leading-4 font-bold text-black">E</span>
      {label}
    </div>
  );
}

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
  const holds = selected !== null && holdRule(selected) !== "once";
  const holdLearned = useHintLearned("hold");
  // The first time the item in hand takes E from something in reach: how to get at that instead.
  const itemTip =
    !useHintLearned("item-first") && shown && selected.kind === "item" && targets.some((one) => !isSelfTarget(one));
  useEffect(() => {
    if (!itemTip) return;
    const timer = window.setTimeout(() => learnHint("item-first"), TIP_MS);
    return () => window.clearTimeout(timer);
  }, [itemTip]);

  useEffect(() => {
    if (!shown) return;
    let raf = 0;
    // Quiet by default: faint while idle, gone after IDLE_MS without action, back when the target changes
    // or the pointer comes close to it again. The E key keeps working while it is hidden.
    let idleSince = performance.now();
    let lastId = "";
    let pointer: Point | null = null;
    /** The feet hint's offset from your feet, eased when it has to step aside. */
    let step: Point | null = null;
    let last = 0;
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
      const now = performance.now();
      const dt = Math.min(100, now - last);
      last = now;
      // What is about you (the item in your hand, getting up, your desk) hangs under the figure as drawn.
      const under = isSelfTarget(target) ? view.foot : null;
      const feet: Foot | null = under ? { ...view.project(under), half: under.half * view.scale } : null;
      const half = el.offsetWidth / 2 || HALF_WIDTH;
      const anchor = feet ?? view.project(target.pos);
      if (target.id !== lastId) {
        lastId = target.id;
        idleSince = now;
      }
      const near = pointer !== null && Math.hypot(pointer.x - anchor.x, pointer.y - anchor.y) < WAKE_PX;
      // Out of the way under your feet, the item's hint stays as long as the item is what E does.
      if (
        target.kind === "item" ||
        near ||
        store.hovered() === target.id ||
        store.held() === target.id ||
        el.matches(":hover, :focus-within")
      )
        idleSince = now;
      const state = now - idleSince > IDLE_MS ? "dormant" : near ? "active" : "idle";
      el.dataset.state = state;
      el.dataset.held = String(store.held() === target.id);
      store.setDormant(state === "dormant");
      if (feet) {
        const you = view.you ?? null;
        const spot = placeFeetHint({
          foot: feet,
          others: (view.people ?? []).filter((one) => one.sub !== you).map((one) => view.project(one.pos)),
          scale: view.scale,
          half,
          height: el.offsetHeight || BUTTON_H,
          tagBelow: view.carrying === true,
          needed: target.kind !== "item",
          stage: view.stage,
        });
        if (!spot) {
          el.style.visibility = "hidden";
          step = null;
          return;
        }
        const goal = { x: spot.x - feet.x, y: spot.y - feet.y };
        step =
          step && !reduced ? { x: damp(step.x, goal.x, STEP_RATE, dt), y: damp(step.y, goal.y, STEP_RATE, dt) } : goal;
        // No rounding: it rides with the figure, which moves by fractions of a pixel too.
        el.style.transform = `translate3d(${(feet.x + step.x).toFixed(2)}px, ${(feet.y + step.y).toFixed(2)}px, 0) translateX(-50%)`;
        el.style.visibility = "visible";
        return;
      }
      step = null;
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
        lift: liftOf(target, view.scale),
        drop:
          target.kind === "object" || target.kind === "door"
            ? (target.rect?.h ?? 0) * view.scale + 10
            : AVATAR_RADIUS * 0.9 * view.scale + 10,
        height: BUTTON_H,
        half,
        selfTag,
        feetY: me ? me.y + AVATAR_RADIUS * FEET_R * view.scale + 3 : undefined,
        covers: (box) => seatsUnder(box, view.seats ?? [], target.kind === "seat" ? target.seat : null, view),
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
  }, [shown, store, reduced]);

  // The words and the place of the last prompt, kept a moment after it goes.
  const said = useRef({ label: "", at: "" });
  const [gone, setGone] = useState<{ label: string; at: string } | null>(null);
  useLayoutEffect(() => {
    if (!shown || !selected) return;
    said.current.label = selected.label;
  });
  useLayoutEffect(() => {
    if (!shown || reduced) return;
    setGone(null);
    const el = ref.current;
    const last = said.current;
    return () => {
      // One that had faded away by itself has nothing left to fade.
      const seen = el && el.style.visibility !== "hidden" && el.dataset.state !== "dormant";
      if (seen) setGone({ label: last.label, at: el.style.transform });
    };
  }, [shown, reduced]);
  useEffect(() => {
    if (!gone) return;
    const timer = window.setTimeout(() => setGone(null), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [gone]);

  if (!shown || !selected) return gone && !reduced ? <Leaving {...gone} /> : null;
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
        "group pointer-events-none absolute top-0 left-0 z-10 flex flex-col items-center gap-1",
        // Faint until you point at it, gone when ignored; a hidden prompt takes no taps.
        "data-[state=idle]:opacity-80 data-[state=dormant]:opacity-0 data-[state=dormant]:[&_*]:pointer-events-none",
        // `starting`: it fades in where it stands.
        !reduced && "transition-opacity duration-300 starting:opacity-0",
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
        <span aria-hidden className="relative grid place-items-center">
          <kbd className="rounded-sm bg-white/90 px-1 text-10 leading-4 font-bold text-black group-data-[held=true]:scale-90">
            E
          </kbd>
          {/* Round the key while it is held down and the thing goes on. */}
          <span
            data-interact-held
            className={cn(
              "absolute -inset-x-1 -inset-y-0.5 hidden rounded-full border-2 border-accent-strong border-t-white/40 group-data-[held=true]:block",
              !reduced && "animate-spin",
            )}
          />
        </span>
        <span>
          {selected.label}
          {holds && !holdLearned && <span className="text-white/70">, hold to keep going</span>}
        </span>
        {many && (
          <span data-interact-pager className="pl-0.5 text-10 text-white/70 tabular-nums">
            <span className="sr-only">{`${index + 1} of ${targets.length}. `}</span>
            <span aria-hidden>
              Tab {index + 1}/{targets.length}
            </span>
          </span>
        )}
      </button>
      {itemTip && (
        <p data-interact-tip className="rounded-md bg-black/65 px-2 py-0.5 text-10 whitespace-nowrap text-white/90">
          Point at something else, or press Tab, to use that instead
        </p>
      )}
    </div>
  );
}
