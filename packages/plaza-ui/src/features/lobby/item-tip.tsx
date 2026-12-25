import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip";
import { rarityWord, type ItemFacts } from "./item-facts";
import { toneColour } from "./tone-colour";

/** A tile's key for the tip: `<field>:<value>`. The panel's `TipArea` turns it into words. */
export const tipKey = (key: string) => ({ "data-tip": key });

/** Off a tile, the next one has this long to take the tip over before it goes. */
const GAP_MS = 80;
/** A scroll counts as over this long after its last step. */
const SETTLE_MS = 140;

type At = { key: string; tile: HTMLElement; facts: ItemFacts; box: DOMRect };

const focusShows = (tile: Element) => {
  try {
    return tile.matches(":focus-visible");
  } catch {
    return true;
  }
};

/**
 * One tooltip for a whole panel of item tiles (`tipKey`): the item's name, its rarity and how you got it or
 * can. It listens for the tiles instead of wrapping each one, so a grid of a hundred mounts one tooltip and
 * moving across it renders nothing but the tip. A mouse or the keyboard opens it; a finger never does.
 */
export function TipArea({ factsOf, children }: { factsOf: (key: string) => ItemFacts | null; children: ReactNode }) {
  const [at, setAt] = useState<At | null>(null);
  const id = useId();
  const live = useRef(factsOf);
  const area = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const touched = useRef(false);
  /** Where the mouse was last, to find the tile under it once a scroll settles; null for a finger. */
  const mouse = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    live.current = factsOf;
    // The panel drew again: the tile may be gone, or its item just bought or put on.
    setAt((now) => {
      if (!now) return null;
      if (!now.tile.isConnected) return null;
      const facts = factsOf(now.key);
      return facts && (facts.how !== now.facts.how || facts.name !== now.facts.name) ? { ...now, facts } : now;
    });
  }, [factsOf]);

  const hide = useCallback((after = 0) => {
    clearTimeout(timer.current);
    if (after > 0) timer.current = setTimeout(() => setAt(null), after);
    else setAt(null);
  }, []);
  const handlers = useMemo(() => {
    const show = (target: EventTarget) => {
      const tile = (target as Element).closest?.<HTMLElement>("[data-tip]");
      if (!tile) return false;
      clearTimeout(timer.current);
      const key = tile.dataset.tip!;
      setAt((now) => {
        if (now?.tile === tile && now.key === key) return now;
        const facts = live.current(key);
        return facts && { key, tile, facts, box: tile.getBoundingClientRect() };
      });
      return true;
    };
    return {
      show,
      onPointerMove: (event: PointerEvent) => {
        mouse.current = event.pointerType === "touch" ? null : { x: event.clientX, y: event.clientY };
      },
      onPointerOver: (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        if (!show(event.target)) hide(GAP_MS);
      },
      onPointerLeave: () => {
        mouse.current = null;
        hide(GAP_MS);
      },
      onPointerDownCapture: (event: PointerEvent) => {
        touched.current = event.pointerType === "touch";
        if (touched.current) hide();
      },
      onFocus: (event: FocusEvent) => {
        if (!touched.current && focusShows(event.target)) show(event.target);
      },
      onBlur: () => hide(GAP_MS),
    };
  }, [hide]);
  const { show, ...listeners } = handlers;

  // The list moves under the mouse: the tip goes, and comes back for the tile it stops on, or the one with the keyboard.
  useEffect(() => {
    const moved = () => {
      hide();
      timer.current = setTimeout(() => {
        const spot = mouse.current;
        const on = document.activeElement;
        const under = spot
          ? document.elementFromPoint?.(spot.x, spot.y)
          : on && focusShows(on) && !touched.current
            ? on
            : null;
        if (under && area.current?.contains(under)) show(under);
      }, SETTLE_MS);
    };
    window.addEventListener("scroll", moved, true);
    window.addEventListener("resize", moved);
    return () => {
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, [hide, show]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // The control with the keyboard reads the tip out as its description.
  useEffect(() => {
    const control = document.activeElement;
    if (!at || !control || !at.tile.contains(control)) return;
    control.setAttribute("aria-describedby", id);
    return () => control.removeAttribute("aria-describedby");
  }, [at, id]);

  return (
    <div ref={area} className="contents" {...listeners}>
      {children}
      {at && (
        <>
          <span id={id} hidden>
            {at.facts.rarity ? `${rarityWord(at.facts.rarity)}. ` : ""}
            {at.facts.does ? `Animated. ${at.facts.does} ` : ""}
            {at.facts.how}
          </span>
          <Tooltip key={at.key} open onOpenChange={(next) => !next && hide()}>
            {createPortal(
              <TooltipTrigger asChild>
                {/* Stands where the tile is: Radix places the tip against this. */}
                <span
                  aria-hidden
                  className="pointer-events-none fixed"
                  style={{ left: at.box.left, top: at.box.top, width: at.box.width, height: at.box.height }}
                />
              </TooltipTrigger>,
              document.body,
            )}
            <TooltipContent
              data-item-tip={at.key}
              sideOffset={4}
              className="pointer-events-none max-w-[min(17rem,calc(100vw-1rem))] flex-col items-start gap-0.5"
            >
              <span className="flex flex-wrap items-center gap-x-1.5 font-medium">
                {at.facts.name}
                {at.facts.rarity && (
                  <span className="inline-flex items-center gap-1 font-regular">
                    <span
                      aria-hidden
                      className="size-2 rounded-full"
                      style={{ backgroundColor: toneColour(at.facts.rarity) }}
                    />
                    {rarityWord(at.facts.rarity)}
                  </span>
                )}
              </span>
              {at.facts.does && <span>{at.facts.does}</span>}
              <span>{at.facts.how}</span>
            </TooltipContent>
          </Tooltip>
        </>
      )}
    </div>
  );
}
