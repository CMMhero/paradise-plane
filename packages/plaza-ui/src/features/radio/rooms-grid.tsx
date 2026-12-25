import { initialsOf, RoomEmoji, type RoomCreateBlock, type RoomList, type RoomSummary } from "@plaza/contracts";
import { Headphones, LogIn, LogOut, Lock, Pause, Play, Plus } from "lucide-react";
import { useId, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { PageHeader } from "../../components/ui/page-header";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { cn } from "../../lib/utils";
import { LiveBadge } from "./live-badge";
import { ensureLiveHeartbeat } from "./live-heartbeat";
import { LiveStationsAdmin } from "./live-stations-admin";
import { apiErrorCopy, OFF_COPY } from "./radio-format";
import { playerPhase, radioPlayer, useRadioPlayer } from "./radio-player";
import { StationSign } from "./station-sign";
import { Thumb } from "./thumb";
import { AutoplaySelect, enabledPresets } from "./autoplay-select";
import { useCreateRoom, usePresets } from "./use-radio";
import { OpenProfile } from "../profiles/profile-popup";

// Whoever shows the rooms (this page or the header button) also reports listening to 24/7 stations.
ensureLiveHeartbeat();

/** Why the "New room" button is off, in plain words. */
export function createBlockCopy(block: RoomCreateBlock, list: Pick<RoomList, "max_live">): string {
  switch (block) {
    case "full":
      return `All ${list.max_live} rooms are in use. Join one, or try again when one closes.`;
    case "own_room":
      return "You already have a room open.";
    case "radio_off":
      return "The radio is off.";
  }
}

export function RoomBadge({ emoji, className }: { emoji: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-lg bg-accent-primary/10 text-accent-primary", className)}
    >
      {emoji ?? <Headphones className="size-4" />}
    </span>
  );
}

/** Header link from a room back to the grid: the same page without `?room=`. */
export const ROOMS_BACK = { to: "?", label: "Rooms" };

/** A 24/7 station's cover, or its sign on its own colour. */
export function StationArt({
  emoji,
  artwork,
  color,
  className,
}: {
  emoji: string | null;
  artwork: string | null;
  color: string | null;
  className?: string;
}) {
  if (artwork) return <Thumb url={artwork} className={className} />;
  const own = color ?? "#6366f1";
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-lg", className)}
      style={{ backgroundColor: `${own}26`, color: own }}
    >
      <StationSign emoji={emoji} className="size-1/2" />
    </span>
  );
}

function RoomCard({ room, onOpen }: { room: RoomSummary; onOpen: (id: string) => void }) {
  const player = useRadioPlayer();
  const phase = playerPhase(player, room.station.id);
  const here = phase !== "off" || (player.station === room.station.id && player.status !== "idle");
  const track = room.now_playing;
  return (
    <li className="min-w-0">
      <Button
        type="button"
        variant="ghost"
        onClick={() => onOpen(room.station.id)}
        className={cn(
          "h-auto w-full flex-col items-stretch justify-start gap-3 rounded-xl bg-layer-1 p-4 text-left font-regular whitespace-normal hover:bg-layer-1-hover",
          here && "ring-2 ring-accent-strong/60",
        )}
      >
        <span className="flex items-center gap-2">
          <RoomBadge emoji={room.station.emoji} className="size-8 text-16" />
          <span className="min-w-0 flex-1 truncate text-14 font-semibold">{room.station.name}</span>
          {room.station.visibility === "unlisted" && <Lock className="size-3.5 text-secondary" aria-label="Unlisted" />}
          {here && (
            <span className="text-12 font-medium text-accent-primary">
              {phase === "paused" ? "Paused here" : "You're here"}
            </span>
          )}
        </span>
        <span className="flex items-center gap-3">
          <Thumb
            url={track?.thumbnail_url ?? null}
            emoji={track?.emoji ?? null}
            live={track?.live}
            className="size-12"
          />
          <span className="min-w-0 flex-1 text-14">
            {room.off ? (
              <span className="text-secondary">{OFF_COPY[room.off]}</span>
            ) : track ? (
              <>
                <span className="block truncate font-medium">{track.title}</span>
                <span className="flex items-center gap-1.5 truncate text-12 text-secondary">
                  {track.live && <LiveBadge />}
                  <span className="truncate">
                    {track.paused ? "Paused" : track.autoplay ? "Station" : (track.channel ?? "Playing")}
                  </span>
                </span>
              </>
            ) : (
              <span className="text-secondary">Quiet. Add the first song.</span>
            )}
          </span>
        </span>
        <span className="flex items-center gap-2 text-12 text-secondary">
          {room.faces.length > 0 && (
            <span className="flex -space-x-1.5">
              {room.faces.map((face) => (
                <Avatar key={face.sub} size="sm" className="ring-2 ring-(--bg-layer-1)">
                  {face.avatar_url && <AvatarImage src={face.avatar_url} alt="" />}
                  <AvatarFallback>{initialsOf(face.name)}</AvatarFallback>
                </Avatar>
              ))}
            </span>
          )}
          <span>
            {room.listeners} listening · {room.queue_length} queued
          </span>
        </span>
      </Button>
    </li>
  );
}

/** Queue rooms and 24/7 stations, each in the server's order. */
export function splitRooms(rooms: readonly RoomSummary[]) {
  return {
    rooms: rooms.filter((room) => room.station.kind !== "live"),
    live: rooms.filter((room) => room.station.kind === "live"),
  };
}

/**
 * A 24/7 station: what it plays and who listens, Play or Leave right on the card, and the rest of
 * the card opens its page.
 */
function LiveStationCard({ room, onOpen }: { room: RoomSummary; onOpen: (id: string) => void }) {
  const player = useRadioPlayer();
  const { station } = room;
  const info = room.live_station;
  const phase = playerPhase(player, station.id);
  const here = phase !== "off";
  return (
    <li className={cn("flex min-w-0 flex-col gap-3 rounded-xl bg-layer-1 p-4", here && "ring-2 ring-accent-strong/60")}>
      <Button
        type="button"
        variant="ghost"
        onClick={() => onOpen(station.id)}
        className="h-auto items-start justify-start gap-3 rounded-lg p-0 text-left font-regular whitespace-normal hover:bg-transparent"
      >
        <StationArt
          emoji={station.emoji}
          artwork={info?.artwork_url ?? null}
          color={info?.color ?? null}
          className="size-12 text-24"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="min-w-0 truncate text-14 font-semibold">{station.name}</span>
            <LiveBadge />
          </span>
          <span className="block truncate text-12 text-secondary">
            {room.off ? OFF_COPY[room.off] : [info?.genre, info?.source].filter(Boolean).join(" · ")}
          </span>
          {info?.description && <span className="mt-1 line-clamp-2 block text-14">{info.description}</span>}
        </span>
      </Button>
      <span className="flex items-center gap-2 text-12 text-secondary">
        {room.faces.length > 0 && (
          <span className="flex -space-x-1.5">
            {room.faces.map((face) => (
              <OpenProfile key={face.sub} sub={face.sub} name={face.name} variant="face">
                <Avatar size="sm" className="ring-2 ring-(--bg-layer-1)">
                  {face.avatar_url && <AvatarImage src={face.avatar_url} alt="" />}
                  <AvatarFallback>{initialsOf(face.name)}</AvatarFallback>
                </Avatar>
              </OpenProfile>
            ))}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{room.listeners} listening</span>
        {room.off === null &&
          (here ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => radioPlayer.toggle()}
                aria-label={phase === "paused" ? `Resume ${station.name}` : `Pause ${station.name}`}
              >
                {phase === "paused" ? <Play /> : <Pause />}
                {phase === "paused" ? "Play" : "Pause"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => radioPlayer.stop()}
                aria-label={`Leave ${station.name}`}
              >
                <LogOut />
                Leave
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="outline"
              // A grant fetched while the pointer is on the button lets the click start the sound at once.
              onPointerEnter={() => radioPlayer.prime(station.id)}
              onFocus={() => radioPlayer.prime(station.id)}
              onClick={() => radioPlayer.play(station.id)}
              aria-label={`Play ${station.name}`}
            >
              <LogIn />
              Play
            </Button>
          ))}
      </span>
    </li>
  );
}

const EMOJI_CHOICES = ["🎵", "🎸", "🎧", "☕", "🔥", "🌙", "💼", "🎉"];

function CreateRoomDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const id = useId();
  const create = useCreateRoom();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState<string | null>("🎵");
  const [unlisted, setUnlisted] = useState(false);
  const presets = enabledPresets(usePresets().data);
  // Until the creator picks, the first enabled station is the default.
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const autoplay = picked === undefined ? (presets[0]?.id ?? null) : picked;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    create.mutate(
      {
        name: name.trim(),
        emoji: emoji && RoomEmoji.safeParse(emoji).success ? emoji : null,
        visibility: unlisted ? "unlisted" : "public",
        autoplay_preset_id: autoplay,
      },
      { onSuccess: (station) => onCreated(station.id) },
    );
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>New room</DialogTitle>
            <DialogDescription>Closes by itself when nobody has listened for a while.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-name`} className="block text-14">
              Name
            </Label>
            <Input
              id={`${id}-name`}
              value={name}
              maxLength={40}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-14 font-medium">Emoji</legend>
            <div className="flex flex-wrap gap-1">
              {EMOJI_CHOICES.map((choice) => (
                <Button
                  key={choice}
                  type="button"
                  variant="outline"
                  aria-pressed={emoji === choice}
                  onClick={() => setEmoji(emoji === choice ? null : choice)}
                  className={cn(
                    "size-9 max-sm:size-9 p-0 text-18",
                    emoji === choice && "bg-accent-subtle text-accent-primary",
                  )}
                >
                  {choice}
                </Button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-autoplay`} className="block text-14">
              Autoplay station
            </Label>
            <AutoplaySelect id={`${id}-autoplay`} value={autoplay} presets={presets} onChange={setPicked} />
          </div>
          <Label className="text-14 leading-normal font-regular">
            <Checkbox checked={unlisted} onCheckedChange={(value) => setUnlisted(value === true)} />
            Unlisted: only people with the link can find it
          </Label>
          {create.isError && <p className="text-14 text-danger-primary">{apiErrorCopy(create.error)}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              Open room
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Every room you can see, with what plays and who listens, and a button to open your own. Then
 * the 24/7 stations, always on, and (admins) their catalog.
 */
export function RoomsGrid({
  list,
  onOpen,
  isAdmin = false,
}: {
  list: RoomList;
  onOpen: (id: string) => void;
  isAdmin?: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const block = list.create_blocked;
  const { rooms, live } = splitRooms(list.rooms);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Radio"
        actions={
          <>
            <p className="text-13 text-secondary" role="status">
              {block ? createBlockCopy(block, list) : `${list.live} of ${list.max_live} rooms live`}
            </p>
            <Button onClick={() => setCreating(true)} disabled={block !== null}>
              <Plus />
              New room
            </Button>
          </>
        }
      />
      <ul className="grid gap-3 @xl/page:grid-cols-2">
        {rooms.map((room) => (
          <RoomCard key={room.station.id} room={room} onOpen={onOpen} />
        ))}
      </ul>
      {live.length > 0 && (
        <section aria-labelledby="radio-live-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h2 id="radio-live-heading" className="shrink-0 text-14 font-semibold">
              Live 24/7
            </h2>
            <p className="text-12 text-secondary">Always on, straight from each station. No queue.</p>
          </div>
          <ul className="grid gap-3 @xl/page:grid-cols-2">
            {live.map((room) => (
              <LiveStationCard key={room.station.id} room={room} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      )}
      {isAdmin && <LiveStationsAdmin />}
      {creating && (
        <CreateRoomDialog
          open
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            onOpen(id);
          }}
        />
      )}
    </div>
  );
}
