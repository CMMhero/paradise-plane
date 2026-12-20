import { watchEmbedHost } from "@plaza/contracts";

/**
 * The YouTube IFrame Player API, loaded once, only when a Watch panel or the mini player first
 * needs it (never on page load). Only the part the TV uses is typed. The player is built from a
 * checked video id on the no-cookie host; no other URL ever goes into the frame.
 */

export const YT_API_URL = "https://www.youtube.com/iframe_api";

/** `getPlayerState()` values. */
export const YT_STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;

/** What the TV calls on a player; tests hand in a fake. */
export type PlayerLike = {
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  cueVideoById(options: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  destroy(): void;
};

type YtNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      host: string;
      videoId: string;
      width?: string;
      height?: string;
      playerVars: Record<string, string | number>;
      events: { onReady?: () => void; onStateChange?: (event: { data: number }) => void; onError?: () => void };
    },
  ) => PlayerLike;
};

declare global {
  interface Window {
    YT?: YtNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let loading: Promise<YtNamespace> | null = null;

/** Loads the API script once; resolves with `window.YT` when it is ready. A failed load can be tried again. */
export function loadYouTubeApi(doc: Document = document, win: Window = window): Promise<YtNamespace> {
  if (win.YT?.Player) return Promise.resolve(win.YT);
  loading ??= new Promise<YtNamespace>((resolve, reject) => {
    const before = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      before?.();
      if (win.YT?.Player) resolve(win.YT);
      else reject(new Error("youtube_api"));
    };
    const script = doc.createElement("script");
    script.src = YT_API_URL;
    script.async = true;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("youtube_api"));
    };
    doc.head.appendChild(script);
  });
  return loading;
}

/**
 * A player for `videoId` inside `element`. `rel=0` keeps suggestions to the same channel,
 * `playsinline` keeps phones from going full screen, and nothing autoplays: the TV asks to play
 * and shows "Click to join" if the browser says no.
 */
export function createYouTubePlayer(
  yt: YtNamespace,
  element: HTMLElement,
  videoId: string,
  events: { onReady: () => void; onStateChange: (state: number) => void; onError: () => void },
): PlayerLike {
  return new yt.Player(element, {
    host: watchEmbedHost,
    videoId,
    width: "100%",
    height: "100%",
    playerVars: {
      rel: 0,
      playsinline: 1,
      modestbranding: 1,
      controls: 1,
      autoplay: 0,
      origin: window.location.origin,
    },
    events: {
      onReady: events.onReady,
      onStateChange: (event) => events.onStateChange(event.data),
      onError: events.onError,
    },
  });
}

/** For tests. */
export const resetYouTubeApi = () => {
  loading = null;
};
