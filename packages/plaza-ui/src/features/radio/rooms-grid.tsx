import { initialsOf, RoomEmoji, type RoomCreateBlock, type RoomList, type RoomSummary } from "@plaza/contracts";
import { Headphones, Lock, Plus } from "lucide-react";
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
import { cn } from "../../lib/utils";
import { fieldClass } from "../common/work-item-select";
import { LiveBadge } from "./live-badge";
import { apiErrorCopy, OFF_COPY } from "./radio-format";
import { useRadioPlayer } from "./radio-player";
import { Thumb } from "./thumb";
import { AutoplaySelect, enabledPresets } from "./autoplay-select";
import { useCreateRoom, usePresets } from "./use-radio";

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

function RoomCard({ room, onOpen }: { room: RoomSummary; onOpen: (id: string) => void }) {
  const player = useRadioPlayer();
  const here = player.station === room.station.id && player.status !== "idle";
  const track = room.now_playing;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(room.station.id)}
        className={cn(
          "flex w-full flex-col gap-3 rounded-xl bg-layer-1 p-4 text-left outline-none hover:bg-layer-1-hover focus-visible:ring-3 focus-visible:ring-accent-strong/50",
          here && "ring-2 ring-accent-strong/60",
        )}
      >
        <span className="flex items-center gap-2">
          <RoomBadge emoji={room.station.emoji} className="size-8 text-16" />
          <span className="min-w-0 flex-1 truncate text-16 font-semibold">{room.station.name}</span>
          {room.station.visibility === "unlisted" && <Lock className="size-3.5 text-secondary" aria-label="Unlisted" />}
          {here && <span className="text-12 font-medium text-accent-primary">You're here</span>}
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
          <span className="flex -space-x-1.5">
            {room.faces.map((face) => (
              <Avatar key={face.sub} size="sm" className="ring-2 ring-layer-1">
                {face.avatar_url && <AvatarImage src={face.avatar_url} alt="" />}
                <AvatarFallback>{initialsOf(face.name)}</AvatarFallback>
              </Avatar>
            ))}
          </span>
          <span>
            {room.listeners} listening · {room.queue_length} queued
          </span>
        </span>
      </button>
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
            <label htmlFor={`${id}-name`} className="text-14 font-medium">
              Name
            </label>
            <input
              id={`${id}-name`}
              value={name}
              maxLength={40}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              className={fieldClass}
            />
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-14 font-medium">Emoji</legend>
            <div className="flex flex-wrap gap-1">
              {EMOJI_CHOICES.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={emoji === choice}
                  onClick={() => setEmoji(emoji === choice ? null : choice)}
                  className={cn(
                    "grid size-9 place-items-center rounded-lg border text-18 outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50",
                    emoji === choice && "border-accent-strong bg-accent-primary/10",
                  )}
                >
                  {choice}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-autoplay`} className="text-14 font-medium">
              Autoplay station
            </label>
            <AutoplaySelect id={`${id}-autoplay`} value={autoplay} presets={presets} onChange={setPicked} />
          </div>
          <label className="flex items-center gap-2 text-14">
            <input
              type="checkbox"
              checked={unlisted}
              onChange={(event) => setUnlisted(event.target.checked)}
              className="size-4 accent-accent-primary"
            />
            Unlisted: only people with the link can find it
          </label>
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

/** Every room you can see, with what plays and who listens, and a button to open your own. */
export function RoomsGrid({ list, onOpen }: { list: RoomList; onOpen: (id: string) => void }) {
  const [creating, setCreating] = useState(false);
  const block = list.create_blocked;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setCreating(true)} disabled={block !== null}>
          <Plus />
          New room
        </Button>
        <p className="text-14 text-secondary" role="status">
          {block ? createBlockCopy(block, list) : `${list.live} of ${list.max_live} rooms live`}
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.rooms.map((room) => (
          <RoomCard key={room.station.id} room={room} onOpen={onOpen} />
        ))}
      </ul>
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
