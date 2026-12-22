import {
  LOBBY_FLOORS,
  floorOf,
  roomById,
  roomsOnFloor,
  type LobbyFloorId,
  type LobbyOnline,
  type LobbyRoomId,
} from "@plaza/contracts";
import { Search, User } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { cn } from "../../lib/utils";
import { POI_ICON } from "./map-icons";
import type { JourneyTarget } from "./map-journey";
import {
  allPois,
  hitMap,
  layoutMap,
  matchesQuery,
  poiSpot,
  POI_LABEL,
  POI_STYLE,
  ROOM_TONE,
  tilesOf,
  type MapHit,
  type Poi,
  type PoiKind,
} from "./map-model";
import { RoomThumb } from "./room-thumb-canvas";

/**
 * The whole building on one page: every floor, every room as a tile in proportion to its real
 * size and drawn as a small picture of the real room (`room-thumb.ts`, drawn by `room-thumb-canvas.tsx`), with its places marked as
 * pins (colour and shape tell the kinds apart; the name shows on hover and is the pin's label). Press a room or a place (or pick it from the list below, which is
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
  | { kind: "room"; key: string; label: string; detail: string; room: LobbyRoomId }
  | { kind: "poi"; key: string; label: string; detail: string; poi: Poi }
  | { kind: "person"; key: string; label: string; detail: string; person: LobbyOnline };

export function LobbyMap(props: LobbyMapProps) {
  const { open, onClose, room, you, counts, online, visited, positionOf, onGo } = props;
  const [query, setQuery] = useState("");
  const [floor, setFloor] = useState<LobbyFloorId>(floorOf(room));
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<{ poi: Poi; x: number; y: number } | null>(null);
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
        poi,
      });
    for (const person of online)
      if (person.sub !== you)
        list.push({
          kind: "person",
          key: `person:${person.sub}`,
          label: person.name,
          detail: `Go to ${person.name}, in the ${roomById(person.room).name}`,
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
        // `onClose` already gave the keys to the room: not back to the Map button.
        onCloseAutoFocus={(event) => event.preventDefault()}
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
            onPointerMove={(event) => {
              if (event.pointerType === "touch") return;
              const rect = event.currentTarget.getBoundingClientRect();
              const hit = hitMap(layout, { x: event.clientX - rect.left, y: event.clientY - rect.top }, pois);
              const spot = hit?.kind === "poi" ? poiSpot(layout, hit.poi) : null;
              setHover((was) =>
                hit?.kind === "poi" && spot ? (was?.poi.id === hit.poi.id ? was : { poi: hit.poi, ...spot }) : null,
              );
            }}
            onPointerLeave={() => setHover(null)}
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
                    background: `${ROOM_TONE[tile.room]}55`,
                    outline: `${here ? 2 : 1}px solid ${ROOM_TONE[tile.room]}`,
                  }}
                >
                  <RoomThumb room={def} width={tile.w} height={tile.h} className="absolute inset-0" />
                  <span className="absolute top-1 left-1 max-w-[calc(100%-1.5rem)] truncate rounded bg-surface-1/80 px-1.5 text-12 font-medium">
                    {def.name}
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
                  role="img"
                  aria-label={`${poi.label}, ${roomById(poi.room).name}`}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: spot.x, top: spot.y }}
                >
                  <PoiMark kind={poi.kind} />
                </span>
              ) : null;
            })}
            {hover && (
              <span
                role="status"
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded bg-surface-1 px-1.5 py-0.5 text-12 whitespace-nowrap shadow-overlay-100"
                style={{ left: Math.min(Math.max(hover.x, 40), layout.width - 40), top: Math.max(hover.y - 10, 16) }}
              >
                {hover.poi.label}
              </span>
            )}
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
            <li key={poi.kind} className="flex items-center gap-1">
              <PoiMark kind={poi.kind} /> {poi.label}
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
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-layer-transparent-hover focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none"
              >
                <EntryMark entry={entry} />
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
function legend(): { kind: PoiKind; label: string }[] {
  const seen = new Map<PoiKind, { kind: PoiKind; label: string }>();
  for (const poi of allPois())
    if (!seen.has(poi.kind)) seen.set(poi.kind, { kind: poi.kind, label: POI_LABEL[poi.kind] });
  return [...seen.values()];
}

/** A pin: a small shape in the kind's colour with a pale rim, so it reads over any room art. */
function PoiMark({ kind }: { kind: PoiKind }) {
  const { colour, shape } = POI_STYLE[kind];
  const ring = shape === "ring";
  return (
    <span
      aria-hidden
      className={cn(
        "block size-3 shadow-[0_0_0_1.5px_rgba(255,255,255,0.92),0_1px_3px_rgba(0,0,0,0.5)]",
        shape === "square" && "rounded-[2px]",
        shape === "diamond" && "rotate-45 rounded-[2px]",
        (shape === "dot" || ring) && "rounded-full",
        ring && "border-[2.5px] bg-transparent",
      )}
      style={ring ? { borderColor: colour } : { background: colour }}
    />
  );
}

const THUMB_ROW = 44;

/** The mark in front of a result: the room's picture, a place's icon, or a person. */
function EntryMark({ entry }: { entry: Entry }) {
  if (entry.kind === "room") {
    const def = roomById(entry.room);
    return (
      <span
        aria-hidden
        className="shrink-0 overflow-hidden rounded"
        style={{ outline: `1px solid ${ROOM_TONE[entry.room]}` }}
      >
        <RoomThumb room={def} width={THUMB_ROW} height={Math.round((THUMB_ROW * def.size.height) / def.size.width)} />
      </span>
    );
  }
  const Icon = entry.kind === "poi" ? POI_ICON[entry.poi.kind] : User;
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center text-secondary"
      style={{ width: THUMB_ROW, height: 28 }}
    >
      <Icon className="size-5" />
    </span>
  );
}
