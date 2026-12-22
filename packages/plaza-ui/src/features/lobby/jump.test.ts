import { DEFAULT_AVATAR, LobbyClientEvent, LobbyServerEvent, roomById, type LobbyPerson } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  clearJumps,
  DUST_MS,
  hopHeight,
  isDoubleTap,
  JUMP_COOLDOWN_MS,
  JUMP_HEIGHT,
  JUMP_MS,
  jumpAge,
  jumpBlocked,
  jumpPose,
  keyOnRoom,
  NOD_HEIGHT,
  startJump,
  type JumpAsk,
} from "./jump";
import { applyEvent, createLobbyState } from "./lobby-state";

describe("hopHeight", () => {
  test("starts and ends on the ground and peaks at the middle", () => {
    expect(hopHeight(0)).toBe(0);
    expect(hopHeight(JUMP_MS)).toBe(0);
    expect(hopHeight(-10)).toBe(0);
    expect(hopHeight(JUMP_MS + 10)).toBe(0);
    expect(hopHeight(JUMP_MS / 2)).toBeCloseTo(JUMP_HEIGHT);
    expect(hopHeight(JUMP_MS / 2, NOD_HEIGHT)).toBeCloseTo(NOD_HEIGHT);
  });

  test("rises fast and slows to the peak (ease-out), then falls faster and faster (ease-in)", () => {
    const q = JUMP_MS / 4;
    // Ease-out: a quarter of the way in, already three quarters of the height.
    expect(hopHeight(q)).toBeCloseTo(JUMP_HEIGHT * 0.75);
    expect(hopHeight(3 * q)).toBeCloseTo(JUMP_HEIGHT * 0.75);
    const first = hopHeight(q / 2) - hopHeight(0);
    const atPeak = hopHeight(JUMP_MS / 2) - hopHeight(JUMP_MS / 2 - q / 2);
    expect(first).toBeGreaterThan(atPeak);
    const lastDrop = hopHeight(JUMP_MS - q / 2) - hopHeight(JUMP_MS - 0.001);
    expect(lastDrop).toBeGreaterThan(atPeak);
  });

  test("never goes below the ground", () => {
    for (let age = 0; age <= JUMP_MS; age += 7) expect(hopHeight(age)).toBeGreaterThanOrEqual(0);
  });
});

describe("jumpPose", () => {
  test("squashes and puffs dust only after landing, then ends", () => {
    expect(jumpPose(JUMP_MS / 2, false)).toMatchObject({ squash: 0, dust: null });
    const landing = jumpPose(JUMP_MS + 70, false)!;
    expect(landing.lift).toBe(0);
    expect(landing.squash).toBeGreaterThan(0.1);
    expect(landing.dust).toBeGreaterThan(0);
    expect(jumpPose(JUMP_MS + DUST_MS, false)).toBeNull();
  });

  test("reduced motion is a small nod: no squash, no dust", () => {
    const peak = jumpPose(JUMP_MS / 2, true)!;
    expect(peak.lift).toBeCloseTo(NOD_HEIGHT);
    expect(peak.squash).toBe(0);
    expect(peak.dust).toBeNull();
    expect(jumpPose(JUMP_MS + 10, true)).toBeNull();
  });
});

describe("the hop store", () => {
  afterEach(() => clearJumps());

  test("tells how far into a hop someone is, and forgets it once over", () => {
    startJump("ana", 1_000);
    expect(jumpAge("ana", 1_100)).toBe(100);
    expect(jumpAge("bo", 1_100)).toBeNull();
    expect(jumpAge("ana", 1_000 + JUMP_MS + DUST_MS + 1)).toBeNull();
    expect(jumpAge("ana", 1_000)).toBeNull();
  });
});

describe("jumpBlocked", () => {
  const ok: JumpAsk = {
    onRoom: true,
    layerOpen: false,
    panelUsesSpace: false,
    seated: false,
    joined: true,
    now: 10_000,
    last: -Infinity,
  };

  test("a plain press on the room hops", () => {
    expect(jumpBlocked(ok)).toBeNull();
  });

  test("auto-repeat, modifiers, focus elsewhere, open layers and Space-reading panels are ignored", () => {
    expect(jumpBlocked({ ...ok, repeat: true })).toBe("repeat");
    expect(jumpBlocked({ ...ok, modifier: true })).toBe("modifier");
    expect(jumpBlocked({ ...ok, onRoom: false })).toBe("focus");
    expect(jumpBlocked({ ...ok, layerOpen: true })).toBe("layer");
    expect(jumpBlocked({ ...ok, panelUsesSpace: true })).toBe("panel");
    expect(jumpBlocked({ ...ok, joined: false })).toBe("offline");
    expect(jumpBlocked({ ...ok, seated: true })).toBe("seated");
  });

  test("one jump per cooldown", () => {
    expect(jumpBlocked({ ...ok, last: ok.now - JUMP_COOLDOWN_MS + 1 })).toBe("cooldown");
    expect(jumpBlocked({ ...ok, last: ok.now - JUMP_COOLDOWN_MS })).toBeNull();
  });
});

/** happy-dom's nodes, as the DOM types the page passes. */
const el = (node: unknown) => node as Element;

describe("keyOnRoom", () => {
  test("the room's canvas, <body> or nothing take Space; fields and buttons keep it", () => {
    const { document } = new Window();
    const stage = document.createElement("div");
    const canvas = document.createElement("canvas");
    const input = document.createElement("input");
    const button = document.createElement("button");
    const area = document.createElement("textarea");
    stage.append(canvas, input, button, area);
    document.body.append(stage);
    expect(keyOnRoom(el(canvas), el(stage))).toBe(true);
    expect(keyOnRoom(el(document.body), el(stage))).toBe(true);
    expect(keyOnRoom(el(null), el(stage))).toBe(true);
    expect(keyOnRoom(el(input), el(stage))).toBe(false);
    expect(keyOnRoom(el(area), el(stage))).toBe(false);
    expect(keyOnRoom(el(button), el(stage))).toBe(false);
    // Another canvas (a game in a panel outside the stage) is not the room.
    const other = document.createElement("canvas");
    document.body.append(other);
    expect(keyOnRoom(el(other), el(stage))).toBe(false);
    stage.remove();
    other.remove();
  });
});

describe("isDoubleTap", () => {
  test("two taps within 350 ms", () => {
    expect(isDoubleTap(1_000, 1_300)).toBe(true);
    expect(isDoubleTap(1_000, 1_400)).toBe(false);
    expect(isDoubleTap(-Infinity, 1_000)).toBe(false);
  });
});

describe("the jump relay", () => {
  afterEach(() => clearJumps());

  test("the request carries nothing: extra fields are dropped, so no free text travels", () => {
    expect(LobbyClientEvent.parse({ kind: "jump" })).toEqual({ kind: "jump" });
    expect(LobbyClientEvent.parse({ kind: "jump", text: "hello" })).toEqual({ kind: "jump" });
    expect(LobbyServerEvent.safeParse({ kind: "jump", sub: "b", at: 5 }).success).toBe(true);
    expect(LobbyServerEvent.safeParse({ kind: "jump", sub: "b" }).success).toBe(false);
  });

  test("someone else's jump plays on them; your own echo is not played twice", () => {
    const person = (sub: string): LobbyPerson => ({
      sub,
      name: sub,
      initials: sub.toUpperCase(),
      avatar: DEFAULT_AVATAR,
      photo: null,
      x: 100,
      y: 100,
      facing: "down",
      badge: null,
      seat: null,
      idle: false,
      away: false,
      focus: null,
      bubble: null,
    });
    const state = createLobbyState(roomById("lounge"));
    applyEvent(state, { kind: "snapshot", you: "a", people: [person("a"), person("b")], muted_until: null }, 0);
    expect(applyEvent(state, { kind: "jump", sub: "b", at: 1 }, 10)).toBe("none");
    expect(jumpAge("b", 20)).toBe(10);
    applyEvent(state, { kind: "jump", sub: "a", at: 1 }, 10);
    expect(jumpAge("a", 20)).toBeNull();
    applyEvent(state, { kind: "jump", sub: "gone", at: 1 }, 10);
    expect(jumpAge("gone", 20)).toBeNull();
  });
});
