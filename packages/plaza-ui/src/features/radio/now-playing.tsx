import type { RadioSnapshot } from "@plaza/contracts";
import { Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useNow } from "../common/use-now";
import { apiErrorCopy, clock, clockOffset, elapsedSeconds, playerStatusCopy } from "./radio-format";
import { radioPlayer, useRadioPlayer } from "./radio-player";
import { useSkip } from "./use-radio";
import { Thumb } from "./thumb";

type Props = {
  snapshot: RadioSnapshot;
  /** When the snapshot arrived here (ms), to line our clock up with the server's. */
  receivedAt: number;
  me: { sub: string; isAdmin: boolean };
};

/** The track on air with the play controls. Ticks once a second; nothing here is a live region except the status line. */
export function NowPlayingCard({ snapshot, receivedAt, me }: Props) {
  const { station, now_playing: track, off } = snapshot;
  const player = useRadioPlayer();
  const now = useNow(1_000);
  const skip = useSkip(station.id);
  const mine = player.station === station.id;
  const active = mine && (player.status === "connecting" || player.status === "playing" || player.retrying);
  const status = mine ? playerStatusCopy(player.status, player.error) : null;
  const listening = snapshot.listeners.some((person) => person.sub === me.sub);

  // A paused track (nobody listening) stays where the last snapshot put it.
  const clockAt = track?.paused ? receivedAt : now.getTime();
  const elapsed = track ? elapsedSeconds(track, clockAt, clockOffset(snapshot.server_time, receivedAt)) : null;
  const percent = track && elapsed !== null && track.duration_s > 0 ? (elapsed / track.duration_s) * 100 : 0;

  const canSkipNow = track !== null && (me.isAdmin || track.requested_by.sub === me.sub);
  const voted = track?.voters.includes(me.sub) ?? false;
  const skipDisabled = skip.isPending || (!canSkipNow && (!listening || voted));
  const skipHint =
    !track || canSkipNow ? null : voted ? "You voted to skip." : !listening ? "Press play to vote." : null;
  const result =
    skip.data && !skip.data.skipped ? `${skip.data.votes} of ${skip.data.votes_needed} votes to skip` : null;

  return (
    <section aria-labelledby="now-heading" className="flex flex-col gap-4 rounded-xl border bg-layer-1 p-5">
      <h2 id="now-heading" className="text-16 font-semibold">
        Now playing
      </h2>
      <div className="flex items-start gap-4">
        <Thumb url={track?.thumbnail_url ?? null} className="size-20" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {track ? (
            <>
              <p className="truncate text-16 font-medium">{track.title}</p>
              <p className="truncate text-14 text-secondary">{track.channel ?? "Unknown channel"}</p>
              <p className="truncate text-12 text-secondary">Requested by {track.requested_by.name}</p>
              {track.paused && (
                <p className="text-12 text-secondary">Paused while nobody is listening. Press play to start it.</p>
              )}
              <div className="mt-1 flex items-center gap-2 text-12 text-secondary tabular-nums">
                <span>{elapsed === null ? "Starting…" : clock(elapsed)}</span>
                <div aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-layer-2">
                  <div className="h-full bg-accent-primary" style={{ width: `${percent}%` }} />
                </div>
                <span>{clock(track.duration_s)}</span>
              </div>
            </>
          ) : (
            <p className="text-14 text-secondary">
              {off ? "Nothing is playing." : "Nothing is playing. Add a song below."}
            </p>
          )}
        </div>
      </div>

      {off === null && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => (active ? radioPlayer.pause() : radioPlayer.play(station.id))} aria-pressed={active}>
            {active ? <Pause /> : <Play />}
            {active ? "Pause radio" : "Play radio"}
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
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
              className="w-28 accent-accent-primary"
            />
          </div>
          {track && (
            <Button variant="outline" disabled={skipDisabled} onClick={() => skip.mutate(track.id)} className="ml-auto">
              <SkipForward />
              {canSkipNow ? "Skip" : `Vote to skip (${track.votes}/${track.votes_needed})`}
            </Button>
          )}
        </div>
      )}
      <p className="min-h-5 text-14 text-secondary" role="status">
        {skip.isError ? apiErrorCopy(skip.error) : (status ?? result ?? skipHint ?? "")}
      </p>
    </section>
  );
}
