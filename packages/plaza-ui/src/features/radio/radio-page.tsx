import { DEFAULT_STATION, isLiveStationKey, StationId, type RadioSnapshot } from "@plaza/contracts";
import { ArrowLeft, Radio, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { useMe } from "../../hooks/use-me";
import { cn } from "../../lib/utils";
import { useEmbedded } from "../lobby/apps/embedded";
import { AddBox } from "./add-box";
import { AdminPanel } from "./admin-panel";
import { AutoplaySetting } from "./autoplay-select";
import { ListenersList } from "./listeners-list";
import { LiveStationView } from "./live-station-view";
import { NowPlayingCard, type Me } from "./now-playing";
import { QueueList } from "./queue-list";
import { apiErrorCopy, OFF_COPY } from "./radio-format";
import { radioPlayer } from "./radio-player";
import { RoomBadge, RoomsGrid } from "./rooms-grid";
import { useCloseRoom, useRadioSnapshot, useRooms } from "./use-radio";
import { useRadioKeys } from "./use-radio-controls";
import { PersonLink } from "../profiles/profile-popup";

function Status({ children, error = false }: { children: string; error?: boolean }) {
  return (
    <p className={error ? "text-14 text-danger-primary" : "text-14 text-secondary"} role="status">
      {children}
    </p>
  );
}

function CloseRoomButton({ snapshot, me, onClosed }: { snapshot: RadioSnapshot; me: Me; onClosed: () => void }) {
  const close = useCloseRoom();
  const [asking, setAsking] = useState(false);
  const { station } = snapshot;
  const allowed =
    station.id !== DEFAULT_STATION && (me.isAdmin || (station.kind === "user" && station.owner?.sub === me.sub));
  if (!allowed) return null;
  if (!asking)
    return (
      <Button variant="ghost" size="sm" onClick={() => setAsking(true)}>
        <Trash2 />
        Close room
      </Button>
    );
  return (
    <span className="flex items-center gap-1">
      <Button
        variant="destructive"
        size="sm"
        disabled={close.isPending}
        onClick={() => close.mutate(station.id, { onSuccess: onClosed })}
      >
        Close for everyone
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
        Keep
      </Button>
      {close.isError && <span className="text-12 text-danger-primary">{apiErrorCopy(close.error)}</span>}
    </span>
  );
}

/** One room: the player with lyrics, the queue with votes, who listens, and the add box. */
function RoomView({ station, me, onBack }: { station: string; me: Me; onBack: () => void }) {
  const snapshot = useRadioSnapshot(station);
  const embedded = useEmbedded();
  const data = snapshot.data;

  // Keep a listen grant ready so Join starts the audio inside the click (Safari needs that).
  const off = data?.off ?? null;
  useEffect(() => {
    if (off !== null) return;
    radioPlayer.prime(station);
    const timer = setInterval(() => radioPlayer.prime(station), 40_000);
    return () => clearInterval(timer);
  }, [station, off]);

  const back = (
    <Button variant="ghost" size="sm" onClick={onBack} className="self-start">
      <ArrowLeft />
      Rooms
    </Button>
  );
  if (!data)
    return (
      <div className="flex flex-col gap-3">
        {back}
        {snapshot.isError ? <Status error>This room is closed or does not exist.</Status> : <Status>Loading…</Status>}
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {back}
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-18 font-semibold">
          <RoomBadge emoji={data.station.emoji} className="size-8 text-16" />
          <span className="truncate">{data.station.name}</span>
        </h2>
        <CloseRoomButton snapshot={data} me={me} onClosed={onBack} />
      </div>
      {data.station.owner && (
        <p className="-mt-2 text-12 text-secondary">
          Opened by <PersonLink sub={data.station.owner.sub} name={data.station.owner.name} />
        </p>
      )}
      {data.off && <Status>{`${OFF_COPY[data.off]}.`}</Status>}
      <div className={cn("grid gap-4", !embedded && "@4xl/page:grid-cols-[minmax(0,1fr)_18rem]")}>
        <div className="flex min-w-0 flex-col gap-4">
          <NowPlayingCard snapshot={data} receivedAt={snapshot.dataUpdatedAt} me={me} />
          <QueueList snapshot={data} me={me} />
          {data.off === null && <AddBox snapshot={data} me={me} />}
          {(me.isAdmin || data.station.owner?.sub === me.sub) && <AutoplaySetting station={data.station} />}
        </div>
        <ListenersList listeners={data.listeners} you={me.sub} />
      </div>
      {me.isAdmin && <AdminPanel snapshot={data} />}
    </div>
  );
}

/**
 * The radio: a grid of rooms, then one room. The open room lives in the URL (`?room=<id>`), so a
 * room link can be shared and the back button returns to the grid.
 */
export function RadioPage() {
  const me = useMe();
  const rooms = useRooms();
  const [params, setParams] = useSearchParams();
  const requested = params.get("room");
  const room = requested && StationId.safeParse(requested).success ? requested : null;
  const sub = me.data?.sub;
  const embedded = useEmbedded();

  useEffect(() => {
    if (sub) radioPlayer.use(sub);
  }, [sub]);
  // Space and the media Play/Pause key pause and resume (or play the open room when nothing plays).
  useRadioKeys(room);

  const open = (id: string | null) => setParams(id ? { room: id } : {}, { replace: false });
  const person: Me | null = me.data ? { sub: me.data.sub, isAdmin: me.data.role === "admin" } : null;

  return (
    <section className="flex flex-col gap-5">
      {!embedded && (
        <header className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
            <Radio className="size-5" aria-hidden />
          </span>
          <h1 className="text-24 font-semibold tracking-tight">Radio</h1>
        </header>
      )}
      {!person ? (
        me.isError ? (
          <Status error>The radio did not load.</Status>
        ) : (
          <Status>Loading…</Status>
        )
      ) : room && isLiveStationKey(room) ? (
        <LiveStationView key={room} station={room} me={person} onBack={() => open(null)} />
      ) : room ? (
        <RoomView key={room} station={room} me={person} onBack={() => open(null)} />
      ) : rooms.data ? (
        <RoomsGrid list={rooms.data} onOpen={open} isAdmin={person.isAdmin} />
      ) : rooms.isError ? (
        <Status error>The radio did not load.</Status>
      ) : (
        <Status>Loading…</Status>
      )}
    </section>
  );
}
