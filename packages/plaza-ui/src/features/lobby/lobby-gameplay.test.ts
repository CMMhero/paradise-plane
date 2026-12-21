import {
  DEFAULT_AVATAR,
  ROOM_CHANGE_COOLDOWN_MS,
  TYPING_EXPIRE_MS,
  TYPING_SEND_EVERY_MS,
  roomById,
  type LobbyAvatar,
  type LobbyMe,
  type LobbyPerson,
} from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import type { ChannelMessage, RealtimeClient, RealtimeStatus } from "../../lib/realtime";
import { createLobbySession, type RealtimeHold } from "./lobby-session";
import { applyEvent, createLobbyState, typingAt } from "./lobby-state";

const ME: LobbyMe = {
  avatar: DEFAULT_AVATAR,
  photo_url: null,
  last: { room: "lounge", x: 600, y: 600, facing: "down" },
  stay_online: true,
  muted_until: null,
  kicked_until: null,
  season: null,
};
const person = (sub: string): LobbyPerson => ({
  sub,
  name: sub,
  initials: sub[0]!.toUpperCase(),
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

/** A fake realtime hub: records subscriptions and lets the test deliver server messages. */
function fakeRealtime() {
  const channels = new Map<string, (message: ChannelMessage) => void>();
  const published: { channel: string; data: unknown }[] = [];
  let holds = 0;
  let releases = 0;
  const client: RealtimeClient = {
    subscribe(channel, listener) {
      channels.set(channel, listener);
      return () => channels.delete(channel);
    },
    publish(channel, data) {
      published.push({ channel, data });
      return channels.has(channel);
    },
    status: () => "open" as RealtimeStatus,
    wake() {},
    close() {},
  };
  const hold = (): RealtimeHold => {
    holds += 1;
    return {
      client,
      status: () => "open",
      onStatus: () => () => {},
      release: () => {
        releases += 1;
      },
    };
  };
  return {
    hold,
    channels,
    published,
    counts: () => ({ holds, releases }),
    send: (channel: string, message: ChannelMessage) => channels.get(channel)?.(message),
  };
}

async function setup(me: LobbyMe = ME, putAvatar?: (avatar: LobbyAvatar) => Promise<LobbyAvatar>) {
  const realtime = fakeRealtime();
  const settings: boolean[] = [];
  const clock = { now: Date.parse("2026-12-19T09:00:00Z") };
  const session = createLobbySession({
    holdRealtime: realtime.hold,
    fetchMe: async () => me,
    putAvatar: putAvatar ?? (async (avatar) => avatar),
    putSettings: async (next) => {
      settings.push(next.stay_online);
      return next;
    },
    schedule: (fn) => {
      fn();
      return 1;
    },
    cancel: () => {},
    hidden: () => false,
    storage: null,
    now: () => clock.now,
  });
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const event = (channel: string, data: unknown) => realtime.send(channel, { type: "event", data });
  const joinAs = (you: string, people: LobbyPerson[] = [person(you)]) =>
    event("lobby:lounge", { kind: "snapshot", you, people, muted_until: null });
  const chat = (sub: string, id: string) =>
    event("lobby:lounge", { kind: "chat", id, sub, name: sub, text: "hi", at: "2026-12-19T09:00:00.000Z" });
  return { session, realtime, settings, flush, event, joinAs, chat, clock };
}

const kinds = (realtime: ReturnType<typeof fakeRealtime>, kind: string) =>
  realtime.published
    .filter((p) => (p.data as { kind: string }).kind === kind)
    .map((p) => p.data as Record<string, unknown>);

describe("room-change cooldown (client)", () => {
  async function through() {
    const ctx = await setup();
    const page = ctx.session.hold("page");
    await ctx.flush();
    ctx.joinAs("ana");
    ctx.session.enterDoor("hallway");
    ctx.event("lobby:lounge", { kind: "door", door: "hallway", room: "hallway", open: true, reason: null });
    ctx.event("lobby:hallway", { kind: "snapshot", you: "ana", people: [person("ana")], muted_until: null });
    return { ...ctx, page };
  }

  test("a door asked for right after arriving is not sent: no request, no fade", async () => {
    const { session, realtime, clock, page } = await through();
    const before = kinds(realtime, "door").length;
    clock.now += ROOM_CHANGE_COOLDOWN_MS - 1;
    session.enterDoor("garage");
    expect(kinds(realtime, "door")).toHaveLength(before);
    expect(session.getView().travelling).toBe(false);
    clock.now += 2;
    session.enterDoor("garage");
    expect(kinds(realtime, "door")).toHaveLength(before + 1);
    page();
  });

  test("a request still waiting for its answer blocks a second one (rapid spamming sends one)", async () => {
    const { session, realtime, flush, joinAs, page } = await (async () => {
      const ctx = await setup();
      const p = ctx.session.hold("page");
      await ctx.flush();
      ctx.joinAs("ana");
      return { ...ctx, page: p };
    })();
    session.enterDoor("hallway");
    session.enterDoor("hallway");
    session.enterDoor("hallway");
    expect(kinds(realtime, "door")).toHaveLength(1);
    void flush;
    void joinAs;
    page();
  });

  test("a refusal does not start the cooldown, and a cooldown refusal from the server is reported", async () => {
    const { session, realtime, flush, joinAs, event } = await setup();
    const page = session.hold("page");
    const refusals: string[] = [];
    session.onEvent((e) => e.kind === "door_refused" && refusals.push(e.reason));
    await flush();
    joinAs("ana");
    session.enterDoor("hallway");
    event("lobby:lounge", { kind: "door", door: "hallway", room: "hallway", open: false, reason: "cooldown" });
    expect(refusals).toEqual(["cooldown"]);
    session.enterDoor("hallway");
    expect(kinds(realtime, "door")).toHaveLength(2);
    page();
  });
});

describe("typing (client)", () => {
  test("sends at most one start per throttle window, stops at once, and only when a start is out", async () => {
    const { session, realtime, clock, flush, joinAs } = await setup();
    const page = session.hold("page");
    await flush();
    joinAs("ana");
    session.typing(false);
    expect(kinds(realtime, "typing")).toHaveLength(0);
    session.typing(true);
    clock.now += 500;
    session.typing(true);
    expect(kinds(realtime, "typing")).toEqual([{ kind: "typing", on: true }]);
    clock.now += TYPING_SEND_EVERY_MS;
    session.typing(true);
    expect(kinds(realtime, "typing")).toHaveLength(2);
    session.typing(false);
    session.typing(false);
    expect(kinds(realtime, "typing").map((m) => m.on)).toEqual([true, true, false]);
    page();
  });

  test("a direct-message typing goes to its person, separately from the room's, and is cleared on room change", async () => {
    const { session, realtime, flush, joinAs } = await setup();
    const page = session.hold("page");
    await flush();
    joinAs("ana");
    session.typing(true);
    session.typing(true, "budi");
    expect(kinds(realtime, "typing")).toEqual([
      { kind: "typing", on: true },
      { kind: "typing", on: true, to: "budi" },
    ]);
    // A new room starts clean: the next keystroke goes out again.
    session.pickRoom("hallway");
    session.typing(true);
    expect(kinds(realtime, "typing")).toHaveLength(2);
    page();
  });

  test("hearing a direct-message typing shows it in the view until it stops or lapses", async () => {
    const { session, flush, joinAs, event } = await setup();
    const page = session.hold("page");
    await flush();
    joinAs("ana");
    event("lobby:lounge", { kind: "typing", sub: "budi", on: true, dm: true });
    expect(session.getView().dmTyping).toEqual(["budi"]);
    event("lobby:lounge", { kind: "typing", sub: "budi", on: false, dm: true });
    expect(session.getView().dmTyping).toEqual([]);
    page();
  });

  test("a room typing bubble shows, expires by itself, and a chat line clears it", () => {
    const state = createLobbyState(roomById("lounge"));
    applyEvent(
      state,
      { kind: "snapshot", you: "ana", people: [person("ana"), person("budi")], muted_until: null },
      1_000,
    );
    applyEvent(state, { kind: "typing", sub: "budi", on: true }, 1_000);
    const budi = state.people.get("budi")!;
    expect(typingAt(budi, 1_000 + TYPING_EXPIRE_MS - 1)).toBe(true);
    expect(typingAt(budi, 1_000 + TYPING_EXPIRE_MS)).toBe(false);
    applyEvent(state, { kind: "typing", sub: "budi", on: true }, 2_000);
    applyEvent(
      state,
      { kind: "chat", id: "1", sub: "budi", name: "budi", text: "hi", at: "2026-12-19T09:00:00.000Z" },
      2_100,
    );
    expect(typingAt(budi, 2_200)).toBe(false);
    // Someone who left (or never was here) leaves nothing behind.
    expect(applyEvent(state, { kind: "typing", sub: "ghost", on: true }, 3_000)).toBe("none");
    expect(state.people.has("ghost")).toBe(false);
  });
});
