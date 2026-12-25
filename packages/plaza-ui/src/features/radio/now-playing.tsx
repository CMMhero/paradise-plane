import type { RadioSnapshot } from "@plaza/contracts";
import { LogIn, LogOut, Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { Slider } from "../../components/ui/slider";
import { Hint } from "../../components/ui/tooltip";
import { useNow } from "../common/use-now";
import { LyricsView } from "./lyrics-view";
import { LiveBadge } from "./live-badge";
import {
  apiErrorCopy,
  clock,
  clockOffset,
  elapsedSeconds,
  noticeVisible,
  NOTICE_COPY,
  playerStatusCopy,
  progressPercent,
} from "./radio-format";
import { playerPhase, radioPlayer, useRadioPlayer, type PlayerPhase } from "./radio-player";
import { Thumb } from "./thumb";
import { usePresetEmoji, useSkip, useStationPause } from "./use-radio";
import { PersonLink } from "../profiles/profile-popup";

export type Me = { sub: string; isAdmin: boolean };

/**
 * Whether this browser is in `station`. `joined` is true while playing, connecting, reconnecting
 * or paused; `phase` tells which (`playing` shows Pause, `paused` shows Play, both show Leave).
 */
export function useJoined(station: string) {
  const player = useRadioPlayer();
  const phase: PlayerPhase = playerPhase(player, station);
  return { player, joined: phase !== "off", phase };
}

/**
 * Seconds into the track on air, on the server's clock. A track that nobody listens to stays where
 * the snapshot put it; a track the room's owner paused stays at the position the server holds;
 * and while this browser is paused the clock stands still at the moment of the pause.
 */
export function useElapsed(snapshot: RadioSnapshot | null, receivedAt: number) {
  const now = useNow(500);
  const player = useRadioPlayer();
  const track = snapshot?.now_playing;
  if (!snapshot || !track) return null;
  if (track.pause) {
    const held = track.pause.elapsed_ms / 1000;
    return track.duration_s === null ? held : Math.min(track.duration_s, held);
  }
  const mine = player.station === snapshot.station.id && player.status === "paused" ? player.pausedAt : null;
  const at = track.paused ? receivedAt : (mine ?? now.getTime());
  return elapsedSeconds(track, at, clockOffset(snapshot.server_time, receivedAt));
}

/** Pause (while playing) or Play (while paused) for the room this browser is in. */
export function PauseToggle({
  size = "icon-sm",
  className,
}: {
  size?: "icon" | "icon-sm" | "icon-xs";
  className?: string;
}) {
  const player = useRadioPlayer();
  const paused = player.status === "paused";
  return (
    <Button
      variant="ghost"
      size={size}
      className={className}
      onClick={() => radioPlayer.toggle()}
      aria-label={paused ? "Resume radio" : "Pause radio"}
    >
      {paused ? <Play /> : <Pause />}
    </Button>
  );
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
      <Slider
        min={0}
        max={100}
        step={1}
        value={[player.muted ? 0 : player.volume]}
        onValueChange={([volume]) => radioPlayer.setVolume(volume ?? 0)}
        aria-label="Volume"
        className={compact ? "w-20" : "w-24"}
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
  const hint = skip.isError ? apiErrorCopy(skip.error) : !instant && !listening ? "Join the room to vote" : undefined;
  return (
    <Hint label={hint}>
      {/* A disabled button gets no pointer events, so the hint sits on a wrapper. */}
      <span className="inline-flex" tabIndex={hint ? 0 : undefined}>
        <Button
          variant="outline"
          size={size}
          disabled={skip.isPending || (!instant && (!listening || voted))}
          onClick={() => skip.mutate(track.id)}
        >
          <SkipForward />
          {instant ? "Skip" : `${voted ? "Voted" : "Vote skip"} ${track.votes}/${track.votes_needed}`}
        </Button>
      </span>
    </Hint>
  );
}

/**
 * Pause or resume the track for everyone in the room. Only the room's owner and admins get it
 * (the server checks again). While paused it says who paused.
 */
export function StationPauseButton({
  snapshot,
  me,
  size = "default",
}: {
  snapshot: RadioSnapshot;
  me: Me;
  size?: "default" | "sm";
}) {
  const track = snapshot.now_playing;
  const toggle = useStationPause(snapshot.station.id);
  if (!track || snapshot.station.kind === "live") return null;
  if (!me.isAdmin && snapshot.station.owner?.sub !== me.sub) return null;
  const held = track.pause !== null;
  return (
    <Hint label={toggle.isError ? apiErrorCopy(toggle.error) : "Pauses the track for everyone in the room"}>
      <span className="inline-flex">
        <Button variant="outline" size={size} disabled={toggle.isPending} onClick={() => toggle.mutate(!held)}>
          {held ? <Play /> : <Pause />}
          {held ? "Resume for everyone" : "Pause for everyone"}
        </Button>
      </span>
    </Hint>
  );
}

/** The room's short-lived line (stream lost, live limit, station paused) for `NOTICE_SHOW_MS` after it happened. */
export function NoticeLine({ snapshot, receivedAt }: { snapshot: RadioSnapshot; receivedAt: number }) {
  const now = useNow(1_000);
  const { notice } = snapshot;
  if (!noticeVisible(notice, now.getTime(), clockOffset(snapshot.server_time, receivedAt))) return null;
  return (
    <p className="rounded-lg bg-layer-2 px-3 py-2 text-14 text-secondary" role="status" data-testid="radio-notice">
      {NOTICE_COPY[notice.kind]}
      {notice.title ? `: ${notice.title}` : ""}
    </p>
  );
}

/** The track on air (or the autoplay station), the join button and the lyrics. */
export function NowPlayingCard({ snapshot, receivedAt, me }: { snapshot: RadioSnapshot; receivedAt: number; me: Me }) {
  const { station, now_playing: track, off, autoplay } = snapshot;
  const { player, joined, phase } = useJoined(station.id);
  const elapsed = useElapsed(snapshot, receivedAt);
  const percent = track ? progressPercent(elapsed, track.duration_s) : 0;
  const status = player.station === station.id ? playerStatusCopy(player.status, player.error, player.note) : null;
  const emojiOf = usePresetEmoji();
  const onAir = !track && autoplay?.on_air ? autoplay : null;

  return (
    <section aria-label="Now playing" className="flex min-w-0 flex-col gap-4 rounded-xl bg-layer-1 p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <Thumb
          url={track?.thumbnail_url ?? null}
          emoji={onAir ? onAir.preset.emoji : emojiOf(track?.preset_id ?? null)}
          live={track?.live || onAir !== null}
          className="size-20 @xl/page:size-24"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {track ? (
            <>
              <p className="line-clamp-2 text-16 font-semibold">{track.title}</p>
              <p className="truncate text-14 text-secondary">
                {track.channel ?? track.stream_host ?? "Unknown artist"} ·{" "}
                <PersonLink sub={track.requested_by.sub} name={track.requested_by.name} />
              </p>
              {track.live ? (
                <div className="mt-1 flex min-w-0 items-center gap-2 text-12 text-secondary">
                  <LiveBadge />
                  {track.stream_title && <span className="truncate">{track.stream_title}</span>}
                </div>
              ) : (
                <div className="mt-1 flex items-center gap-2 text-12 text-secondary tabular-nums">
                  <span>{elapsed === null ? "0:00" : clock(elapsed)}</span>
                  <Progress aria-hidden value={percent} className="h-1 flex-1" />
                  <span>{track.duration_s === null ? "" : clock(track.duration_s)}</span>
                </div>
              )}
              {track.pause ? (
                <p className="text-12 text-secondary" data-testid="station-paused">
                  Paused by <PersonLink sub={track.pause.by.sub} name={track.pause.by.name} />
                </p>
              ) : (
                track.paused && <p className="text-12 text-secondary">Paused until someone joins.</p>
              )}
            </>
          ) : onAir ? (
            <>
              <p className="line-clamp-2 text-16 font-semibold">{onAir.preset.name}</p>
              <p className="truncate text-14 text-secondary">
                Station{onAir.preset.genre ? ` · ${onAir.preset.genre}` : ""}
              </p>
              <div className="mt-1 flex min-w-0 items-center gap-2 text-12 text-secondary">
                <LiveBadge />
                {onAir.title && <span className="truncate">{onAir.title}</span>}
              </div>
            </>
          ) : (
            <p className="text-14 text-secondary">Nothing playing. Add a song.</p>
          )}
        </div>
      </div>

      <NoticeLine snapshot={snapshot} receivedAt={receivedAt} />

      {track && !track.live && <LyricsView track={track} elapsed={elapsed} />}

      {off === null && (
        <div className="flex flex-wrap items-center gap-2">
          {joined && (
            <Button
              variant="outline"
              onClick={() => radioPlayer.toggle()}
              aria-label={phase === "paused" ? "Resume radio" : "Pause radio"}
            >
              {phase === "paused" ? <Play /> : <Pause />}
              {phase === "paused" ? "Play" : "Pause"}
            </Button>
          )}
          <Button
            onClick={() => (joined ? radioPlayer.stop() : radioPlayer.play(station.id))}
            variant={joined ? "secondary" : "default"}
            aria-pressed={joined}
          >
            {joined ? <LogOut /> : <LogIn />}
            {joined ? "Leave" : "Join"}
          </Button>
          <VolumeControl />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <StationPauseButton snapshot={snapshot} me={me} />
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
