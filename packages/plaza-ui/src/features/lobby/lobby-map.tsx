import {
  adminOnlyRoom,
  LOBBY_FLOORS,
  floorById,
  floorOf,
  roomById,
  roomsByFloor,
  roomsOnFloor,
  type LobbyFloorId,
  type LobbyOnline,
  type LobbyRoomId,
  shortRoomName,
  theRoom,
} from "@plaza/contracts";
import { Footprints, Map as MapIcon, Search, User } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { Input } from "../../components/ui/input";
import { cn } from "../../lib/utils";
import { POI_ICON } from "./map-icons";
import { journeyNow, subscribeJourney, type JourneyTarget } from "./map-journey";
import {
  allPois,
  doorsOf,
  FLOOR_TITLE,
  layoutMap,
  matchesQuery,
  POI_LABEL,
  ROOM_TONE,
  tilesOf,
  wayOn,
  type MapLayout,
  type Poi,
  type Tile,
} from "./map-model";
import { nextRow } from "./menu-nav";
import { PanelHeader } from "./panel-header";
import { RoomThumb } from "./room-thumb-canvas";

/**
 * All rooms and the map of the building in one panel (M or R, or the room's name over the room):
 * search on top, the floors as the plans they are (contracts lobby-plan.ts: rooms wall to wall, openings where the
 * doors are, pictures by `room-thumb-canvas.tsx`, your way over it while you walk somewhere), then every room as a row with how many people are in it. Pressing a room
 * goes straight there; Walk beside it plans the doors and the lift (`map-journey.ts`) and walks you.
 * The search also finds places and coworkers ("go to Sari"), which are walked to. It stands beside
 * the room on a desk (dock-panel.tsx) and in a sheet on a phone (lobby-sheet.tsx). "You are here"
 * pulses unless motion is reduced; rooms not entered yet carry a small "new" mark.
 */

/** Floors drawn smaller than this side by side are shown one at a time, big enough to read. */
const WHOLE_MIN_SCALE = 0.08;
/** The pictures take this share of the panel's height, and never less than this many pixels. */
const PICTURE_SHARE = 0.44;
const PICTURE_MIN = 170;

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
  /** Admins may enter the server room. */
  isAdmin: boolean;
  /** Where someone stands in the room you are in, or null (not here, or not drawn yet). */
  positionOf: (sub: string) => { x: number; y: number } | null;
  /** Straight to a room. */
  onPick: (room: LobbyRoomId) => void;
  /** Start walking: false means no way there (a toast says so). */
  onWalk: (target: JourneyTarget) => boolean;
};

/** Why a room cannot be entered now, in a word or two; null when it can. */
function closedTo({ room, counts, isAdmin }: MapData, id: LobbyRoomId): string | null {
  if (id === room) return null;
  if (adminOnlyRoom(id) && !isAdmin) return "Admins only";
  return (counts[id] ?? 0) >= roomById(id).capacity ? "Full" : null;
}

type Entry =
  | { kind: "room"; key: string; label: string; detail: string; room: LobbyRoomId }
  | { kind: "poi"; key: string; label: string; detail: string; poi: Poi }
  | { kind: "person"; key: string; label: string; detail: string; person: LobbyOnline };

const roomEntry = (id: LobbyRoomId, withFloor: boolean): Entry => {
  const def = roomById(id);
  return {
    kind: "room",
    key: `room:${id}`,
    label: def.name,
    detail: withFloor ? floorById(floorOf(id)).name : def.blurb,
    room: id,
  };
};

/** What the search finds for `query`: rooms, places, coworkers. */
function useFound(query: string, online: readonly LobbyOnline[], you: string | null): readonly Entry[] {
  const pois = useMemo(allPois, []);
  const entries = useMemo<Entry[]>(
    () => [
      ...[...LOBBY_FLOORS].reverse().flatMap((floor) => roomsOnFloor(floor.id).map((id) => roomEntry(id, true))),
      ...pois.map((poi): Entry => ({
        kind: "poi",
        key: `poi:${poi.id}`,
        label: poi.label,
        detail: roomById(poi.room).name,
        poi,
      })),
      ...online
        .filter((person) => person.sub !== you)
        .map((person): Entry => ({
          kind: "person",
          key: `person:${person.sub}`,
          label: person.name,
          detail: `In ${theRoom(roomById(person.room))}`,
          person,
        })),
    ],
    [online, pois, you],
  );
  if (query.trim() === "") return [];
  const says = (entry: Entry) => matchesQuery(`${entry.label} ${entry.detail}`, query);
  const found = entries.filter(says);
  // Then places by what they are ("computer" for a laptop), after everything that says so itself.
  const kin = entries.filter(
    (entry) => entry.kind === "poi" && !says(entry) && matchesQuery(POI_LABEL[entry.poi.kind], query),
  );
  return [...found, ...kin].slice(0, 40);
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
        aria-hidden
      />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search rooms, places, people"
        aria-label="Search rooms, places and people"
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

/** The rooms as pictures. */
function MapSurface({
  layout,
  titles,
  data,
}: {
  layout: MapLayout;
  /** Each floor's name over its rooms. */
  titles: boolean;
  data: MapData;
}) {
  const { room, you, counts, visited, positionOf, onPick } = data;
  const tiles = useMemo(() => tilesOf(layout), [layout]);
  const openings = useMemo(() => doorsOf(tiles), [tiles]);
  // On the way somewhere: the walk over the plan, from the room you are in by now.
  const trip = useSyncExternalStore(subscribeJourney, journeyNow, () => null);
  const way = trip ? wayOn(tiles, room, you ? positionOf(you) : null, trip.target.room, trip.target.at) : [];
  return (
    <div
      className="relative mx-auto select-none"
      style={{
        width: layout.width,
        height: layout.height,
        // One floor alone: the tabs name it, so the row for its title is not left blank.
        marginTop: titles ? undefined : -FLOOR_TITLE,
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
        const closed = closedTo(data, tile.room);
        return (
          // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
          <button
            key={tile.room}
            type="button"
            data-room={tile.room}
            aria-disabled={here || closed !== null || undefined}
            onClick={() => !here && !closed && onPick(tile.room)}
            aria-label={`${def.name}${here ? ", you are here" : ""}${count ? `, ${count} here` : ""}${closed ? `, ${closed.toLowerCase()}` : ""}${fresh ? ", not visited yet" : ""}`}
            aria-current={here ? "location" : undefined}
            className="group/room absolute overflow-hidden text-left outline-none aria-disabled:cursor-default"
            style={{
              left: tile.x,
              top: tile.y,
              width: tile.w,
              height: tile.h,
              background: `${ROOM_TONE[tile.room]}55`,
              zIndex: here ? 1 : undefined,
            }}
          >
            <RoomThumb room={def} width={tile.w} height={tile.h} className="absolute inset-0" />
            {/* The walls: neighbors share them, so the floor reads as one plan. */}
            <span
              className={cn(
                "absolute inset-0 group-hover/room:border-2 group-hover/room:border-accent-strong group-focus-visible/room:border-2 group-focus-visible/room:border-accent-strong",
                here ? "border-2 border-accent-strong" : "border border-black/45",
              )}
            />
            <span
              className={cn(
                "absolute top-0.5 left-0.5 flex max-w-[calc(100%-4px)] items-center gap-1 rounded-sm px-1 text-12 leading-4",
                here ? "bg-accent-primary font-semibold text-on-color" : "bg-black/65 font-medium text-white",
              )}
            >
              <span className="min-w-0 truncate">{shortRoomName(def)}</span>
              {fresh && <span data-new={tile.room} className="size-1.5 shrink-0 rounded-full bg-accent-primary" />}
              {count > 0 && (
                <span className="flex shrink-0 items-center gap-0.5 tabular-nums">
                  <User className="size-3" aria-hidden />
                  {count}
                </span>
              )}
            </span>
          </button>
        );
      })}
      {openings.map(({ key, x, y, w, h }) => (
        <span
          key={key}
          aria-hidden
          className="pointer-events-none absolute z-[2] rounded-full bg-[#f3e6c4]"
          style={{ left: x, top: y, width: w, height: h }}
        />
      ))}
      {way.length > 0 && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 z-[2] size-full">
          {way.map((line, i) => (
            <polyline
              key={i}
              points={line.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
              fill="none"
              className="stroke-accent-primary"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="1 5"
            />
          ))}
        </svg>
      )}
      <YouDot tile={tiles.find((tile) => tile.room === room) ?? null} at={() => (you ? positionOf(you) : null)} />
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

/** A row of the list: what it is, and what pressing it does. `end` stands on its right. */
function EntryRow({
  entry,
  end,
  current,
  disabled,
  fresh,
  onPick,
  children,
}: {
  entry: Entry;
  end: ReactNode;
  current?: boolean;
  disabled?: boolean;
  fresh?: boolean;
  onPick: () => void;
  /** A second action beside it. */
  children?: ReactNode;
}) {
  return (
    <li className={cn("flex min-w-0 items-center gap-1 rounded-lg", current && "bg-accent-subtle")}>
      <Button
        variant="ghost"
        data-map-row={entry.key}
        aria-current={current ? "location" : undefined}
        disabled={disabled}
        onClick={onPick}
        className="h-auto min-h-11 min-w-0 flex-1 justify-start gap-2.5 rounded-lg px-1.5 py-1 text-left font-regular text-primary focus-visible:ring-inset disabled:opacity-100 max-sm:h-auto"
      >
        <EntryMark entry={entry} faded={disabled === true && !current} />
        <span className="min-w-0 flex-1">
          <span className={cn("flex items-center gap-1.5 text-13", disabled && !current && "text-secondary")}>
            <span className="min-w-0 truncate font-medium">{entry.label}</span>
            {fresh && (
              <span className="shrink-0 rounded-full bg-accent-primary/15 px-1.5 text-11 text-accent-primary">new</span>
            )}
          </span>
          <span className="block truncate text-12 text-secondary">{entry.detail}</span>
        </span>
        <span className="shrink-0 text-right text-12 text-secondary tabular-nums">{end}</span>
      </Button>
      {children}
    </li>
  );
}

const walkLabel = (
  <span className="flex items-center gap-1">
    <Footprints className="size-3.5" aria-hidden /> Walk
  </span>
);

function RoomRow({ entry, data, onGone }: { entry: Entry & { kind: "room" }; data: MapData; onGone: () => void }) {
  const { capacity } = roomById(entry.room);
  const count = data.counts[entry.room];
  const here = entry.room === data.room;
  const closed = closedTo(data, entry.room);
  return (
    <EntryRow
      entry={entry}
      current={here}
      disabled={here || closed !== null}
      fresh={!here && !data.visited.has(entry.room)}
      onPick={() => {
        data.onPick(entry.room);
        onGone();
      }}
      end={
        here ? (
          <>
            <span className="block font-medium text-accent-primary">You're here</span>
            {count !== undefined && `${count}/${capacity}`}
          </>
        ) : (
          <>
            {closed && <span className="block font-medium text-danger-primary">{closed}</span>}
            {closed !== "Admins only" && `${count ?? "–"}/${capacity}`}
          </>
        )
      }
    >
      {!here && !closed && (
        <Hint label="Walk there through the doors">
          <Button
            variant="ghost"
            aria-label={`Walk to ${entry.label}`}
            data-map-row={`walk:${entry.room}`}
            onClick={() => data.onWalk({ room: entry.room, at: null, label: entry.label }) && onGone()}
            className="h-9 shrink-0 rounded-lg px-2 text-12 font-medium text-secondary hover:text-primary focus-visible:ring-inset max-sm:h-11 max-sm:min-w-0 pointer-coarse:h-11"
          >
            {walkLabel}
          </Button>
        </Hint>
      )}
    </EntryRow>
  );
}

function FoundList({ entries, data, onGone }: { entries: readonly Entry[]; data: MapData; onGone: () => void }) {
  const walk = (target: JourneyTarget) => data.onWalk(target) && onGone();
  return (
    <ul aria-label="Results" className="flex min-w-0 flex-col gap-0.5">
      {entries.length === 0 && <li className="p-2 text-14 text-secondary">Nothing matches.</li>}
      {entries.map((entry) =>
        entry.kind === "room" ? (
          <RoomRow key={entry.key} entry={entry} data={data} onGone={onGone} />
        ) : (
          <EntryRow
            key={entry.key}
            entry={entry}
            end={walkLabel}
            onPick={() => {
              if (entry.kind === "poi") return walk({ room: entry.poi.room, at: entry.poi.at, label: entry.poi.label });
              const { person } = entry;
              const at = person.room === data.room ? data.positionOf(person.sub) : null;
              walk({ room: person.room, at, label: person.name });
            }}
          />
        ),
      )}
    </ul>
  );
}

/** Every room by floor, your floor first. */
function RoomList({ data, onGone }: { data: MapData; onGone: () => void }) {
  const mine = floorOf(data.room);
  const floors = roomsByFloor().sort((a, b) => Number(b.floor.id === mine) - Number(a.floor.id === mine));
  return (
    <section aria-label="Rooms" className="flex min-w-0 flex-col gap-3">
      {floors.map(({ floor, rooms }) => (
        <div key={floor.id}>
          <h3 className="px-1.5 pb-1 text-12 font-medium text-secondary">
            {floor.name}
            {floor.id === mine && " · this floor"}
          </h3>
          <ul aria-label={floor.name} className="flex min-w-0 flex-col gap-0.5">
            {rooms.map(({ id }) => (
              <RoomRow key={id} entry={roomEntry(id, false) as Entry & { kind: "room" }} data={data} onGone={onGone} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/**
 * The panel itself, wherever it stands. It stays open on a desk while you go about, with your dot
 * moving on the picture; `onGone` says you are on your way (the keys go back to the room, a sheet
 * closes). Tab reaches everything; from the search box and in the list the arrows move by row.
 */
export function MapPanel({
  onClose,
  onGone,
  closeTitle,
  compact,
  ...data
}: MapData & {
  onClose: () => void;
  onGone: () => void;
  closeTitle: string;
  compact: boolean;
}) {
  const [query, setQuery] = useState("");
  const found = useFound(query, data.online, data.you);
  const looking = query.trim() !== "";
  const [floor, setFloor] = useState<LobbyFloorId>(floorOf(data.room));
  useEffect(() => setFloor(floorOf(data.room)), [data.room]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const size = useSettledSize(bodyRef);
  const { layout, whole } = useMemo(() => {
    if (!size) return { layout: null, whole: false };
    const width = Math.max(200, size.width - 24);
    const height = Math.max(PICTURE_MIN, size.height * PICTURE_SHARE);
    const all = layoutMap(width, undefined, height);
    if (all.scale >= WHOLE_MIN_SCALE && all.height <= height) return { layout: all, whole: true };
    return { layout: layoutMap(width, [floor], height), whole: false };
  }, [size, floor]);
  const gone = () => {
    setQuery("");
    onGone();
  };
  const onArrows = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const typing = target instanceof HTMLInputElement;
    if (typing && event.key !== "ArrowDown" && event.key !== "Enter") return;
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-map-row]:not(:disabled)")];
    if (typing && event.key === "Enter") return looking ? rows[0]?.click() : undefined;
    const at = rows.indexOf(target);
    // On the pictures and the tabs the arrows walk you, as everywhere.
    if (!typing && at < 0) return;
    const next = nextRow(
      rows.map((row) => row.getBoundingClientRect()),
      at,
      event.key,
    );
    if (next === null) return;
    event.preventDefault();
    rows[next]?.focus();
  };

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDown={onArrows}>
      <PanelHeader
        heading="Rooms and map"
        icon={<MapIcon />}
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
      />
      <div className="shrink-0 px-3 pt-3 pb-2">
        <SearchField value={query} onChange={setQuery} />
      </div>
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {looking && <FoundList entries={found} data={data} onGone={gone} />}
        <div className={cn("flex min-w-0 flex-col gap-3", looking && "hidden")}>
          {!whole && <FloorTabs floor={floor} onFloor={setFloor} />}
          {layout && layout.width > 0 && (
            <MapSurface
              layout={layout}
              titles={whole}
              data={{
                ...data,
                onPick: (id) => {
                  data.onPick(id);
                  gone();
                },
              }}
            />
          )}
          <RoomList data={data} onGone={gone} />
        </div>
      </div>
    </div>
  );
}

const THUMB_ROW = 44;

/** The mark in front of a result: the room's picture, a place's icon, or a person. */
function EntryMark({ entry, faded }: { entry: Entry; faded: boolean }) {
  if (entry.kind === "room") {
    const def = roomById(entry.room);
    return (
      <span
        aria-hidden
        className={cn("shrink-0 overflow-hidden rounded", faded && "opacity-50")}
        // The fire stairs are far taller than wide: their top landing says enough.
        style={{ outline: `1px solid ${ROOM_TONE[entry.room]}`, maxHeight: 32 }}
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
