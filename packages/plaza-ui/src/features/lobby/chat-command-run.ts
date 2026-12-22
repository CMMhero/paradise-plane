import type { LobbyClientEvent, LobbyInteraction, LobbyOnline, LobbyRoomId } from "@plaza/contracts";
import { roomById } from "@plaza/contracts";
import { helpLines, parseCommand, type CommandContext, type ParsedCommand } from "./chat-commands";

/** What running a command may do in the page. The lobby page fills it in; tests pass fakes. */
export type CommandDeps = {
  ctx: CommandContext;
  /** Everyone online, for /where. */
  online: readonly LobbyOnline[];
  you: string | null;
  room: LobbyRoomId;
  /** A line in the chat log for you alone. */
  say: (text: string) => void;
  /** Sends an event to the room (`command`, `stand`). */
  publish: (event: LobbyClientEvent) => void;
  /** Wave, high five or pat, walking up first. */
  interact: (sub: string, action: LobbyInteraction) => void;
  /** Opens a direct message with them; null when the host has no direct messages. */
  message: ((sub: string) => void) | null;
  /** Walks to the nearest free seat and sits; false when the room has none free. */
  sitNearest: () => boolean;
  setAway: (on: boolean) => void;
  open: (panel: "collection" | "pack" | "showcase" | "look") => void;
};

/** Runs one typed line that starts with "/". Errors and answers show in the chat log, never as chat. */
export function runCommandLine(line: string, deps: CommandDeps): void {
  const parsed = parseCommand(line, deps.ctx);
  if (!parsed.ok) return deps.say(parsed.error);
  runCommand(parsed.command, deps);
}

function runCommand(command: ParsedCommand, deps: CommandDeps): void {
  const { say, publish } = deps;
  switch (command.name) {
    case "help":
      return say(["Commands you can use:", ...helpLines(deps.ctx.isAdmin)].join("\n"));
    case "me":
    case "status":
      return publish({ kind: "command", command: { cmd: command.name, text: command.text } });
    case "wave":
    case "highfive":
    case "pat": {
      const here = deps.online.find((one) => one.sub === command.person.sub);
      if (!here || here.room !== deps.room) return say(`${command.person.name} is not in this room.`);
      return deps.interact(command.person.sub, command.action);
    }
    case "dm":
      if (!deps.message) return say("Direct messages are not available here.");
      deps.message(command.person.sub);
      return command.text
        ? say(`Opened your messages with ${command.person.name}. Send your message there.`)
        : undefined;
    case "away":
      deps.setAway(true);
      return say("You show as away. Type /back when you return.");
    case "back":
      deps.setAway(false);
      return say("Welcome back.");
    case "where": {
      const found = deps.online.find((one) => one.sub === command.person.sub);
      if (!found) return say(`${command.person.name} is not in the lobby right now.`);
      const place = found.room === deps.room ? "here with you" : `in ${roomById(found.room).name}`;
      const extra = [found.seated ? "seated" : null, found.away || found.idle ? "away" : null].filter(Boolean);
      return say(`${found.name} is ${place}${extra.length > 0 ? ` (${extra.join(", ")})` : ""}.`);
    }
    case "seat":
      if (!deps.sitNearest()) say("Every seat in this room is taken.");
      return;
    case "stand":
      return publish({ kind: "stand" });
    case "collection":
    case "pack":
    case "showcase":
    case "look":
      return deps.open(command.name);
    case "tp":
      return publish({ kind: "command", command: { cmd: "tp", to: command.person.sub } });
    case "bring":
    case "unmute":
      return publish({ kind: "command", command: { cmd: command.name, sub: command.person.sub } });
    case "mute":
    case "kick":
      return publish({
        kind: "command",
        command: { cmd: command.name, sub: command.person.sub, minutes: command.minutes },
      });
    case "room":
      return publish({ kind: "command", command: { cmd: "room", room: command.room.id } });
  }
}
