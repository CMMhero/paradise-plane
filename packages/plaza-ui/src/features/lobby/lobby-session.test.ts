import {
  DEFAULT_AVATAR,
  LOBBY_ROOM_IDS,
  type LobbyAvatar,
  type LobbyMe,
  type LobbyPerson,
  type LobbyRoomId,
} from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import type { ChannelMessage, RealtimeClient, RealtimeStatus } from "../../lib/realtime";
import { createLobbySession, nextRoom, unreadAfter, wantsConnection, type RealtimeHold } from "./lobby-session";
import type { ActivitySource, PresenceReport } from "./presence-activity";

/** Saved in the Lounge, so the tests below run there; a newcomer starts in the Hallway (tested apart). */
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

async function setup(
  me: LobbyMe = ME,
  putAvatar?: (avatar: LobbyAvatar) => Promise<LobbyAvatar>,
  activity?: ActivitySource,
) {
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
    activity,
  });
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const event = (channel: string, data: unknown) => realtime.send(channel, { type: "event", data });
  const joinAs = (you: string, people: LobbyPerson[] = [person(you)]) =>
    event("lobby:lounge", { kind: "snapshot", you, people, muted_until: null });
  const chat = (sub: string, id: string) =>
    event("lobby:lounge", { kind: "chat", id, sub, name: sub, text: "hi", at: "2026-12-19T09:00:00.000Z" });
  return { session, realtime, settings, flush, event, joinAs, chat, clock };
}

describe("unread chat", () => {
  test("counts other people's lines, never your own, and nothing while you read", () => {
    expect(unreadAfter(0, { sub: "budi" }, "ana", false)).toBe(1);
    expect(unreadAfter(1, { sub: "ana" }, "ana", false)).toBe(1);
    expect(unreadAfter(3, { sub: "budi" }, "ana", true)).toBe(0);
  });

  test("the session counts lines that arrive while the chat is closed and clears them when it opens", async () => {
    const { session, flush, joinAs, chat } = await setup();
    const release = session.hold("page");
    await flush();
    joinAs("ana");
    chat("budi", "1");
    chat("ana", "2");
    chat("cici", "3");
    expect(session.getView().unread).toBe(2);
    expect(session.getView().lines.map((line) => line.id)).toEqual(["1", "2", "3"]);
    const stop = session.reading();
    expect(session.getView().unread).toBe(0);
    chat("budi", "4");
    expect(session.getView().unread).toBe(0);
    stop();
    chat("budi", "5");
    expect(session.getView().unread).toBe(1);
    release();
  });
});

describe("who keeps the lobby open", () => {
  const now = Date.parse("2026-12-19T09:00:00Z");
  test("the page always, the header only while staying online is on, nobody while kicked", () => {
    expect(wantsConnection({ page: 1, presence: 0 }, ME, null, now)).toBe(true);
    expect(wantsConnection({ page: 0, presence: 1 }, ME, null, now)).toBe(true);
    expect(wantsConnection({ page: 0, presence: 1 }, { stay_online: false }, null, now)).toBe(false);
    expect(wantsConnection({ page: 0, presence: 1 }, null, null, now)).toBe(false);
    expect(wantsConnection({ page: 1, presence: 1 }, ME, "2026-12-19T10:00:00Z", now)).toBe(false);
    expect(wantsConnection({ page: 1, presence: 0 }, ME, "2026-12-19T08:00:00Z", now)).toBe(true);
  });

  test("one subscription for page and header together; leaving the page keeps it while staying online", async () => {
    const { session, realtime, flush } = await setup();
    const header = session.hold("presence");
    await flush();
    const page = session.hold("page");
    await flush();
    expect(realtime.counts()).toEqual({ holds: 1, releases: 0 });
    expect([...realtime.channels.keys()].sort()).toEqual(["lobby", "lobby:lounge"]);
    page();
    expect(realtime.counts().releases).toBe(0);
    header();
    expect(realtime.counts()).toEqual({ holds: 1, releases: 1 });
    expect(realtime.channels.size).toBe(0);
  });

  test("with staying online off, closing the lobby page disconnects", async () => {
    const { session, realtime, flush, settings } = await setup();
    const header = session.hold("presence");
    const page = session.hold("page");
    await flush();
    await session.saveSettings({ stay_online: false });
    expect(settings).toEqual([false]);
    expect(realtime.channels.size).toBe(2);
    page();
    expect(realtime.channels.size).toBe(0);
    expect(session.getView().phase).toBe("off");
    header();
  });

  test("a kick drops the room and does not subscribe again until it ends", async () => {
    const { session, realtime, flush } = await setup();
    const page = session.hold("page");
    await flush();
    realtime.send("lobby:lounge", { type: "unsubscribed", reason: "kicked", until: "2026-12-19T10:00:00.000Z" });
    expect(session.getView().phase).toBe("kicked");
    expect(realtime.channels.size).toBe(0);
    const again = session.hold("presence");
    expect(realtime.channels.size).toBe(0);
    again();
    page();
  });
});

/** An activity source the test flips by hand. */
function fakeActivity() {
  const listeners = new Set<(report: PresenceReport) => void>();
  let away = false;
  const source: ActivitySource = {
    away: () => away,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    source,
    listeners,
    set(next: boolean) {
      away = next;
      for (const listener of listeners) listener({ away });
    },
  };
}

describe("presence", () => {
  const presenceSent = (published: { channel: string; data: unknown }[]) =>
    published.filter((entry) => (entry.data as { kind?: string }).kind === "presence");

  test("says whether you are at the tab on joining and on every change, only while in the room", async () => {
    const activity = fakeActivity();
    const { session, realtime, flush, joinAs } = await setup(ME, undefined, activity.source);
    activity.set(true);
    const header = session.hold("presence");
    await flush();
    // Not in the room yet: nothing to tell.
    activity.set(true);
    expect(presenceSent(realtime.published)).toEqual([]);
    joinAs("ana");
    expect(presenceSent(realtime.published)).toEqual([
      { channel: "lobby:lounge", data: { kind: "presence", away: true } },
    ]);
    activity.set(false);
    expect(presenceSent(realtime.published).at(-1)?.data).toEqual({ kind: "presence", away: false });
    header();
    // Disconnected: the session stops listening, so the page listeners go too.
    expect(activity.listeners.size).toBe(0);
  });

  test("/afk holds you away until you move your character", async () => {
    const activity = fakeActivity();
    const { session, realtime, flush, joinAs } = await setup(ME, undefined, activity.source);
    const header = session.hold("presence");
    await flush();
    joinAs("ana");
    session.setAway(true);
    expect(presenceSent(realtime.published).at(-1)?.data).toEqual({ kind: "presence", away: true });
    // Standing still keeps you away.
    session.walk(null, 16);
    expect(presenceSent(realtime.published).at(-1)?.data).toEqual({ kind: "presence", away: true });
    // The first step brings you back.
    session.walk({ dx: 1, dy: 0 }, 16);
    expect(presenceSent(realtime.published).at(-1)?.data).toEqual({ kind: "presence", away: false });
    header();
  });

  test("the page and the header together listen once and report once", async () => {
    const activity = fakeActivity();
    const { session, realtime, flush, joinAs } = await setup(ME, undefined, activity.source);
    const header = session.hold("presence");
    const page = session.hold("page");
    await flush();
    joinAs("ana");
    expect(activity.listeners.size).toBe(1);
    activity.set(true);
    expect(presenceSent(realtime.published)).toHaveLength(2);
    page();
    header();
  });
});

describe("rooms", () => {
  test("starts in the room the server remembers", async () => {
    const { session, realtime, flush } = await setup({ ...ME, last: { room: "cafe", x: 300, y: 300, facing: "left" } });
    const page = session.hold("page");
    await flush();
    expect(realtime.channels.has("lobby:cafe")).toBe(true);
    expect(session.getView().room).toBe("cafe");
    page();
  });

  test("someone with no saved place starts in the Hallway", async () => {
    const { session, realtime, flush } = await setup({ ...ME, last: null });
    const page = session.hold("page");
    await flush();
    expect(realtime.channels.has("lobby:hallway")).toBe(true);
    page();
  });

  test("the header alone moves on from a full room to the Hallway first", async () => {
    const { session, realtime, flush, event } = await setup();
    const header = session.hold("presence");
    await flush();
    event("lobby", {
      kind: "directory",
      rooms: [
        { id: "lounge", count: 48 },
        { id: "library", count: 30 },
        { id: "cafe", count: 2 },
      ],
      online: [],
    });
    realtime.send("lobby:lounge", { type: "unsubscribed", reason: "too_many", until: null });
    expect([...realtime.channels.keys()], JSON.stringify(session.getView().directory?.rooms)).toContain(
      "lobby:hallway",
    );
    header();
  });

  test("the page shows the full room instead of moving", async () => {
    const { session, realtime, flush } = await setup();
    const page = session.hold("page");
    await flush();
    realtime.send("lobby:lounge", { type: "unsubscribed", reason: "too_many", until: null });
    expect(session.getView().phase).toBe("full");
    page();
  });

  test("nextRoom tries the Hallway, then each room once, emptiest first", () => {
    expect(nextRoom(new Set(["lounge"]), { library: 31, cafe: 1 })).toBe("hallway");
    const busy = Object.fromEntries(LOBBY_ROOM_IDS.map((id) => [id, 5])) as Record<LobbyRoomId, number>;
    expect(nextRoom(new Set(["lounge", "hallway"]), { ...busy, library: 31, cafe: 1 })).toBe("cafe");
    expect(nextRoom(new Set(["lounge", "hallway"]), { library: 31, cafe: 1 })).toBe("pantry");
    expect(nextRoom(new Set(LOBBY_ROOM_IDS), {})).toBeNull();
  });
});

describe("walking and doors", () => {
  test("sitting down sends the last steps first, so none of them moves you once you sit", async () => {
    const { session, realtime, joinAs, flush, clock } = await setup();
    const page = session.hold("page");
    await flush();
    joinAs("me");
    clock.now += 100;
    session.walk({ tx: 420, ty: 320 }, 16);
    // Gathered for the next beat, not sent yet.
    session.walk({ tx: 420, ty: 320 }, 16);
    session.seat("sofa-top-1");
    const sent = realtime.published.map(({ data }) => (data as { kind: string }).kind);
    expect(sent.slice(sent.indexOf("input"))).toEqual(["input", "input", "sit"]);
    page();
  });

  test("walking shows at once and goes to the server as numbered inputs", async () => {
    const { session, realtime, flush, joinAs, clock } = await setup();
    const page = session.hold("page");
    await flush();
    joinAs("ana");
    clock.now += 100;
    session.walk({ dx: 1, dy: 0 }, 50);
    expect(session.state.current.self!.pos.x).toBeCloseTo(100 + 234 * 0.05);
    const sent = realtime.published.filter((p) => (p.data as { kind: string }).kind === "input");
    expect(sent).toEqual([
      { channel: "lobby:lounge", data: { kind: "input", inputs: [{ seq: 1, steps: [{ ms: 50, dx: 1, dy: 0 }] }] } },
    ]);
    page();
  });

  test("a door asks the server first, then follows it into the next room; a refusal stays put and says why", async () => {
    const { session, realtime, flush, joinAs, event } = await setup();
    const page = session.hold("page");
    const refusals: string[] = [];
    session.onEvent((e) => e.kind === "door_refused" && refusals.push(`${e.room}:${e.reason}`));
    await flush();
    joinAs("ana");

    session.enterDoor("hallway");
    expect(realtime.published.at(-1)).toEqual({ channel: "lobby:lounge", data: { kind: "door", door: "hallway" } });
    expect(session.getView().travelling).toBe(true);
    event("lobby:lounge", { kind: "door", door: "hallway", room: "hallway", open: false, reason: "full" });
    expect(session.getView().travelling).toBe(false);
    expect(refusals).toEqual(["hallway:full"]);
    expect(realtime.channels.has("lobby:lounge")).toBe(true);

    session.enterDoor("hallway");
    event("lobby:lounge", { kind: "door", door: "hallway", room: "hallway", open: true, reason: null });
    expect(realtime.channels.has("lobby:hallway")).toBe(true);
    expect(realtime.channels.has("lobby:lounge")).toBe(false);
    expect(session.getView().travelling).toBe(true);
    event("lobby:hallway", { kind: "snapshot", you: "ana", people: [person("ana")], muted_until: null });
    expect(session.getView()).toMatchObject({ room: "hallway", travelling: false, phase: "in" });
    page();
  });
});

describe("saving the look", () => {
  test("shows at once and goes back when the server refuses", async () => {
    let refuse = false;
    const { session, flush } = await setup(ME, async (avatar) => {
      if (refuse) throw new Error("no");
      return avatar;
    });
    const page = session.hold("page");
    await flush();
    const hat: LobbyAvatar = { ...DEFAULT_AVATAR, hat: "crown" };
    const saving = session.saveAvatar(hat);
    expect(session.getView().me?.avatar.hat).toBe("crown");
    await saving;
    expect(session.getView().me?.avatar.hat).toBe("crown");
    refuse = true;
    await expect(session.saveAvatar({ ...hat, pet: "duck" })).rejects.toThrow();
    expect(session.getView().me?.avatar).toEqual(hat);
    page();
  });
});
