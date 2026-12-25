import { lyricIndex, RadioWidgetData, type StandbyFeed } from "@plaza/contracts";
import { Radio } from "lucide-react";
import { StationSign } from "../features/radio/station-sign";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SELECT_NONE } from "../components/ui/select";
import { fetchRooms } from "../features/radio/radio-api";
import { clock, progressPercent } from "../features/radio/radio-format";
import { radioPlayer, useRadioPlayer } from "../features/radio/radio-player";
import { ROOMS_KEY } from "../features/radio/use-radio";
import { usePlazaLocation } from "../plaza-context";
import { HOME_FEED_KEY } from "./home-api";
import { useNow } from "./hooks";
import "./radio-widget.css";

/** Ask for a fresh feed at most this often when the tile knows its data is behind. */
const NUDGE_EVERY_MS = 5_000;
/** Stop nudging this long after the track should have ended; the minute poll takes over. */
const NUDGE_GIVE_UP_MS = 60_000;

/**
 * Seconds into the track at `nowMs`. The tablet's clock is trusted (a cached feed can be hours
 * old, so the feed's `server_time` is no reference). A paused track stays where the server last
 * saw it.
 */
export function widgetElapsed(track: NonNullable<RadioWidgetData["now_playing"]>, serverTime: string, nowMs: number) {
  if (track.started_at === null) return 0;
  const at = track.paused ? Date.parse(serverTime) : nowMs;
  const elapsed = Math.max(0, (at - Date.parse(track.started_at)) / 1000);
  return track.duration_s === null ? elapsed : Math.min(track.duration_s, elapsed);
}

/**
 * The feed is polled once a minute, which is too slow for a song change or for lyrics that were
 * still being looked up. While either is the case, refetch the feed every few seconds for a while.
 */
function useFeedNudge(data: RadioWidgetData, nowMs: number) {
  const client = useQueryClient();
  const last = useRef(0);
  const track = data.now_playing;
  const started = track?.started_at ? Date.parse(track.started_at) : null;
  const overdue =
    track && started !== null && track.duration_s !== null ? nowMs - (started + track.duration_s * 1000) : null;
  const behind =
    (overdue !== null && !track!.paused && overdue > 3_000 && overdue < NUDGE_GIVE_UP_MS) ||
    (data.lyrics.status === "pending" && started !== null && nowMs - started < NUDGE_GIVE_UP_MS);
  useEffect(() => {
    if (!behind || nowMs - last.current < NUDGE_EVERY_MS) return;
    last.current = nowMs;
    void client.invalidateQueries({ queryKey: ["standby-feed"] });
    void client.invalidateQueries({ queryKey: HOME_FEED_KEY });
  }, [behind, nowMs, client]);
}

function Lyrics({ data, elapsed, lines: shown }: { data: RadioWidgetData; elapsed: number; lines: 1 | 3 }) {
  const lines = data.lyrics.lines;
  if (data.lyrics.status !== "synced" || lines.length === 0) return null;
  const at = lyricIndex(lines, elapsed * 1000);
  const text = (index: number) => {
    const line = lines[index]?.text;
    return line === undefined ? "" : line || "♪";
  };
  return (
    <div className="sb-radio-lyrics" aria-hidden>
      {shown === 3 && <p className="dim">{at > 0 ? text(at - 1) : ""}</p>}
      <p className="now">{at < 0 ? "♪" : text(at)}</p>
      {shown === 3 && <p className="dim">{text(at + 1)}</p>}
    </div>
  );
}

/** Play or stop the room through the shared radio player, the same one the header chip shows. */
function PlayButton({ room }: { room: string }) {
  const player = useRadioPlayer();
  const here = player.station === room && player.status !== "idle";
  return (
    // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup
    <button
      type="button"
      className="sb-btn sb-radio-play"
      aria-pressed={here}
      onClick={() =>
        player.status === "paused" && here ? radioPlayer.resume() : here ? radioPlayer.stop() : radioPlayer.play(room)
      }
    >
      {here
        ? player.status === "connecting"
          ? "Connecting…"
          : player.status === "paused"
            ? "Resume"
            : "Stop"
        : "Listen"}
    </button>
  );
}

/**
 * Now playing on a radio room: artwork, title, artist, progress and the synced lyric line. On
 * Home (`playable`) it also plays the room, signed in, through the shared player.
 */
export function RadioWidget({
  data,
  w,
  h,
  playable = false,
}: {
  data: RadioWidgetData;
  w: number;
  h: number;
  playable?: boolean;
}) {
  const now = useNow(250).getTime();
  useFeedNudge(data, now);
  const track = data.now_playing;
  const room = `${data.room.emoji ? `${data.room.emoji} ` : ""}${data.room.name}`;
  const big = w >= 2 && h >= 2;
  if (!track || data.off) {
    return (
      <div className="sb-tile sb-radio" data-big={big} data-idle>
        <span className="sb-lbl">{room}</span>
        <span className="sb-radio-idle" aria-hidden>
          <Radio strokeWidth={1.6} />
        </span>
        <p className="sb-muted">{data.off ? "The radio is off." : "Nothing playing right now."}</p>
        {playable && !data.off && <PlayButton room={data.room.id} />}
      </div>
    );
  }
  const elapsed = widgetElapsed(track, data.server_time, now);
  const percent = progressPercent(elapsed, track.duration_s);
  const station = track.track_id === null;
  return (
    <div className="sb-tile sb-radio" data-big={big} data-w={w} data-h={h}>
      <span className="sb-lbl">
        {room}
        {data.listeners > 0 ? ` · ${data.listeners} listening` : ""}
        {track.paused ? " · paused" : ""}
      </span>
      <div className="sb-radio-head">
        {track.artwork_url ? (
          <img className="art" src={track.artwork_url} alt="" />
        ) : (
          <span className="art art-empty" aria-hidden>
            <StationSign emoji={track.emoji} />
          </span>
        )}
        <div className="meta">
          <b className="title">{track.title}</b>
          <span className="artist">{track.channel ?? (station ? "Station" : "")}</span>
          {track.live ? (
            <span className="live">LIVE</span>
          ) : (
            <>
              <div className="bar" aria-hidden>
                <span style={{ width: `${percent}%` }} />
              </div>
              <span className="time">
                {clock(elapsed)}
                {track.duration_s === null ? "" : ` / ${clock(track.duration_s)}`}
              </span>
            </>
          )}
        </div>
      </div>
      {!track.live && (w >= 2 || h >= 2) && <Lyrics data={data} elapsed={elapsed} lines={big ? 3 : 1} />}
      {playable && <PlayButton room={data.room.id} />}
    </div>
  );
}

type RoomChoice = { id: string; name: string; emoji: string | null };

/** Rooms named in any radio tile of a feed: what a paired screen knows without a sign-in. */
function feedRooms(feed: StandbyFeed["tiles"] | null): RoomChoice[] {
  if (!feed) return [];
  const entries = [...Object.values(feed.landscape), ...Object.values(feed.portrait)];
  for (const entry of entries) {
    if (entry.status !== "ok") continue;
    const parsed = RadioWidgetData.safeParse(entry.data);
    if (parsed.success) return parsed.data.rooms;
  }
  return [];
}

/**
 * The board editor's room picker for a radio tile. Signed in, it lists the rooms you can see; on
 * a paired screen, the rooms its feed carries. With neither, a plain text box for a room id.
 */
export function RadioRoomField({
  value,
  onChange,
  feed,
  className,
}: {
  value: string;
  onChange: (room: string) => void;
  feed: StandbyFeed["tiles"] | null;
  className?: string;
}) {
  const { mode } = usePlazaLocation();
  const rooms = useQuery({ queryKey: ROOMS_KEY, queryFn: fetchRooms, enabled: mode === "app", staleTime: 60_000 });
  const choices: RoomChoice[] = rooms.data
    ? rooms.data.rooms
        // A 24/7 station has no queue or track for a display tile to show.
        .filter(({ station }) => station.kind !== "live")
        .map(({ station }) => ({ id: station.id, name: station.name, emoji: station.emoji }))
    : feedRooms(feed);
  if (choices.length === 0)
    return <Input className={className} value={value} onChange={(event) => onChange(event.target.value)} />;
  return (
    <Select value={value || SELECT_NONE} onValueChange={(next) => onChange(next === SELECT_NONE ? "" : next)}>
      <SelectTrigger className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {!choices.some((room) => room.id === value) && (
          <SelectItem value={value || SELECT_NONE}>{value} (closed)</SelectItem>
        )}
        {choices.map((room) => (
          <SelectItem key={room.id} value={room.id}>
            {room.emoji ? `${room.emoji} ` : ""}
            {room.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
