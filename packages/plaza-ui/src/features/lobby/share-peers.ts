import {
  SHARE_FRAME_RATE,
  SHARE_SIGNAL_CHUNK,
  shareBitrate,
  shareScale,
  ShareQuality,
  type ShareSignalType,
} from "@plaza/contracts";

/**
 * The WebRTC side of the meeting room screen share (lobby-share.ts), kept free of React and of the
 * lobby socket so it can be tested with a fake `RTCPeerConnection`.
 *
 * Mesh: the presenter holds one connection per viewer (`createPresenterPeers`) and always makes
 * the offer, so two sides never offer at once. A viewer (`createViewerPeer`) only answers. ICE
 * candidates are batched for `CANDIDATE_BATCH_MS` and travel as one `candidates` signal; candidates
 * that arrive before the remote description is set are queued and added right after it.
 *
 * Every offer carries a connection number (`conn`); the answer, candidates and `bye` carry it
 * back. A signal for a connection that was rebuilt since is dropped, so an answer that crossed a
 * rebuild never lands on the new connection.
 *
 * Recovery. The presenter rebuilds a connection that fails, or stays `disconnected` for
 * `DISCONNECT_GRACE_MS` (a fresh connection is a full ICE restart), once; the budget refills when a
 * connection gets through. After that the viewer hears `bye`. The viewer runs a watchdog: no offer
 * within `OFFER_WAIT_MS`, or no picture within `CONNECT_TIMEOUT_MS` of an offer, and it asks for a
 * fresh one (`restart`), `VIEWER_RESTARTS` times, then stops with a reason (`ViewerFailure`)
 * instead of showing "Connecting" for ever. The presenter ignores a `restart` that crossed its own
 * unanswered offer younger than `OFFER_STALE_MS`, so a slow, paced offer does not start a storm.
 *
 * Nothing here logs: SDP and candidates carry addresses.
 */

export type PeerFactory = (config: RTCConfiguration) => RTCPeerConnection;
/** Sends one signal (the caller splits it into parts), tagged with its connection number. */
export type SignalOut = (to: string, type: ShareSignalType, data: string, conn?: number) => void;
export type Scheduler = {
  schedule: (fn: () => void, ms: number) => unknown;
  cancel: (handle: unknown) => void;
};

export const CANDIDATE_BATCH_MS = 150;
/** Rebuilds of a failed connection before giving up on that viewer (refilled once one connects). */
export const SHARE_RETRIES = 1;
/** A connection `disconnected` this long is rebuilt (most come back by themselves within seconds). */
export const DISCONNECT_GRACE_MS = 5_000;
/** A viewer with no offer this long after it was listed (or asked again) asks for one. */
export const OFFER_WAIT_MS = 6_000;
/** A viewer with an offer but no picture this long asks for a fresh connection. */
export const CONNECT_TIMEOUT_MS = 15_000;
/** Times a viewer asks again by itself before it shows why it could not connect. */
export const VIEWER_RESTARTS = 2;
/** A presenter's unanswered offer younger than this may still be on its way: a crossing `restart` is ignored. */
export const OFFER_STALE_MS = 10_000;

/** Why a viewer gave up: no offer ever came, or the network path never opened (with or without a TURN relay). */
export type ViewerFailure = "no_offer" | "blocked" | "relay_blocked";

/** Whether the ICE servers include a TURN relay. */
export const hasRelay = (servers: readonly RTCIceServer[]) =>
  servers.some((server) =>
    (Array.isArray(server.urls) ? server.urls : [server.urls]).some((url) => /^turns?:/i.test(url)),
  );

const defaultScheduler: Scheduler = {
  schedule: (fn, ms) => setTimeout(fn, ms),
  cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Candidates as JSON arrays, each under a signal part. */
export function packCandidates(candidates: readonly RTCIceCandidateInit[]): string[] {
  const out: string[] = [];
  let run: RTCIceCandidateInit[] = [];
  for (const candidate of candidates) {
    const next = [...run, candidate];
    if (run.length > 0 && JSON.stringify(next).length > SHARE_SIGNAL_CHUNK) {
      out.push(JSON.stringify(run));
      run = [candidate];
    } else run = next;
  }
  if (run.length > 0) out.push(JSON.stringify(run));
  return out.filter((text) => text.length <= SHARE_SIGNAL_CHUNK);
}

/** A `candidates` signal's contents, or [] when it is not a list of candidates. */
export function unpackCandidates(data: string): RTCIceCandidateInit[] {
  try {
    const value: unknown = JSON.parse(data);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (item): item is RTCIceCandidateInit =>
        typeof item === "object" && item !== null && typeof (item as { candidate?: unknown }).candidate === "string",
    );
  } catch {
    return [];
  }
}

/** Batches a connection's local candidates and sends them as `candidates` signals. */
function candidateBatcher(send: (data: string) => void, scheduler: Scheduler) {
  let pending: RTCIceCandidateInit[] = [];
  let timer: unknown = null;
  const flush = () => {
    if (timer !== null) scheduler.cancel(timer);
    timer = null;
    const batch = pending;
    pending = [];
    for (const data of packCandidates(batch)) send(data);
  };
  return {
    add(candidate: RTCIceCandidate | null) {
      // Null: gathering finished, send what is left now.
      if (!candidate) return flush();
      pending.push(candidate.toJSON());
      if (timer === null) timer = scheduler.schedule(flush, CANDIDATE_BATCH_MS);
    },
    stop() {
      if (timer !== null) scheduler.cancel(timer);
      timer = null;
      pending = [];
    },
  };
}

/** Adds remote candidates once the remote description is set, queueing the early ones. */
function candidateQueue(pc: RTCPeerConnection) {
  let queued: RTCIceCandidateInit[] = [];
  const add = (candidate: RTCIceCandidateInit) => pc.addIceCandidate(candidate).catch(() => {});
  return {
    push(candidates: readonly RTCIceCandidateInit[]) {
      if (pc.remoteDescription) for (const candidate of candidates) void add(candidate);
      else queued.push(...candidates);
    },
    /** Call right after `setRemoteDescription`. */
    drain() {
      const ready = queued;
      queued = [];
      for (const candidate of ready) void add(candidate);
    },
    get size() {
      return queued.length;
    },
  };
}

export type PresenterPeerState = "connecting" | "live" | "failed";

type PresenterPeer = {
  pc: RTCPeerConnection;
  /** This connection's number, sent with every signal about it. */
  conn: number;
  /** When the connection was made, and whether the viewer answered its offer. */
  at: number;
  answered: boolean;
  /** The pending rebuild of a connection that went `disconnected`. */
  grace: unknown;
  quality: ShareQuality;
  retries: number;
  queue: ReturnType<typeof candidateQueue>;
  batcher: ReturnType<typeof candidateBatcher>;
  state: PresenterPeerState;
  /** Each sender with the track it carries (taken off while paused). */
  senders: { sender: RTCRtpSender; track: MediaStreamTrack }[];
};

export type PresenterPeers = ReturnType<typeof createPresenterPeers>;

export function createPresenterPeers(options: {
  createPeer: PeerFactory;
  iceServers: RTCIceServer[];
  stream: MediaStream;
  send: SignalOut;
  /** The presenter's own pick; a viewer's `quality` signal overrides it for that viewer. */
  quality?: ShareQuality;
  /** The screen's `auto` ceiling per viewer (`ShareScreenDef.autoBitrate`; the training TV's is lower). */
  autoBitrate?: number;
  onChange?: () => void;
  scheduler?: Scheduler;
  now?: () => number;
}) {
  const { createPeer, iceServers, stream, send } = options;
  const scheduler = options.scheduler ?? defaultScheduler;
  const now = options.now ?? Date.now;
  const peers = new Map<string, PresenterPeer>();
  let lastConn = 0;
  let quality: ShareQuality = options.quality ?? "auto";
  let paused = false;
  let closed = false;
  const changed = () => options.onChange?.();

  function applyEncoding(peer: PresenterPeer) {
    const height = stream.getVideoTracks()[0]?.getSettings?.().height ?? 1080;
    for (const { sender, track } of peer.senders) {
      if (track.kind !== "video") continue;
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      const encoding = params.encodings[0]!;
      encoding.maxBitrate = shareBitrate(peer.quality, peers.size, options.autoBitrate);
      encoding.scaleResolutionDownBy = shareScale(peer.quality, height);
      encoding.maxFramerate = SHARE_FRAME_RATE;
      // Slides and text: keep them sharp and drop frames first when the line is tight.
      (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
        "maintain-resolution";
      void sender.setParameters(params).catch(() => {});
    }
  }

  const cancelGrace = (peer: PresenterPeer) => {
    if (peer.grace !== null) scheduler.cancel(peer.grace);
    peer.grace = null;
  };

  async function connect(sub: string, retries: number, peerQuality: ShareQuality) {
    const pc = createPeer({ iceServers });
    lastConn = (lastConn % 2 ** 31) + 1;
    const conn = lastConn;
    const peer: PresenterPeer = {
      pc,
      conn,
      at: now(),
      answered: false,
      grace: null,
      quality: peerQuality,
      retries,
      queue: candidateQueue(pc),
      batcher: candidateBatcher((data) => send(sub, "candidates", data, conn), scheduler),
      state: "connecting",
      senders: [],
    };
    peers.set(sub, peer);
    for (const track of stream.getTracks()) peer.senders.push({ sender: pc.addTrack(track, stream), track });
    if (paused) for (const { sender } of peer.senders) void sender.replaceTrack(null).catch(() => {});
    pc.onicecandidate = (event) => peer.batcher.add(event.candidate);
    pc.onconnectionstatechange = () => {
      if (peers.get(sub) !== peer) return;
      const state = pc.connectionState;
      if (state === "connected") {
        cancelGrace(peer);
        peer.state = "live";
        // It got through: a later drop may be rebuilt again.
        peer.retries = 0;
        applyEncoding(peer);
        changed();
      } else if (state === "failed") {
        fail(sub, peer);
      } else if (state === "disconnected" && peer.grace === null) {
        // Often back by itself within seconds; if not, a fresh connection (a full ICE restart).
        peer.grace = scheduler.schedule(() => {
          peer.grace = null;
          if (peers.get(sub) === peer && pc.connectionState !== "connected") fail(sub, peer);
        }, DISCONNECT_GRACE_MS);
      }
    };
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (peers.get(sub) !== peer || closed) return;
      send(sub, "offer", pc.localDescription?.sdp ?? offer.sdp ?? "", conn);
      applyEncoding(peer);
    } catch {
      if (peers.get(sub) === peer) fail(sub, peer);
    }
    changed();
  }

  function drop(sub: string) {
    const peer = peers.get(sub);
    if (!peer) return;
    peers.delete(sub);
    cancelGrace(peer);
    peer.batcher.stop();
    peer.pc.onicecandidate = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.close();
  }

  /** One rebuild per viewer; after that the viewer hears `bye` and may ask again. */
  function fail(sub: string, peer: PresenterPeer) {
    drop(sub);
    if (closed) return;
    if (peer.retries < SHARE_RETRIES) {
      void connect(sub, peer.retries + 1, peer.quality);
      return;
    }
    send(sub, "bye", "failed", peer.conn);
    changed();
  }

  return {
    /** The viewers the server lists now: new ones get an offer, gone ones are closed. */
    sync(viewers: readonly string[]) {
      if (closed) return;
      const wanted = new Set(viewers);
      const before = [...peers.keys()].join();
      for (const sub of peers.keys()) if (!wanted.has(sub)) drop(sub);
      for (const sub of wanted) if (!peers.has(sub)) void connect(sub, 0, quality);
      if ([...peers.keys()].join() !== before) {
        // The upload is shared: everyone's bitrate follows the head count.
        for (const peer of peers.values()) applyEncoding(peer);
        changed();
      }
    },
    /** `conn`: the connection the signal is about (absent from an older browser: the current one). */
    async onSignal(from: string, type: ShareSignalType, data: string, conn?: number) {
      if (closed) return;
      const peer = peers.get(from);
      // About a connection rebuilt since: dropped.
      const current = !!peer && (conn === undefined || conn === peer.conn);
      switch (type) {
        case "answer": {
          if (!peer || !current || peer.pc.signalingState !== "have-local-offer") return;
          peer.answered = true;
          try {
            await peer.pc.setRemoteDescription({ type: "answer", sdp: data });
            peer.queue.drain();
          } catch {
            if (peers.get(from) === peer) fail(from, peer);
          }
          return;
        }
        case "candidates":
          if (current) peer.queue.push(unpackCandidates(data));
          return;
        case "restart":
          // Crossed our own offer, which is still on its way: that offer will do.
          if (
            peer &&
            !peer.answered &&
            peer.state === "connecting" &&
            (conn ?? 0) < peer.conn &&
            now() - peer.at < OFFER_STALE_MS
          )
            return;
          // The viewer asks again (after a `bye`, a refresh, a stuck connection): a fresh connection, retries reset.
          drop(from);
          void connect(from, 0, peer?.quality ?? quality);
          return;
        case "quality": {
          const parsed = ShareQuality.safeParse(data);
          if (!peer || !parsed.success) return;
          peer.quality = parsed.data;
          applyEncoding(peer);
          return;
        }
        default:
          return;
      }
    },
    setQuality(next: ShareQuality) {
      quality = next;
      for (const peer of peers.values()) {
        peer.quality = next;
        applyEncoding(peer);
      }
    },
    /** Paused: no frames go out (the tracks are taken off the senders), viewers show a placeholder. */
    setPaused(next: boolean) {
      if (next === paused) return;
      paused = next;
      for (const peer of peers.values())
        for (const { sender, track } of peer.senders) void sender.replaceTrack(next ? null : track).catch(() => {});
    },
    states(): Map<string, PresenterPeerState> {
      return new Map([...peers].map(([sub, peer]) => [sub, peer.state]));
    },
    close() {
      closed = true;
      for (const sub of peers.keys()) drop(sub);
    },
  };
}

export type ViewerStatus = "waiting" | "connecting" | "live" | "failed";

export type ViewerPeer = ReturnType<typeof createViewerPeer>;

/** One viewer's connection to the presenter: answers offers, shows the stream. */
export function createViewerPeer(options: {
  createPeer: PeerFactory;
  iceServers: RTCIceServer[];
  presenter: string;
  send: SignalOut;
  onStream: (stream: MediaStream | null) => void;
  /** `failure` is set with `failed` (why), else null. */
  onStatus: (status: ViewerStatus, failure: ViewerFailure | null) => void;
  scheduler?: Scheduler;
}) {
  const { createPeer, iceServers, presenter, send } = options;
  const scheduler = options.scheduler ?? defaultScheduler;
  let pc: RTCPeerConnection | null = null;
  let queue: ReturnType<typeof candidateQueue> | null = null;
  /** The connection number of the offer `pc` answers (0: none yet). */
  let conn = 0;
  /** Candidates heard before their offer, with the connection they belong to. */
  let early: { conn: number | undefined; candidates: RTCIceCandidateInit[] }[] = [];
  let batcher: ReturnType<typeof candidateBatcher> | null = null;
  let status: ViewerStatus = "waiting";
  let failure: ViewerFailure | null = null;
  let closed = false;
  /** The watchdog, how often it asked again since the last success or Try again, and whether any offer came. */
  let watchdog: unknown = null;
  let restarts = 0;
  let offered = false;
  const setStatus = (next: ViewerStatus, why: ViewerFailure | null = null) => {
    if (next === status && why === failure) return;
    status = next;
    failure = why;
    options.onStatus(next, why);
  };

  function disarm() {
    if (watchdog !== null) scheduler.cancel(watchdog);
    watchdog = null;
  }
  function arm(ms: number) {
    disarm();
    watchdog = scheduler.schedule(() => {
      watchdog = null;
      if (closed || status === "live") return;
      if (restarts < VIEWER_RESTARTS) {
        restarts += 1;
        return ask();
      }
      teardown();
      options.onStream(null);
      setStatus("failed", !offered ? "no_offer" : hasRelay(iceServers) ? "relay_blocked" : "blocked");
    }, ms);
  }
  /** Ask the presenter for a fresh connection, saying which offer we last had. */
  function ask() {
    teardown();
    setStatus("connecting");
    send(presenter, "restart", "", conn);
    arm(OFFER_WAIT_MS);
  }

  function teardown() {
    batcher?.stop();
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
    }
    pc = null;
    queue = null;
    batcher = null;
  }

  async function onOffer(sdp: string, offerConn: number | undefined) {
    // An older offer than the one we answer (it crossed a rebuild): dropped.
    if (offerConn !== undefined && offerConn <= conn) return;
    // A new offer (the presenter rebuilt the connection) replaces the old connection.
    teardown();
    if (offerConn !== undefined) conn = offerConn;
    offered = true;
    arm(CONNECT_TIMEOUT_MS);
    const next = createPeer({ iceServers });
    pc = next;
    queue = candidateQueue(next);
    batcher = candidateBatcher((data) => send(presenter, "candidates", data, offerConn), scheduler);
    const own = batcher;
    const stream = new MediaStream();
    next.ontrack = (event) => {
      const source = event.streams[0];
      for (const track of source ? source.getTracks() : [event.track])
        if (!stream.getTracks().includes(track)) stream.addTrack(track);
      options.onStream(stream);
    };
    next.onicecandidate = (event) => own.add(event.candidate);
    next.onconnectionstatechange = () => {
      if (pc !== next) return;
      if (next.connectionState === "connected") {
        disarm();
        restarts = 0;
        setStatus("live");
      }
      // The presenter rebuilds a failed connection; until its new offer, show "connecting", and if
      // none comes the watchdog asks for one.
      else if (next.connectionState === "failed" || next.connectionState === "disconnected") {
        setStatus("connecting");
        if (watchdog === null) arm(CONNECT_TIMEOUT_MS);
      }
    };
    setStatus("connecting");
    try {
      await next.setRemoteDescription({ type: "offer", sdp });
      if (pc !== next) return;
      const waiting = early.filter((entry) => entry.conn === undefined || entry.conn === offerConn);
      early = early.filter((entry) => entry.conn !== undefined && offerConn !== undefined && entry.conn > offerConn);
      for (const entry of waiting) queue.push(entry.candidates);
      queue.drain();
      const answer = await next.createAnswer();
      await next.setLocalDescription(answer);
      if (pc !== next || closed) return;
      send(presenter, "answer", next.localDescription?.sdp ?? answer.sdp ?? "", offerConn);
    } catch {
      // A broken offer: ask for a fresh one (the watchdog counts it), never sit at "connecting".
      if (pc === next) {
        teardown();
        arm(0);
      }
    }
  }

  // Waiting for the presenter's offer from the start: if none comes, ask.
  arm(OFFER_WAIT_MS);

  return {
    /** `signalConn`: the connection the signal is about (absent from an older browser: the current one). */
    async onSignal(type: ShareSignalType, data: string, signalConn?: number) {
      if (closed) return;
      switch (type) {
        case "offer":
          return onOffer(data, signalConn);
        case "candidates": {
          const candidates = unpackCandidates(data);
          if (signalConn !== undefined && signalConn < conn) return;
          if (queue && (signalConn === undefined || signalConn === conn)) queue.push(candidates);
          else early.push({ conn: signalConn, candidates });
          return;
        }
        case "bye":
          // For a connection rebuilt since: not ours to act on.
          if (signalConn !== undefined && signalConn < conn) return;
          disarm();
          teardown();
          options.onStream(null);
          setStatus("failed", hasRelay(iceServers) ? "relay_blocked" : "blocked");
          return;
        default:
          return;
      }
    },
    /** Ask the presenter for a fresh connection (Try again after a failure): the watchdog starts over. */
    retry() {
      if (closed) return;
      restarts = 0;
      offered = false;
      ask();
    },
    setQuality(quality: ShareQuality) {
      if (!closed) send(presenter, "quality", quality);
    },
    get status() {
      return status;
    },
    get failure() {
      return failure;
    },
    get presenter() {
      return presenter;
    },
    close() {
      closed = true;
      disarm();
      teardown();
      early = [];
      options.onStream(null);
    },
  };
}
