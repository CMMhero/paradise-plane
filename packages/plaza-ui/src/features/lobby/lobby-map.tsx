import {
  LOBBY_FLOORS,
  floorOf,
  roomById,
  roomsOnFloor,
  type LobbyFloorId,
  type LobbyOnline,
  type LobbyRoomId,
} from "@plaza/contracts";
import { Map as MapIcon, Search, User } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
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
  type MapLayout,
  type Poi,
  type PoiKind,
  type Tile,
} from "./map-model";
import { PanelHeader } from "./panel-header";
import { RoomThumb } from "./room-thumb-canvas";

/**
 * The whole building at once, docked beside the room (`MapPanel`) or, on a small stage, as a dialog (`LobbyMap`): every floor, every room as a tile in proportion to its real
 * size and drawn as a small picture of the real room (`room-thumb.ts`, drawn by `room-thumb-canvas.tsx`), with its places marked as
 * pins (colour and shape tell the kinds apart; the name shows on hover and is the pin's label). Press a room or a place (or pick it from the list below, which is
 * also the keyboard way in) and the person walks there: doors and the lift are planned by
 * `map-journey.ts`. A search box filters rooms, places and coworkers ("go to Sari"). Esc closes
 * (a Radix dialog: it traps focus too). "You are here" pulses unless motion is reduced; rooms not
 * entered yet carry a small "new" dot.
 */

const NARROW = 520;
/** A docked map that would draw the whole building smaller than this shows one floor at a time, big enough to read. */
const DOCK_MIN_SCALE = 0.08;
/** Over every room's picture: its name, so the pins never cover it. */
const CAPTION = 18;
/** Laid out again this long after its size last changed, so dragging its edge does not repaint every room per pixel. */
const SETTLE_MS = 90;
/** Your dot on the map moves this often. */
const YOU_MS = 200;

type MapData = {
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

export type LobbyMapProps = MapData & { open: boolean; onClose: () => void };

type Entry =
  | { kind: "room"; key: string; label: string; detail: string; room: LobbyRoomId }
  | { kind: "poi"; key: string; label: string; detail: string; poi: Poi }
  | { kind: "person"; key: string; label: string; detail: string; person: LobbyOnline };

/** What the search finds, and how each thing is walked to. `onGone`: the walk started. */
function useMapSearch({ room, you, counts, online, positionOf, onGo }: MapData, onGone: () => void) {
  const [query, setQuery] = useState("");
  const pois = useMemo(allPois, []);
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

  const looking = query.trim() !== "";
  const shown = looking
    ? entries.filter((entry) => matchesQuery(`${entry.label} ${entry.detail}`, query)).slice(0, 40)
    : entries.filter((entry) => entry.kind === "room");

  const go = (target: JourneyTarget) => {
    if (onGo(target)) onGone();
  };
  return {
    query,
    setQuery,
    looking,
    shown,
    pois,
    goEntry: (entry: Entry) => {
      if (entry.kind === "room") return go({ room: entry.room, at: null, label: roomById(entry.room).name });
      if (entry.kind === "poi") return go({ room: entry.poi.room, at: entry.poi.at, label: entry.poi.label });
      const here = entry.person.room === room ? positionOf(entry.person.sub) : null;
      return go({ room: entry.person.room, at: here, label: entry.person.name });
    },
    goHit: (hit: MapHit) => {
      if (!hit) return;
      if (hit.kind === "poi") return go({ room: hit.poi.room, at: hit.poi.at, label: hit.poi.label });
      go({ room: hit.room, at: null, label: roomById(hit.room).name });
    },
  };
}

function SearchField({
  value,
  onChange,
  onEnter,
}: {
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
}) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
        aria-hidden
      />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && onEnter?.()}
        placeholder="Search rooms, places, people"
        aria-label="Search the map"
        className="h-11 pl-9"
      />
    </div>
  );
}

function FloorTabs({ floor, onFloor }: { floor: LobbyFloorId; onFloor: (floor: LobbyFloorId) => void }) {
  return (
    <div role="tablist" aria-label="Floors" className="flex gap-1 overflow-x-auto">
      {[...LOBBY_FLOORS].reverse().map((info) => (
        // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
        <button
          key={info.id}
          role="tab"
          type="button"
          aria-selected={info.id === floor}
          onClick={() => onFloor(info.id)}
          className={cn(
            "min-h-9 flex-auto shrink-0 rounded-full px-2.5 text-12 font-medium focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none focus-visible:ring-inset pointer-coarse:min-h-11 pointer-coarse:text-13",
            info.id === floor ? "bg-accent-primary text-on-color" : "bg-layer-1 hover:bg-layer-transparent-hover",
          )}
        >
          {info.name}
        </button>
      ))}
    </div>
  );
}

/** The rooms as pictures, with their places on them. */
function MapSurface({
  layout,
  titles,
  pois,
  data: { room, you, counts, visited, positionOf },
  onHit,
}: {
  layout: MapLayout;
  /** Each floor's name over its rooms. */
  titles: boolean;
  pois: readonly Poi[];
  data: MapData;
  onHit: (hit: MapHit) => void;
}) {
  const tiles = useMemo(() => tilesOf(layout), [layout]);
  const [hover, setHover] = useState<{ poi: Poi; x: number; y: number } | null>(null);
  return (
    <div
      className="relative mx-auto cursor-pointer select-none"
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
        // Enter or Space on a room: no place on the picture was pressed.
        const key = event.detail === 0 && event.target instanceof Element && event.target.closest("[data-room]");
        if (key) return onHit({ kind: "room", room: key.getAttribute("data-room") as LobbyRoomId });
        const rect = event.currentTarget.getBoundingClientRect();
        const hit = hitMap(layout, { x: event.clientX - rect.left, y: event.clientY - rect.top }, pois);
        const named = event.target instanceof Element && event.target.closest("[data-room]");
        // A room's name lies over its picture: pressing it is the room.
        onHit(hit ?? (named ? { kind: "room", room: named.getAttribute("data-room") as LobbyRoomId } : null));
      }}
    >
      {titles &&
        layout.floors.map((block) => (
          <p key={block.floor} className="absolute left-0 text-12 font-medium text-secondary" style={{ top: block.y }}>
            {block.short} · {block.name}
          </p>
        ))}
      {tiles.map((tile) => {
        const def = roomById(tile.room);
        const here = tile.room === room;
        const fresh = !visited.has(tile.room) && !here;
        const count = counts[tile.room] ?? 0;
        return (
          // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
          <button
            key={tile.room}
            type="button"
            data-room={tile.room}
            aria-label={`${def.name}${here ? ", you are here" : ""}${count ? `, ${count} here` : ""}${fresh ? ", not visited yet" : ""}`}
            aria-current={here ? "location" : undefined}
            className="group/room absolute rounded-md text-left outline-none"
            style={{ left: tile.x, top: tile.y - CAPTION, width: tile.w, height: tile.h + CAPTION }}
          >
            <span
              className="absolute inset-x-0 top-0 flex items-center gap-1 text-12 leading-[18px]"
              style={{ height: CAPTION }}
            >
              <span
                className={cn(
                  "min-w-0 truncate",
                  here ? "font-semibold text-accent-primary" : "font-medium text-primary",
                )}
              >
                {def.name}
              </span>
              {fresh && <span data-new={tile.room} className="size-1.5 shrink-0 rounded-full bg-accent-primary" />}
              {count > 0 && (
                <span className="ml-auto flex shrink-0 items-center gap-0.5 text-secondary tabular-nums">
                  <User className="size-3" aria-hidden />
                  {count}
                </span>
              )}
            </span>
            <span
              className="absolute inset-x-0 bottom-0 overflow-hidden rounded-md"
              style={{ height: tile.h, background: `${ROOM_TONE[tile.room]}55` }}
            >
              <RoomThumb room={def} width={tile.w} height={tile.h} className="absolute inset-0" />
              <span
                className={cn(
                  "absolute inset-0 rounded-md group-hover/room:border-2 group-hover/room:border-accent-strong group-focus-visible/room:border-2 group-focus-visible/room:border-accent-strong",
                  here ? "border-2 border-accent-strong" : "border border-black/20",
                )}
              />
            </span>
          </button>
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
      <YouDot tile={tiles.find((tile) => tile.room === room) ?? null} at={() => (you ? positionOf(you) : null)} />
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
  );
}

/** You, where you stand in your room, moving as you walk. */
function YouDot({ tile, at }: { tile: Tile | null; at: () => { x: number; y: number } | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  const latest = useRef(at);
  useLayoutEffect(() => {
    latest.current = at;
  });
  useEffect(() => {
    if (!tile) return;
    const place = () => {
      const pos = latest.current();
      const el = ref.current;
      if (!el) return;
      const x = tile.x + (pos ? pos.x * tile.scale : tile.w / 2);
      const y = tile.y + (pos ? pos.y * tile.scale : tile.h / 2);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    };
    place();
    const timer = window.setInterval(place, YOU_MS);
    return () => window.clearInterval(timer);
  }, [tile]);
  if (!tile) return null;
  return (
    <span
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 z-[1] transition-transform duration-200 ease-linear motion-reduce:transition-none"
    >
      <span className="absolute -top-2 -left-2 size-4 rounded-full bg-accent-primary opacity-60 motion-safe:animate-ping" />
      <span className="absolute -top-1.5 -left-1.5 size-3 rounded-full bg-accent-primary ring-2 ring-white" />
    </span>
  );
}

function Legend() {
  return (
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
  );
}

function EntryList({
  entries,
  looking,
  data,
  onPick,
  className,
}: {
  entries: readonly Entry[];
  looking: boolean;
  data: MapData;
  onPick: (entry: Entry) => void;
  className?: string;
}) {
  return (
    <ul aria-label={looking ? "Results" : "Rooms"} className={cn("grid gap-1 overflow-y-auto", className)}>
      {entries.length === 0 && <li className="p-2 text-14 text-secondary">Nothing matches.</li>}
      {entries.map((entry) => (
        <li key={entry.key}>
          {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
          <button
            type="button"
            onClick={() => onPick(entry)}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-layer-transparent-hover focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none focus-visible:ring-inset"
          >
            <EntryMark entry={entry} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-14 font-medium">{entry.label}</span>
              <span className="block truncate text-12 text-secondary">{entry.detail}</span>
            </span>
            {entry.kind === "room" && !data.visited.has(entry.room) && entry.room !== data.room && (
              <span className="rounded-full bg-accent-primary/15 px-1.5 text-12 text-accent-primary">new</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The size of `ref`'s box, settled: a drag of its edge reports once it slows down. */
function useSettledSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } | null {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () =>
      setSize((was) =>
        was?.width === el.clientWidth && was.height === el.clientHeight
          ? was
          : { width: el.clientWidth, height: el.clientHeight },
      );
    read();
    if (typeof ResizeObserver === "undefined") return;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, SETTLE_MS);
    });
    observer.observe(el);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [ref]);
  return size;
}

/**
 * The map docked beside the room (dock-panel.tsx): every floor, as big as the space allows, with your
 * own dot walking along. It stays open while you walk; the search box puts its results in the
 * map's place. Every room is a button, so Tab and Enter work it without a pointer.
 */
export function MapPanel({
  onClose,
  onGone,
  closeTitle,
  compact,
  ...data
}: MapData & {
  onClose: () => void;
  /** A walk started: the keys go back to the room. */
  onGone: () => void;
  closeTitle: string;
  compact: boolean;
}) {
  const search = useMapSearch(data, () => {
    search.setQuery("");
    onGone();
  });
  const [floor, setFloor] = useState<LobbyFloorId>(floorOf(data.room));
  const holderRef = useRef<HTMLDivElement>(null);
  const size = useSettledSize(holderRef);
  const { layout, narrow } = useMemo(() => {
    if (!size) return { layout: null, narrow: false };
    const width = Math.max(200, size.width - 24);
    const height = Math.max(80, size.height - 24);
    const whole = layoutMap(width, undefined, height, CAPTION);
    if (whole.scale >= DOCK_MIN_SCALE && whole.height <= height) return { layout: whole, narrow: false };
    return { layout: layoutMap(width, [floor], height, CAPTION), narrow: true };
  }, [size, floor]);
  useEffect(() => setFloor(floorOf(data.room)), [data.room]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelHeader heading="Map" icon={<MapIcon />} onClose={onClose} closeTitle={closeTitle} compact={compact} />
      <div className="shrink-0 px-3 pt-3">
        <SearchField
          value={search.query}
          onChange={search.setQuery}
          onEnter={() => search.looking && search.shown[0] && search.goEntry(search.shown[0])}
        />
      </div>
      {narrow && !search.looking && (
        <div className="shrink-0 px-3 pt-2">
          <FloorTabs floor={floor} onFloor={setFloor} />
        </div>
      )}
      {search.looking && (
        <EntryList
          entries={search.shown}
          looking
          data={data}
          onPick={search.goEntry}
          className="min-h-0 flex-1 content-start p-2"
        />
      )}
      <div ref={holderRef} className={cn("min-h-0 flex-1 overflow-y-auto p-3", search.looking && "hidden")}>
        {layout && layout.width > 0 && (
          <MapSurface layout={layout} titles={!narrow} pois={search.pois} data={data} onHit={search.goHit} />
        )}
      </div>
    </div>
  );
}

/** The map over the stage, for phones and windows too small to dock it. */
export function LobbyMap({ open, onClose, ...data }: LobbyMapProps) {
  const { room } = data;
  const { query, setQuery, looking, shown, pois, goEntry, goHit } = useMapSearch(data, onClose);
  const [floor, setFloor] = useState<LobbyFloorId>(floorOf(room));
  const [width, setWidth] = useState(640);
  const holderRef = useRef<HTMLDivElement | null>(null);

  // Opening starts on your own floor with a clean search.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFloor(floorOf(room));
  }, [open, room, setQuery]);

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
    () => layoutMap(width, narrow ? [floor] : undefined, undefined, CAPTION),
    [width, narrow, floor],
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        aria-describedby="lobby-map-help"
        data-lobby-map="dialog"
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
        <SearchField value={query} onChange={setQuery} />
        {narrow && <FloorTabs floor={floor} onFloor={setFloor} />}
        <div ref={holderRef} className="w-full">
          <MapSurface layout={layout} titles={!narrow} pois={pois} data={data} onHit={goHit} />
        </div>
        <Legend />
        <EntryList entries={shown} looking={looking} data={data} onPick={goEntry} className="max-h-56 sm:grid-cols-2" />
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
