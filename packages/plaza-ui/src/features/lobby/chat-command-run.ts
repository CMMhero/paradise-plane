import type { LobbyClientEvent, LobbyEmote, LobbyInteraction, LobbyOnline, LobbyRoomId } from "@plaza/contracts";
import { isAway, roomById } from "@plaza/contracts";
import { helpText, parseCommand, type CommandContext, type CommandPerson, type ParsedCommand } from "./chat-commands";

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
  /** /afk: flips between away and here; returns the new state (true = away). */
  toggleAway: () => boolean;
  /** Remembers where you stand, just before a jump that /back can undo (/tp, /room). */
  rememberPlace: () => void;
  /** /back: goes to where you were before your last jump; false when there is nowhere to go back to. */
  goBack: () => boolean;
  open: (panel: "map" | "collection" | "pack" | "showcase" | "look" | "settings" | "changelog") => void;
  /** Plays an emote where you stand (the room's own emote event). */
  emote: (emote: LobbyEmote) => void;
  /** Starts following them, or (null) stops; false when nothing was being followed to stop. */
  follow: (person: CommandPerson | null) => boolean;
  /** /cinema: in, or out again. */
  cinema: () => void;
  /** The camera goes to them (they are in this room), or (null) back to you; false when it was with you already. */
  watch: (person: CommandPerson | null) => boolean;
  /** Walks to the free seat nearest them and sits; false when none is free near them. */
  sitNear: (sub: string) => boolean;
  /** Empties your own chat log. */
  clearLog: () => void;
  /** A person was named in a command (they come first in the list next time). */
  remember?: (sub: string) => void;
  /** A status note was set (offered again next time). */
  rememberNote?: (note: string) => void;
};

/** Runs one typed line that starts with "/". Errors and answers show in the chat log, never as chat. */
export function runCommandLine(line: string, deps: CommandDeps): void {
  const parsed = parseCommand(line, deps.ctx);
  if (!parsed.ok) return deps.say(parsed.error);
  if ("person" in parsed.command && parsed.command.person) deps.remember?.(parsed.command.person.sub);
  runCommand(parsed.command, deps);
}

function runCommand(command: ParsedCommand, deps: CommandDeps): void {
  const { say, publish } = deps;
  switch (command.name) {
    case "help":
      return say(helpText(deps.ctx.isAdmin, deps.ctx));
    case "me":
      return publish({ kind: "command", command: { cmd: "me", text: command.text } });
    case "status":
      if (command.text) deps.rememberNote?.(command.text);
      return publish({ kind: "command", command: { cmd: "status", text: command.text } });
    case "emote":
      return deps.emote(command.emote);
    case "clear":
      return deps.clearLog();
    case "unfollow":
      if (!deps.follow(null)) say("You are not following anyone.");
      return;
    case "follow": {
      if (!command.person) {
        if (!deps.follow(null)) say("You are not following anyone. Type /follow and a name.");
        return;
      }
      const found = deps.online.find((one) => one.sub === command.person!.sub);
      if (!found) return say(`${command.person.name} is not in the lobby right now.`);
      if (isAway(found)) return say(`${found.name} is away right now.`);
      deps.follow(command.person);
      return say(`Following ${found.name}. Move, or type /unfollow, to stop.`);
    }
    case "cinema":
      return deps.cinema();
    case "watch": {
      if (!command.person) {
        if (!deps.watch(null)) say("The camera is on you already. Type /watch and a name.");
        return;
      }
      const found = deps.online.find((one) => one.sub === command.person!.sub);
      if (!found) return say(`${command.person.name} is not in the lobby right now.`);
      if (found.moment) return say(`${found.name} is away for a moment.`);
      if (found.room !== deps.room)
        return say(
          `${found.name} is in ${roomById(found.room).name}. The camera only follows people in your room; /follow walks you there.`,
        );
      deps.watch(command.person);
      return say(`The camera is on ${found.name}. Walk, or type /watch alone, to bring it back.`);
    }
    case "sit": {
      const here = deps.online.find((one) => one.sub === command.person.sub);
      if (!here || here.room !== deps.room) return say(`${command.person.name} is not in this room.`);
      if (!deps.sitNear(command.person.sub)) say(`No free seat near ${command.person.name}.`);
      return;
    }
    case "invite":
      return publish({ kind: "command", command: { cmd: "invite", sub: command.person.sub } });
    case "drop":
      return publish({ kind: "ride_end" });
    case "follow-me":
    case "carry": {
      const found = deps.online.find((one) => one.sub === command.person.sub);
      if (!found) return say(`${command.person.name} is not in the lobby right now.`);
      // The server answers: asked, or (an admin's follow-me) on their way.
      return publish({ kind: "command", command: { cmd: command.name, sub: found.sub } });
    }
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
    case "afk":
      return say(
        deps.toggleAway() ? "You show as away. Move or type /afk again to come back." : "You show as here again.",
      );
    case "back":
      return say(
        deps.goBack() ? "Going back." : "You have not jumped anywhere yet, so there is nowhere to go back to.",
      );
    case "where": {
      const found = deps.online.find((one) => one.sub === command.person.sub);
      if (!found) return say(`${command.person.name} is not in the lobby right now.`);
      if (found.moment) return say(`${found.name} is away for a moment.`);
      const place = found.room === deps.room ? "here with you" : `in ${roomById(found.room).name}`;
      const extra = [found.seated ? "seated" : null, found.away || found.idle ? "away" : null].filter(Boolean);
      return say(`${found.name} is ${place}${extra.length > 0 ? ` (${extra.join(", ")})` : ""}.`);
    }
    case "seat":
      if (!deps.sitNearest()) say("Every seat in this room is taken.");
      return;
    case "stand":
      return publish({ kind: "stand" });
    case "map":
    case "collection":
    case "pack":
    case "showcase":
    case "look":
    case "settings":
    case "changelog":
      return deps.open(command.name);
    case "tp":
      deps.rememberPlace();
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
      deps.rememberPlace();
      return publish({ kind: "command", command: { cmd: "room", room: command.room.id } });
  }
}
