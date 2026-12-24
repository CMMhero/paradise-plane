import type { LobbyClientEvent, LobbyOnline } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { runCommandLine, type CommandDeps } from "./chat-command-run";

const online = [
  { sub: "ana", name: "Ana Putri", room: "lounge", seated: true, away: false, idle: false },
  { sub: "budi", name: "Budi Santoso", room: "cafe", seated: false, away: true, idle: false },
] as unknown as LobbyOnline[];

function deps(isAdmin: boolean) {
  const said: string[] = [];
  const sent: LobbyClientEvent[] = [];
  const opened: string[] = [];
  const waved: string[] = [];
  const log = {
    emotes: [] as string[],
    following: [] as (string | null)[],
    sat: [] as string[],
    watched: [] as (string | null)[],
    cinema: 0,
    cleared: 0,
    remembered: [] as string[],
  };
  let followingNow: string | null = null;
  const value: CommandDeps = {
    ctx: {
      isAdmin,
      people: online.map((one) => ({ sub: one.sub, name: one.name })),
      rooms: [{ id: "server", name: "Server Room" }],
    },
    online,
    you: "me",
    room: "lounge",
    say: (text) => said.push(text),
    publish: (event) => sent.push(event),
    interact: (sub, action) => waved.push(`${sub}:${action}`),
    message: null,
    sitNearest: () => true,
    toggleAway: () => true,
    rememberPlace: () => {},
    goBack: () => true,
    open: (panel) => opened.push(panel),
    emote: (emote) => log.emotes.push(emote),
    follow: (person) => {
      const was = followingNow;
      followingNow = person?.sub ?? null;
      log.following.push(followingNow);
      return person !== null || was !== null;
    },
    cinema: () => {
      log.cinema += 1;
    },
    watch: (person) => {
      const was = log.watched.at(-1) ?? null;
      log.watched.push(person?.sub ?? null);
      return person !== null || was !== null;
    },
    sitNear: (sub) => {
      log.sat.push(sub);
      return sub === "ana";
    },
    clearLog: () => {
      log.cleared += 1;
    },
    remember: (sub) => log.remembered.push(sub),
  };
  return { value, said, sent, opened, waved, log };
}

describe("running a typed command", () => {
  test("a member's admin command never reaches the server and says admins only", () => {
    const run = deps(false);
    runCommandLine("/kick budi 5", run.value);
    runCommandLine("/tp budi", run.value);
    expect(run.sent).toEqual([]);
    expect(run.said).toEqual(["/kick is for admins only.", "/tp is for admins only."]);
  });

  test("/afk flips between away and here, and /back goes back to the place before a jump", () => {
    let away = false;
    let back = false;
    const run = deps(false);
    run.value.toggleAway = () => (away = !away);
    run.value.goBack = () => back;
    runCommandLine("/afk", run.value);
    runCommandLine("/afk", run.value);
    expect(away).toBe(false);
    expect(run.said[0]).toContain("away");
    expect(run.said[1]).toContain("here again");
    runCommandLine("/back", run.value);
    expect(run.said[2]).toContain("nowhere to go back to");
    back = true;
    runCommandLine("/back", run.value);
    expect(run.said[3]).toBe("Going back.");
  });

  test("/tp and /room remember where you stood first", () => {
    const placed: string[] = [];
    const run = deps(true);
    run.value.rememberPlace = () => placed.push("here");
    runCommandLine("/tp budi", run.value);
    runCommandLine("/room server", run.value);
    expect(placed).toEqual(["here", "here"]);
  });

  test("an admin's commands go to the server as `command` events", () => {
    const run = deps(true);
    runCommandLine("/mute budi 2h", run.value);
    runCommandLine("/bring ana", run.value);
    runCommandLine("/room server", run.value);
    expect(run.sent).toEqual([
      { kind: "command", command: { cmd: "mute", sub: "budi", minutes: 120 } },
      { kind: "command", command: { cmd: "bring", sub: "ana" } },
      { kind: "command", command: { cmd: "room", room: "server" } },
    ]);
  });

  test("/help lists only what you may use", () => {
    const member = deps(false);
    runCommandLine("/help", member.value);
    expect(member.said[0]).toContain("/where <person>");
    expect(member.said[0]).not.toContain("/kick");
    const admin = deps(true);
    runCommandLine("/help", admin.value);
    expect(admin.said[0]).toContain("/kick <person> [minutes]");
  });

  test("local commands: /where, /wave in the room only, panels, /me to the server", () => {
    const run = deps(false);
    runCommandLine("/where budi", run.value);
    expect(run.said.at(-1)).toBe("Budi Santoso is in Cafe (away).");
    runCommandLine("/wave budi", run.value);
    expect(run.said.at(-1)).toBe("Budi Santoso is not in this room.");
    runCommandLine("/highfive ana", run.value);
    expect(run.waved).toEqual(["ana:high-five"]);
    runCommandLine("/pack", run.value);
    runCommandLine("/collection", run.value);
    expect(run.opened).toEqual(["pack", "collection"]);
    runCommandLine("/me stretches", run.value);
    expect(run.sent).toEqual([{ kind: "command", command: { cmd: "me", text: "stretches" } }]);
    runCommandLine("/dm ana hi", run.value);
    expect(run.said.at(-1)).toBe("Direct messages are not available here.");
  });

  test("/watch puts the camera on someone in your room only, /watch alone brings it back; /cinema switches", () => {
    const run = deps(false);
    runCommandLine("/watch", run.value);
    expect(run.said.at(-1)).toMatch(/on you already/);
    run.log.watched.length = 0;
    runCommandLine("/watch ana", run.value);
    expect(run.log.watched).toEqual(["ana"]);
    runCommandLine("/watch budi", run.value);
    expect(run.log.watched).toEqual(["ana"]);
    expect(run.said.at(-1)).toMatch(/only follows people in your room/);
    runCommandLine("/watch", run.value);
    expect(run.log.watched).toEqual(["ana", null]);
    // Not the same as walking behind them, and nothing goes to the server.
    expect(run.log.following).toEqual([]);
    runCommandLine("/cinema", run.value);
    expect(run.log.cinema).toBe(1);
    expect(run.sent).toEqual([]);
  });

  test("/whatsnew opens the release notes when the host serves them", () => {
    const run = deps(false);
    runCommandLine("/whatsnew", run.value);
    expect(run.said.at(-1)).toBe("/changelog is not available here.");
    expect(run.opened).toEqual([]);
    runCommandLine("/changelog", { ...run.value, ctx: { ...run.value.ctx, changelog: true } });
    runCommandLine("/whatsnew", { ...run.value, ctx: { ...run.value.ctx, changelog: true } });
    expect(run.opened).toEqual(["changelog", "changelog"]);
  });

  test("v2.41.4 commands: emotes, /clear, /invite, /follow and /sit", () => {
    const run = deps(false);
    runCommandLine("/dance", run.value);
    runCommandLine("/clap", run.value);
    expect(run.log.emotes).toEqual(["dance", "clap"]);
    runCommandLine("/clear", run.value);
    expect(run.log.cleared).toBe(1);
    runCommandLine("/invite budi", run.value);
    expect(run.sent.at(-1)).toEqual({ kind: "command", command: { cmd: "invite", sub: "budi" } });
    // Following someone away is refused; someone here is followed; /follow alone and /unfollow stop.
    runCommandLine("/follow budi", run.value);
    expect(run.said.at(-1)).toBe("Budi Santoso is away right now.");
    runCommandLine("/follow ana", run.value);
    expect(run.log.following).toEqual(["ana"]);
    expect(run.said.at(-1)).toContain("Following Ana Putri");
    runCommandLine("/follow", run.value);
    expect(run.log.following.at(-1)).toBeNull();
    runCommandLine("/unfollow", run.value);
    expect(run.said.at(-1)).toBe("You are not following anyone.");
    // /sit next to someone in this room only.
    runCommandLine("/sit budi", run.value);
    expect(run.said.at(-1)).toBe("Budi Santoso is not in this room.");
    runCommandLine("/sit ana", run.value);
    expect(run.log.sat).toEqual(["ana"]);
    // Named people are remembered for the palette.
    expect(run.log.remembered).toContain("ana");
  });
});
