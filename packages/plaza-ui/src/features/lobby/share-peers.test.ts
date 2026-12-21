import { shareBitrate, type ShareSignalType } from "@plaza/contracts";
import { beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { FakePeer, FakeStream, FakeTrack, flush, manualScheduler } from "./share-fakes.test-util";
import {
  DISCONNECT_GRACE_MS,
  OFFER_STALE_MS,
  createPresenterPeers,
  createViewerPeer,
  packCandidates,
  unpackCandidates,
  type PeerFactory,
} from "./share-peers";

/** The WebRTC mesh against a fake RTCPeerConnection: offer/answer order, ICE queueing, retry, teardown. */

beforeAll(() => {
  Object.assign(globalThis, { MediaStream: FakeStream });
});

type Sent = { to: string; type: ShareSignalType; data: string };
let sent: Sent[];
/** The connection each sent signal was tagged with, in step with `sent`. */
let conns: (number | undefined)[];
const send = (to: string, type: ShareSignalType, data: string, conn?: number) => {
  sent.push({ to, type, data });
  conns.push(conn);
};
const createPeer = ((config: RTCConfiguration) => new FakePeer(config)) as unknown as PeerFactory;
const peerAt = (index: number) => FakePeer.all[index]!;

beforeEach(() => {
  sent = [];
  conns = [];
  FakePeer.all = [];
});

function presenter() {
  const scheduler = manualScheduler();
  const video = new FakeTrack("video");
  const audio = new FakeTrack("audio");
  const stream = new FakeStream([video, audio]) as unknown as MediaStream;
  const peers = createPresenterPeers({
    createPeer,
    iceServers: [{ urls: "stun:x" }],
    stream,
    send,
    scheduler,
    now: () => scheduler.now,
  });
  return { peers, scheduler, video, audio };
}

describe("presenter", () => {
  test("a new viewer gets an offer; the answer is applied; viewers who go are closed", async () => {
    const { peers } = presenter();
    peers.sync(["budi"]);
    await flush();
    const pc = peerAt(0);
    expect(pc.config).toEqual({ iceServers: [{ urls: "stun:x" }] });
    expect(pc.senders.map((sender) => sender.track?.kind)).toEqual(["video", "audio"]);
    expect(sent).toEqual([{ to: "budi", type: "offer", data: "offer-1" }]);
    await peers.onSignal("budi", "answer", "answer-sdp");
    expect(pc.remoteDescription).toEqual({ type: "answer", sdp: "answer-sdp" });
    // An answer from someone with no connection, or a second answer, is ignored.
    await peers.onSignal("cici", "answer", "x");
    await peers.onSignal("budi", "answer", "again");
    expect(pc.remoteDescription?.sdp).toBe("answer-sdp");
    peers.sync([]);
    expect(pc.closed).toBe(true);
  });

  test("candidates before the answer are queued and added right after it", async () => {
    const { peers } = presenter();
    peers.sync(["budi"]);
    await flush();
    await peers.onSignal("budi", "candidates", JSON.stringify([{ candidate: "c1" }, { candidate: "c2" }]));
    expect(peerAt(0).added).toEqual([]);
    await peers.onSignal("budi", "answer", "a");
    await flush();
    expect(peerAt(0).added).toEqual([{ candidate: "c1" }, { candidate: "c2" }]);
    await peers.onSignal("budi", "candidates", JSON.stringify([{ candidate: "c3" }]));
    await flush();
    expect(peerAt(0).added).toHaveLength(3);
  });

  test("local candidates are batched into one signal; the end of gathering flushes at once", async () => {
    const { peers, scheduler } = presenter();
    peers.sync(["budi"]);
    await flush();
    sent = [];
    peerAt(0).candidate({ candidate: "a" });
    peerAt(0).candidate({ candidate: "b" });
    expect(sent).toEqual([]);
    scheduler.runAll();
    expect(sent).toEqual([
      { to: "budi", type: "candidates", data: JSON.stringify([{ candidate: "a" }, { candidate: "b" }]) },
    ]);
    peerAt(0).candidate({ candidate: "c" });
    peerAt(0).candidate(null);
    expect(sent.at(-1)?.data).toBe(JSON.stringify([{ candidate: "c" }]));
  });

  test("a failed connection is rebuilt once; a second failure says bye; a restart tries again", async () => {
    const { peers } = presenter();
    peers.sync(["budi"]);
    await flush();
    peerAt(0).state("failed");
    await flush();
    expect(peerAt(0).closed).toBe(true);
    expect(FakePeer.all).toHaveLength(2);
    expect(sent.filter((s) => s.type === "offer").map((s) => s.data)).toEqual(["offer-1", "offer-2"]);
    peerAt(1).state("failed");
    await flush();
    expect(FakePeer.all).toHaveLength(2);
    expect(sent.at(-1)).toEqual({ to: "budi", type: "bye", data: "failed" });
    await peers.onSignal("budi", "restart", "");
    await flush();
    expect(FakePeer.all).toHaveLength(3);
    expect(sent.at(-1)).toEqual({ to: "budi", type: "offer", data: "offer-3" });
  });

  test("bitrate follows the head count; a viewer's HD request raises theirs; pause takes the tracks off", async () => {
    const { peers, video, audio } = presenter();
    peers.sync(["budi"]);
    await flush();
    const videoSender = () => peerAt(0).senders[0]!;
    expect(videoSender().params.encodings[0]).toMatchObject({
      maxBitrate: shareBitrate("auto", 1),
      scaleResolutionDownBy: 1.5,
    });
    expect(videoSender().params.degradationPreference).toBe("maintain-resolution");
    // The audio sender is never given video encodings.
    expect(peerAt(0).senders[1]!.params.encodings[0]).toEqual({});
    peers.sync(["budi", ...Array.from({ length: 7 }, (_, i) => `v${i}`)]);
    await flush();
    expect(videoSender().params.encodings[0]!.maxBitrate).toBe(shareBitrate("auto", 8));
    await peers.onSignal("budi", "quality", "hd");
    expect(videoSender().params.encodings[0]).toMatchObject({
      maxBitrate: shareBitrate("hd", 8),
      scaleResolutionDownBy: 1,
    });
    await peers.onSignal("budi", "quality", "8k");
    expect(videoSender().params.encodings[0]!.maxBitrate).toBe(shareBitrate("hd", 8));
    peers.setPaused(true);
    await flush();
    expect(peerAt(0).senders.map((sender) => sender.track)).toEqual([null, null]);
    peers.setPaused(false);
    await flush();
    expect(peerAt(0).senders.map((sender) => sender.track)).toEqual([video, audio]);
    peers.close();
    expect(FakePeer.all.every((pc) => pc.closed)).toBe(true);
  });
});

describe("viewer", () => {
  function viewer() {
    const streams: (MediaStream | null)[] = [];
    const statuses: string[] = [];
    const scheduler = manualScheduler();
    const peer = createViewerPeer({
      createPeer,
      iceServers: [],
      presenter: "ana",
      send,
      onStream: (stream) => streams.push(stream),
      onStatus: (status) => statuses.push(status),
      scheduler,
    });
    return { peer, streams, statuses, scheduler };
  }

  test("answers an offer, queues early candidates, shows the stream and goes live", async () => {
    const { peer, streams, statuses } = viewer();
    // Candidates heard before the offer wait for it.
    await peer.onSignal("candidates", JSON.stringify([{ candidate: "early" }]));
    await peer.onSignal("offer", "offer-sdp");
    await flush();
    const pc = peerAt(0);
    expect(pc.remoteDescription).toEqual({ type: "offer", sdp: "offer-sdp" });
    expect(pc.added).toEqual([{ candidate: "early" }]);
    expect(sent).toEqual([{ to: "ana", type: "answer", data: "answer-1" }]);
    const track = new FakeTrack("video");
    pc.track(track, new FakeStream([track]));
    expect((streams.at(-1) as unknown as FakeStream).getTracks()).toEqual([track]);
    pc.state("connected");
    expect(statuses).toEqual(["connecting", "live"]);
  });

  test("a new offer replaces the connection; bye fails it; retry asks for a restart; close tears down", async () => {
    const { peer, streams, statuses } = viewer();
    await peer.onSignal("offer", "one");
    await flush();
    await peer.onSignal("offer", "two");
    await flush();
    expect(peerAt(0).closed).toBe(true);
    expect(peerAt(1).remoteDescription?.sdp).toBe("two");
    await peer.onSignal("bye", "failed");
    expect(peerAt(1).closed).toBe(true);
    expect(statuses.at(-1)).toBe("failed");
    expect(streams.at(-1)).toBeNull();
    peer.retry();
    expect(sent.at(-1)).toEqual({ to: "ana", type: "restart", data: "" });
    expect(statuses.at(-1)).toBe("connecting");
    peer.setQuality("hd");
    expect(sent.at(-1)).toEqual({ to: "ana", type: "quality", data: "hd" });
    await peer.onSignal("offer", "three");
    await flush();
    peer.close();
    expect(FakePeer.all.every((pc) => pc.closed)).toBe(true);
    // After close nothing more happens.
    await peer.onSignal("offer", "four");
    expect(FakePeer.all).toHaveLength(3);
  });
});

test("candidate packing stays under a signal part and skips junk on the way in", () => {
  const many = Array.from({ length: 40 }, (_, i) => ({
    candidate: `candidate:${i} 1 udp 2122 10.0.0.${i} 5000 typ host`.padEnd(120, "x"),
  }));
  const packs = packCandidates(many);
  expect(packs.length).toBeGreaterThan(1);
  expect(packs.every((pack) => pack.length <= 2_000)).toBe(true);
  expect(packs.flatMap((pack) => unpackCandidates(pack))).toEqual(many);
  expect(unpackCandidates("not json")).toEqual([]);
  expect(unpackCandidates(JSON.stringify([{ candidate: 1 }, null, { candidate: "ok" }]))).toEqual([
    { candidate: "ok" },
  ]);
});

describe("presenter: glare, stale signals and recovery", () => {
  test("an answer or candidates for an older connection are ignored after a rebuild", async () => {
    const { peers, scheduler } = presenter();
    peers.sync(["budi"]);
    await flush();
    expect(conns).toEqual([1]);
    // The viewer asks again after the offer went stale: a fresh connection, a new number.
    scheduler.advance(OFFER_STALE_MS);
    await peers.onSignal("budi", "restart", "", 0);
    await flush();
    expect(FakePeer.all).toHaveLength(2);
    expect(sent.at(-1)).toEqual({ to: "budi", type: "offer", data: "offer-2" });
    expect(conns.at(-1)).toBe(2);
    // The answer to the first offer crossed the restart: dropped, not applied to the new connection.
    await peers.onSignal("budi", "answer", "answer-to-1", 1);
    await peers.onSignal("budi", "candidates", JSON.stringify([{ candidate: "old" }]), 1);
    expect(peerAt(1).remoteDescription).toBeNull();
    await peers.onSignal("budi", "answer", "answer-to-2", 2);
    await peers.onSignal("budi", "candidates", JSON.stringify([{ candidate: "new" }]), 2);
    await flush();
    expect(peerAt(1).remoteDescription?.sdp).toBe("answer-to-2");
    expect(peerAt(1).added).toEqual([{ candidate: "new" }]);
  });

  test("a restart that crosses an offer still on its way is not answered with a second offer", async () => {
    const { peers, scheduler } = presenter();
    peers.sync(["budi"]);
    await flush();
    scheduler.advance(OFFER_STALE_MS - 1);
    await peers.onSignal("budi", "restart", "", 0);
    await flush();
    expect(FakePeer.all).toHaveLength(1);
    expect(sent.filter((s) => s.type === "offer")).toHaveLength(1);
    // Once the viewer answered, a restart always rebuilds (a refreshed tab, a dead path).
    await peers.onSignal("budi", "answer", "a", 1);
    await peers.onSignal("budi", "restart", "", 1);
    await flush();
    expect(FakePeer.all).toHaveLength(2);
  });

  test("a connection that stays disconnected is rebuilt; a short blip is not", async () => {
    const { peers, scheduler } = presenter();
    peers.sync(["budi"]);
    await flush();
    peerAt(0).state("connected");
    peerAt(0).state("disconnected");
    scheduler.advance(DISCONNECT_GRACE_MS - 1);
    peerAt(0).state("connected");
    scheduler.advance(DISCONNECT_GRACE_MS);
    await flush();
    expect(FakePeer.all).toHaveLength(1);
    peerAt(0).state("disconnected");
    scheduler.advance(DISCONNECT_GRACE_MS);
    await flush();
    expect(peerAt(0).closed).toBe(true);
    expect(FakePeer.all).toHaveLength(2);
    expect(sent.at(-1)).toEqual({ to: "budi", type: "offer", data: "offer-2" });
  });

  test("a connection that got through is allowed a fresh rebuild the next time it drops", async () => {
    const { peers } = presenter();
    peers.sync(["budi"]);
    await flush();
    peerAt(0).state("failed");
    await flush();
    peerAt(1).state("connected");
    peerAt(1).state("failed");
    await flush();
    // Rebuilt again instead of a bye: the retry budget refills once a connection works.
    expect(FakePeer.all).toHaveLength(3);
    expect(sent.some((s) => s.type === "bye")).toBe(false);
  });
});

describe("viewer: stale signals and watchdog", () => {
  function viewer(iceServers: RTCIceServer[] = []) {
    const statuses: string[] = [];
    const scheduler = manualScheduler();
    const peer = createViewerPeer({
      createPeer,
      iceServers,
      presenter: "ana",
      send,
      onStream: () => {},
      onStatus: (status) => statuses.push(status),
      scheduler,
    });
    return { peer, statuses, scheduler };
  }

  test("candidates for a newer offer wait for it; an older offer, candidates or bye are ignored", async () => {
    const { peer, statuses } = viewer();
    await peer.onSignal("offer", "two", 2);
    await flush();
    expect(conns.at(-1)).toBe(2);
    await peer.onSignal("offer", "one", 1);
    await peer.onSignal("candidates", JSON.stringify([{ candidate: "old" }]), 1);
    await peer.onSignal("bye", "failed", 1);
    await flush();
    expect(FakePeer.all).toHaveLength(1);
    expect(peerAt(0).added).toEqual([]);
    expect(statuses.at(-1)).toBe("connecting");
    await peer.onSignal("candidates", JSON.stringify([{ candidate: "three" }]), 3);
    await peer.onSignal("offer", "three", 3);
    await flush();
    expect(peerAt(1).added).toEqual([{ candidate: "three" }]);
  });

  test("the restart says which offer the viewer last had", async () => {
    const { peer, scheduler } = viewer();
    await peer.onSignal("offer", "one", 4);
    await flush();
    scheduler.advance(60_000);
    expect(sent.find((s) => s.type === "restart")).toBeDefined();
    expect(conns[sent.findIndex((s) => s.type === "restart")]).toBe(4);
  });

  test("live clears the watchdog; dropping out of live starts it again", async () => {
    const { peer, scheduler, statuses } = viewer();
    await peer.onSignal("offer", "one", 1);
    await flush();
    peerAt(0).state("connected");
    scheduler.advance(10 * 60_000);
    expect(sent.some((s) => s.type === "restart")).toBe(false);
    peerAt(0).state("disconnected");
    expect(statuses.at(-1)).toBe("connecting");
    scheduler.advance(10 * 60_000);
    expect(sent.some((s) => s.type === "restart")).toBe(true);
    expect(peer.status).toBe("failed");
  });
});
