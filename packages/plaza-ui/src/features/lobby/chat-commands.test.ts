import { describe, expect, test } from "vite-plus/test";
import {
  commandsFor,
  fuzzyScore,
  helpLines,
  parseCommand,
  parseMinutes,
  suggest,
  type CommandContext,
} from "./chat-commands";

const people = [
  { sub: "ana", name: "Ana Putri", roomName: "Lounge" },
  { sub: "andi", name: "Andi Wijaya", roomName: "Cafe" },
  { sub: "budi", name: "Budi Santoso", roomName: "Lounge" },
];
const rooms = [
  { id: "hallway", name: "Lobby" },
  { id: "lounge", name: "Lounge" },
  { id: "server", name: "Server Room" },
];
const member: CommandContext = { isAdmin: false, people, rooms };
const admin: CommandContext = { isAdmin: true, people, rooms };
const ADMIN_ONLY = ["tp", "room", "bring", "mute", "unmute", "kick"];

describe("fuzzy matching", () => {
  test("prefix beats a later word, which beats letters in order; no match is null", () => {
    const prefix = fuzzyScore("bu", "Budi Santoso")!;
    const word = fuzzyScore("san", "Budi Santoso")!;
    const loose = fuzzyScore("bso", "Budi Santoso")!;
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(loose);
    expect(fuzzyScore("xyz", "Budi Santoso")).toBeNull();
    // Accents and case are ignored.
    expect(fuzzyScore("rene", "René")).toBe(1000);
  });
});

describe("which commands someone sees", () => {
  test("members never see teleports or moderation; admins see everything", () => {
    const names = commandsFor(false).map((spec) => spec.name);
    for (const name of ADMIN_ONLY) expect(names).not.toContain(name);
    expect(names).toEqual(expect.arrayContaining(["help", "me", "wave", "dm", "where", "seat", "pack", "look"]));
    expect(commandsFor(true).map((spec) => spec.name)).toEqual(expect.arrayContaining(ADMIN_ONLY));
  });

  test("/help lists the same filtered set as the palette", () => {
    expect(helpLines(false)).toHaveLength(commandsFor(false).length);
    expect(helpLines(false).some((line) => line.startsWith("/kick"))).toBe(false);
    expect(helpLines(true).some((line) => line.startsWith("/kick <person> [minutes]"))).toBe(true);
  });

  test("the palette offers only allowed commands, fuzzy", () => {
    expect(suggest("/", member).map((s) => s.label)).not.toContain("/tp <person>");
    expect(suggest("/k", member)).toEqual([]);
    expect(suggest("/k", admin)[0]).toMatchObject({ label: "/kick <person> [minutes]", value: "/kick " });
    expect(suggest("/hlp", member)[0]).toMatchObject({ value: "/help" });
    // A member typing an admin command past the name gets no person list either.
    expect(suggest("/tp an", member)).toEqual([]);
  });
});

describe("autocomplete arguments", () => {
  test("people by display name, with where they are", () => {
    const list = suggest("/wave an", member);
    // Name starts first; a match inside a name (Santoso) comes after.
    expect(list.map((s) => s.label)).toEqual(["Ana Putri", "Andi Wijaya", "Budi Santoso"]);
    expect(list[0]).toMatchObject({ detail: "Lounge", value: "/wave Ana Putri" });
    expect(suggest("/dm bud", member)[0]!.value).toBe("/dm Budi Santoso ");
  });

  test("lengths after the person for /mute, rooms for /room", () => {
    expect(suggest("/mute Budi Santoso ", admin).map((s) => s.value)).toContain("/mute Budi Santoso 15");
    expect(suggest("/room serv", admin)[0]).toMatchObject({ label: "Server Room", value: "/room Server Room" });
  });
});

describe("parsing", () => {
  test("full names with spaces, a first-name match, and @", () => {
    expect(parseCommand("/wave Ana Putri", member)).toMatchObject({
      ok: true,
      command: { name: "wave", action: "wave", person: { sub: "ana" } },
    });
    expect(parseCommand("/pat @budi", member)).toMatchObject({ ok: true, command: { person: { sub: "budi" } } });
    expect(parseCommand("/highfive Budi Santoso", member)).toMatchObject({ command: { action: "high-five" } });
  });

  test("an ambiguous or unknown person is a clear error", () => {
    const tied = parseCommand("/where an", member);
    expect(tied.ok).toBe(false);
    expect(parseCommand("/where zed", member)).toEqual({ ok: false, error: 'Nobody online is called "zed".' });
  });

  test("/dm keeps the message, /me and /status keep their text", () => {
    expect(parseCommand("/dm Budi Santoso see you at 3", member)).toMatchObject({
      command: { name: "dm", text: "see you at 3" },
    });
    expect(parseCommand("/me waves", member)).toEqual({ ok: true, command: { name: "me", text: "waves" } });
    expect(parseCommand("/status", member)).toEqual({ ok: true, command: { name: "status", text: "" } });
    expect(parseCommand("/me", member).ok).toBe(false);
  });

  test("admin commands: refused for members with a clear line, parsed for admins", () => {
    for (const line of ["/tp budi", "/bring budi", "/mute budi", "/unmute budi", "/kick budi", "/room lounge"])
      expect(parseCommand(line, member)).toEqual({ ok: false, error: `${line.split(" ")[0]} is for admins only.` });
    expect(parseCommand("/mute Budi Santoso 2h", admin)).toMatchObject({ command: { name: "mute", minutes: 120 } });
    expect(parseCommand("/kick budi", admin)).toMatchObject({ command: { name: "kick", minutes: 15 } });
    expect(parseCommand("/room server", admin)).toMatchObject({ command: { name: "room", room: { id: "server" } } });
  });

  test("unknown commands and bad lengths", () => {
    expect(parseCommand("/dance", member)).toEqual({
      ok: false,
      error: "There is no /dance command. Type /help for the list.",
    });
    expect(parseCommand("/mute budi forever", admin).ok).toBe(false);
    expect(parseMinutes("")).toBe(15);
    expect(parseMinutes("90m")).toBe(90);
    expect(parseMinutes("0")).toBeNull();
    expect(parseMinutes("99999")).toBeNull();
  });
});
