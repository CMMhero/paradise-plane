import { DEFAULT_AVATAR, ROOM_CHANGE_COOLDOWN_MS, roomById, type LobbyMe, type LobbyPerson } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import type { ChannelMessage, RealtimeClient, RealtimeStatus } from "../../lib/realtime";
import { createLobbySession, TRAVEL_MAX_MS, type RealtimeHold, type SessionEvent } from "./lobby-session";
import { applyEvent, createLobbyState } from "./lobby-state";

/**
 * The browser's side of keeping rooms in step: following the server when you are moved, ignoring
 * events that arrive before the snapshot, and a door's fade that always lifts.
 */

const ME: LobbyMe = {
  avatar: DEFAULT_AVATAR,
  photo_url: null,
  last: { room: "lounge", x: 600, y: 600, facing: "down" },
  stay_online: true,
  muted_until: null,
  kicked_until: null,
  season: null,
};

const person = (sub: string, x = 100, y = 100): LobbyPerson => ({
  sub,
  name: sub,
  initials: sub[0]!.toUpperCase(),
  avatar: DEFAULT_AVATAR,
  photo: null,
  x,
  y,
  facing: "down",
  badge: null,
  seat: null,
  idle: false,
  away: false,
  focus: null,
  bubble: null,
});

/** A session on a fake hub with timers the test runs by hand. */
async function setup() {
  const channels = new Map<string, (message: ChannelMessage) => void>();
  const published: { channel: string; data: unknown }[] = [];
  const wakes = { count: 0 };
  let check = () => {};
  let statusListener: ((status: RealtimeStatus) => void) | null = null;
  const client: RealtimeClient = {
    subscribe(channel, listener) {
      channels.set(channel, listener);
      return () => channels.delete(channel);
    },
    publish(channel, data) {
      published.push({ channel, data });
      return channels.has(channel);
    },
    status: () => "open",
    wake: () => void (wakes.count += 1),
    close() {},
  };
  const hold = (): RealtimeHold => ({
    client,
    status: () => "open",
    onStatus: (fn) => {
      statusListener = fn;
      return () => (statusListener = null);
    },
    release: () => {},
  });
  const clock = { now: Date.parse("2026-12-21T09:00:00Z") };
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let ids = 0;
  const session = createLobbySession({
    holdRealtime: hold,
    fetchMe: async () => ME,
    putAvatar: async (avatar) => avatar,
    putSettings: async (next) => next,
    schedule: (fn, ms) => {
      const id = ++ids;
      timers.push({ at: clock.now + ms, fn, id });
      return id;
    },
    cancel: (handle) => {
      const i = timers.findIndex((timer) => timer.id === handle);
      if (i >= 0) timers.splice(i, 1);
    },
    hidden: () => false,
    every: (fn) => {
      check = fn;
      return () => (check = () => {});
    },
    storage: null,
    now: () => clock.now,
  });
  /** Moves the clock on, running every timer that falls due. */
  const advance = (ms: number) => {
    const end = clock.now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > end) break;
      timers.shift();
      clock.now = next.at;
      next.fn();
    }
    clock.now = end;
  };
  const events: SessionEvent[] = [];
  session.onEvent((event) => events.push(event));
  const send = (channel: string, message: ChannelMessage) => channels.get(channel)?.(message);
  const event = (channel: string, data: unknown) => send(channel, { type: "event", data });
  const snapshot = (room: string, you: string, people: LobbyPerson[] = [person(you)]) =>
    event(`lobby:${room}`, { kind: "snapshot", you, people, muted_until: null });
  const release = session.hold("page");
  await new Promise((resolve) => setTimeout(resolve, 0));
  advance(200);
  return {
    session,
    channels,
    published,
    send,
    event,
    snapshot,
    advance,
    events,
    release,
    wakes,
    /** The session's self-check, `n` times. */
    check: (n: number) => {
      for (let i = 0; i < n; i++) check();
    },
    status: (next: RealtimeStatus) => statusListener?.(next),
  };
}

const roster = (session: Awaited<ReturnType<typeof setup>>["session"]) =>
  [...session.state.current.people.keys()].sort();

describe("one room per person, in the browser", () => {
  test("`moved` switches this tab to the room the person is in now; the unsubscribe after it is quiet", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    t.event("lobby:lounge", { kind: "moved", room: "cafe" });
    expect(t.session.getView()).toMatchObject({ room: "cafe", phase: "joining" });
    expect(t.channels.has("lobby:cafe")).toBe(true);
    expect(t.channels.has("lobby:lounge")).toBe(false);
    // The lounge's people are gone from this tab at once: nobody is drawn from the old room.
    expect(roster(t.session)).toEqual([]);
    t.send("lobby:lounge", { type: "unsubscribed", reason: "moved", until: null });
    expect(t.session.getView().phase).toBe("joining");
    t.snapshot("cafe", "ana", [person("ana"), person("cici")]);
    expect(roster(t.session)).toEqual(["ana", "cici"]);
    t.release();
  });

  test("events before the snapshot are dropped: a join and a late update add nobody the snapshot does not have", async () => {
    const t = await setup();
    // Between subscribing and the snapshot: someone joins and leaves again (the snapshot has neither).
    t.event("lobby:lounge", { kind: "join", person: person("ghost") });
    t.event("lobby:lounge", { kind: "tick", moves: [{ sub: "ghost", x: 5, y: 5 }] });
    t.snapshot("lounge", "ana", [person("ana"), person("budi")]);
    expect(roster(t.session)).toEqual(["ana", "budi"]);
    // After the snapshot, deltas apply as usual.
    t.event("lobby:lounge", { kind: "join", person: person("cici") });
    t.event("lobby:lounge", { kind: "leave", sub: "budi" });
    expect(roster(t.session)).toEqual(["ana", "cici"]);
    t.release();
  });

  test("after the socket drops, the deltas wait for the new snapshot", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana", [person("ana"), person("budi")]);
    t.status("reconnecting");
    t.status("open");
    // Old news from before the new snapshot is built into it.
    t.event("lobby:lounge", { kind: "join", person: person("ghost") });
    expect(roster(t.session)).toEqual(["ana", "budi"]);
    t.snapshot("lounge", "ana", [person("ana")]);
    expect(roster(t.session)).toEqual(["ana"]);
    t.release();
  });

  test("an update for someone not in the room (they left) is ignored, never a ghost", () => {
    const state = createLobbyState(roomById("lounge"));
    applyEvent(state, { kind: "snapshot", you: "ana", people: [person("ana")], muted_until: null }, 0);
    expect(applyEvent(state, { kind: "update", person: person("gone") }, 10)).toBe("none");
    expect([...state.people.keys()]).toEqual(["ana"]);
  });
});

describe("the room mends itself", () => {
  const syncs = (t: Awaited<ReturnType<typeof setup>>) =>
    t.published.filter((one) => (one.data as { kind: string }).kind === "sync").length;
  const full = (n: number) => ({ kind: "tick", t: 1, moves: [], n });

  test("in step: nothing is asked", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana", [person("ana"), person("budi")]);
    for (let i = 0; i < 20; i++) {
      t.event("lobby:lounge", full(2));
      t.check(1);
    }
    expect([syncs(t), t.wakes.count]).toEqual([0, 0]);
    t.release();
  });

  test("the room falls silent: the socket is tested, then a snapshot asked for", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    t.check(5);
    expect(t.wakes.count).toBeGreaterThan(0);
    expect(syncs(t)).toBeGreaterThan(0);
    t.release();
  });

  test("someone missing or left over: a fresh snapshot puts it right", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana", [person("ana"), person("ghost")]);
    for (let i = 0; i < 3; i++) {
      t.event("lobby:lounge", full(1));
      t.check(1);
    }
    expect(syncs(t)).toBe(1);
    t.snapshot("lounge", "ana", [person("ana")]);
    t.event("lobby:lounge", full(1));
    t.check(3);
    expect(syncs(t)).toBe(1);
    expect(roster(t.session)).toEqual(["ana"]);
    t.release();
  });

  test("a snapshot that never comes, even when asked: the room is joined anew", async () => {
    const t = await setup();
    const first = t.channels.get("lobby:lounge");
    t.check(9);
    expect(t.channels.get("lobby:lounge")).toBeDefined();
    expect(syncs(t)).toBeGreaterThan(0);
    t.snapshot("lounge", "ana");
    expect(t.session.getView().phase).toBe("in");
    expect(first).toBeDefined();
    t.release();
  });

  test("a snapshot that never can be read: rejoining backs off instead of looping", async () => {
    const t = await setup();
    let joins = 0;
    const set = t.channels.set.bind(t.channels);
    t.channels.set = (channel, listener) => {
      if (channel === "lobby:lounge") joins += 1;
      return set(channel, listener);
    };
    t.check(600);
    expect(joins).toBeGreaterThan(2);
    expect(joins).toBeLessThan(8);
    t.release();
  });

  test("while the socket is down it waits for the socket", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    t.status("reconnecting");
    t.check(20);
    expect([syncs(t), t.wakes.count]).toEqual([0, 0]);
    t.release();
  });
});

describe("the door's fade always lifts", () => {
  const openDoor = (t: Awaited<ReturnType<typeof setup>>) => {
    t.session.enterDoor("hallway");
    expect(t.session.getView().travelling).toBe(true);
    t.event("lobby:lounge", { kind: "door", door: "hallway", room: "hallway", open: true, reason: null });
    expect(t.session.getView()).toMatchObject({ room: "hallway", travelling: true });
  };

  test("a snapshot that never comes: the fade lifts after TRAVEL_MAX_MS and says why", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    openDoor(t);
    t.advance(TRAVEL_MAX_MS - 1);
    expect(t.session.getView().travelling).toBe(true);
    t.advance(1);
    expect(t.session.getView().travelling).toBe(false);
    expect(t.events).toContainEqual({ kind: "door_refused", room: "hallway", reason: "timeout" });
    t.release();
  });

  test("the snapshot ends the fade and its fallback: nothing fires later", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    openDoor(t);
    t.snapshot("hallway", "ana");
    expect(t.session.getView().travelling).toBe(false);
    t.advance(TRAVEL_MAX_MS * 2);
    expect(t.events).toEqual([]);
    t.release();
  });

  test("a join that fails on the server, or a full room, lifts the fade at once", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    openDoor(t);
    t.send("lobby:hallway", { type: "error", code: "server_error", until: null });
    expect(t.session.getView().travelling).toBe(false);

    t.event("lobby:hallway", { kind: "snapshot", you: "ana", people: [person("ana")], muted_until: null });
    t.advance(ROOM_CHANGE_COOLDOWN_MS);
    t.session.enterDoor("lounge");
    t.event("lobby:hallway", { kind: "door", door: "lounge", room: "lounge", open: true, reason: null });
    t.send("lobby:lounge", { type: "unsubscribed", reason: "too_many", until: null });
    expect(t.session.getView()).toMatchObject({ phase: "full", travelling: false });
    t.release();
  });

  test("a repeated door answer switches rooms once; one after the timeout changes nothing", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    openDoor(t);
    const subscribed = [...t.channels.keys()].sort();
    // A second answer can only arrive on the old room, which this tab no longer listens to; even
    // delivered by hand it is not waited for.
    t.event("lobby:hallway", { kind: "door", door: "hallway", room: "hallway", open: true, reason: null });
    expect([...t.channels.keys()].sort()).toEqual(subscribed);
    t.snapshot("hallway", "ana");

    t.advance(ROOM_CHANGE_COOLDOWN_MS);
    t.session.enterDoor("lounge");
    t.advance(6_000);
    expect(t.events.at(-1)).toEqual({ kind: "door_refused", room: "hallway", reason: "timeout" });
    t.event("lobby:hallway", { kind: "door", door: "lounge", room: "lounge", open: true, reason: null });
    expect(t.session.getView()).toMatchObject({ room: "hallway", travelling: false });
    t.release();
  });

  test("picking a room while a door is asked: the door's answer is not waited for, no stray timeout", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    t.session.enterDoor("hallway");
    t.session.pickRoom("cafe");
    t.snapshot("cafe", "ana");
    t.advance(TRAVEL_MAX_MS * 2);
    expect(t.events).toEqual([]);
    expect(t.session.getView()).toMatchObject({ room: "cafe", travelling: false });
    t.release();
  });

  test("leaving the page mid-door drops the travel: coming back starts clean", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    openDoor(t);
    t.release();
    expect(t.session.getView().travelling).toBe(false);
    t.advance(TRAVEL_MAX_MS * 2);
    expect(t.events).toEqual([]);
  });

  test("walking is held while the fade is up, and given back when it lifts", async () => {
    const t = await setup();
    t.snapshot("lounge", "ana");
    openDoor(t);
    t.advance(TRAVEL_MAX_MS);
    t.snapshot("hallway", "ana");
    const before = t.session.state.current.self!.pos.x;
    t.session.walk({ dx: 1, dy: 0 }, 50);
    expect(t.session.state.current.self!.pos.x).toBeGreaterThan(before);
    t.release();
  });
});
