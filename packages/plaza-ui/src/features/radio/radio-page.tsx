import { DEFAULT_STATION, isLiveStationKey, StationId, type RadioSnapshot } from "@plaza/contracts";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { LoadError, LoadingBlocks } from "../../components/ui/load-state";
import { PageHeader } from "../../components/ui/page-header";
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
import { RoomBadge, RoomsGrid, ROOMS_BACK } from "./rooms-grid";
import { useCloseRoom, useRadioSnapshot, useRooms } from "./use-radio";
import { useRadioKeys } from "./use-radio-controls";
import { PersonLink } from "../profiles/profile-popup";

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

  if (!data)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Room" back={ROOMS_BACK} />
        {snapshot.isError ? (
          <LoadError>This room is closed or does not exist.</LoadError>
        ) : (
          <LoadingBlocks count={2} className="h-44" listClassName="gap-4" />
        )}
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        back={ROOMS_BACK}
        title={
          <span className="flex min-w-0 items-center gap-2">
            <RoomBadge emoji={data.station.emoji} className="size-8 text-16" />
            <span className="min-w-0 truncate">{data.station.name}</span>
          </span>
        }
        subtitle={
          data.station.owner && (
            <>
              Opened by <PersonLink sub={data.station.owner.sub} name={data.station.owner.name} />
            </>
          )
        }
        actions={<CloseRoomButton snapshot={data} me={me} onClosed={onBack} />}
      />
      {data.off && (
        <p className="text-14 text-secondary" role="status">
          {`${OFF_COPY[data.off]}.`}
        </p>
      )}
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

const LoadingRooms = () => <LoadingBlocks count={4} className="h-36" listClassName="grid gap-3 @xl/page:grid-cols-2" />;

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

  useEffect(() => {
    if (sub) radioPlayer.use(sub);
  }, [sub]);
  // Space and the media Play/Pause key pause and resume (or play the open room when nothing plays).
  useRadioKeys(room);

  const open = (id: string | null) => setParams(id ? { room: id } : {}, { replace: false });
  const person: Me | null = me.data ? { sub: me.data.sub, isAdmin: me.data.role === "admin" } : null;

  return (
    <section className="flex flex-col gap-4">
      {!person ? (
        <>
          <PageHeader title="Radio" />
          {me.isError ? (
            <LoadError onRetry={() => void me.refetch()}>The radio did not load.</LoadError>
          ) : (
            <LoadingRooms />
          )}
        </>
      ) : room && isLiveStationKey(room) ? (
        <LiveStationView key={room} station={room} me={person} />
      ) : room ? (
        <RoomView key={room} station={room} me={person} onBack={() => open(null)} />
      ) : rooms.data ? (
        <RoomsGrid list={rooms.data} onOpen={open} isAdmin={person.isAdmin} />
      ) : (
        <>
          <PageHeader title="Radio" />
          {rooms.isError ? (
            <LoadError onRetry={() => void rooms.refetch()}>The radio did not load.</LoadError>
          ) : (
            <LoadingRooms />
          )}
        </>
      )}
    </section>
  );
}
