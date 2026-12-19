import type { RadioSnapshot } from "@plaza/contracts";
import { LogIn, LogOut, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useNow } from "../common/use-now";
import { LyricsView } from "./lyrics-view";
import { apiErrorCopy, clock, clockOffset, elapsedSeconds, playerStatusCopy } from "./radio-format";
import { radioPlayer, useRadioPlayer } from "./radio-player";
import { Thumb } from "./thumb";
import { useSkip } from "./use-radio";

export type Me = { sub: string; isAdmin: boolean };

/** Whether this browser is in `station`: connecting, playing, or reconnecting to it. */
export function useJoined(station: string) {
  const player = useRadioPlayer();
  const joined =
    player.station === station &&
    (player.status === "connecting" || player.status === "playing" || (player.status === "error" && player.retrying));
  return { player, joined };
}

/** Seconds into the track on air, on the server's clock. A paused track stays where the snapshot put it. */
export function useElapsed(snapshot: RadioSnapshot | null, receivedAt: number) {
  const now = useNow(500);
  const track = snapshot?.now_playing;
  if (!snapshot || !track) return null;
  const at = track.paused ? receivedAt : now.getTime();
  return elapsedSeconds(track, at, clockOffset(snapshot.server_time, receivedAt));
}

export function VolumeControl({ compact = false }: { compact?: boolean }) {
  const player = useRadioPlayer();
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size={compact ? "icon-sm" : "icon"}
        onClick={() => radioPlayer.setMuted(!player.muted)}
        aria-label={player.muted ? "Unmute" : "Mute"}
        aria-pressed={player.muted}
      >
        {player.muted || player.volume === 0 ? <VolumeX /> : <Volume2 />}
      </Button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={player.muted ? 0 : player.volume}
        onChange={(event) => radioPlayer.setVolume(Number(event.target.value))}
        aria-label="Volume"
        className={compact ? "w-20 accent-accent-primary" : "w-24 accent-accent-primary"}
      />
    </div>
  );
}

/**
 * The skip button: an instant skip for the song's requester, the room's owner and admins; a vote
 * for everyone else who is in the room.
 */
export function SkipButton({
  snapshot,
  me,
  size = "default",
}: {
  snapshot: RadioSnapshot;
  me: Me;
  size?: "default" | "sm";
}) {
  const track = snapshot.now_playing;
  const skip = useSkip(snapshot.station.id);
  const listening = snapshot.listeners.some((person) => person.sub === me.sub);
  if (!track) return null;
  const instant = me.isAdmin || track.requested_by.sub === me.sub || snapshot.station.owner?.sub === me.sub;
  const voted = track.voters.includes(me.sub);
  return (
    <Button
      variant="outline"
      size={size}
      disabled={skip.isPending || (!instant && (!listening || voted))}
      onClick={() => skip.mutate(track.id)}
      title={skip.isError ? apiErrorCopy(skip.error) : !instant && !listening ? "Join the room to vote" : undefined}
    >
      <SkipForward />
      {instant ? "Skip" : `${voted ? "Voted" : "Vote skip"} ${track.votes}/${track.votes_needed}`}
    </Button>
  );
}

/** The track on air, the join button and the lyrics. */
export function NowPlayingCard({ snapshot, receivedAt, me }: { snapshot: RadioSnapshot; receivedAt: number; me: Me }) {
  const { station, now_playing: track, off } = snapshot;
  const { player, joined } = useJoined(station.id);
  const elapsed = useElapsed(snapshot, receivedAt);
  const percent = track && elapsed !== null && track.duration_s > 0 ? (elapsed / track.duration_s) * 100 : 0;
  const status = player.station === station.id ? playerStatusCopy(player.status, player.error) : null;

  return (
    <section aria-label="Now playing" className="flex flex-col gap-4 rounded-xl border bg-layer-1 p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <Thumb url={track?.thumbnail_url ?? null} className="size-20 sm:size-24" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {track ? (
            <>
              <p className="line-clamp-2 text-16 font-semibold">{track.title}</p>
              <p className="truncate text-14 text-secondary">
                {track.channel ?? "Unknown artist"} · {track.requested_by.name}
              </p>
              <div className="mt-1 flex items-center gap-2 text-12 text-secondary tabular-nums">
                <span>{elapsed === null ? "0:00" : clock(elapsed)}</span>
                <div aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-layer-2">
                  <div className="h-full bg-accent-primary" style={{ width: `${percent}%` }} />
                </div>
                <span>{clock(track.duration_s)}</span>
              </div>
              {track.paused && <p className="text-12 text-secondary">Paused until someone joins.</p>}
            </>
          ) : (
            <p className="text-14 text-secondary">Nothing playing. Add a song.</p>
          )}
        </div>
      </div>

      {track && <LyricsView track={track} elapsed={elapsed} />}

      {off === null && (
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => (joined ? radioPlayer.pause() : radioPlayer.play(station.id))} aria-pressed={joined}>
            {joined ? <LogOut /> : <LogIn />}
            {joined ? "Leave" : "Join"}
          </Button>
          <VolumeControl />
          <div className="ml-auto">
            <SkipButton snapshot={snapshot} me={me} />
          </div>
        </div>
      )}
      {status && (
        <p className="text-14 text-secondary" role="status">
          {status}
        </p>
      )}
    </section>
  );
}
