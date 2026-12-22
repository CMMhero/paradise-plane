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
    setAway: () => {},
    open: (panel) => opened.push(panel),
  };
  return { value, said, sent, opened, waved };
}

describe("running a typed command", () => {
  test("a member's admin command never reaches the server and says admins only", () => {
    const run = deps(false);
    runCommandLine("/kick budi 5", run.value);
    runCommandLine("/tp budi", run.value);
    expect(run.sent).toEqual([]);
    expect(run.said).toEqual(["/kick is for admins only.", "/tp is for admins only."]);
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
});
