import {
  bentoPlacements,
  HEADER_BLOCKS,
  PROFILE_BLOCK_LABEL,
  SECTION_SPANS,
  snapSpan,
  type BentoKey,
  type CardModel,
  type EquippedStyles,
  type ProfileBlock,
} from "@plaza/contracts";
import { ArrowDown, ArrowUp, EyeOff, GripVertical, Minus, Plus } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Label } from "../../components/ui/label";
import { Hint } from "../../components/ui/tooltip";
import { ProfileFrame } from "../../components/cosmetics";
import { cn } from "../../lib/utils";
import { edgeScroll, invert, MOTION, motionReduced, negligible, type Box } from "../../standby/drag";
import { scrollerOf } from "../../standby/widget-board";
import { BENTO_CELL, BENTO_GRID, cardSurface, placeStyle, SectionContent, sectionPadding } from "./profile-card";
import {
  dropIndex,
  hiddenCards,
  moveCard,
  nudgeCard,
  resizeCard,
  setCardShown,
  shownCards,
  type CardBlock,
  type DropSide,
} from "./profile-draft";

/** Width in grid cells, snapped into the card's `SECTION_SPANS` range. Cards on one row grow to fill it, so the page has no holes. */
export function WidthStepper({ block, onChange }: { block: CardBlock; onChange: (w: number) => void }) {
  const { min, max } = SECTION_SPANS[block.key];
  const w = snapSpan(block.key, block.w);
  const label = PROFILE_BLOCK_LABEL[block.key];
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={`${label} width`}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={w <= min}
        aria-label={`Narrower ${label}`}
        onClick={() => onChange(w - 1)}
      >
        <Minus />
      </Button>
      <span className="w-10 text-center text-12 text-secondary tabular-nums" aria-live="polite">
        {w} of 4
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={w >= max}
        aria-label={`Wider ${label}`}
        onClick={() => onChange(w + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}

/** Where a drop would land: beside `key`, and whether that tile spans the row (then the line runs across it). */
type Target = { key: BentoKey; side: DropSide; wide: boolean };

/** A drag in progress. Lives in a ref: pointer moves write the tile's transform, not React state. */
type Drag = {
  key: BentoKey;
  from: number;
  pointer: number;
  el: HTMLElement;
  startX: number;
  startY: number;
  x: number;
  y: number;
  scroller: HTMLElement;
  startScroll: number;
  /** The tile's own slot when the drag began (viewport coordinates): dropping there changes nothing. */
  home: DOMRect;
  /** The tile fills its row (one column, a phone): it only travels up and down, so nothing pokes out sideways. */
  vertical: boolean;
  frame: number;
  target: Target | null;
};

const sameTarget = (a: Target | null, b: Target | null) =>
  a === b || (a !== null && b !== null && a.key === b.key && a.side === b.side && a.wide === b.wide);

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** The drop line: in the gap beside the target tile, or across it above or below when it fills the row. */
const INDICATOR: Record<`${DropSide}:${boolean}`, string> = {
  "before:false": "-left-2 top-2 bottom-2 w-1",
  "after:false": "-right-2 top-2 bottom-2 w-1",
  "before:true": "-top-2 left-2 right-2 h-1",
  "after:true": "-bottom-2 left-2 right-2 h-1",
};

/**
 * Arrange the public page by hand: the same bento the page renders (`placeStyle` from the same
 * `bentoPlacements`, the owner's card surface and equipped frame), each card a tile with a drag
 * handle, move up and down buttons, a width stepper and a hide button. Cards switched off wait in
 * the Add block tray. Dragging follows the Home board's approach (`standby/drag.ts`): the tile
 * rides a transform written once per frame, the page scrolls near the viewport edges, a line shows
 * where it will land, Esc puts it back, and tiles slide to their new places (FLIP). A handle takes
 * touch at once (`touch-action: none`), so a finger on the rest of the tile still scrolls the page.
 * Keyboard: focus a tile, arrows move it, Shift with Left or Right changes its width, Delete hides it.
 */
export function BentoEditor({
  blocks,
  card,
  styles,
  onChange,
}: {
  blocks: readonly ProfileBlock[];
  /** The public card model built from the draft (empty cards kept), for each tile's body and surface. */
  card: CardModel;
  styles: EquippedStyles;
  onChange: (blocks: ProfileBlock[]) => void;
}) {
  const hintId = useId();
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const flipFrom = useRef<Map<string, Box> | null>(null);
  const [dragging, setDragging] = useState<BentoKey | null>(null);
  const [drop, setDrop] = useState<Target | null>(null);
  const [said, setSaid] = useState("");

  const shown = shownCards(blocks);
  const hidden = hiddenCards(blocks);
  const order = shown.map((block) => block.key);
  const places = bentoPlacements(shown.map((block) => ({ key: block.key, w: block.w })));
  const sections = new Map(card.sections.map((section) => [section.key, section]));
  const surface = cardSurface(card);
  const header = blocks.filter((block) => HEADER_BLOCKS.includes(block.key));

  // Window and animation-frame callbacks read this render's values.
  const live = useRef({ blocks, order, onChange });
  useLayoutEffect(() => {
    live.current = { blocks, order, onChange };
  });

  const snapshot = () => {
    const boxes = new Map<string, Box>();
    grid.current?.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => boxes.set(el.dataset.card!, boxOf(el)));
    return boxes;
  };
  const change = (next: ProfileBlock[], message: string) => {
    flipFrom.current = snapshot();
    live.current.onChange(next);
    setSaid(message);
  };

  // FLIP: after any change, every tile slides from where it was to its new cell.
  useLayoutEffect(() => {
    const from = flipFrom.current;
    if (!from) return;
    flipFrom.current = null;
    const root = grid.current;
    if (!root || motionReduced()) return;
    root.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => {
      const before = from.get(el.dataset.card!);
      if (!before || typeof el.animate !== "function") return;
      const t = invert(before, boxOf(el));
      if (negligible(t)) return;
      el.animate(
        [
          { transform: `translate3d(${t.dx}px, ${t.dy}px, 0) scale(${t.sx}, ${t.sy})`, transformOrigin: "0 0" },
          { transform: "translate3d(0, 0, 0)", transformOrigin: "0 0" },
        ],
        MOTION.shift,
      );
    });
  });

  const labelOf = (key: BentoKey) => PROFILE_BLOCK_LABEL[key];
  const placeText = (key: BentoKey, keys: readonly BentoKey[]) =>
    `${labelOf(key)}, place ${keys.indexOf(key) + 1} of ${keys.length}.`;
  const nudge = (key: BentoKey, by: -1 | 1) => {
    const next = nudgeCard(blocks, key, by);
    change(
      next,
      placeText(
        key,
        shownCards(next).map((block) => block.key),
      ),
    );
  };
  const resize = (block: CardBlock, w: number) => {
    const next = snapSpan(block.key, w);
    if (next === snapSpan(block.key, block.w)) return;
    change(resizeCard(blocks, block.key, next), `${labelOf(block.key)}, ${next} of 4 columns wide.`);
  };
  const show = (key: BentoKey, on: boolean) =>
    change(
      setCardShown(blocks, key, on),
      on ? `${labelOf(key)} added at the end.` : `${labelOf(key)} hidden from the public page.`,
    );

  /** Which tile and side the pointer is over, or the last aim when it's in a gap. Null over the tile's own slot. */
  const aimAt = (d: Drag, scrolled: number): Target | null => {
    const root = grid.current;
    if (!root) return d.target;
    const { x, y } = d;
    const home = d.home;
    if (x >= home.left && x <= home.right && y >= home.top - scrolled && y <= home.bottom - scrolled) return null;
    const gap = parseFloat(getComputedStyle(root).columnGap) || 0;
    const width = root.getBoundingClientRect().width;
    for (const el of root.querySelectorAll<HTMLElement>("[data-card]")) {
      const key = el.dataset.card as BentoKey;
      if (key === d.key) continue;
      const r = el.getBoundingClientRect();
      if (x < r.left - gap / 2 || x > r.right + gap / 2 || y < r.top - gap / 2 || y > r.bottom + gap / 2) continue;
      const wide = r.width >= width * 0.75;
      const side: DropSide = (wide ? y < r.top + r.height / 2 : x < r.left + r.width / 2) ? "before" : "after";
      const index = live.current.order.indexOf(key);
      return dropIndex(d.from, index, side) === d.from ? null : { key, side, wide };
    }
    return d.target;
  };

  const frame = () => {
    const d = drag.current;
    if (!d) return;
    d.frame = 0;
    const doc = d.scroller === document.scrollingElement || d.scroller === document.documentElement;
    const port = doc ? { top: 0, bottom: window.innerHeight } : d.scroller.getBoundingClientRect();
    const speed = edgeScroll(d.y, Math.max(0, port.top), Math.min(window.innerHeight, port.bottom));
    if (speed) d.scroller.scrollTop += speed;
    const scrolled = d.scroller.scrollTop - d.startScroll;
    d.el.style.transform = `translate3d(${d.vertical ? 0 : d.x - d.startX}px, ${d.y - d.startY + scrolled}px, 0)`;
    const target = aimAt(d, scrolled);
    if (!sameTarget(target, d.target)) {
      d.target = target;
      setDrop(target);
    }
    if (speed) d.frame = requestAnimationFrame(frame);
  };

  // Esc during a drag: a stable window listener calling this render's `finish`.
  const finishRef = useRef<(keep: boolean) => void>(() => {});
  const [escape] = useState(() => (event: globalThis.KeyboardEvent) => {
    if (event.key !== "Escape" || !drag.current) return;
    event.preventDefault();
    event.stopPropagation();
    finishRef.current(false);
  });
  const finish = (keep: boolean) => {
    const d = drag.current;
    if (!d) return;
    if (d.frame) cancelAnimationFrame(d.frame);
    drag.current = null;
    window.removeEventListener("keydown", escape, true);
    // The dropped tile's box is read where it hangs, so it springs from there into its cell.
    flipFrom.current = snapshot();
    d.el.style.transform = "";
    setDrop(null);
    setDragging(null);
    const { blocks: current, order: keys, onChange: commit } = live.current;
    if (keep && d.target) {
      const next = moveCard(current, d.key, dropIndex(d.from, keys.indexOf(d.target.key), d.target.side));
      commit(next);
      setSaid(
        placeText(
          d.key,
          shownCards(next).map((block) => block.key),
        ),
      );
    } else setSaid(`${labelOf(d.key)} put back.`);
  };
  useLayoutEffect(() => {
    finishRef.current = finish;
  });
  // Unmounting mid-drag (leaving the page) drops the drag and its listener.
  useEffect(
    () => () => {
      const d = drag.current;
      if (d?.frame) cancelAnimationFrame(d.frame);
      drag.current = null;
      window.removeEventListener("keydown", escape, true);
    },
    [escape],
  );

  const onHandleDown = (key: BentoKey) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || drag.current) return;
    const el = grid.current?.querySelector<HTMLElement>(`[data-card="${key}"]`);
    if (!el) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer tracks; the move and up events still arrive.
    }
    el.getAnimations?.().forEach((animation) => animation.cancel());
    const scroller = scrollerOf(el);
    drag.current = {
      key,
      from: order.indexOf(key),
      pointer: event.pointerId,
      el,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      scroller,
      startScroll: scroller.scrollTop,
      home: el.getBoundingClientRect(),
      vertical: el.getBoundingClientRect().width >= (grid.current?.getBoundingClientRect().width ?? Infinity) * 0.75,
      frame: 0,
      target: null,
    };
    window.addEventListener("keydown", escape, true);
    setDragging(key);
    setSaid(`${labelOf(key)} lifted. Esc puts it back.`);
  };
  const onHandleMove = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.pointer) return;
    d.x = event.clientX;
    d.y = event.clientY;
    if (!d.frame) d.frame = requestAnimationFrame(frame);
  };
  const onHandleEnd = (keep: boolean) => (event: PointerEvent<HTMLButtonElement>) => {
    if (drag.current && event.pointerId === drag.current.pointer) finish(keep);
  };

  const onTileKey = (block: CardBlock) => (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || drag.current) return;
    const w = snapSpan(block.key, block.w);
    if (event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight"))
      resize(block, w + (event.key === "ArrowLeft" ? -1 : 1));
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") nudge(block.key, -1);
    else if (event.key === "ArrowRight" || event.key === "ArrowDown") nudge(block.key, 1);
    else if (event.key === "Delete" || event.key === "Backspace") show(block.key, false);
    else return;
    event.preventDefault();
  };

  return (
    <div className="flex flex-col gap-5">
      <p id={hintId} className="text-12 text-secondary">
        Drag a card by its handle, or focus it and use the arrow keys (Shift with Left or Right changes its width,
        Delete hides it). This is the public page's grid; colleagues in Space see every card, hidden ones too.
      </p>
      {/* The page's own backdrop, so the cards stand apart from the editor card as they do on the page. */}
      <div className="-mx-2 rounded-xl bg-canvas p-2 sm:mx-0 sm:p-4">
        <ProfileFrame cardStyle={styles.card_style} background={styles.background}>
          <div className="@container">
            {shown.length === 0 ? (
              <p className="rounded-xl bg-layer-transparent-hover p-6 text-center text-14 text-secondary">
                No cards on your public page. Add one below.
              </p>
            ) : (
              <div ref={grid} className={cn(BENTO_GRID, dragging && "select-none")} data-testid="profile-bento-editor">
                {dragging && places.get(dragging) && (
                  <div
                    aria-hidden
                    className={cn("rounded-xl border-2 border-dashed border-strong", BENTO_CELL)}
                    style={placeStyle(places.get(dragging)!)}
                  />
                )}
                {shown.map((block, index) => {
                  const label = labelOf(block.key);
                  const section = sections.get(block.key);
                  const place = places.get(block.key);
                  const lifted = dragging === block.key;
                  return (
                    <div
                      key={block.key}
                      data-card={block.key}
                      role="group"
                      tabIndex={0}
                      aria-roledescription="movable card"
                      aria-label={`${label}, place ${index + 1} of ${shown.length}, ${snapSpan(block.key, block.w)} of 4 columns wide`}
                      aria-describedby={hintId}
                      onKeyDown={onTileKey(block)}
                      className={cn(
                        "relative flex flex-col rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent-strong",
                        surface.className,
                        BENTO_CELL,
                        lifted && "z-20 shadow-overlay-200 ring-2 ring-accent-strong will-change-transform",
                      )}
                      style={{ ...surface.style, ...(place ? placeStyle(place) : {}) }}
                    >
                      {drop?.key === block.key && (
                        <span
                          aria-hidden
                          data-testid="drop-indicator"
                          className={cn(
                            "pointer-events-none absolute z-10 rounded-full bg-accent-primary",
                            INDICATOR[`${drop.side}:${drop.wide}`],
                          )}
                        />
                      )}
                      <div className="flex flex-col gap-0.5 px-1.5 py-1">
                        <div className="flex min-w-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Drag ${label}`}
                            tabIndex={-1}
                            className={cn("shrink-0 touch-none", lifted ? "cursor-grabbing" : "cursor-grab")}
                            onPointerDown={onHandleDown(block.key)}
                            onPointerMove={onHandleMove}
                            onPointerUp={onHandleEnd(true)}
                            onPointerCancel={onHandleEnd(false)}
                            onLostPointerCapture={onHandleEnd(true)}
                            onMouseDown={(event) => event.preventDefault()}
                            onContextMenu={(event) => event.preventDefault()}
                          >
                            <GripVertical />
                          </Button>
                          <span className="min-w-0 flex-1 truncate text-12 font-medium">{label}</span>
                          <Hint label="Hide from the public page">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Hide ${label}`}
                              onClick={() => show(block.key, false)}
                            >
                              <EyeOff />
                            </Button>
                          </Hint>
                        </div>
                        <div className="flex flex-wrap items-center gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={index === 0}
                            aria-label={`Move ${label} up`}
                            onClick={() => nudge(block.key, -1)}
                          >
                            <ArrowUp />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={index === shown.length - 1}
                            aria-label={`Move ${label} down`}
                            onClick={() => nudge(block.key, 1)}
                          >
                            <ArrowDown />
                          </Button>
                          <div className="ml-auto">
                            <WidthStepper block={block} onChange={(w) => resize(block, w)} />
                          </div>
                        </div>
                      </div>
                      {/* React 18 has no `inert` prop: the card's own links and buttons take no input while arranging. */}
                      <div
                        className={cn("min-w-0", section ? sectionPadding(section) : "p-4")}
                        ref={(el) => el?.toggleAttribute("inert", true)}
                      >
                        {section ? (
                          <SectionContent section={section} card={card} />
                        ) : (
                          <p className="text-12 text-secondary">
                            Nothing to show yet, so the public page leaves this card out for now.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ProfileFrame>
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <div className="flex flex-col gap-2" data-testid="block-tray">
        <h3 className="text-14 font-medium">Add a block</h3>
        {hidden.length === 0 ? (
          <p className="text-12 text-secondary">Every card is on your public page.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {hidden.map((block) => (
              <li key={block.key}>
                <Button type="button" variant="outline" size="sm" onClick={() => show(block.key, true)}>
                  <Plus aria-hidden /> {labelOf(block.key)}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-14 font-medium">In the header</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {header.map((block) => (
            <Label key={block.key} className="text-14 leading-normal font-regular">
              <Checkbox
                checked={block.on}
                onCheckedChange={(value) =>
                  live.current.onChange(
                    blocks.map((other) => (other.key === block.key ? { ...other, on: value === true } : other)),
                  )
                }
              />
              {PROFILE_BLOCK_LABEL[block.key]}
            </Label>
          ))}
        </div>
        <p className="text-12 text-secondary">Ticked ones show on the public page too.</p>
      </fieldset>
    </div>
  );
}
