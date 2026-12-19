import { DEFAULT_AVATAR, type LobbyAvatar, type LobbyMe, type LobbyPerson } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import type { ChannelMessage, RealtimeClient, RealtimeStatus } from "../../lib/realtime";
import { createLobbySession, nextRoom, unreadAfter, wantsConnection, type RealtimeHold } from "./lobby-session";

const ME: LobbyMe = {
  avatar: DEFAULT_AVATAR,
  photo_url: null,
  last: null,
  stay_online: true,
  muted_until: null,
  kicked_until: null,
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
    now: () => Date.parse("2026-12-19T09:00:00Z"),
  });
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const event = (channel: string, data: unknown) => realtime.send(channel, { type: "event", data });
  const joinAs = (you: string, people: LobbyPerson[] = [person(you)]) =>
    event("lobby:lounge", { kind: "snapshot", you, people, muted_until: null });
  const chat = (sub: string, id: string) =>
    event("lobby:lounge", { kind: "chat", id, sub, name: sub, text: "hi", at: "2026-12-19T09:00:00.000Z" });
  return { session, realtime, settings, flush, event, joinAs, chat };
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

describe("rooms", () => {
  test("starts in the room the server remembers", async () => {
    const { session, realtime, flush } = await setup({ ...ME, last: { room: "cafe", x: 300, y: 300, facing: "left" } });
    const page = session.hold("page");
    await flush();
    expect(realtime.channels.has("lobby:cafe")).toBe(true);
    expect(session.getView().room).toBe("cafe");
    page();
  });

  test("the header alone moves on from a full room to the emptiest other one", async () => {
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
    expect([...realtime.channels.keys()], JSON.stringify(session.getView().directory?.rooms)).toContain("lobby:cafe");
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

  test("nextRoom tries each room once, emptiest first", () => {
    expect(nextRoom(new Set(["lounge"]), { library: 31, cafe: 1 })).toBe("cafe");
    expect(nextRoom(new Set(["lounge", "library", "cafe"]), {})).toBeNull();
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
