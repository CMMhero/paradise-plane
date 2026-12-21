import { shareViewerCap } from "@plaza/contracts";
import { Maximize, Minimize, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "../../components/ui/button";
import { Slider } from "../../components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { shareController, useShareLocal } from "./share";
import type { ViewerFailure } from "./share-peers";
import { shareRoom, useShare, useShareRefusal } from "./share-store";

/**
 * The shared screen itself, for the Share panel and the mini player: the presenter's picture as it
 * arrives (or your own preview while you present), fit or fill, full screen, and volume when the
 * presenter shares audio. Nothing is recorded; the stream only plays here.
 */

const VOLUME_KEY = "plaza.lobby.share.volume";

function readVolume(): { volume: number; muted: boolean } {
  try {
    const value = JSON.parse(window.localStorage.getItem(VOLUME_KEY) ?? "null") as {
      volume?: unknown;
      muted?: unknown;
    } | null;
    const volume = typeof value?.volume === "number" && Number.isFinite(value.volume) ? value.volume : 80;
    return { volume: Math.min(100, Math.max(0, Math.round(volume))), muted: value?.muted === true };
  } catch {
    return { volume: 80, muted: false };
  }
}
function writeVolume(prefs: { volume: number; muted: boolean }) {
  try {
    window.localStorage.setItem(VOLUME_KEY, JSON.stringify(prefs));
  } catch {
    // Only a convenience.
  }
}

/** Full screen for one element (the picture), where the browser allows it. */
function useElementFullscreen(ref: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const update = () => setActive(document.fullscreenElement !== null && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, [ref]);
  const supported = typeof document !== "undefined" && document.fullscreenEnabled === true;
  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await ref.current?.requestFullscreen();
    } catch {
      // Refused (no gesture, or not allowed in a frame): nothing to do.
    }
  };
  return { active, supported, toggle };
}

/** Why the picture did not come, in plain words (the operator's side is docs/screen-share.md). */
export const SHARE_FAILURE_TEXT: Record<ViewerFailure, string> = {
  no_offer:
    "Could not connect to the presenter: their browser is not answering. Try again, or ask them to share again.",
  blocked:
    "Could not connect to the presenter: the network blocks a direct link, and Plaza has no relay (TURN) server set up for that.",
  relay_blocked: "Could not connect to the presenter, even through the relay. A firewall may be blocking it.",
};

/** What the screen says instead of a picture, or null when it shows one. */
export function screenMessage(input: {
  presenting: boolean;
  live: boolean;
  paused: boolean;
  optedOut: boolean;
  full: boolean;
  /** How many may watch this screen (for the "full" message). */
  cap?: number;
  canWatch: boolean;
  status: "waiting" | "connecting" | "live" | "failed" | null;
  failure?: ViewerFailure | null;
  hasStream: boolean;
}): { text: string; retry?: boolean } | null {
  if (!input.live) return { text: "Nobody is sharing right now." };
  if (input.paused) return { text: input.presenting ? "Paused. Viewers see this message." : "The presenter paused." };
  if (input.presenting) return input.hasStream ? null : { text: "Starting…" };
  if (!input.canWatch) return { text: "This browser cannot show a shared screen." };
  if (input.optedOut) return { text: "You stopped watching." };
  if (input.full)
    return {
      text: `${input.cap ?? 8} people are watching already, the most one presenter can send to. You get the picture when someone stops watching.`,
    };
  if (input.status === "failed")
    return {
      text: input.failure
        ? SHARE_FAILURE_TEXT[input.failure]
        : "Could not connect to the presenter. A strict network may block it.",
      retry: true,
    };
  if (input.status === "live" && input.hasStream) return null;
  return { text: "Connecting to the presenter…" };
}

export function ShareScreen({ object, compact = false }: { object: string; compact?: boolean }) {
  const local = useShareLocal();
  const heard = useShare(object);
  const refusal = useShareRefusal();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [fit, setFit] = useState<"fit" | "fill">("fit");
  const [prefs, setPrefs] = useState(readVolume);
  const { active: full, toggle: toggleFull, supported: canFull } = useElementFullscreen(box);
  const state = heard?.state ?? null;
  const presenting = local.phase === "presenting" && local.sid === state?.sid;
  const stream = presenting ? local.localStream : (local.viewer?.stream ?? null);
  const audio = !presenting && (stream?.getAudioTracks().length ?? 0) > 0;
  const message = screenMessage({
    presenting,
    live: state?.sid != null,
    paused: state?.paused ?? false,
    optedOut: local.optedOut !== null && local.optedOut === state?.sid,
    full: refusal?.object === object && refusal.reason === "full" && !local.viewer,
    cap: shareViewerCap(shareRoom() ?? "", object),
    canWatch: shareController().canWatch(),
    status: local.viewer?.status ?? null,
    failure: local.viewer?.failure ?? null,
    hasStream: stream !== null,
  });

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (element.srcObject !== stream) element.srcObject = stream;
    if (stream) void element.play().catch(() => {});
  }, [stream, message]);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    // Your own preview is always silent; a viewer hears the presenter's audio at their volume.
    element.muted = presenting || prefs.muted;
    element.volume = prefs.volume / 100;
  }, [presenting, prefs]);

  const setVolume = (next: { volume: number; muted: boolean }) => {
    setPrefs(next);
    writeVolume(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={box}
        className={cn(
          "relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg bg-black",
          full && "aspect-auto h-full rounded-none",
        )}
      >
        <video
          ref={video}
          playsInline
          muted
          aria-label={presenting ? "Your shared screen" : `${state?.presenter_name ?? "The presenter"}'s screen`}
          className={cn("size-full", fit === "fit" ? "object-contain" : "object-cover", message && "invisible")}
        />
        {message && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-13 text-white/85">
            <p>{message.text}</p>
            {message.retry && (
              <Button size="sm" variant="secondary" onClick={() => shareController().retry()}>
                <RefreshCw aria-hidden /> Try again
              </Button>
            )}
          </div>
        )}
        {state?.sid && !state.paused && (
          <span className="absolute top-2 left-2 rounded bg-danger-primary px-1.5 py-0.5 text-11 font-semibold text-white">
            LIVE
          </span>
        )}
      </div>
      {!message && (
        <div className="flex flex-wrap items-center gap-2">
          {!compact && (
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              value={fit}
              onValueChange={(value) => value && setFit(value as "fit" | "fill")}
              aria-label="Picture size"
            >
              <ToggleGroupItem value="fit">Fit</ToggleGroupItem>
              <ToggleGroupItem value="fill">Fill</ToggleGroupItem>
            </ToggleGroup>
          )}
          {canFull && (
            <Hint label={full ? "Leave full screen" : "Open full screen"}>
              <Button
                size={compact ? "icon-xs" : "sm"}
                variant="outline"
                aria-label={full ? "Leave full screen" : "Open full screen"}
                onClick={() => void toggleFull()}
              >
                {full ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
                {!compact && (full ? "Leave full screen" : "Open full screen")}
              </Button>
            </Hint>
          )}
          {audio && (
            <div className="flex min-w-32 flex-1 items-center gap-2">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={prefs.muted ? "Unmute" : "Mute"}
                onClick={() => setVolume({ ...prefs, muted: !prefs.muted })}
              >
                {prefs.muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
              </Button>
              <Slider
                aria-label="Volume"
                min={0}
                max={100}
                step={5}
                value={[prefs.muted ? 0 : prefs.volume]}
                onValueChange={([value = 0]) => setVolume({ volume: value, muted: value === 0 })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
