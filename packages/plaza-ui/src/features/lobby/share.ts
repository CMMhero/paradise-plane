import {
  chunkSignal,
  createSignalJoiner,
  DEFAULT_STUN_URLS,
  LobbyIce,
  SHARE_FRAME_RATE,
  shareScreenDef,
  shareViewerCap,
  type LobbyShareSignalEvent,
  type ShareQuality,
  type ShareRefusal,
  type ShareSignalType,
} from "@plaza/contracts";
import { useSyncExternalStore } from "react";
import { apiJson } from "../common/http";
import {
  createPresenterPeers,
  createViewerPeer,
  type PeerFactory,
  type PresenterPeers,
  type Scheduler,
  type ViewerFailure,
  type ViewerPeer,
  type ViewerStatus,
} from "./share-peers";
import {
  allShares,
  lastShareRefusal,
  onShareSignal,
  shareOf,
  shareRoom,
  shareYou,
  subscribeShare,
} from "./share-store";
import { sendPlay } from "./world-play";

/**
 * The browser's half of the meeting room screen share (lobby-share.ts): one controller per tab,
 * outside React, so a share keeps going while the panel is closed and walking out of the room ends
 * it. It reads the server's state from share-store.ts and reacts:
 *
 * - Presenting: an explicit click, then the browser's own picker (`getDisplayMedia`), then
 *   `share_start`. Once the server names you presenter, every viewer it lists gets a connection.
 *   The share ends when the track ends (the browser's own Stop), you press Stop, the server says
 *   it ended (a moderator, a mute, a take-over) or you leave the room.
 * - Take over: you pick your screen first, then ask; the presenter's yes hands the share to you
 *   at once, a no (or 30 s) ends your capture.
 * - Watching: everyone in the room watches by default (so the wall shows the picture), up to the
 *   screen's viewer cap (`shareViewerCap`), unless they press "Stop watching" for this share.
 *   Someone turned away as "full" asks again when a seat frees.
 * - Connecting: the viewer's connection is made once the ICE servers are known. Signals from the
 *   presenter that land before that (the offer often does, on the first share of a tab) are kept
 *   and handed over in order, never dropped. The ICE fetch gives up after `ICE_TIMEOUT_MS` and
 *   uses the default STUN server. A connection that does not come up asks again and then says
 *   why (share-peers.ts), so the panel never shows "Connecting" for ever.
 *
 * No recording happens here; nothing here logs signals.
 */

export type ShareErrorCode =
  | "unsupported"
  | "denied"
  | "failed"
  | "ended"
  | "stopped"
  | "declined"
  | "muted"
  | ShareRefusal;

export type ShareLocal = {
  /** `picking`: the browser's picker is open; `starting`: waiting for the server; `asking`: a take-over ask is out. */
  phase: "idle" | "picking" | "starting" | "presenting" | "asking";
  object: string | null;
  sid: string | null;
  /** Your own capture while you present (for your preview); never sent anywhere but to the viewers. */
  localStream: MediaStream | null;
  paused: boolean;
  quality: ShareQuality;
  hasAudio: boolean;
  /** `failure`: why the connection gave up (with `failed`), for the panel to say plainly. */
  viewer: { sid: string; status: ViewerStatus; failure: ViewerFailure | null; stream: MediaStream | null } | null;
  /** You pressed "Stop watching" for this share. */
  optedOut: string | null;
  error: ShareErrorCode | null;
};

export type ShareDeps = {
  send: (data: unknown) => void;
  getDisplayMedia: ((constraints: DisplayMediaStreamOptions) => Promise<MediaStream>) | null;
  createPeer: PeerFactory | null;
  fetchIce: () => Promise<RTCIceServer[]>;
  scheduler?: Scheduler;
  now?: () => number;
};

/** A full screen is asked again at most this often, and only after a seat freed. */
export const WATCH_RETRY_MS = 2_000;
/** How long `share_start` may go unanswered before the capture is dropped. */
export const START_TIMEOUT_MS = 8_000;
/** How long `GET /api/lobby/ice` may take before the default STUN server is used instead. */
export const ICE_TIMEOUT_MS = 5_000;
/** Signals kept for a viewer connection still waiting for its ICE servers. */
const PENDING_SIGNALS = 64;
/** Signal parts sent at once, then per second (under the server's own limit). */
const PACE_BURST = 24;
const PACE_PER_S = 8;

const initial: ShareLocal = {
  phase: "idle",
  object: null,
  sid: null,
  localStream: null,
  paused: false,
  quality: "auto",
  hasAudio: false,
  viewer: null,
  optedOut: null,
  error: null,
};

const defaultScheduler: Scheduler = {
  schedule: (fn, ms) => setTimeout(fn, ms),
  cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Sends at most `PACE_BURST` at once and `PACE_PER_S` a second after, in order. */
function createPacer(send: (data: unknown) => void, scheduler: Scheduler, now: () => number) {
  const queue: unknown[] = [];
  let tokens = PACE_BURST;
  let last = now();
  let timer: unknown = null;
  const drain = () => {
    timer = null;
    const at = now();
    tokens = Math.min(PACE_BURST, tokens + ((at - last) / 1000) * PACE_PER_S);
    last = at;
    while (queue.length > 0 && tokens >= 1) {
      tokens -= 1;
      send(queue.shift());
    }
    if (queue.length > 0) timer = scheduler.schedule(drain, Math.ceil(1000 / PACE_PER_S));
  };
  return {
    push(data: unknown) {
      queue.push(data);
      if (timer === null) drain();
    },
    clear() {
      queue.length = 0;
      if (timer !== null) scheduler.cancel(timer);
      timer = null;
    },
  };
}

export type ShareController = ReturnType<typeof createShareController>;

export function createShareController(deps: ShareDeps) {
  const scheduler = deps.scheduler ?? defaultScheduler;
  const now = deps.now ?? Date.now;
  const pacer = createPacer(deps.send, scheduler, now);
  const joiner = createSignalJoiner();
  let local: ShareLocal = initial;
  let peers: PresenterPeers | null = null;
  let viewer: ViewerPeer | null = null;
  /** The room the capture was started in. */
  let localRoom: string | null = null;
  let startTimer: unknown = null;
  /** The share id a take-over ask was sent for, and whether the server has shown it yet. */
  let ask: { sid: string; seen: boolean } | null = null;
  /**
   * The share we asked to watch, and when. Asked once per share; only a "full" refusal is asked
   * again, once a seat has freed and `WATCH_RETRY_MS` has passed.
   */
  let watchAsked: string | null = null;
  let watchAskedAt = 0;
  let iceServers: RTCIceServer[] | null = null;
  let iceLoading: Promise<RTCIceServer[]> | null = null;
  /** Signals from the presenter that came before the viewer connection was made (it waits for ICE servers). */
  let pending: {
    sid: string;
    presenter: string;
    signals: { type: ShareSignalType; data: string; conn?: number }[];
  } | null = null;
  let msg = 0;
  /** When the last start or take-over ask went out (refusals older than that are not ours). */
  let startedAt = 0;
  /** The share on the screen when we pressed start (one we just stopped, still in the store): not ours. */
  let staleSid: string | null = null;
  const listeners = new Set<() => void>();

  const set = (patch: Partial<ShareLocal>) => {
    local = { ...local, ...patch };
    for (const listener of listeners) listener();
  };

  /** The ICE servers: fetched once (callers share the request), the default STUN server if it fails or hangs. */
  function ice(): Promise<RTCIceServer[]> {
    if (iceServers) return Promise.resolve(iceServers);
    if (iceLoading) return iceLoading;
    const loading = new Promise<RTCIceServer[]>((resolve) => {
      let done = false;
      const finish = (servers: RTCIceServer[]) => {
        if (done) return;
        done = true;
        scheduler.cancel(timer);
        iceLoading = null;
        resolve(servers);
      };
      const fallback = (): RTCIceServer[] => [{ urls: [...DEFAULT_STUN_URLS] }];
      const timer = scheduler.schedule(() => finish(fallback()), ICE_TIMEOUT_MS);
      deps.fetchIce().then(
        (servers) => {
          // Kept even when it came too late for this connection: the next one uses it.
          iceServers = servers;
          finish(servers);
        },
        // Not cached: the next connection asks again.
        () => finish(fallback()),
      );
    });
    iceLoading = loading;
    return loading;
  }

  function signal(object: string, sid: string, to: string, type: ShareSignalType, data: string, conn?: number) {
    const parts = chunkSignal(data);
    if (!parts) return;
    msg = (msg + 1) % 2 ** 31;
    const tag = conn === undefined ? {} : { conn };
    parts.forEach((part, index) =>
      pacer.push({
        kind: "share_signal",
        object,
        sid,
        to,
        type,
        msg,
        part: index,
        parts: parts.length,
        data: part,
        ...tag,
      }),
    );
  }

  function stopTracks(stream: MediaStream | null) {
    for (const track of stream?.getTracks() ?? []) {
      track.onended = null;
      track.stop();
    }
  }

  /** Ends everything about presenting here (the server is told by the caller when it should be). */
  function endLocal(error: ShareErrorCode | null) {
    if (startTimer !== null) scheduler.cancel(startTimer);
    startTimer = null;
    peers?.close();
    peers = null;
    stopTracks(local.localStream);
    ask = null;
    localRoom = null;
    set({ phase: "idle", object: null, sid: null, localStream: null, paused: false, hasAudio: false, error });
  }

  async function capture(): Promise<MediaStream | null> {
    if (!deps.getDisplayMedia || !deps.createPeer) {
      set({ error: "unsupported" });
      return null;
    }
    set({ phase: "picking", error: null });
    try {
      const stream = await deps.getDisplayMedia({
        video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: SHARE_FRAME_RATE } },
        // System or tab audio, when the browser offers it; nothing breaks without it.
        audio: true,
      });
      const video = stream.getVideoTracks()[0];
      if (!video) {
        stopTracks(stream);
        set({ phase: "idle", error: "failed" });
        return null;
      }
      // Slides and text: keep detail rather than motion.
      video.contentHint = "detail";
      // The browser's own "Stop sharing" ends the share.
      video.onended = () => controller.stop();
      return stream;
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      set({ phase: "idle", error: name === "NotAllowedError" || name === "AbortError" ? "denied" : "failed" });
      return null;
    }
  }

  async function becomePresenter(object: string, sid: string) {
    if (startTimer !== null) scheduler.cancel(startTimer);
    startTimer = null;
    ask = null;
    const stream = local.localStream;
    if (!stream) return;
    set({ phase: "presenting", object, sid });
    const servers = await ice();
    if (local.sid !== sid || !deps.createPeer) return;
    peers = createPresenterPeers({
      createPeer: deps.createPeer,
      iceServers: servers,
      stream,
      quality: local.quality,
      autoBitrate: shareScreenDef(localRoom ?? shareRoom() ?? "", object)?.autoBitrate,
      send: (to, type, data, conn) => signal(object, sid, to, type, data, conn),
      scheduler,
      now,
      onChange: () => set({}),
    });
    reconcile();
  }

  function closeViewer() {
    viewer?.close();
    viewer = null;
    pending = null;
    joiner.clear();
    if (local.viewer) set({ viewer: null });
  }

  async function openViewer(object: string, sid: string, presenter: string) {
    if (!deps.createPeer) return;
    set({ viewer: { sid, status: "waiting", failure: null, stream: null } });
    // From here the presenter's signals are kept until the connection exists.
    pending = { sid, presenter, signals: [] };
    const servers = await ice();
    if (local.viewer?.sid !== sid || viewer || pending?.sid !== sid) return;
    const early = pending.signals;
    pending = null;
    const peer = createViewerPeer({
      createPeer: deps.createPeer,
      iceServers: servers,
      presenter,
      send: (to, type, data, conn) => signal(object, sid, to, type, data, conn),
      scheduler,
      onStream: (stream) => local.viewer?.sid === sid && set({ viewer: { ...local.viewer, stream } }),
      onStatus: (status, failure) => local.viewer?.sid === sid && set({ viewer: { ...local.viewer, status, failure } }),
    });
    viewer = peer;
    if (local.quality !== "auto") peer.setQuality(local.quality);
    // In the order they came: the offer first, then its candidates.
    for (const held of early) void peer.onSignal(held.type, held.data, held.conn);
  }

  /** Brings the connections in line with the server's state. Runs on every store change. */
  function reconcile() {
    const room = shareRoom();
    const me = shareYou();
    const refusal = lastShareRefusal();

    // Presenting, starting or asking.
    if (local.phase === "starting" || local.phase === "presenting" || local.phase === "asking") {
      const object = local.object!;
      const heard = shareOf(object)?.state ?? null;
      if (room !== localRoom) return endLocal(null);
      if (local.phase === "starting") {
        if (heard?.presenter === me && heard.sid && heard.sid !== staleSid) void becomePresenter(object, heard.sid);
        else if (refusal && refusal.object === object && refusal.at >= startedAt) endLocal(refusal.reason);
      } else if (local.phase === "presenting") {
        if (!heard || heard.sid !== local.sid) endLocal(heard ? "ended" : "stopped");
        else {
          peers?.sync(heard.viewers);
          peers?.setPaused(heard.paused);
        }
      } else if (ask) {
        if (heard?.presenter === me && heard.sid) void becomePresenter(object, heard.sid);
        else if (!heard || heard.sid !== ask.sid) endLocal("ended");
        else if (heard.request?.by === me) ask.seen = true;
        else if (ask.seen) endLocal("declined");
        else if (refusal && refusal.object === object && refusal.at >= startedAt) endLocal(refusal.reason);
      }
    }

    // Watching whatever someone else presents in this room.
    const heard = allShares()[0]?.state ?? null;
    const presentingHere = local.phase === "presenting" && heard?.sid === local.sid;
    if (!heard || !heard.sid || !heard.presenter || heard.presenter === me || presentingHere || !me) {
      closeViewer();
      return;
    }
    // Fetch the ICE servers now, while the watch ask travels, so the offer finds a connection ready.
    if (deps.createPeer && local.optedOut !== heard.sid) void ice();
    if (local.viewer && local.viewer.sid !== heard.sid) closeViewer();
    if (local.optedOut === heard.sid) return closeViewer();
    if (!heard.viewers.includes(me)) {
      if (local.viewer) closeViewer();
      const turnedAway =
        watchAsked === heard.sid &&
        refusal?.object === heard.object &&
        refusal.reason === "full" &&
        refusal.at >= watchAskedAt;
      // A seat freed since the screen was full: ask once more (the server judges the race).
      if (
        turnedAway &&
        heard.viewers.length < shareViewerCap(room ?? "", heard.object) &&
        now() - watchAskedAt >= WATCH_RETRY_MS
      )
        watchAsked = null;
      if (watchAsked !== heard.sid) {
        watchAsked = heard.sid;
        watchAskedAt = now();
        deps.send({ kind: "share_watch", object: heard.object, sid: heard.sid, on: true });
      }
      return;
    }
    if (!local.viewer) void openViewer(heard.object, heard.sid, heard.presenter);
  }

  function onSignal(event: LobbyShareSignalEvent) {
    const data = joiner.push(event);
    if (data === null) return;
    if (local.phase === "presenting" && event.sid === local.sid) {
      void peers?.onSignal(event.from, event.type, data, event.conn);
      return;
    }
    if (local.viewer?.sid !== event.sid) return;
    if (viewer) {
      if (viewer.presenter === event.from) void viewer.onSignal(event.type, data, event.conn);
    } else if (
      pending?.sid === event.sid &&
      pending.presenter === event.from &&
      pending.signals.length < PENDING_SIGNALS
    ) {
      pending.signals.push({ type: event.type, data, ...(event.conn === undefined ? {} : { conn: event.conn }) });
    }
  }

  const offStore = subscribeShare(reconcile);
  const offSignal = onShareSignal(onSignal);

  const controller = {
    get local() {
      return local;
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Whether this browser can share at all (phones cannot) and can watch. */
    canPresent: () => deps.getDisplayMedia !== null && deps.createPeer !== null,
    canWatch: () => deps.createPeer !== null,
    /** Start presenting on `object`: call it inside the click (the picker needs the gesture). */
    async start(object: string) {
      if (local.phase !== "idle") return;
      const stream = await capture();
      if (!stream) return;
      localRoom = shareRoom();
      startedAt = now();
      staleSid = shareOf(object)?.state.sid ?? null;
      set({ phase: "starting", object, localStream: stream, hasAudio: stream.getAudioTracks().length > 0 });
      deps.send({ kind: "share_start", object });
      startTimer = scheduler.schedule(() => {
        startTimer = null;
        if (local.phase === "starting") endLocal("failed");
      }, START_TIMEOUT_MS);
      reconcile();
    },
    /** Pick your screen, then ask the presenter to hand over share `sid`. */
    async takeOver(object: string, sid: string) {
      if (local.phase !== "idle") return;
      const stream = await capture();
      if (!stream) return;
      localRoom = shareRoom();
      startedAt = now();
      ask = { sid, seen: false };
      set({ phase: "asking", object, localStream: stream, hasAudio: stream.getAudioTracks().length > 0 });
      deps.send({ kind: "share_takeover", object, sid, on: true });
      reconcile();
    },
    cancelAsk() {
      if (local.phase !== "asking" || !ask || !local.object) return;
      deps.send({ kind: "share_takeover", object: local.object, sid: ask.sid, on: false });
      endLocal(null);
    },
    /** Stop your own share. */
    stop() {
      if (local.object && local.sid && local.phase === "presenting")
        deps.send({ kind: "share_stop", object: local.object, sid: local.sid });
      else if (local.phase === "asking") return controller.cancelAsk();
      if (local.phase !== "idle") endLocal(null);
    },
    /** A moderator stops whoever presents. */
    stopShare(object: string, sid: string) {
      deps.send({ kind: "share_stop", object, sid });
    },
    pause(paused: boolean) {
      if (local.phase !== "presenting" || !local.object || !local.sid) return;
      set({ paused });
      peers?.setPaused(paused);
      deps.send({ kind: "share_pause", object: local.object, sid: local.sid, paused });
    },
    /** The presenter answers a take-over ask. */
    answer(accept: boolean) {
      if (local.phase !== "presenting" || !local.object || !local.sid) return;
      deps.send({ kind: "share_handover", object: local.object, sid: local.sid, accept });
    },
    setQuality(quality: ShareQuality) {
      set({ quality });
      peers?.setQuality(quality);
      viewer?.setQuality(quality);
    },
    stopWatching() {
      const heard = allShares()[0]?.state;
      if (!heard?.sid) return;
      set({ optedOut: heard.sid });
      deps.send({ kind: "share_watch", object: heard.object, sid: heard.sid, on: false });
      closeViewer();
    },
    watchAgain() {
      watchAsked = null;
      set({ optedOut: null });
      reconcile();
    },
    retry() {
      viewer?.retry();
    },
    clearError() {
      if (local.error) set({ error: null });
    },
    /** The tab is going away: stop capturing at once (the socket closing ends the share on the server). */
    unload() {
      stopTracks(local.localStream);
      peers?.close();
      viewer?.close();
    },
    dispose() {
      offStore();
      offSignal();
      pacer.clear();
      endLocal(null);
      closeViewer();
    },
  };
  // The store may already hold a share (the controller is made on first use): act on it now.
  reconcile();
  return controller;
}

let instance: ShareController | null = null;

/** The tab's controller, made on first use with the real browser. */
export function shareController(): ShareController {
  if (instance) return instance;
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  const Peer = typeof RTCPeerConnection === "undefined" ? null : RTCPeerConnection;
  instance = createShareController({
    send: sendPlay,
    getDisplayMedia: media?.getDisplayMedia ? (constraints) => media.getDisplayMedia(constraints) : null,
    createPeer: Peer ? (config) => new Peer(config) : null,
    fetchIce: async () => (await apiJson(LobbyIce, "/lobby/ice")).ice_servers,
  });
  if (typeof window !== "undefined") window.addEventListener("pagehide", () => instance?.unload());
  return instance;
}

export const useShareLocal = (): ShareLocal => {
  const controller = shareController();
  return useSyncExternalStore(controller.subscribe, () => controller.local);
};

const NOTICE_KEY = "plaza.lobby.share.notice";
let noticeSeen = false;
/** The privacy notice is shown once per device before the first share. */
export function hasSeenShareNotice(): boolean {
  if (noticeSeen) return true;
  try {
    return window.localStorage.getItem(NOTICE_KEY) === "yes";
  } catch {
    return false;
  }
}
export function markShareNoticeSeen(): void {
  noticeSeen = true;
  try {
    window.localStorage.setItem(NOTICE_KEY, "yes");
  } catch {
    // Private window: asked again next visit.
  }
}
