import { DEFAULT_AVATAR, isDeskPhone, phoneObjects, roomById, type LobbyOnline } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { addRecent, ago, initialsOf, LIFT_MS, phoneContacts, phoneMotion, readRecent, RECENT_MAX } from "./phone";

const person = (sub: string, name: string, extra: Partial<LobbyOnline> = {}): LobbyOnline => ({
  sub,
  name,
  initials: initialsOf(name),
  avatar: DEFAULT_AVATAR,
  photo: null,
  badge: null,
  room: "hallway",
  seated: false,
  focus: null,
  idle: false,
  away: false,
  ...extra,
});

test("the office and the reception desk each have a phone", () => {
  for (const id of ["hallway", "office"] as const) {
    const phones = roomById(id).objects.filter(isDeskPhone);
    expect(phones, id).toHaveLength(1);
    expect(phoneObjects(id)).toEqual(phones);
  }
});

test("contacts merge the lobby and the host, drop you, and list online first", () => {
  const online = [person("b", "Budi Santoso"), person("me", "Me"), person("c", "Citra", { away: true })];
  const host = [
    { id: "a", name: "Ani Wijaya", avatar: null, detail: "Warehouse" },
    { id: "b", name: "Budi S.", avatar: "/budi.png", detail: "Logistics" },
  ];
  const list = phoneContacts(online, host, "me");
  expect(list.map((c) => [c.id, c.presence])).toEqual([
    ["b", "online"],
    ["c", "away"],
    ["a", "offline"],
  ]);
  // The host's name and detail win; the lobby adds the look.
  expect(list[0]).toMatchObject({ name: "Budi S.", detail: "Logistics", photo: "/budi.png", avatar: DEFAULT_AVATAR });
  expect(list[2]).toMatchObject({ initials: "AW", avatar: null });
});

test("search ignores case and accents and also matches the detail line", () => {
  const host = [
    { id: "a", name: "José Rizal", avatar: null },
    { id: "b", name: "Dewi", avatar: null, detail: "Finance" },
  ];
  expect(phoneContacts([], host, null, "jose").map((c) => c.id)).toEqual(["a"]);
  expect(phoneContacts([], host, null, "FIN").map((c) => c.id)).toEqual(["b"]);
  expect(phoneContacts([], host, null, "zzz")).toEqual([]);
});

test("recent calls keep one entry per person, newest first, and survive bad storage", () => {
  let list = addRecent([], { id: "a", name: "A", kind: "voice", at: 1 });
  list = addRecent(list, { id: "b", name: "B", kind: "video", at: 2 });
  list = addRecent(list, { id: "a", name: "A", kind: "video", at: 3 });
  expect(list.map((c) => [c.id, c.kind])).toEqual([
    ["a", "video"],
    ["b", "video"],
  ]);
  for (let i = 0; i < 10; i++) list = addRecent(list, { id: `x${i}`, name: "X", kind: "voice", at: i });
  expect(list).toHaveLength(RECENT_MAX);
  expect(readRecent("nope")).toEqual([]);
  expect(readRecent([{ id: "a" }, { id: "b", name: "B", kind: "voice", at: 1 }])).toHaveLength(1);
});

test("ago words", () => {
  const now = 10 * 24 * 3_600_000;
  expect(ago(now - 10_000, now)).toBe("just now");
  expect(ago(now - 5 * 60_000, now)).toBe("5 min ago");
  expect(ago(now - 3 * 3_600_000, now)).toBe("3 h ago");
  expect(ago(now - 30 * 3_600_000, now)).toBe("yesterday");
  expect(ago(now - 4 * 24 * 3_600_000, now)).toBe("4 days ago");
});

test("the handset lifts while held and settles back; a ringing phone shakes and blinks", () => {
  const idle = { status: "idle" } as const;
  expect(phoneMotion(idle, true, 0, 0, false).lift).toBe(0);
  expect(phoneMotion(idle, true, 0, LIFT_MS, false).lift).toBe(1);
  expect(phoneMotion(idle, false, 0, LIFT_MS, false).lift).toBe(0);
  expect(phoneMotion(idle, true, 0, 10, true).lift).toBe(1);
  expect(phoneMotion(idle, true, 0, LIFT_MS, false).light).toBe(false);
  expect(phoneMotion({ status: "connected" }, true, 0, LIFT_MS, false).light).toBe(true);

  const ringing = { status: "ringing" } as const;
  const frames = Array.from({ length: 40 }, (_, i) => phoneMotion(ringing, false, 0, i * 50, false));
  expect(frames.some((m) => m.shake !== 0)).toBe(true);
  expect(frames.some((m) => m.light) && frames.some((m) => !m.light)).toBe(true);
  // Reduced motion: it blinks but never shakes.
  expect(Array.from({ length: 40 }, (_, i) => phoneMotion(ringing, false, 0, i * 50, true).shake)).toEqual(
    Array(40).fill(0),
  );
});
