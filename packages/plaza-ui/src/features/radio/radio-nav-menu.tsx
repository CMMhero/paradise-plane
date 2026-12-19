import type { RoomSummary } from "@plaza/contracts";
import { LogIn, LogOut, Radio } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { useMe } from "../../hooks/use-me";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { SkipButton, useElapsed, useJoined, VolumeControl, type Me } from "./now-playing";
import { LiveBadge } from "./live-badge";
import { clock, OFF_COPY, playerStatusCopy } from "./radio-format";
import { radioPlayer, useRadioPlayer } from "./radio-player";
import { createBlockCopy, RoomBadge } from "./rooms-grid";
import { Thumb } from "./thumb";
import { useRadioSnapshot, useRooms } from "./use-radio";

/** The room you are in: what plays, how far along, Leave, volume and skip. */
function MiniPlayer({ station, me }: { station: string; me: Me }) {
  const snapshot = useRadioSnapshot(station);
  const { player } = useJoined(station);
  const data = snapshot.data;
  const elapsed = useElapsed(data ?? null, snapshot.dataUpdatedAt);
  const track = data?.now_playing ?? null;
  const onAir = !track && data?.autoplay?.on_air ? data.autoplay : null;
  const status = playerStatusCopy(player.status, player.error);
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-layer-1 p-2.5">
      <div className="flex items-center gap-2.5">
        <Thumb
          url={track?.thumbnail_url ?? null}
          emoji={onAir?.preset.emoji ?? null}
          live={track?.live || onAir !== null}
          className="size-11"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-12 text-secondary">
            {data?.station.emoji ? `${data.station.emoji} ` : ""}
            {data?.station.name ?? "Radio"}
          </p>
          <p className="truncate text-14 font-medium">{track?.title ?? onAir?.preset.name ?? "Nothing playing"}</p>
          {(track?.live || onAir) && (
            <p className="flex items-center gap-1.5 text-12 text-secondary">
              <LiveBadge />
              <span className="truncate">{track?.stream_title ?? onAir?.title ?? ""}</span>
            </p>
          )}
          {track && !track.live && (
            <p className="truncate text-12 text-secondary tabular-nums">
              {elapsed === null ? "0:00" : clock(elapsed)}
              {track.duration_s === null ? "" : ` / ${clock(track.duration_s)}`}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="secondary" onClick={() => radioPlayer.pause()}>
          <LogOut />
          Leave
        </Button>
        <VolumeControl compact />
        {data && (
          <span className="ml-auto">
            <SkipButton snapshot={data} me={me} size="sm" />
          </span>
        )}
      </div>
      {status && (
        <p className="text-12 text-secondary" role="status">
          {status}
        </p>
      )}
    </div>
  );
}

function RoomRow({ room, here, onNavigate }: { room: RoomSummary; here: boolean; onNavigate: () => void }) {
  const { href } = usePlazaLocation();
  const track = room.now_playing;
  return (
    <li className="flex items-center gap-2.5 py-1.5">
      <RoomBadge emoji={room.station.emoji} className="size-8 text-16" />
      <Link
        to={`${href("/radio")}?room=${encodeURIComponent(room.station.id)}`}
        onClick={onNavigate}
        className="min-w-0 flex-1 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
      >
        <span className="block truncate text-14 font-medium">{room.station.name}</span>
        <span className="block truncate text-12 text-secondary">
          {room.off ? OFF_COPY[room.off] : track ? `${track.live ? "LIVE · " : ""}${track.title}` : "Quiet"} ·{" "}
          {room.listeners} listening
        </span>
      </Link>
      {room.off === null &&
        (here ? (
          <Button size="sm" variant="secondary" onClick={() => radioPlayer.pause()}>
            Leave
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            // Fetch a listen grant while the pointer is on the button, so the click can start
            // the audio at once (Safari refuses audio started after a network wait).
            onPointerEnter={() => radioPlayer.prime(room.station.id)}
            onFocus={() => radioPlayer.prime(room.station.id)}
            onClick={() => radioPlayer.play(room.station.id)}
            aria-label={`Join ${room.station.name}`}
          >
            <LogIn />
            Join
          </Button>
        ))}
    </li>
  );
}

/**
 * The radio in the app header: an icon button with a live dot while music plays, and a popover
 * with the room you are in (mini player) and every room you can join. The sound itself comes
 * from the one player shared by the whole page, so the Radio page and this button never play
 * two streams at once, and the music keeps going while the header stays mounted.
 */
export function RadioNavMenu() {
  const me = useMe();
  const { href } = usePlazaLocation();
  const [open, setOpen] = useState(false);
  const player = useRadioPlayer();
  const sub = me.data?.sub;
  useEffect(() => {
    if (sub) radioPlayer.use(sub);
  }, [sub]);

  const inRoom =
    player.station !== null &&
    (player.status === "connecting" || player.status === "playing" || (player.status === "error" && player.retrying));
  const live = player.status === "playing";
  const person: Me | null = me.data ? { sub: me.data.sub, isAdmin: me.data.role === "admin" } : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={live ? "Radio, playing" : "Radio"}>
          <Radio />
          {inRoom && (
            <span
              aria-hidden
              className={cn(
                "absolute top-1 right-1 size-2 rounded-full ring-2 ring-surface-1",
                live ? "bg-success-primary motion-safe:animate-pulse" : "bg-accent-primary/40",
              )}
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3">
        {open && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-14 font-semibold">Radio</p>
              <Link
                to={href("/radio")}
                onClick={() => setOpen(false)}
                className="text-12 text-accent-primary underline-offset-4 hover:underline"
              >
                Open radio
              </Link>
            </div>
            {inRoom && person && player.station && <MiniPlayer station={player.station} me={person} />}
            <RoomsSection here={inRoom ? player.station : null} onNavigate={() => setOpen(false)} />
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

function RoomsSection({ here, onNavigate }: { here: string | null; onNavigate: () => void }) {
  const { href } = usePlazaLocation();
  const rooms = useRooms();
  const list = rooms.data;
  if (!list) return <p className="text-14 text-secondary">{rooms.isError ? "The radio did not load." : "Loading…"}</p>;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-12 font-medium text-secondary">Rooms</p>
      <ul className="flex max-h-72 flex-col divide-y overflow-y-auto">
        {list.rooms.map((room) => (
          <RoomRow key={room.station.id} room={room} here={room.station.id === here} onNavigate={onNavigate} />
        ))}
      </ul>
      {list.create_blocked ? (
        <p className="text-12 text-secondary">{createBlockCopy(list.create_blocked, list)}</p>
      ) : (
        <Link
          to={href("/radio")}
          onClick={onNavigate}
          className="text-12 text-accent-primary underline-offset-4 hover:underline"
        >
          Open a room of your own
        </Link>
      )}
    </div>
  );
}
