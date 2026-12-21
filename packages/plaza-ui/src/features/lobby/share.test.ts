import type { ShareState } from "@plaza/contracts";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { createShareController, START_TIMEOUT_MS, type ShareController } from "./share";
import { FakePeer, FakeStream, FakeTrack, flush, manualScheduler } from "./share-fakes.test-util";
import type { PeerFactory } from "./share-peers";
import { applyShareEvent, deliverShareSignal, noteShareRefusal, resetShareStore, setShares } from "./share-store";

/** The tab's share controller with a fake picker and fake peers, fed through the real store. */

beforeAll(() => {
  Object.assign(globalThis, { MediaStream: FakeStream });
});

const createPeer = ((config: RTCConfiguration) => new FakePeer(config)) as unknown as PeerFactory;
let sent: Record<string, unknown>[];
let video: FakeTrack;
let picker: ReturnType<typeof vi.fn>;
let scheduler: ReturnType<typeof manualScheduler>;
let controller: ShareController;
let clock: number;

function make(overrides: Partial<Parameters<typeof createShareController>[0]> = {}) {
  controller = createShareController({
    send: (data) => void sent.push(data as Record<string, unknown>),
    getDisplayMedia: picker as unknown as (c: DisplayMediaStreamOptions) => Promise<MediaStream>,
    createPeer,
    fetchIce: async () => [{ urls: ["stun:test"] }],
    scheduler,
    now: () => clock,
    ...overrides,
  });
  return controller;
}

const share = (patch: Partial<ShareState> = {}): ShareState => ({
  object: "screen",
  sid: "s1",
  presenter: "ana",
  presenter_name: "Ana",
  since: 1,
  paused: false,
  viewers: [],
  request: null,
  ...patch,
});
const heard = (state: ShareState) => applyShareEvent(state, clock, clock);
const kinds = () => sent.map((m) => m.kind);
const inRoom = (you: string, room = "meeting", states: ShareState[] = []) =>
  setShares(states, { room, you, t: clock, now: clock });

beforeEach(() => {
  sent = [];
  FakePeer.all = [];
  clock = 1_000;
  scheduler = manualScheduler();
  video = new FakeTrack("video");
  picker = vi.fn(async () => new FakeStream([video]));
  resetShareStore();
});
afterEach(() => controller?.dispose());

describe("presenting", () => {
  test("the picker, contentHint, start; once the server names you, each viewer gets an offer", async () => {
    make();
    inRoom("ana");
    await controller.start("screen");
    expect(picker).toHaveBeenCalledWith(expect.objectContaining({ audio: true }));
    expect(video.contentHint).toBe("detail");
    expect(sent).toEqual([{ kind: "share_start", object: "screen" }]);
    expect(controller.local.phase).toBe("starting");
    heard(share({ viewers: ["budi"] }));
    await flush();
    expect(controller.local).toMatchObject({ phase: "presenting", sid: "s1" });
    expect(FakePeer.all[0]!.config).toEqual({ iceServers: [{ urls: ["stun:test"] }] });
    expect(sent.at(-1)).toMatchObject({
      kind: "share_signal",
      object: "screen",
      sid: "s1",
      to: "budi",
      type: "offer",
      data: "offer-1",
    });
    // Budi's answer comes back as a signal part and is applied.
    deliverShareSignal({
      kind: "share_signal",
      from: "budi",
      object: "screen",
      sid: "s1",
      type: "answer",
      msg: 1,
      part: 0,
      parts: 1,
      data: "ans",
    });
    await flush();
    expect(FakePeer.all[0]!.remoteDescription?.sdp).toBe("ans");
  });

  test("a refused picker, a phone, and a busy screen each say why and send nothing", async () => {
    picker.mockRejectedValueOnce(Object.assign(new Error("no"), { name: "NotAllowedError" }));
    make();
    inRoom("ana");
    await controller.start("screen");
    expect(controller.local).toMatchObject({ phase: "idle", error: "denied" });
    expect(sent).toEqual([]);
    controller.dispose();

    make({ getDisplayMedia: null });
    expect(controller.canPresent()).toBe(false);
    await controller.start("screen");
    expect(controller.local.error).toBe("unsupported");
    controller.dispose();

    make();
    inRoom("ana");
    await controller.start("screen");
    clock += 10;
    noteShareRefusal("screen", "busy", clock);
    expect(controller.local).toMatchObject({ phase: "idle", error: "busy" });
    expect(video.stopped).toBe(true);
  });

  test("no answer to the start within the timeout drops the capture", async () => {
    make();
    inRoom("ana");
    await controller.start("screen");
    expect(START_TIMEOUT_MS).toBe(8_000);
    scheduler.runAll();
    expect(controller.local).toMatchObject({ phase: "idle", error: "failed" });
    expect(video.stopped).toBe(true);
  });

  test("the browser's own Stop ends the share; so does the server, and leaving the room", async () => {
    make();
    inRoom("ana");
    await controller.start("screen");
    heard(share());
    await flush();
    video.onended?.();
    expect(sent.at(-1)).toEqual({ kind: "share_stop", object: "screen", sid: "s1" });
    expect(controller.local.phase).toBe("idle");

    video = new FakeTrack("video");
    picker.mockResolvedValueOnce(new FakeStream([video]));
    await controller.start("screen");
    heard(share({ sid: "s2" }));
    await flush();
    // A moderator stopped it (the screen goes idle).
    heard(share({ sid: null, presenter: null }));
    expect(controller.local).toMatchObject({ phase: "idle", error: "stopped" });
    expect(video.stopped).toBe(true);

    video = new FakeTrack("video");
    picker.mockResolvedValueOnce(new FakeStream([video]));
    await controller.start("screen");
    heard(share({ sid: "s3", viewers: ["budi"] }));
    await flush();
    inRoom("ana", "office");
    expect(controller.local.phase).toBe("idle");
    expect(video.stopped).toBe(true);
    expect(FakePeer.all.every((pc) => pc.closed)).toBe(true);
  });

  test("pause tells the server and takes the picture off; the presenter answers a take-over", async () => {
    make();
    inRoom("ana");
    await controller.start("screen");
    heard(share({ viewers: ["budi"] }));
    await flush();
    controller.pause(true);
    expect(sent.at(-1)).toEqual({ kind: "share_pause", object: "screen", sid: "s1", paused: true });
    await flush();
    expect(FakePeer.all[0]!.senders[0]!.track).toBeNull();
    controller.answer(false);
    expect(sent.at(-1)).toEqual({ kind: "share_handover", object: "screen", sid: "s1", accept: false });
  });
});

describe("take over", () => {
  test("pick first, then ask; a no ends the capture", async () => {
    make();
    inRoom("budi", "meeting", [share()]);
    sent = [];
    await controller.takeOver("screen", "s1");
    expect(sent.at(-1)).toEqual({ kind: "share_takeover", object: "screen", sid: "s1", on: true });
    expect(controller.local.phase).toBe("asking");
    heard(share({ request: { by: "budi", name: "Budi", at: clock } }));
    expect(controller.local.phase).toBe("asking");
    heard(share({ request: null }));
    expect(controller.local).toMatchObject({ phase: "idle", error: "declined" });
    expect(video.stopped).toBe(true);
  });

  test("a yes makes you the presenter with the screen you already picked", async () => {
    make();
    inRoom("budi", "meeting", [share()]);
    await controller.takeOver("screen", "s1");
    heard(share({ request: { by: "budi", name: "Budi", at: clock } }));
    heard(share({ sid: "s2", presenter: "budi", presenter_name: "Budi", viewers: ["cici"] }));
    await flush();
    expect(controller.local).toMatchObject({ phase: "presenting", sid: "s2" });
    expect(video.stopped).toBe(false);
    expect(sent.at(-1)).toMatchObject({ kind: "share_signal", to: "cici", type: "offer" });
  });
});

describe("watching", () => {
  test("in the meeting room you watch by default; the offer is answered; leaving the room tears down", async () => {
    make();
    inRoom("budi");
    heard(share());
    expect(sent).toEqual([{ kind: "share_watch", object: "screen", sid: "s1", on: true }]);
    // Asked once per share, not on every change.
    heard(share({ paused: true }));
    expect(sent).toHaveLength(1);
    heard(share({ viewers: ["budi"] }));
    await flush();
    expect(controller.local.viewer).toMatchObject({ sid: "s1", status: "waiting" });
    // The offer arrives in two parts.
    const offer = "o".repeat(2_500);
    deliverShareSignal({
      kind: "share_signal",
      from: "ana",
      object: "screen",
      sid: "s1",
      type: "offer",
      msg: 4,
      part: 0,
      parts: 2,
      data: offer.slice(0, 2_000),
    });
    deliverShareSignal({
      kind: "share_signal",
      from: "ana",
      object: "screen",
      sid: "s1",
      type: "offer",
      msg: 4,
      part: 1,
      parts: 2,
      data: offer.slice(2_000),
    });
    await flush();
    expect(FakePeer.all[0]!.remoteDescription?.sdp).toBe(offer);
    expect(sent.at(-1)).toMatchObject({ kind: "share_signal", to: "ana", type: "answer", data: "answer-1" });
    // A signal from someone who is not the presenter is ignored.
    deliverShareSignal({
      kind: "share_signal",
      from: "cici",
      object: "screen",
      sid: "s1",
      type: "offer",
      msg: 1,
      part: 0,
      parts: 1,
      data: "x",
    });
    await flush();
    expect(FakePeer.all).toHaveLength(1);
    inRoom("budi", "office");
    expect(FakePeer.all[0]!.closed).toBe(true);
    expect(controller.local.viewer).toBeNull();
  });

  test("Stop watching sends off and stays off for that share; a new share is watched again", async () => {
    make();
    inRoom("budi", "meeting", [share({ viewers: ["budi"] })]);
    await flush();
    controller.stopWatching();
    expect(sent.at(-1)).toEqual({ kind: "share_watch", object: "screen", sid: "s1", on: false });
    heard(share({ viewers: [] }));
    expect(sent.filter((m) => m.kind === "share_watch" && m.on === true)).toHaveLength(0);
    heard(share({ sid: "s9", viewers: [] }));
    expect(sent.at(-1)).toEqual({ kind: "share_watch", object: "screen", sid: "s9", on: true });
  });

  test("the presenter never watches their own share, and a full share is not asked again", async () => {
    make();
    inRoom("ana", "meeting", [share()]);
    expect(kinds()).toEqual([]);
    controller.dispose();
    sent = [];
    make();
    inRoom("budi", "meeting", [share()]);
    noteShareRefusal("screen", "full", clock);
    heard(share({ paused: true }));
    expect(kinds()).toEqual(["share_watch"]);
  });

  test("turned away from the full training TV: asked again once a seat frees, not before", async () => {
    make();
    const full = Array.from({ length: 12 }, (_, i) => `v${i}`);
    const tv = (viewers: string[]) => share({ object: "tv-training", viewers });
    inRoom("late", "training", [tv(full)]);
    expect(sent).toEqual([{ kind: "share_watch", object: "tv-training", sid: "s1", on: true }]);
    noteShareRefusal("tv-training", "full", clock);
    // Still full, or a seat frees too soon after the ask: no new ask.
    heard(tv(full));
    heard(tv(full.slice(1)));
    expect(kinds()).toEqual(["share_watch"]);
    clock += 2_000;
    heard(tv(full.slice(2)));
    expect(kinds()).toEqual(["share_watch", "share_watch"]);
    // The next change without a new refusal does not ask a third time.
    heard(tv(full.slice(3)));
    expect(kinds()).toEqual(["share_watch", "share_watch"]);
  });
});
