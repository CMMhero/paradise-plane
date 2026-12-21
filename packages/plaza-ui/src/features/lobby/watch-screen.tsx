import { Play, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { Slider } from "../../components/ui/slider";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { useNow } from "../common/use-now";
import { useLobbyView } from "./use-lobby-session";
import { foundFeat, sendPlay } from "./world-play";
import { subscribeWatch, useWatch, watchOf } from "./watch-store";
import { createWatchEngine, roomTarget, type EngineView, type WatchEngine } from "./watch-sync";
import { createYouTubePlayer, loadYouTubeApi, type PlayerLike } from "./youtube-api";

/**
 * The video itself, for the Watch panel and the docked mini player. Joining loads YouTube, so the
 * first time on this device it asks first ("This loads YouTube. Continue?"), remembered in
 * localStorage. While mounted with something on, you count as watching (`watch_join`); unmounting
 * (closing the panel or the mini player, changing room) destroys the player, so no sound is left
 * behind. Volume and mute are yours alone and kept on this device.
 */

const CONSENT_KEY = "plaza.lobby.watch.consent";
const VOLUME_KEY = "plaza.lobby.watch.volume";
/** A missing `watch_join` (after a reconnect) is sent again at most this often. */
const REJOIN_MS = 5_000;

const memory = new Map<string, string>();
function readKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}
function writeKey(key: string, value: string) {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private windows: remembered for this visit only.
  }
}

export const hasWatchConsent = () => readKey(CONSENT_KEY) === "yes";
export const giveWatchConsent = () => writeKey(CONSENT_KEY, "yes");

export type VolumePrefs = { volume: number; muted: boolean };
export function readVolume(): VolumePrefs {
  try {
    const value = JSON.parse(readKey(VOLUME_KEY) ?? "null") as Partial<VolumePrefs> | null;
    const volume = typeof value?.volume === "number" && Number.isFinite(value.volume) ? value.volume : 80;
    return { volume: Math.min(100, Math.max(0, Math.round(volume))), muted: value?.muted === true };
  } catch {
    return { volume: 80, muted: false };
  }
}
const writeVolume = (prefs: VolumePrefs) => writeKey(VOLUME_KEY, JSON.stringify(prefs));

const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h > 0 ? 2 : 1, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

type Props = {
  object: string;
  /** The mini player: smaller, no seek bar. */
  compact?: boolean;
  /** Whoever added what is on, or a moderator: shows the seek bar. */
  canControl?: boolean;
};

export function WatchScreen({ object, compact = false, canControl = false }: Props) {
  const heard = useWatch(object);
  const [consent, setConsent] = useState(hasWatchConsent);
  if (!heard?.state.current)
    return compact ? null : (
      <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed bg-layer-1 p-4 text-center text-13 text-secondary">
        Nothing is on. Paste a YouTube link below to start a video for the room.
      </div>
    );
  if (!consent)
    return (
      <div
        className={cn(
          "flex flex-col items-start gap-2 rounded-lg border bg-layer-1 p-3 text-13",
          compact ? "text-12" : "text-13",
        )}
      >
        <p className="font-medium">This loads YouTube. Continue?</p>
        <p className="text-secondary">
          The video plays from YouTube (its privacy-enhanced youtube-nocookie.com player). YouTube can still set cookies
          and see that you watched. Nothing loads until you continue.
        </p>
        <Button
          size="sm"
          onClick={() => {
            giveWatchConsent();
            setConsent(true);
          }}
        >
          Continue
        </Button>
      </div>
    );
  return <Player object={object} compact={compact} canControl={canControl} />;
}

function Player({ object, compact, canControl }: Required<Props>) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WatchEngine | null>(null);
  const [view, setView] = useState<EngineView>({ blocked: false, detached: false, duration: 0 });
  const [failed, setFailed] = useState(false);
  const [prefs, setPrefs] = useState(readVolume);
  const prefsRef = useRef(prefs);
  const { you } = useLobbyView();
  const youRef = useRef(you);
  useEffect(() => {
    prefsRef.current = prefs;
    youRef.current = you;
  });

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    let player: PlayerLike | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let joinedAt = Date.now();
    const target = () => roomTarget(watchOf(object), Date.now());
    sendPlay({ kind: "watch_join", object, on: true });

    const off = subscribeWatch(() => {
      engineRef.current?.sync(target());
      // After a reconnect the server no longer counts you: say so again (throttled).
      const state = watchOf(object)?.state;
      const me = youRef.current;
      if (state && me && !state.watchers.includes(me) && Date.now() - joinedAt > REJOIN_MS) {
        joinedAt = Date.now();
        sendPlay({ kind: "watch_join", object, on: true });
      }
    });

    loadYouTubeApi()
      .then((yt) => {
        const first = target();
        if (cancelled || !host || !first) return;
        // The API swaps this element for its iframe; React never touches it.
        const mount = document.createElement("div");
        host.replaceChildren(mount);
        const created = createYouTubePlayer(yt, mount, first.id, {
          onReady: () => {
            if (cancelled) return;
            engine.ready();
            engine.setVolume(prefsRef.current.volume, prefsRef.current.muted);
            engine.sync(target());
          },
          onStateChange: (state) => engine.stateChanged(state),
          onError: () => setFailed(true),
        });
        player = created;
        const engine = createWatchEngine({
          player: created,
          now: Date.now,
          onView: (next) => !cancelled && setView(next),
          onEnded: (uid, duration) => {
            sendPlay({ kind: "watch_control", object, uid, action: "ended", position: Math.floor(duration) });
            // Seen to the end with company: someone else has it open too.
            if ((watchOf(object)?.state.watchers.length ?? 0) >= 2) foundFeat("watch-party");
          },
        });
        engineRef.current = engine;
        timer = setInterval(() => engine.sync(target()), 1_000);
      })
      .catch(() => !cancelled && setFailed(true));

    return () => {
      cancelled = true;
      off();
      if (timer) clearInterval(timer);
      engineRef.current = null;
      try {
        player?.destroy();
      } catch {
        // Already gone with its frame.
      }
      host?.replaceChildren();
      sendPlay({ kind: "watch_join", object, on: false });
    };
  }, [object]);

  const changeVolume = (next: VolumePrefs) => {
    setPrefs(next);
    writeVolume(next);
    engineRef.current?.setVolume(next.volume, next.muted);
  };
  const heard = useWatch(object);
  const now = useNow(1_000).getTime();
  const target = roomTarget(heard, now);
  const current = heard?.state.current;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
        <div ref={hostRef} className="absolute inset-0 [&_iframe]:size-full" />
        {failed && (
          <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-13 text-white">
            YouTube could not be loaded here. It may be blocked on this network, or the video does not allow embedding.
          </div>
        )}
        {view.blocked && !failed && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
            <Button onClick={() => engineRef.current?.join(roomTarget(watchOf(object), Date.now()))}>
              <Play aria-hidden /> Click to join the video
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Hint label={prefs.muted ? "Unmute (only for you)" : "Mute (only for you)"}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={prefs.muted ? "Unmute" : "Mute"}
            aria-pressed={prefs.muted}
            onClick={() => changeVolume({ ...prefs, muted: !prefs.muted })}
          >
            {prefs.muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
          </Button>
        </Hint>
        <Slider
          className={compact ? "w-20" : "w-28"}
          aria-label="Your volume"
          min={0}
          max={100}
          value={[prefs.volume]}
          onValueChange={([volume = prefs.volume]) => changeVolume({ volume, muted: false })}
        />
        {view.detached && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => engineRef.current?.syncToRoom(roomTarget(watchOf(object), Date.now()))}
          >
            <RefreshCw aria-hidden /> Sync to room
          </Button>
        )}
      </div>
      {canControl && !compact && current && view.duration > 0 && target && (
        <div className="flex items-center gap-2 text-12 text-secondary tabular-nums">
          <span>{clock(target.position)}</span>
          <Slider
            aria-label="Seek for the room"
            min={0}
            max={Math.floor(view.duration)}
            step={1}
            value={[Math.min(Math.floor(view.duration), Math.floor(target.position))]}
            onValueCommit={([position = 0]) =>
              sendPlay({ kind: "watch_control", object, uid: current.uid, action: "seek", position })
            }
          />
          <span>{clock(view.duration)}</span>
        </div>
      )}
    </div>
  );
}
