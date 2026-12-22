import { DEFAULT_AVATAR, type LobbyOnline } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { inboxOf } from "./dm/inbox";
import { phoneContacts } from "./phone";

const online = (sub: string, extra: Partial<LobbyOnline> = {}): LobbyOnline => ({
  sub,
  name: sub.toUpperCase(),
  initials: sub.slice(0, 1).toUpperCase(),
  avatar: DEFAULT_AVATAR,
  photo: null,
  badge: null,
  room: "lounge",
  seated: false,
  focus: null,
  idle: false,
  away: false,
  ...extra,
});

test("Messages: someone online with no chat shows their Space picture even without the photo face", () => {
  const { onlineNow } = inboxOf([], [online("b", { picture: "/api/assets/v2/static/x/", photo: null })], "me");
  expect(onlineNow[0]!.avatarUrl).toBe("/api/assets/v2/static/x/");
});

test("Messages: an older server sends no picture, the photo face's still works, else null", () => {
  expect(inboxOf([], [online("b", { photo: "https://cdn.test/b.png" })], "me").onlineNow[0]!.avatarUrl).toBe(
    "https://cdn.test/b.png",
  );
  expect(inboxOf([], [online("c")], "me").onlineNow[0]!.avatarUrl).toBeNull();
});

test("Phone: a lobby contact carries the real picture, not the character", () => {
  const [contact] = phoneContacts([online("b", { picture: "https://cdn.test/b.png" })], null, "me");
  expect(contact!.photo).toBe("https://cdn.test/b.png");
});
