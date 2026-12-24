import { describe, expect, test } from "vite-plus/test";
import {
  commandHint,
  commandProblem,
  commandsFor,
  fuzzyMatch,
  fuzzyScore,
  ghostText,
  helpText,
  helpLines,
  parseCommand,
  parseMinutes,
  suggest,
  suggestMentions,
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
    expect(suggest("/", member).map((s) => s.label)).not.toContain("/tp");
    expect(suggest("/k", member)).toEqual([]);
    expect(suggest("/k", admin)[0]).toMatchObject({ label: "/kick", value: "/kick " });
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
    expect(suggest("/mute Budi Santoso ", admin).map((s) => s.value)).toEqual([
      "/mute Budi Santoso 5m",
      "/mute Budi Santoso 15m",
      "/mute Budi Santoso 1h",
      "/mute Budi Santoso 24h",
    ]);
    expect(suggest("/mute Budi Santoso 1", admin).map((s) => s.label)).toEqual(["15m", "1h"]);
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
    expect(parseCommand("/hug", member)).toEqual({
      ok: false,
      error: "There is no /hug command. Type /help for the list.",
    });
    expect(parseCommand("/mute budi forever", admin).ok).toBe(false);
    expect(parseMinutes("")).toBe(15);
    expect(parseMinutes("90m")).toBe(90);
    expect(parseMinutes("0")).toBeNull();
    expect(parseMinutes("99999")).toBeNull();
  });
});

describe("the palette (v2.41.4)", () => {
  test("fuzzy matches say which letters matched, accents and case aside", () => {
    expect(fuzzyMatch("bu", "Budi Santoso")).toMatchObject({ indices: [0, 1] });
    expect(fuzzyMatch("san", "Budi Santoso")).toMatchObject({ indices: [5, 6, 7] });
    expect(fuzzyMatch("bso", "Budi Santoso")!.indices).toEqual([0, 5, 9]);
    expect(fuzzyMatch("rene", "René")).toMatchObject({ score: 1000, indices: [0, 1, 2, 3] });
  });

  test("a lone / lists every command you may use by category, admin ones last and never cut short", () => {
    const all = suggest("/", admin);
    expect(all.map((s) => s.label)).toEqual(commandsFor(true).map((spec) => `/${spec.name}`));
    expect(all.filter((s) => s.group === "Admin").map((s) => s.label)).toEqual([
      "/tp",
      "/room",
      "/bring",
      "/mute",
      "/unmute",
      "/kick",
    ]);
    expect([...new Set(all.map((s) => s.group))]).toEqual(["Social", "Move", "Status", "Panels", "Admin"]);
    expect(suggest("/", member).some((s) => s.group === "Admin")).toBe(false);
    // Typed letters: ranked, with the matched letters of the name marked (after the "/").
    expect(suggest("/fol", member)[0]).toMatchObject({ label: "/follow", match: [1, 2, 3] });
  });

  test("people: recent first, then the nearest in your room; handles match too", () => {
    const ctx = {
      ...member,
      people: [
        { sub: "ana", name: "Ana Putri", here: true, distance: 6 },
        { sub: "budi", name: "Budi Santoso", handle: "bsan" },
        { sub: "citra", name: "Citra Dewi", here: true, distance: 1 },
      ],
      recent: ["budi"],
    };
    const list = suggest("/follow ", ctx);
    expect(list.map((s) => s.person?.sub)).toEqual(["budi", "citra", "ana"]);
    expect(list[0]!.group).toBe("Recent");
    expect(list[1]!.detail).toBe("Here, 1 tiles away");
    expect(suggest("/tp bsa", { ...ctx, isAdmin: true })[0]!.person?.sub).toBe("budi");
    expect(parseCommand("/sit bsan", ctx)).toMatchObject({
      ok: true,
      command: { name: "sit", person: { sub: "budi" } },
    });
  });

  test("rooms show head counts; a locked one is greyed with its reason and cannot run", () => {
    const ctx = {
      ...admin,
      rooms: [
        { id: "lounge", name: "Lounge", count: 3, locked: "You are here" },
        { id: "cafe", name: "Cafe", count: 1, locked: null },
      ],
    };
    const list = suggest("/room ", ctx);
    expect(list.map((s) => [s.label, s.detail, s.disabled ?? null])).toEqual([
      ["Cafe", "1 person", null],
      ["Lounge", "You are here", "You are here"],
    ]);
    expect(parseCommand("/room lounge", ctx)).toEqual({ ok: false, error: "Lounge: You are here." });
  });

  test("/status offers your recent notes then presets; /me common emotes; both by prefix only", () => {
    const ctx = { ...member, notes: ["Fixing the printer"] };
    const notes = suggest("/status ", ctx);
    expect(notes[0]).toMatchObject({ label: "Fixing the printer", group: "Your recent notes" });
    expect(notes.some((s) => s.label === "In a meeting" && s.group === "Presets")).toBe(true);
    expect(suggest("/status in a", ctx).map((s) => s.value)).toEqual(["/status In a meeting"]);
    expect(suggest("/me gra", member).map((s) => s.value)).toEqual(["/me grabs a coffee"]);
    // Free text that matches nothing offers nothing, so Enter sends what you wrote.
    expect(suggest("/me does a little jig", member)).toEqual([]);
  });

  test("accepting inserts the whole token and a space when another argument follows", () => {
    expect(suggest("/mu", admin)[0]!.value).toBe("/mute ");
    expect(suggest("/mute bud", admin)[0]!.value).toBe("/mute Budi Santoso ");
    expect(suggest("/tp bud", admin)[0]!.value).toBe("/tp Budi Santoso");
    expect(suggest("/he", member)[0]!.value).toBe("/help");
  });

  test("ghost text continues the typed text only", () => {
    const [first] = suggest("/wav", member);
    expect(ghostText("/wav", first)).toBe("e ");
    const [person] = suggest("/wave bu", member);
    expect(ghostText("/wave bu", person)).toBe("di Santoso");
    // A fuzzy match that does not continue the text: no ghost.
    const [loose] = suggest("/wave san", member);
    expect(ghostText("/wave san", loose)).toBe("");
    expect(ghostText("/wave", undefined)).toBe("");
  });

  test("the hint marks the argument being typed", () => {
    const active = (input: string) => commandHint(input, admin)?.parts.find((part) => part.active)?.text;
    expect(active("/mute")).toBe("/mute");
    expect(active("/mute bu")).toBe("<person>");
    expect(active("/mute Budi Santoso ")).toBe("[minutes]");
    expect(commandHint("/mute bu", member)).toBeNull();
  });

  test("problems show before sending: unknown, admins only, nobody matching, a bad length", () => {
    expect(commandProblem("/zz", member)).toBe("There is no /zz command. Type /help for the list.");
    expect(commandProblem("/wa", member)).toBeNull();
    expect(commandProblem("/kick ", member)).toBe("/kick is for admins only.");
    expect(commandProblem("/wave zed", member)).toBe('Nobody online matches "zed".');
    expect(commandProblem("/wave bu", member)).toBeNull();
    expect(commandProblem("/room nowhere", admin)).toBe('No room called "nowhere".');
    expect(commandProblem("/mute Budi Santoso forever", admin)).toContain("15m or 2h");
    expect(commandProblem("hello", member)).toBeNull();
  });

  test("/help has the palette's categories, admin lines marked, members none", () => {
    expect(helpText(true)).toContain("Admin\n  /tp <person>: Go next to someone, in any room (admin)");
    expect(helpText(false)).not.toContain("Admin");
    expect(helpText(false)).toContain("Move");
  });
});

describe("mentions in a chat line", () => {
  const people = [
    { sub: "ana", name: "Ana Putri" },
    { sub: "budi", name: "Budi Santoso" },
  ];
  const labels = (line: string) => suggestMentions(line, { people }).map((row) => row.label);

  test("@ lists people, letters narrow it, and a pick keeps the line before it", () => {
    expect(labels("hi @")).toEqual(["Ana Putri", "Budi Santoso"]);
    expect(suggestMentions("hi @bu", { people })).toMatchObject([
      { label: "Budi Santoso", value: "hi @Budi Santoso " },
    ]);
    expect(labels("hi @Budi San")).toEqual(["Budi Santoso"]);
  });

  test("closed after a whole name, when the line goes on, in an email and for a lone @", () => {
    for (const line of ["@Budi Santoso", "@Budi Santoso ", "@Budi hello", "me@bu", "meet @ 5", "hello"])
      expect(labels(line)).toEqual([]);
  });

  test("/follow-me needs a name and is open to members", () => {
    const ctx = { isAdmin: false, people, rooms: [] };
    expect(parseCommand("/follow-me budi", ctx)).toMatchObject({
      ok: true,
      command: { name: "follow-me", person: { sub: "budi" } },
    });
    expect(parseCommand("/follow-me", ctx)).toMatchObject({ ok: false });
    expect(parseCommand("/follow budi", ctx)).toMatchObject({ ok: true, command: { name: "follow" } });
  });
});

describe("/changelog and /whatsnew", () => {
  const hosted: CommandContext = { ...member, changelog: true };

  test("offered only when the host serves release notes", () => {
    expect(commandsFor(false).map((spec) => spec.name)).not.toContain("changelog");
    expect(commandsFor(false, hosted).map((spec) => spec.name)).toContain("changelog");
    expect(suggest("/", member).map((s) => s.label)).not.toContain("/changelog");
    expect(suggest("/", hosted).map((s) => s.label)).toContain("/changelog");
    expect(helpText(false, hosted)).toContain("/changelog");
    expect(helpText(false)).not.toContain("/changelog");
  });

  test("the alias runs the same command and finds it in the palette", () => {
    expect(parseCommand("/whatsnew", hosted)).toEqual({ ok: true, command: { name: "changelog" } });
    expect(parseCommand("/changelog", hosted)).toEqual({ ok: true, command: { name: "changelog" } });
    expect(suggest("/whats", hosted).map((s) => s.label)).toEqual(["/changelog"]);
    expect(commandHint("/whatsnew", hosted)?.spec.name).toBe("changelog");
  });

  test("without the host it says so, not that it is for admins", () => {
    expect(parseCommand("/whatsnew", member)).toEqual({ ok: false, error: "/changelog is not available here." });
    expect(commandProblem("/changelog", member)).toBe("/changelog is not available here.");
    expect(commandProblem("/whatsnew now", member)).toBe("/changelog is not available here.");
    expect(commandHint("/changelog", member)).toBeNull();
  });
});
