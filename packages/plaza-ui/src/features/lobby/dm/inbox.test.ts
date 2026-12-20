import { DEFAULT_AVATAR, type LobbyOnline } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import type { HostConversation } from "../../../host-chat";
import { inboxOf, nameOf, toastsFor } from "./inbox";

const person = (sub: string, name: string, room: LobbyOnline["room"] = "lounge"): LobbyOnline => ({
  sub,
  name,
  initials: name.slice(0, 2).toUpperCase(),
  avatar: DEFAULT_AVATAR,
  photo: null,
  badge: null,
  room,
  seated: false,
  focus: null,
  idle: false,
  away: false,
});

const conversation = (sub: string, name: string, unread = 0): HostConversation => ({
  sub,
  name,
  avatarUrl: null,
  unread,
  preview: `last from ${name}`,
  lastAt: "2026-12-19T08:00:00Z",
});

describe("inboxOf", () => {
  test("keeps the host's order and marks who is in the lobby", () => {
    const inbox = inboxOf(
      [conversation("b", "Budi", 2), conversation("c", "Citra")],
      [person("c", "Citra", "cafe")],
      "a",
    );
    expect(inbox.recent.map((row) => [row.sub, row.unread, row.online?.room ?? null])).toEqual([
      ["b", 2, null],
      ["c", 0, "cafe"],
    ]);
  });

  test("lists people online you have not messaged, once each, without you", () => {
    const inbox = inboxOf(
      [conversation("b", "Budi")],
      [person("a", "Ana"), person("d", "Dewi"), person("b", "Budi"), person("c", "Citra"), person("d", "Dewi", "cafe")],
      "a",
    );
    expect(inbox.onlineNow.map((row) => row.sub)).toEqual(["c", "d"]);
    expect(inbox.onlineNow.every((row) => row.preview === null && row.unread === 0)).toBe(true);
  });

  test("leaves your notes to yourself in Chat", () => {
    expect(inboxOf([conversation("a", "Ana")], [], "a").recent).toEqual([]);
  });
});

test("a message toasts unless its conversation is open", () => {
  const message = { sub: "b", name: "Budi", avatarUrl: null, text: "hai" };
  expect(toastsFor(message, null)).toBe(true);
  expect(toastsFor(message, "c")).toBe(true);
  expect(toastsFor(message, "b")).toBe(false);
});

test("a name comes from the conversation, then the lobby", () => {
  expect(nameOf("b", [conversation("b", "Budi")], [person("b", "Budi L")])).toBe("Budi");
  expect(nameOf("c", [], [person("c", "Citra")])).toBe("Citra");
  expect(nameOf("x", [], [])).toBe("Someone");
});
