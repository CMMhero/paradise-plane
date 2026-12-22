import type { RoomSummary } from "@plaza/contracts";
import { LogIn, LogOut, Pause, Play, Radio } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { useMe } from "../../hooks/use-me";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import {
  PauseToggle,
  SkipButton,
  StationPauseButton,
  useElapsed,
  useJoined,
  VolumeControl,
  type Me,
} from "./now-playing";
import { ListenerFaces } from "./listeners-list";
import { LiveBadge } from "./live-badge";
import { clock, listeningText, OFF_COPY, playerStatusCopy } from "./radio-format";
import { playerPhase, radioPlayer, useRadioPlayer } from "./radio-player";
import { RadioMediaSession } from "./use-radio-controls";
import { createBlockCopy, RoomBadge } from "./rooms-grid";
import { Thumb } from "./thumb";
import { useRadioSnapshot, useRooms } from "./use-radio";
import { PersonLink } from "../profiles/profile-popup";

/** The room you are in: what plays, how far along, Leave, volume and skip. */
function MiniPlayer({ station, me }: { station: string; me: Me }) {
  const snapshot = useRadioSnapshot(station);
  const { player } = useJoined(station);
  const data = snapshot.data;
  const elapsed = useElapsed(data ?? null, snapshot.dataUpdatedAt);
  const track = data?.now_playing ?? null;
  const onAir = !track && data?.autoplay?.on_air ? data.autoplay : null;
  const status = playerStatusCopy(player.status, player.error, player.note);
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
          {track?.pause && (
            <p className="truncate text-12 text-secondary">
              Paused by <PersonLink sub={track.pause.by.sub} name={track.pause.by.name} />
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
        <PauseToggle />
        <Button size="sm" variant="secondary" onClick={() => radioPlayer.stop()}>
          <LogOut />
          Leave
        </Button>
        <VolumeControl compact />
        {data && (
          <span className="ml-auto flex items-center gap-1">
            <StationPauseButton snapshot={data} me={me} size="sm" />
            <SkipButton snapshot={data} me={me} size="sm" />
          </span>
        )}
      </div>
      {data && data.listeners.length > 0 && (
        <div className="flex items-center gap-2">
          <ListenerFaces listeners={data.listeners} you={me.sub} />
          <span className="min-w-0 truncate text-12 text-secondary">{listeningText(data.listeners, me.sub)}</span>
        </div>
      )}
      {status && (
        <p className="text-12 text-secondary" role="status">
          {status}
        </p>
      )}
    </div>
  );
}

function RoomRow({
  room,
  here,
  paused,
  you,
  onNavigate,
}: {
  room: RoomSummary;
  here: boolean;
  paused: boolean;
  you: string | null;
  onNavigate: () => void;
}) {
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
      <ListenerFaces
        listeners={room.faces}
        total={room.listeners}
        you={you}
        max={3}
        label={`Listening in ${room.station.name}`}
      />
      {room.off === null &&
        (here ? (
          <>
            {paused ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => radioPlayer.toggle()}
                aria-label={`Resume ${room.station.name}`}
              >
                <Play />
                Paused
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => radioPlayer.toggle()}
                aria-label={`Pause ${room.station.name}`}
              >
                <Pause />
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => radioPlayer.stop()}>
              Leave
            </Button>
          </>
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
 * two streams at once, and the music keeps going while the header stays mounted. After a reload
 * the player joins the room the person was in; when the browser wants a click first, a "Resume
 * radio" button sits next to the icon (any click on the page does it too).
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

  const phase = playerPhase(player);
  const inRoom = player.station !== null && phase !== "off";
  const live = player.status === "playing";
  const person: Me | null = me.data ? { sub: me.data.sub, isAdmin: me.data.role === "admin" } : null;

  return (
    <>
      {player.resume !== null && <ResumeButton />}
      {player.station !== null && <RadioMediaSession station={player.station} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={live ? "Radio, playing" : phase === "paused" ? "Radio, paused" : "Radio"}
          >
            <Radio />
            {inRoom && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-1 right-1 size-2 rounded-full ring-2 ring-surface-1",
                  live
                    ? "bg-success-primary motion-safe:animate-pulse"
                    : phase === "paused"
                      ? "bg-warning-primary"
                      : "bg-accent-primary/40",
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
              <RoomsSection
                here={inRoom ? player.station : null}
                paused={phase === "paused"}
                you={sub ?? null}
                onNavigate={() => setOpen(false)}
              />
            </>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}

/** One tap brings back the room the browser would not start by itself after a reload. */
function ResumeButton() {
  return (
    <Hint label="Resume radio">
      <Button
        size="sm"
        variant="outline"
        className="h-8 gap-1.5 rounded-full px-2.5"
        onClick={() => radioPlayer.resumeNow()}
        aria-label="Resume radio"
      >
        <Play />
        <span className="hidden sm:inline">Resume radio</span>
      </Button>
    </Hint>
  );
}

function RoomsSection({
  here,
  paused,
  you,
  onNavigate,
}: {
  here: string | null;
  paused: boolean;
  you: string | null;
  onNavigate: () => void;
}) {
  const { href } = usePlazaLocation();
  const rooms = useRooms();
  const list = rooms.data;
  if (!list) return <p className="text-14 text-secondary">{rooms.isError ? "The radio did not load." : "Loading…"}</p>;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-12 font-medium text-secondary">Rooms</p>
      <ul className="flex max-h-72 flex-col divide-y overflow-y-auto">
        {list.rooms.map((room) => (
          <RoomRow
            key={room.station.id}
            room={room}
            here={room.station.id === here}
            paused={paused && room.station.id === here}
            you={you}
            onNavigate={onNavigate}
          />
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
