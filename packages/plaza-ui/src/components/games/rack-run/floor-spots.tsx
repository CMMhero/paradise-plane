import { FLOOR_H, FLOOR_W, floorRect, type Bay, type Rect } from "@plaza/contracts";
import { X } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "../../../lib/utils";
import { WALL } from "./scene";
import { binsOf, goodsLine, type Job, type Session } from "./session";

/**
 * Everything on the floor the player can choose, as real buttons over the drawing: the pallets on the
 * dock, the bays, the quality area and the OUT lanes. So a click, a tap, the keyboard and a screen
 * reader all use the same thing, and the lights and outlines are plain CSS.
 */

/** A pallet or pipe bundle picked for the next move. `from` is the bin of an ordered lot, once it is chosen. */
export type Picked = { load: string; from: string | null };

export type Spot = { id: string; bay: Bay | null; load: string | null; rect: Rect; reach: Rect };

const FULL_W = FLOOR_W + WALL * 2;
const FULL_H = FLOOR_H + WALL * 2;
/** How far in front of a rack a tap still means its bay. */
const FRONT = 44;

/** A floor rectangle in percent of the floor's box, on its end or not. */
export function boxOf(rect: Rect, turned: boolean) {
  const [left, top, width, height] = turned
    ? [(FLOOR_H + WALL - rect.y - rect.h) / FULL_H, (rect.x + WALL) / FULL_W, rect.h / FULL_H, rect.w / FULL_W]
    : [(rect.x + WALL) / FULL_W, (rect.y + WALL) / FULL_H, rect.w / FULL_W, rect.h / FULL_H];
  return { left: `${left * 100}%`, top: `${top * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` };
}

const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });
function reachOf(bay: Bay): Rect {
  const { x, y, w, h } = bay.rect;
  if (bay.levels === 1) return grow(bay.rect, 2);
  const [dx, dy] = [-Math.round(Math.cos(bay.h)), -Math.round(Math.sin(bay.h))];
  return {
    x: dx < 0 ? x - FRONT : x,
    y: dy < 0 ? y - FRONT : y,
    w: w + Math.abs(dx) * FRONT,
    h: h + Math.abs(dy) * FRONT,
  };
}

/** Every spot of the floor. Pads stay in the list when they are empty, so the keyboard order never jumps. */
export function spotsOf(session: Session): Spot[] {
  const pads = session.waiting.map((pad): Spot => {
    const rect = floorRect(pad, pad.load.kind === "pipe");
    return { id: pad.load.id, bay: null, load: pad.load.id, rect, reach: grow(rect, 12) };
  });
  const bays = session.warehouse.bays.map((bay): Spot => ({
    id: bay.code,
    bay,
    load: null,
    rect: bay.rect,
    reach: reachOf(bay),
  }));
  return [...pads, ...bays];
}

const middle = (rect: Rect, turned: boolean) => {
  const [x, y] = [rect.x + rect.w / 2, rect.y + rect.h / 2];
  return turned ? { x: FLOOR_H - y, y: x } : { x, y };
};
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** The closest spot in the arrow's direction, as seen on the screen. */
export function neighbour(spots: readonly Spot[], from: string, key: string, turned: boolean): Spot | null {
  const way = ARROWS[key];
  const here = spots.find((spot) => spot.id === from);
  if (!way || !here) return null;
  const at = middle(here.rect, turned);
  let best: Spot | null = null;
  let bestCost = Infinity;
  for (const spot of spots) {
    if (spot === here) continue;
    const to = middle(spot.rect, turned);
    const along = (to.x - at.x) * way[0] + (to.y - at.y) * way[1];
    const across = Math.abs((to.x - at.x) * way[1]) + Math.abs((to.y - at.y) * way[0]);
    if (along < 8 || across > along * 2.5) continue;
    const cost = along + across * 2;
    if (cost < bestCost) [best, bestCost] = [spot, cost];
  }
  return best;
}

type Props = {
  session: Session;
  turned: boolean;
  picked: Picked | null;
  /** Bays that glow softly because the picked goods could go there. */
  lit: ReadonlySet<string>;
  /** Bays the hint points at. */
  hinted: ReadonlySet<string>;
  /** Loads with a job already. */
  jobs: readonly Job[];
  open: string | null;
  labelOf: (spot: Spot) => string;
  onPress: (spot: Spot) => void;
  onUndo: (load: string) => void;
};

/** Pointer travel that turns a press into a drag, in pixels. */
const DRAG_PX = 9;

export function FloorSpots({ session, turned, picked, lit, hinted, jobs, open, labelOf, onPress, onUndo }: Props) {
  const spots = spotsOf(session);
  const [current, setCurrent] = useState(spots[0]?.id ?? "");
  const active = spots.some((spot) => spot.id === current) ? current : (spots[0]?.id ?? "");
  const root = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; x: number; y: number; spot: Spot; dragging: boolean } | null>(null);
  /** A drag ends with a click on the spot it began on; that one is not a press. */
  const swallow = useRef(false);
  const [ghost, setGhost] = useState<{ x: number; y: number; load: string; over: string | null } | null>(null);

  const spotAt = (x: number, y: number) => {
    const element = document
      .elementsFromPoint(x, y)
      .find((entry) => entry instanceof HTMLElement && entry.dataset.spot);
    const id = (element as HTMLElement | undefined)?.dataset.spot;
    return spots.find((spot) => spot.id === id) ?? null;
  };
  /** What a drag from this spot carries: a pallet on the dock, or the ordered lot already picked in this bay. */
  const carriedBy = (spot: Spot): Picked | null => {
    if (spot.load) return jobs.some((job) => job.load === spot.load) ? null : { load: spot.load, from: null };
    return picked?.from && spot.bay && binsOf(spot.bay).includes(picked.from) ? picked : null;
  };

  return (
    <div
      ref={root}
      className="absolute inset-0"
      role="group"
      aria-label="Pallets and places. Arrow keys move, Enter picks."
      onKeyDown={(event) => {
        const next = neighbour(spots, active, event.key, turned);
        if (!ARROWS[event.key]) return;
        event.preventDefault();
        event.stopPropagation();
        if (!next) return;
        setCurrent(next.id);
        root.current?.querySelector<HTMLElement>(`[data-spot="${next.id}"]`)?.focus({ preventScroll: true });
      }}
    >
      {spots.map((spot) => {
        const planned = jobs.findIndex((job) => job.load === spot.load);
        const chosen =
          (spot.load !== null && picked?.load === spot.load) ||
          (picked?.from != null && spot.bay !== null && binsOf(spot.bay).includes(picked.from)) ||
          open === spot.id;
        return (
          <div key={spot.id} className="rr-at contents">
            <span
              aria-hidden
              className="rr-light"
              style={boxOf(spot.rect, turned)}
              data-lit={lit.has(spot.id) || undefined}
              data-hint={hinted.has(spot.id) || undefined}
              data-chosen={chosen || undefined}
              data-over={(ghost?.over === spot.id && !spot.load) || undefined}
              data-pad={spot.load !== null || undefined}
              data-ready={(spot.load !== null && !picked && planned < 0) || undefined}
            />
            {/* oxlint-disable-next-line react/forbid-elements -- an invisible tap target over the drawing; Button's chrome does not fit */}
            <button
              type="button"
              className={cn("rr-spot", spot.load && "touch-none")}
              style={boxOf(spot.reach, turned)}
              data-spot={spot.id}
              tabIndex={spot.id === active ? 0 : -1}
              aria-label={labelOf(spot)}
              aria-pressed={spot.load ? chosen : undefined}
              aria-haspopup={spot.bay && spot.bay.levels > 1 ? "dialog" : undefined}
              aria-expanded={spot.bay && spot.bay.levels > 1 ? open === spot.id : undefined}
              onFocus={() => setCurrent(spot.id)}
              onClick={() => {
                if (swallow.current) {
                  swallow.current = false;
                  return;
                }
                onPress(spot);
              }}
              onPointerDown={(event) => {
                swallow.current = false;
                if (event.button !== 0 || press.current || !carriedBy(spot)) return;
                press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, spot, dragging: false };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const held = press.current;
                if (!held || held.id !== event.pointerId) return;
                if (!held.dragging) {
                  if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < DRAG_PX) return;
                  held.dragging = true;
                  if (held.spot.load && picked?.load !== held.spot.load) onPress(held.spot);
                }
                const box = root.current!.getBoundingClientRect();
                setGhost({
                  x: event.clientX - box.left,
                  y: event.clientY - box.top,
                  load: held.spot.load ?? picked?.load ?? "",
                  over: spotAt(event.clientX, event.clientY)?.id ?? null,
                });
              }}
              onPointerUp={(event) => {
                const held = press.current;
                if (!held || held.id !== event.pointerId) return;
                press.current = null;
                if (!held.dragging) return;
                swallow.current = true;
                setGhost(null);
                const target = spotAt(event.clientX, event.clientY);
                if (target && target.id !== held.spot.id && target.bay) onPress(target);
              }}
              onPointerCancel={() => {
                press.current = null;
                setGhost(null);
              }}
            />
          </div>
        );
      })}

      {jobs.map((job, i) => {
        const going = session.doing?.load === job.load;
        const from = spots.find((spot) =>
          job.from ? spot.bay && binsOf(spot.bay).includes(job.from) : spot.load === job.load,
        );
        const to = spots.find((spot) => spot.bay && binsOf(spot.bay).includes(job.bin))!;
        // While the truck is on it, the load on the forks says enough.
        if (going && session.carrying) return null;
        return (
          <div key={job.load} className="contents">
            {from && (
              <span className="rr-mark" style={centre(from.rect, turned)} data-now={going || undefined} aria-hidden>
                {i + 1}
              </span>
            )}
            {going || job.asking ? (
              <span className="rr-mark" style={centre(to.rect, turned)} data-now={going || undefined} aria-hidden>
                {i + 1}
              </span>
            ) : (
              // oxlint-disable-next-line react/forbid-elements -- a numbered mark on the floor; Button's chrome does not fit
              <button
                type="button"
                className="rr-mark rr-undo"
                style={centre(to.rect, turned)}
                aria-label={`Take back move ${i + 1}: ${job.load} to ${job.bin}`}
                onClick={() => onUndo(job.load)}
              >
                {i + 1}
                <X aria-hidden className="size-3" />
              </button>
            )}
          </div>
        );
      })}

      {ghost && (
        <span className="rr-ghost" style={{ transform: `translate(${ghost.x}px, ${ghost.y}px)` }} aria-hidden>
          {ghost.load}
        </span>
      )}
    </div>
  );
}

/** The middle of a spot, in percent, for the marks. */
function centre(rect: Rect, turned: boolean) {
  const { left, top } = boxOf({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, w: 0, h: 0 }, turned);
  return { left, top };
}

/** How a bay reads to a screen reader: what its sign says and what stands in it. */
export function bayLabel(bay: Bay, size: string | null, sign: string | null, session: Session): string {
  const held = binsOf(bay).map((bin) => session.bins.get(bin));
  if (bay.zone === "out") return `OUT lane ${bay.index + 1}, ${held[0] ? "taken" : "free"}`;
  if (bay.zone === "quality") return `Quality spot ${bay.index + 1}, ${held[0] ? "taken" : "free"}`;
  const free = held.filter((goods) => !goods).length;
  return `Bay ${bay.code}, ${size}, ${sign}, ${free} of ${bay.levels} levels free`;
}
export const padLabel = (
  load: { id: string; hold: string | null; weight: number | null } & Parameters<typeof goodsLine>[0],
) => `${load.id}, ${goodsLine(load)}, ${load.grade}, ${load.weight} kg${load.hold ? `, on hold: ${load.hold}` : ""}`;
