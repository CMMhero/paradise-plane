import {
  LOBBY_FLOORS,
  floorOf,
  roomById,
  roomsOnFloor,
  type LobbyFloorId,
  type LobbyOnline,
  type LobbyRoomId,
} from "@plaza/contracts";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { cn } from "../../lib/utils";
import type { JourneyTarget } from "./map-journey";
import {
  allPois,
  hitMap,
  layoutMap,
  matchesQuery,
  poiSpot,
  POI_LABEL,
  ROOM_TONE,
  tilesOf,
  type MapHit,
  type Poi,
} from "./map-model";

/**
 * The whole building on one page: every floor, every room as a tile in proportion to its real
 * size, with its places marked. Press a room or a place (or pick it from the list below, which is
 * also the keyboard way in) and the person walks there: doors and the lift are planned by
 * `map-journey.ts`. A search box filters rooms, places and coworkers ("go to Sari"). Esc closes
 * (a Radix dialog: it traps focus too). "You are here" pulses unless motion is reduced; rooms not
 * entered yet carry a small "new" dot.
 */

const NARROW = 520;

export type LobbyMapProps = {
  open: boolean;
  onClose: () => void;
  room: LobbyRoomId;
  you: string | null;
  /** People per room, from the directory. */
  counts: Partial<Record<LobbyRoomId, number>>;
  online: readonly LobbyOnline[];
  visited: ReadonlySet<LobbyRoomId>;
  /** Where someone stands in the room you are in, or null (not here, or not drawn yet). */
  positionOf: (sub: string) => { x: number; y: number } | null;
  /** Start walking: false means no way there (a toast says so). */
  onGo: (target: JourneyTarget) => boolean;
};

type Entry =
  | { kind: "room"; key: string; label: string; detail: string; emoji: string; room: LobbyRoomId }
  | { kind: "poi"; key: string; label: string; detail: string; emoji: string; poi: Poi }
  | { kind: "person"; key: string; label: string; detail: string; emoji: string; person: LobbyOnline };

export function LobbyMap(props: LobbyMapProps) {
  const { open, onClose, room, you, counts, online, visited, positionOf, onGo } = props;
  const [query, setQuery] = useState("");
  const [floor, setFloor] = useState<LobbyFloorId>(floorOf(room));
  const [width, setWidth] = useState(640);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement | null>(null);
  const pois = useMemo(allPois, []);

  // Opening starts on your own floor with a clean search.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFloor(floorOf(room));
  }, [open, room]);

  // The width the tiles are laid out in (the dialog's content, measured; a phone is narrow).
  useEffect(() => {
    const holder = holderRef.current;
    if (!open || !holder || typeof ResizeObserver === "undefined") return;
    const measure = () => setWidth(Math.max(240, Math.floor(holder.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(holder);
    return () => observer.disconnect();
  }, [open]);

  const narrow = width < NARROW;
  const layout = useMemo(
    () => layoutMap(width, narrow ? [floor] : [...LOBBY_FLOORS].reverse().map((entry) => entry.id)),
    [width, narrow, floor],
  );
  const tiles = useMemo(() => tilesOf(layout), [layout]);

  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = [];
    for (const info of [...LOBBY_FLOORS].reverse()) {
      for (const id of roomsOnFloor(info.id)) {
        const def = roomById(id);
        list.push({
          kind: "room",
          key: `room:${id}`,
          label: def.name,
          detail: `${info.name}${counts[id] ? `, ${counts[id]} here` : ""}`,
          emoji: def.emoji,
          room: id,
        });
      }
    }
    for (const poi of pois)
      list.push({
        kind: "poi",
        key: `poi:${poi.id}`,
        label: poi.label,
        detail: roomById(poi.room).name,
        emoji: poi.emoji,
        poi,
      });
    for (const person of online)
      if (person.sub !== you)
        list.push({
          kind: "person",
          key: `person:${person.sub}`,
          label: person.name,
          detail: `Go to ${person.name}, in the ${roomById(person.room).name}`,
          emoji: "🧍",
          person,
        });
    return list;
  }, [counts, online, pois, you]);

  const shown = query.trim()
    ? entries.filter((entry) => matchesQuery(`${entry.label} ${entry.detail}`, query)).slice(0, 40)
    : entries.filter((entry) => entry.kind === "room");

  const go = (target: JourneyTarget) => {
    if (onGo(target)) onClose();
  };
  const goEntry = (entry: Entry) => {
    if (entry.kind === "room") return go({ room: entry.room, at: null, label: roomById(entry.room).name });
    if (entry.kind === "poi") return go({ room: entry.poi.room, at: entry.poi.at, label: entry.poi.label });
    const here = entry.person.room === room ? positionOf(entry.person.sub) : null;
    return go({ room: entry.person.room, at: here, label: entry.person.name });
  };
  const goHit = (hit: MapHit) => {
    if (!hit) return;
    if (hit.kind === "poi") return go({ room: hit.poi.room, at: hit.poi.at, label: hit.poi.label });
    go({ room: hit.room, at: null, label: roomById(hit.room).name });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        aria-describedby="lobby-map-help"
        data-lobby-map
        className="sm:max-w-[min(56rem,94vw)]"
        onOpenAutoFocus={(event) => {
          // The search box is the way in for a keyboard; a phone keeps its keyboard down.
          if (window.matchMedia?.("(pointer: coarse)").matches) event.preventDefault();
        }}
      >
        <DialogTitle>Map</DialogTitle>
        <DialogDescription id="lobby-map-help" className="text-12 text-secondary">
          Tap a room or a place to walk there. Search for a room, a place or a coworker.
        </DialogDescription>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search rooms, places, people"
            aria-label="Search the map"
            className="h-11 pl-9"
          />
        </div>

        {narrow && (
          <div role="tablist" aria-label="Floors" className="flex gap-1 overflow-x-auto">
            {[...LOBBY_FLOORS].reverse().map((info) => (
              // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
              <button
                key={info.id}
                role="tab"
                type="button"
                aria-selected={info.id === floor}
                onClick={() => setFloor(info.id)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full px-3 text-13 font-medium",
                  info.id === floor ? "bg-accent-primary text-on-color" : "bg-layer-1",
                )}
              >
                {info.name}
              </button>
            ))}
          </div>
        )}

        <div ref={holderRef} className="w-full">
          <div
            ref={surfaceRef}
            className="relative cursor-pointer select-none"
            style={{ width: layout.width, height: layout.height }}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              goHit(hitMap(layout, { x: event.clientX - rect.left, y: event.clientY - rect.top }, pois));
            }}
          >
            {layout.floors.map((block) => (
              <div key={block.floor} className="absolute inset-x-0" style={{ top: block.y, height: block.h }}>
                {!narrow && (
                  <p className="absolute top-0 left-0 text-12 font-medium text-secondary">
                    {block.short} · {block.name}
                  </p>
                )}
              </div>
            ))}
            {tiles.map((tile) => {
              const def = roomById(tile.room);
              const here = tile.room === room;
              const fresh = !visited.has(tile.room) && !here;
              return (
                <div
                  key={tile.room}
                  data-room={tile.room}
                  className="absolute overflow-hidden rounded-md"
                  style={{
                    left: tile.x,
                    top: tile.y,
                    width: tile.w,
                    height: tile.h,
                    background: `${ROOM_TONE[tile.room]}40`,
                    outline: `${here ? 2 : 1}px solid ${ROOM_TONE[tile.room]}`,
                  }}
                >
                  <span className="absolute top-1 left-1.5 max-w-[calc(100%-1rem)] truncate text-12 font-medium">
                    {def.emoji} {def.name}
                  </span>
                  {counts[tile.room] ? (
                    <span className="absolute right-1 bottom-1 rounded-full bg-surface-1/80 px-1.5 text-11 tabular-nums">
                      {counts[tile.room]}
                    </span>
                  ) : null}
                  {fresh && (
                    <span
                      data-new={tile.room}
                      aria-label="Not visited yet"
                      role="img"
                      className="absolute top-1.5 right-1.5 size-2 rounded-full bg-accent-primary"
                    />
                  )}
                  {here && (
                    <span
                      aria-hidden
                      className="absolute right-1.5 bottom-6 grid size-3 place-items-center"
                      // oxlint-disable-next-line react/forbid-dom-props -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
                      title="You are here"
                    >
                      <span className="absolute size-3 rounded-full bg-accent-primary opacity-60 motion-safe:animate-ping" />
                      <span className="relative size-2 rounded-full bg-accent-primary" />
                    </span>
                  )}
                </div>
              );
            })}
            {pois.map((poi) => {
              const spot = poiSpot(layout, poi);
              return spot ? (
                <span
                  key={poi.id}
                  aria-hidden
                  // oxlint-disable-next-line react/forbid-dom-props -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
                  title={`${poi.label}, ${roomById(poi.room).name}`}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-12 leading-none"
                  style={{ left: spot.x, top: spot.y }}
                >
                  {poi.emoji}
                </span>
              ) : null;
            })}
          </div>
        </div>

        <ul aria-label="Legend" className="flex flex-wrap gap-x-3 gap-y-1 text-12 text-secondary">
          <li className="flex items-center gap-1">
            <span aria-hidden className="size-2 rounded-full bg-accent-primary" /> You are here
          </li>
          <li className="flex items-center gap-1">
            <span aria-hidden className="size-2 rounded-full bg-accent-primary opacity-60" /> New room
          </li>
          {legend().map((poi) => (
            <li key={poi.kind}>
              <span aria-hidden>{poi.emoji}</span> {poi.label}
            </li>
          ))}
        </ul>

        <ul
          aria-label={query.trim() ? "Results" : "Rooms"}
          className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2"
        >
          {shown.length === 0 && <li className="p-2 text-14 text-secondary">Nothing matches.</li>}
          {shown.map((entry) => (
            <li key={entry.key}>
              {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
              <button
                type="button"
                onClick={() => goEntry(entry)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-layer-1 focus-visible:ring-2 focus-visible:ring-accent-strong/60 focus-visible:outline-none"
              >
                <span aria-hidden className="text-16">
                  {entry.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-14 font-medium">{entry.label}</span>
                  <span className="block truncate text-12 text-secondary">{entry.detail}</span>
                </span>
                {entry.kind === "room" && !visited.has(entry.room) && entry.room !== room && (
                  <span className="rounded-full bg-accent-primary/15 px-1.5 text-11 text-accent-primary">new</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** One legend entry per kind of place the building has. */
function legend(): { kind: string; emoji: string; label: string }[] {
  const seen = new Map<string, { kind: string; emoji: string; label: string }>();
  for (const poi of allPois())
    if (!seen.has(poi.kind)) seen.set(poi.kind, { kind: poi.kind, emoji: poi.emoji, label: POI_LABEL[poi.kind] });
  return [...seen.values()];
}
