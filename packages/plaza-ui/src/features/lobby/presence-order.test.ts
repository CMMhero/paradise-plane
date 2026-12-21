import { DEFAULT_AVATAR, type LobbyOnline } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { dedupeOnline, peopleSections } from "./presence-order";

function person(sub: string, name: string, over: Partial<LobbyOnline> = {}): LobbyOnline {
  return {
    sub,
    name,
    initials: name.slice(0, 2).toUpperCase(),
    avatar: DEFAULT_AVATAR,
    photo: null,
    badge: null,
    room: "lounge",
    seated: false,
    focus: null,
    idle: false,
    away: false,
    ...over,
  };
}

test("a ghost of you in another room is dropped for the one in your room", () => {
  const ghost = person("me", "Marvel", { room: "pantry", away: true });
  const real = person("me", "Marvel", { room: "lounge", seated: true });
  const list = dedupeOnline([ghost, person("a", "Andri"), real], "me", "lounge");
  expect(list.map((entry) => `${entry.sub}:${entry.room}`)).toEqual(["a:lounge", "me:lounge"]);
});

test("for anyone else the entry that is not away wins, else the first", () => {
  const away = person("b", "Budi", { room: "lounge", away: true });
  const here = person("b", "Budi", { room: "pantry" });
  expect(dedupeOnline([away, here], "me", "lounge")).toEqual([here]);
  const first = person("c", "Citra", { room: "lounge", idle: true });
  const second = person("c", "Citra", { room: "pantry", idle: true });
  expect(dedupeOnline([first, second], "me", "lounge")).toEqual([first]);
});

test("sections: you first in this room, then elsewhere, then away; division first, then by name", () => {
  const online = [
    person("z", "Zara"),
    person("me", "Marvel", { away: true }),
    person("y", "Yusuf", { badge: { code: "IT", emoji: "💻" } }),
    person("e", "Eka", { room: "pantry" }),
    person("w", "Wati", { room: "pantry", away: true }),
    person("v", "Vino", { idle: true }),
  ];
  const sections = peopleSections(online, { you: "me", room: "lounge", division: "IT" });
  expect(sections.map((section) => [section.id, section.people.map((entry) => entry.name)])).toEqual([
    ["here", ["Marvel", "Yusuf", "Zara"]],
    ["elsewhere", ["Eka"]],
    ["away", ["Vino", "Wati"]],
  ]);
});

test("a query keeps matching names, divisions and rooms, and drops empty sections", () => {
  const online = [person("a", "Andri"), person("b", "Budi", { room: "pantry", badge: { code: "ENG", emoji: "" } })];
  const byName = peopleSections(online, { you: null, room: "lounge", division: null, query: " andr " });
  expect(byName.map((section) => section.id)).toEqual(["here"]);
  expect(peopleSections(online, { you: null, room: "lounge", division: null, query: "eng" })[0]!.people[0]!.sub).toBe(
    "b",
  );
  expect(peopleSections(online, { you: null, room: "lounge", division: null, query: "pantry" })).toHaveLength(1);
});
