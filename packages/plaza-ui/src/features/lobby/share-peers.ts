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
 * A connection that fails is rebuilt by the presenter once (a fresh connection and offer). A second
 * failure ends that viewer's connection with a `bye`, and the viewer may ask again (`restart`).
 *
 * Nothing here logs: SDP and candidates carry addresses.
 */

export type PeerFactory = (config: RTCConfiguration) => RTCPeerConnection;
/** Sends one signal (the caller splits it into parts). */
export type SignalOut = (to: string, type: ShareSignalType, data: string) => void;
export type Scheduler = {
  schedule: (fn: () => void, ms: number) => unknown;
  cancel: (handle: unknown) => void;
};

export const CANDIDATE_BATCH_MS = 150;
/** Rebuilds of a failed connection before giving up on that viewer. */
export const SHARE_RETRIES = 1;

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
}) {
  const { createPeer, iceServers, stream, send } = options;
  const scheduler = options.scheduler ?? defaultScheduler;
  const peers = new Map<string, PresenterPeer>();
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

  async function connect(sub: string, retries: number, peerQuality: ShareQuality) {
    const pc = createPeer({ iceServers });
    const peer: PresenterPeer = {
      pc,
      quality: peerQuality,
      retries,
      queue: candidateQueue(pc),
      batcher: candidateBatcher((data) => send(sub, "candidates", data), scheduler),
      state: "connecting",
      senders: [],
    };
    peers.set(sub, peer);
    for (const track of stream.getTracks()) peer.senders.push({ sender: pc.addTrack(track, stream), track });
    if (paused) for (const { sender } of peer.senders) void sender.replaceTrack(null).catch(() => {});
    pc.onicecandidate = (event) => peer.batcher.add(event.candidate);
    pc.onconnectionstatechange = () => {
      if (peers.get(sub) !== peer) return;
      if (pc.connectionState === "connected") {
        peer.state = "live";
        applyEncoding(peer);
        changed();
      } else if (pc.connectionState === "failed") {
        fail(sub, peer);
      }
    };
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (peers.get(sub) !== peer || closed) return;
      send(sub, "offer", pc.localDescription?.sdp ?? offer.sdp ?? "");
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
    send(sub, "bye", "failed");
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
    async onSignal(from: string, type: ShareSignalType, data: string) {
      if (closed) return;
      const peer = peers.get(from);
      switch (type) {
        case "answer": {
          if (!peer || peer.pc.signalingState !== "have-local-offer") return;
          try {
            await peer.pc.setRemoteDescription({ type: "answer", sdp: data });
            peer.queue.drain();
          } catch {
            fail(from, peer);
          }
          return;
        }
        case "candidates":
          peer?.queue.push(unpackCandidates(data));
          return;
        case "restart":
          // The viewer asks again (after a `bye`, or a stuck connection): a fresh connection, retries reset.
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
  onStatus: (status: ViewerStatus) => void;
  scheduler?: Scheduler;
}) {
  const { createPeer, iceServers, presenter, send } = options;
  const scheduler = options.scheduler ?? defaultScheduler;
  let pc: RTCPeerConnection | null = null;
  let queue: ReturnType<typeof candidateQueue> | null = null;
  /** Candidates heard before any offer. */
  let early: RTCIceCandidateInit[] = [];
  let batcher: ReturnType<typeof candidateBatcher> | null = null;
  let status: ViewerStatus = "waiting";
  let closed = false;
  const setStatus = (next: ViewerStatus) => {
    if (next === status) return;
    status = next;
    options.onStatus(next);
  };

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

  async function onOffer(sdp: string) {
    // A new offer (the presenter rebuilt the connection) replaces the old connection.
    teardown();
    const next = createPeer({ iceServers });
    pc = next;
    queue = candidateQueue(next);
    batcher = candidateBatcher((data) => send(presenter, "candidates", data), scheduler);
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
      if (next.connectionState === "connected") setStatus("live");
      // The presenter rebuilds a failed connection; until its new offer, show "connecting".
      else if (next.connectionState === "failed" || next.connectionState === "disconnected") setStatus("connecting");
    };
    setStatus("connecting");
    try {
      await next.setRemoteDescription({ type: "offer", sdp });
      if (pc !== next) return;
      const waiting = early;
      early = [];
      queue.push(waiting);
      queue.drain();
      const answer = await next.createAnswer();
      await next.setLocalDescription(answer);
      if (pc !== next || closed) return;
      send(presenter, "answer", next.localDescription?.sdp ?? answer.sdp ?? "");
    } catch {
      if (pc === next) setStatus("failed");
    }
  }

  return {
    async onSignal(type: ShareSignalType, data: string) {
      if (closed) return;
      switch (type) {
        case "offer":
          return onOffer(data);
        case "candidates": {
          const candidates = unpackCandidates(data);
          if (queue) queue.push(candidates);
          else early.push(...candidates);
          return;
        }
        case "bye":
          teardown();
          options.onStream(null);
          setStatus("failed");
          return;
        default:
          return;
      }
    },
    /** Ask the presenter for a fresh connection (after a failure). */
    retry() {
      if (closed) return;
      teardown();
      setStatus("connecting");
      send(presenter, "restart", "");
    },
    setQuality(quality: ShareQuality) {
      if (!closed) send(presenter, "quality", quality);
    },
    get status() {
      return status;
    },
    get presenter() {
      return presenter;
    },
    close() {
      closed = true;
      teardown();
      early = [];
      options.onStream(null);
    },
  };
}
