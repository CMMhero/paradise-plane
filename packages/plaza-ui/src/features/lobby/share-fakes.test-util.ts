/**
 * Fakes of the WebRTC and capture APIs for the screen share tests (share-peers.test.ts,
 * share.test.ts). Only what the code under test touches; descriptions and candidates are plain
 * objects, and every promise resolves on the next microtask like the real ones.
 */

export class FakeTrack {
  contentHint = "";
  onended: (() => void) | null = null;
  stopped = false;
  readonly kind: "video" | "audio";
  constructor(kind: "video" | "audio") {
    this.kind = kind;
  }
  stop() {
    this.stopped = true;
  }
  getSettings() {
    return { height: 1080 };
  }
}

export class FakeStream {
  private tracks: FakeTrack[];
  constructor(tracks: FakeTrack[] = []) {
    this.tracks = [...tracks];
  }
  getTracks() {
    return [...this.tracks];
  }
  getVideoTracks() {
    return this.tracks.filter((track) => track.kind === "video");
  }
  getAudioTracks() {
    return this.tracks.filter((track) => track.kind === "audio");
  }
  addTrack(track: FakeTrack) {
    this.tracks.push(track);
  }
}

export class FakeSender {
  params: { encodings: Record<string, unknown>[]; degradationPreference?: string } = { encodings: [{}] };
  track: FakeTrack | null;
  constructor(track: FakeTrack | null) {
    this.track = track;
  }
  getParameters() {
    return { ...this.params, encodings: this.params.encodings.map((encoding) => ({ ...encoding })) };
  }
  setParameters(params: FakeSender["params"]) {
    this.params = params;
    return Promise.resolve();
  }
  replaceTrack(track: FakeTrack | null) {
    this.track = track;
    return Promise.resolve();
  }
}

type Description = { type: string; sdp?: string };

export class FakePeer {
  static all: FakePeer[] = [];
  readonly id = FakePeer.all.length + 1;
  localDescription: Description | null = null;
  remoteDescription: Description | null = null;
  signalingState = "stable";
  connectionState = "new";
  onicecandidate: ((event: { candidate: { toJSON: () => unknown } | null }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  ontrack: ((event: { track: FakeTrack; streams: FakeStream[] }) => void) | null = null;
  added: unknown[] = [];
  senders: FakeSender[] = [];
  closed = false;
  readonly config: unknown;
  constructor(config: unknown) {
    this.config = config;
    FakePeer.all.push(this);
  }
  addTrack(track: FakeTrack) {
    const sender = new FakeSender(track);
    this.senders.push(sender);
    return sender;
  }
  getSenders() {
    return this.senders;
  }
  async createOffer() {
    return { type: "offer", sdp: `offer-${this.id}` };
  }
  async createAnswer() {
    return { type: "answer", sdp: `answer-${this.id}` };
  }
  async setLocalDescription(description: Description) {
    this.localDescription = description;
    this.signalingState = description.type === "offer" ? "have-local-offer" : "stable";
  }
  async setRemoteDescription(description: Description) {
    this.remoteDescription = description;
    this.signalingState = description.type === "offer" ? "have-remote-offer" : "stable";
  }
  async addIceCandidate(candidate: unknown) {
    if (!this.remoteDescription) throw new Error("no remote description");
    this.added.push(candidate);
  }
  close() {
    this.closed = true;
  }
  candidate(value: { candidate: string } | null) {
    this.onicecandidate?.({ candidate: value ? { toJSON: () => value } : null });
  }
  state(next: string) {
    this.connectionState = next;
    this.onconnectionstatechange?.();
  }
  track(track: FakeTrack, stream: FakeStream) {
    this.ontrack?.({ track, streams: [stream] });
  }
}

/** A scheduler that runs nothing until told to. */
export function manualScheduler() {
  let next = 0;
  const timers = new Map<number, () => void>();
  return {
    schedule: (fn: () => void) => {
      next += 1;
      timers.set(next, fn);
      return next;
    },
    cancel: (handle: unknown) => void timers.delete(handle as number),
    runAll() {
      const due = [...timers.values()];
      timers.clear();
      for (const fn of due) fn();
    },
    get pending() {
      return timers.size;
    },
  };
}

/** Lets pending promise chains finish. */
export const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
