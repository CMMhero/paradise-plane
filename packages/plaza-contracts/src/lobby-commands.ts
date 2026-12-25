import { z } from "zod";

/**
 * Slash commands in the lobby chat (v2.41.1). Typing `/` in the chat box opens a palette of the
 * commands the person may use; a line that starts with `/` is never sent as a chat line.
 *
 * Who may run what is decided here, once: `COMMAND_ACCESS`. The browser reads it to list only the
 * commands someone may use; the server reads the same table and refuses anything else (`admins`),
 * so the list is a convenience and the server stays the authority. Commands that change nothing
 * on the server (/help, /where, panel openers) run in the browser; the rest travel as one
 * `command` request (`LobbyCommandRequest`) and are answered with `command_result`.
 *
 * This file imports nothing from lobby.ts at run time, so lobby.ts can import it.
 */

export const LOBBY_COMMAND_NAMES = [
  "help",
  "me",
  "wave",
  "highfive",
  "pat",
  "dm",
  "status",
  "afk",
  "back",
  "where",
  "seat",
  "stand",
  "map",
  "collection",
  "pack",
  "showcase",
  "look",
  "settings",
  "changelog",
  "follow",
  "follow-me",
  "carry",
  "drop",
  "unfollow",
  "sit",
  "dance",
  "cheer",
  "laugh",
  "clap",
  "invite",
  "clear",
  "cinema",
  "watch",
  "tp",
  "room",
  "bring",
  "mute",
  "unmute",
  "kick",
] as const;
export type LobbyCommandName = (typeof LOBBY_COMMAND_NAMES)[number];

/** Who may run a command: everyone signed in, or admins only. Teleports and moderation are admin only. */
export type CommandAccess = "everyone" | "admin";

export const COMMAND_ACCESS: Readonly<Record<LobbyCommandName, CommandAccess>> = {
  help: "everyone",
  me: "everyone",
  wave: "everyone",
  highfive: "everyone",
  pat: "everyone",
  dm: "everyone",
  status: "everyone",
  afk: "everyone",
  back: "everyone",
  where: "everyone",
  seat: "everyone",
  stand: "everyone",
  // v2.48. Opens the rooms and the map in the browser; /rooms is its alias there.
  map: "everyone",
  collection: "everyone",
  pack: "everyone",
  showcase: "everyone",
  look: "everyone",
  settings: "everyone",
  // v2.47. Opens the host's release notes in the browser; /whatsnew is its alias there.
  changelog: "everyone",
  // v2.41.4. /follow, /unfollow and /sit only walk (the normal, checked walking); the emote
  // commands send the room's own emote event; /clear empties your own log. /invite runs on the server.
  follow: "everyone",
  // v2.45. Members ask and the other person accepts; an admin's starts right away (decided on the server).
  "follow-me": "everyone",
  // Carrying always asks, admins too: nobody is picked up without a yes.
  carry: "everyone",
  drop: "everyone",
  unfollow: "everyone",
  sit: "everyone",
  dance: "everyone",
  cheer: "everyone",
  laugh: "everyone",
  clap: "everyone",
  invite: "everyone",
  clear: "everyone",
  // v2.47. Both only change what this browser shows.
  cinema: "everyone",
  watch: "everyone",
  tp: "admin",
  room: "admin",
  bring: "admin",
  mute: "admin",
  unmute: "admin",
  kick: "admin",
};

/** Whether someone with `role` may run `name`. Unknown names: nobody. */
export function mayRunCommand(name: string, role: string): boolean {
  const access = (COMMAND_ACCESS as Record<string, CommandAccess | undefined>)[name];
  if (!access) return false;
  return access === "everyone" || role === "admin";
}

/** The longest `/status` note, in characters. An empty note clears it. */
export const STATUS_NOTE_MAX = 40;
/** Mute and kick lengths a command may ask for, in minutes (the admin form's range). */
export const COMMAND_MINUTES_MAX = 7 * 24 * 60;
/** A mute or kick without a length lasts this long. */
export const COMMAND_MINUTES_DEFAULT = 15;

const sub = z.string().min(1).max(200);
/** How long a `/follow-me` or `/carry` can be answered, and how soon the same person can be asked again. */
export const ASK_MS = 60_000;

const minutes = z.int().min(1).max(COMMAND_MINUTES_MAX);

/** The commands that run on the server. Each one is checked there against `COMMAND_ACCESS`. */
export const LobbyServerCommand = z.discriminatedUnion("cmd", [
  /** An emote line: "* Ana waves at everyone". Filtered and rate limited like chat; refused while muted. */
  z.object({ cmd: z.literal("me"), text: z.string().trim().min(1).max(560) }),
  /** A short note beside your name until you leave the lobby; "" clears it. Filtered like chat. */
  z.object({
    cmd: z.literal("status"),
    text: z
      .string()
      .trim()
      .max(STATUS_NOTE_MAX * 4),
  }),
  /**
   * Ask `sub` to come to the room you are in (v2.41.4). They get one line in their chat log and a
   * chip with a Go button; nothing moves. Refused into an admin-only room, while muted, and more
   * than once a minute for the same person.
   */
  z.object({ cmd: z.literal("invite"), sub }),
  /**
   * Have `sub` walk behind you (v2.45). They get a chip with Accept and Decline and nothing moves
   * until they accept; from an admin it starts right away. Refused into an admin-only room, while
   * muted, and more than once a minute for the same person.
   */
  z.object({ cmd: z.literal("follow-me"), sub }),
  /** Ask `sub`, in this room, to ride on your back. Same question and limits as `follow-me`; admins ask too. */
  z.object({ cmd: z.literal("carry"), sub }),
  /** Admin: go next to `to`, in this room or theirs. */
  z.object({ cmd: z.literal("tp"), to: sub }),
  /** Admin: go to a room (admin-only rooms included). Validated against the room list on the server. */
  z.object({ cmd: z.literal("room"), room: z.string().min(1).max(40) }),
  /** Admin: bring `sub` next to you. */
  z.object({ cmd: z.literal("bring"), sub }),
  /** Admin: the same mute and kick as the Moderate menu (`POST /api/lobby/moderation`), audit logged alike. */
  z.object({ cmd: z.literal("mute"), sub, minutes }),
  z.object({ cmd: z.literal("kick"), sub, minutes }),
  /** Admin: lifts every running mute of `sub` (`DELETE /api/lobby/moderation/:id` for each). */
  z.object({ cmd: z.literal("unmute"), sub }),
]);
export type LobbyServerCommand = z.infer<typeof LobbyServerCommand>;

/** What a browser publishes to run a server command. */
export const LobbyCommandRequest = z.object({ kind: z.literal("command"), command: LobbyServerCommand });
export type LobbyCommandRequest = z.infer<typeof LobbyCommandRequest>;

/** What one person can ask another in the room: walk behind me, or ride on my back. */
export const LobbyAskKind = z.enum(["follow", "carry"]);
export type LobbyAskKind = z.infer<typeof LobbyAskKind>;

/**
 * The answer to a `/follow-me` or `/carry` from `to`. Counts only while a request from them is
 * open. An admin's `/follow-me` (`forced`) is answered yes by the browser itself.
 */
export const LobbyAnswerRequest = z.object({
  kind: z.literal("answer"),
  what: LobbyAskKind,
  to: sub,
  accept: z.boolean(),
});
export type LobbyAnswerRequest = z.infer<typeof LobbyAnswerRequest>;

/** Ends a ride: you put down whoever you carry, or hop off whoever carries you. */
export const LobbyRideEndRequest = z.object({ kind: z.literal("ride_end") });
/** Whom this browser walks behind (null: nobody), so people behind the same person line up as a train. */
export const LobbyFollowingRequest = z.object({ kind: z.literal("following"), to: sub.nullable() });

export const CommandRefusal = z.enum([
  /** Admins only. */
  "admins",
  /** No such person online (or no such room). */
  "not_found",
  /** The command cannot point at yourself (mute, kick, bring, tp). */
  "self",
  /** The room is full. */
  "full",
  /** A room change just happened; wait a moment. */
  "cooldown",
  /** You are muted. */
  "muted",
  "rate_limited",
  /** A line starting with "/" that is no command. Never broadcast as chat. */
  "unknown",
  /** Something went wrong on the server (a database error). */
  "failed",
]);
export type CommandRefusal = z.infer<typeof CommandRefusal>;

/**
 * Sent to one person only: the answer to their command, or (with `cmd: "bring"`) word that an
 * admin is bringing them over. `text` is a ready sentence for the chat log; `walk` asks the
 * browser to walk there in the room it is in (movement stays the normal, checked walking).
 */
export const LobbyCommandResultEvent = z.object({
  kind: z.literal("command_result"),
  cmd: z.string(),
  ok: z.boolean(),
  reason: CommandRefusal.nullable(),
  text: z.string().optional(),
  walk: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
  /** With `cmd: "invite"`, to the one invited: who asks and which room (v2.41.4). Older servers send none. */
  invite: z.object({ by: z.string(), byName: z.string(), room: z.string() }).optional(),
  /** To the one asked by a `/follow-me` or `/carry`: what, by whom, and whether they have no say (v2.45). */
  ask: z.object({ what: LobbyAskKind, by: z.string(), byName: z.string(), forced: z.boolean() }).optional(),
  /** With `cmd: "mention"`: someone in another room mentioned you in chat; `text` is the line (v2.45). */
  mention: z.object({ by: z.string(), byName: z.string(), room: z.string() }).optional(),
});
export type LobbyCommandResultEvent = z.infer<typeof LobbyCommandResultEvent>;
