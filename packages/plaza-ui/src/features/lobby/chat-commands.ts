import {
  CHAT_MAX,
  COMMAND_MINUTES_DEFAULT,
  COMMAND_MINUTES_MAX,
  COMMAND_ACCESS,
  mayRunCommand,
  mentionName,
  type LobbyAvatar,
  type LobbyCommandName,
  type LobbyEmote,
  type LobbyInteraction,
} from "@plaza/contracts";
import type { ShortcutId } from "./shortcuts";

/**
 * Slash commands in the lobby chat: the list, fuzzy matching for the palette, argument
 * autocomplete, the inline completion (ghost text), the usage hint and parsing a typed line into a
 * command. Pure, so it is tested without a room. Who may run what comes from `COMMAND_ACCESS` in
 * the contracts; the server checks it again and has the last word.
 */

export type ArgKind = "person" | "room" | "minutes" | "note" | "action" | "text";
type Arg = { kind: ArgKind; name: string; optional?: boolean };

export type CommandCategory = "social" | "move" | "status" | "panels" | "admin";

export const CATEGORY_LABEL: Record<CommandCategory, string> = {
  social: "Social",
  move: "Move",
  status: "Status",
  panels: "Panels",
  admin: "Admin",
};

export type CommandSpec = {
  name: LobbyCommandName;
  description: string;
  category: CommandCategory;
  args: readonly Arg[];
  /** The lobby key that does the same, shown beside the command. */
  shortcut?: ShortcutId;
  /** Other names that run it (`/whatsnew`). They match as typed but the palette lists only `name`. */
  aliases?: readonly string[];
  /** Needs this part of the host (`CommandContext`): without it the command is not offered and does not run. */
  host?: HostCommandPart;
};

/** The parts of the host a command may depend on. */
export type HostCommandPart = "changelog";

const person = (name = "person", optional = false): Arg => ({ kind: "person", name, optional });
const text = (name: string, optional = false): Arg => ({ kind: "text", name, optional });
const minutesArg: Arg = { kind: "minutes", name: "minutes", optional: true };

/** Every command, by category, in the order the palette and /help list them. */
export const COMMANDS: readonly CommandSpec[] = [
  {
    name: "me",
    category: "social",
    description: "Say what you do: /me waves",
    args: [{ kind: "action", name: "action" }],
  },
  { name: "wave", category: "social", description: "Wave at someone (walks up first)", args: [person()] },
  { name: "highfive", category: "social", description: "High-five someone (walks up first)", args: [person()] },
  { name: "pat", category: "social", description: "Give someone a pat (walks up first)", args: [person()] },
  { name: "dance", category: "social", description: "Dance where you stand", args: [] },
  { name: "cheer", category: "social", description: "Cheer", args: [] },
  { name: "laugh", category: "social", description: "Laugh", args: [] },
  { name: "clap", category: "social", description: "Clap", args: [] },
  {
    name: "dm",
    category: "social",
    description: "Open a direct message with someone",
    args: [person(), text("message", true)],
  },
  { name: "invite", category: "social", description: "Ask someone to come to this room", args: [person()] },
  {
    name: "carry",
    category: "social",
    description: "Offer someone a ride on your back (gendong)",
    args: [person()],
  },
  { name: "drop", category: "social", description: "Put down whoever you carry, or hop off", args: [] },
  { name: "where", category: "move", description: "Which room someone is in", args: [person()] },
  {
    name: "follow",
    category: "move",
    description: "Walk behind someone until you move; empty stops",
    args: [person("person", true)],
  },
  {
    name: "follow-me",
    category: "move",
    description: "Ask someone to walk behind you",
    args: [person()],
  },
  { name: "unfollow", category: "move", description: "Stop following", args: [] },
  {
    name: "watch",
    category: "move",
    description: "Follow someone here with the camera; you stay put. Empty comes back to you",
    args: [person("person", true)],
  },
  { name: "sit", category: "move", description: "Sit on the free seat nearest someone", args: [person()] },
  { name: "seat", category: "move", description: "Walk to the nearest free seat and sit", args: [] },
  { name: "stand", category: "move", description: "Get up", args: [] },
  {
    name: "status",
    category: "status",
    description: "A short note beside your name; empty clears it",
    args: [{ kind: "note", name: "note", optional: true }],
  },
  { name: "afk", category: "status", description: "Switch between away and here", args: [] },
  { name: "back", category: "status", description: "Go back to where you were before you jumped", args: [] },
  { name: "help", category: "panels", description: "List the commands you can use", args: [], shortcut: "help" },
  {
    name: "map",
    category: "panels",
    description: "Rooms and map: go anywhere in the building (also /rooms)",
    args: [],
    aliases: ["rooms"],
    shortcut: "map",
  },
  { name: "collection", category: "panels", description: "Open your Collection", args: [], shortcut: "collection" },
  { name: "pack", category: "panels", description: "Open your waiting packs", args: [], shortcut: "packs" },
  {
    name: "showcase",
    category: "panels",
    description: "See your rarest finds beside your figure",
    args: [],
    shortcut: "showcase",
  },
  { name: "look", category: "panels", description: "Change your look", args: [], shortcut: "look" },
  { name: "settings", category: "panels", description: "Lobby settings", args: [] },
  {
    name: "cinema",
    category: "panels",
    description: "Cinematic mode: hide everything for a picture or a recording",
    args: [],
    shortcut: "cinema",
  },
  {
    name: "changelog",
    category: "panels",
    description: "Open what's new (also /whatsnew)",
    args: [],
    aliases: ["whatsnew"],
    host: "changelog",
  },
  { name: "clear", category: "panels", description: "Clear your chat log (only yours)", args: [] },
  { name: "tp", category: "admin", description: "Go next to someone, in any room", args: [person()] },
  {
    name: "room",
    category: "admin",
    description: "Go to a room (admin-only rooms too)",
    args: [{ kind: "room", name: "room" }],
  },
  { name: "bring", category: "admin", description: "Bring someone next to you", args: [person()] },
  { name: "mute", category: "admin", description: "Mute someone's chat", args: [person(), minutesArg] },
  { name: "unmute", category: "admin", description: "Lift someone's mute", args: [person()] },
  { name: "kick", category: "admin", description: "Remove someone from the lobby", args: [person(), minutesArg] },
];

/** The emote each emote command plays (all exist in `LobbyEmote`). */
export const COMMAND_EMOTE: Partial<Record<LobbyCommandName, LobbyEmote>> = {
  dance: "dance",
  cheer: "cheer",
  laugh: "laugh",
  clap: "clap",
};

const argToken = (arg: Arg) => (arg.optional ? `[${arg.name}]` : `<${arg.name}>`);
export const usageOf = (spec: CommandSpec): string => [`/${spec.name}`, ...spec.args.map(argToken)].join(" ");

/** Whether the server keeps `name` for admins. */
export const isAdminCommand = (name: LobbyCommandName) => COMMAND_ACCESS[name] === "admin";

/** The commands someone may use: admins see all, members only the harmless ones. */
export const commandsFor = (isAdmin: boolean, host: HostParts = {}): readonly CommandSpec[] =>
  COMMANDS.filter(
    (spec) => mayRunCommand(spec.name, isAdmin ? "admin" : "member") && (!spec.host || host[spec.host] === true),
  );

const specOf = (name: string) =>
  COMMANDS.find((spec) => spec.name === name) ?? COMMANDS.find((spec) => spec.aliases?.includes(name));

/** Whether the host leaves out the part `spec` needs. */
const missingHost = (spec: CommandSpec, host: HostParts) => !!spec.host && host[spec.host] !== true;

// ---------------------------------------------------------------------------------------------
// Fuzzy matching
// ---------------------------------------------------------------------------------------------

export type FuzzyMatch = { score: number; /** Code-point indices of `candidate` that matched. */ indices: number[] };

/** Folded (accent-free, lower case) text, each folded character mapped to its code point in the original. */
function foldMap(value: string): { text: string; at: number[] } {
  let folded = "";
  const at: number[] = [];
  Array.from(value).forEach((char, index) => {
    const plain = char.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    for (const piece of plain) {
      folded += piece;
      at.push(index);
    }
  });
  return { text: folded, at };
}

const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const range = (from: number, length: number) => Array.from({ length }, (_, i) => from + i);
const SEPARATOR = /[\s._-]/;

/**
 * How well `query` matches `candidate`, and where; null for no match. Case and accents are
 * ignored. A prefix beats a word start, which beats a substring, which beats letters in order.
 * Short queries match only the stronger kinds, so `/k` does not offer `/back`. Scores fall in
 * bands of a hundred by kind.
 */
export function fuzzyMatch(query: string, candidate: string): FuzzyMatch | null {
  const q = fold(query);
  const { text: c, at } = foldMap(candidate);
  const pick = (positions: number[]) => [...new Set(positions.map((p) => at[p]!))];
  if (q === "") return { score: 1, indices: [] };
  if (c === q) return { score: 1000, indices: pick(range(0, q.length)) };
  if (c.startsWith(q)) return { score: 900 - c.length, indices: pick(range(0, q.length)) };
  let word = 0;
  for (let i = 1; i < c.length; i += 1) {
    if (!SEPARATOR.test(c[i - 1]!) || SEPARATOR.test(c[i]!)) continue;
    word += 1;
    if (c.startsWith(q, i)) return { score: 700 - word * 10 - c.length, indices: pick(range(i, q.length)) };
  }
  // One letter matches only a start; two also a substring; three or more letters in order too.
  if (q.length < 2) return null;
  const found = c.indexOf(q);
  if (found >= 0) return { score: 500 - found - c.length, indices: pick(range(found, q.length)) };
  if (q.length < 3) return null;
  // Letters in order: closer together scores higher.
  let from = 0;
  let gaps = 0;
  const positions: number[] = [];
  for (const char of q) {
    const hit = c.indexOf(char, from);
    if (hit < 0) return null;
    gaps += hit - from;
    positions.push(hit);
    from = hit + 1;
  }
  return { score: 200 - gaps - c.length, indices: pick(positions) };
}

/** The score alone (see `fuzzyMatch`). */
export const fuzzyScore = (query: string, candidate: string): number | null =>
  fuzzyMatch(query, candidate)?.score ?? null;

type Ranked<T> = { item: T; score: number; indices: number[] };

/** Items that match, best first; `indices` are for the first key (the shown label) only. `bonus` breaks near ties. */
function ranked<T>(
  items: readonly T[],
  query: string,
  keys: (item: T) => readonly string[],
  bonus: (item: T) => number = () => 0,
): Ranked<T>[] {
  const scored: Ranked<T>[] = [];
  for (const item of items) {
    let best: Ranked<T> | null = null;
    keys(item).forEach((key, index) => {
      const match = fuzzyMatch(query, key);
      if (match && (best === null || match.score > best.score))
        best = { item, score: match.score, indices: index === 0 ? match.indices : [] };
    });
    if (best) scored.push({ ...(best as Ranked<T>), score: (best as Ranked<T>).score + bonus(item) });
  }
  return scored.sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------------------------------------
// Autocomplete
// ---------------------------------------------------------------------------------------------

export type CommandPerson = {
  sub: string;
  name: string;
  /** Another name to match on (the short display name, an email's local part). */
  handle?: string;
  roomName?: string;
  /** In your room. */
  here?: boolean;
  /** Tiles away, when in your room. */
  distance?: number | null;
  away?: boolean;
  seated?: boolean;
  note?: string | null;
  /** Their profile picture, for the palette's avatar. */
  picture?: string | null;
  /** Their lobby look, drawn when they have no picture. */
  look?: LobbyAvatar | null;
};
export type CommandRoom = {
  id: string;
  name: string;
  /** People in it now. */
  count?: number;
  /** Why it cannot be picked ("You are here", "Full"); greyed out in the list. */
  locked?: string | null;
};
/** What the host offers the lobby, for the commands that need it. */
export type HostParts = { [Part in HostCommandPart]?: boolean };

export type CommandContext = HostParts & {
  isAdmin: boolean;
  /** Everyone online (any room), you left out. */
  people: readonly CommandPerson[];
  rooms: readonly CommandRoom[];
  /** People you named in a command lately, most recent first (subs). */
  recent?: readonly string[];
  /** Your own recent status notes, most recent first. */
  notes?: readonly string[];
};

export type SuggestionKind = "command" | "person" | "room" | "value";

export type Suggestion = {
  key: string;
  kind: SuggestionKind;
  label: string;
  detail: string;
  /** The whole input after picking this one. */
  value: string;
  /** Code-point indices of `label` the typed text matched, for highlighting. */
  match: readonly number[];
  /** The heading it sits under. */
  group: string;
  spec?: CommandSpec;
  person?: CommandPerson;
  room?: CommandRoom;
  /** Why it cannot be picked; shown greyed. */
  disabled?: string | null;
};

const MAX_ARG_SUGGESTIONS = 8;
/** Lengths offered for /mute and /kick. */
export const MINUTE_CHOICES = [
  { token: "5m", minutes: 5 },
  { token: "15m", minutes: 15 },
  { token: "1h", minutes: 60 },
  { token: "24h", minutes: 24 * 60 },
] as const;
/** Lines offered after /me. */
export const ME_ACTIONS = [
  "waves hello",
  "nods",
  "laughs",
  "cheers",
  "stretches",
  "grabs a coffee",
  "thinks it over",
  "takes a break",
  "is heading out",
  "is back",
] as const;
/** Notes offered after /status, beside your own recent ones. */
export const STATUS_PRESETS = [
  "In a meeting",
  "Focusing",
  "On a call",
  "On a break",
  "At lunch",
  "Back in 5",
  "Working from home",
] as const;

/** Where the input is: the command word, or an argument of a known command. */
type Cursor =
  | { at: "name"; word: string }
  | { at: "unknown"; word: string }
  | { at: "forbidden"; spec: CommandSpec }
  | { at: "arg"; spec: CommandSpec; index: number; head: string; partial: string };

function cursorOf(input: string, ctx: CommandContext): Cursor | null {
  if (!input.startsWith("/")) return null;
  const space = input.indexOf(" ");
  if (space < 0) return { at: "name", word: input.slice(1).toLowerCase() };
  const word = input.slice(1, space).toLowerCase();
  const spec = specOf(word);
  if (!spec) return { at: "unknown", word };
  if (!mayRunCommand(spec.name, ctx.isAdmin ? "admin" : "member") || missingHost(spec, ctx))
    return { at: "forbidden", spec };
  const rest = input.slice(space + 1);
  const first = spec.args[0];
  if (first?.kind === "person") {
    const picked = personAtStart(rest, ctx.people);
    if (picked && picked.rest.startsWith(" ") && spec.args.length > 1) {
      const head = `/${spec.name} ${picked.person.name} `;
      return { at: "arg", spec, index: 1, head, partial: picked.rest.slice(1) };
    }
  }
  return { at: "arg", spec, index: 0, head: `/${spec.name} `, partial: rest };
}

/** "Lounge · 3 tiles · away", for a person row. */
export function personDetail(one: CommandPerson): string {
  const where = one.here
    ? one.distance != null
      ? `Here, ${Math.round(one.distance)} tiles away`
      : "Here"
    : one.roomName;
  const state = one.away ? "away" : one.seated ? "seated" : null;
  return [where, state, one.note ? `"${one.note}"` : null].filter(Boolean).join(" · ");
}

function suggestPeople(
  head: string,
  partial: string,
  ctx: Pick<CommandContext, "people" | "recent">,
  after: string,
): Suggestion[] {
  const recent = ctx.recent ?? [];
  const query = partial.replace(/^@/, "");
  const bonus = (one: CommandPerson) => {
    const index = recent.indexOf(one.sub);
    // Recent first, then people in your room, nearest first; ties in the same kind of match only.
    return (index >= 0 ? 60 - index * 5 : 0) + (one.here ? 20 - Math.min(10, one.distance ?? 10) : 0);
  };
  return ranked(ctx.people, query, (one) => [one.name, ...(one.handle ? [one.handle] : [])], bonus)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, MAX_ARG_SUGGESTIONS)
    .map(({ item, indices }) => ({
      key: `person:${item.sub}`,
      kind: "person",
      label: item.name,
      detail: personDetail(item),
      value: `${head}${mentionName(item.name)}${after}`,
      match: indices,
      group: query.trim() === "" && recent.includes(item.sub) ? "Recent" : "People",
      person: item,
    }));
}

/** Free-text choices: those the typed text starts (case and accents aside), never one already longer. */
function textChoices(
  head: string,
  partial: string,
  groups: readonly { group: string; items: readonly string[] }[],
): Suggestion[] {
  const typed = fold(partial);
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const { group, items } of groups)
    for (const item of items) {
      const folded = fold(item);
      if (seen.has(folded) || !folded.startsWith(typed)) continue;
      seen.add(folded);
      out.push({
        key: `value:${group}:${item}`,
        kind: "value",
        label: item,
        detail: "",
        value: `${head}${item}`,
        match: range(0, Array.from(partial.trim()).length),
        group,
      });
    }
  return out.slice(0, MAX_ARG_SUGGESTIONS);
}

/** What the palette offers for the input as typed: commands, then the argument under the cursor. */
export function suggest(input: string, ctx: CommandContext): Suggestion[] {
  const cursor = cursorOf(input, ctx);
  if (!cursor || cursor.at === "unknown" || cursor.at === "forbidden") return [];
  if (cursor.at === "name") {
    const allowed = commandsFor(ctx.isAdmin, ctx);
    const row = (spec: CommandSpec, indices: number[], group: string): Suggestion => ({
      key: `cmd:${spec.name}`,
      kind: "command",
      label: `/${spec.name}`,
      detail: spec.description,
      value: spec.args.length > 0 ? `/${spec.name} ` : `/${spec.name}`,
      // The label starts with "/": the match is in the name after it.
      match: indices.map((index) => index + 1),
      group,
      spec,
    });
    // Nothing typed: every command you may use, by category (admins' last). Never cut short.
    if (cursor.word === "") return allowed.map((spec) => row(spec, [], CATEGORY_LABEL[spec.category]));
    return ranked(allowed, cursor.word, (spec) => [spec.name, ...(spec.aliases ?? [])]).map(({ item, indices }) =>
      row(item, indices, "Commands"),
    );
  }
  const { spec, index, head, partial } = cursor;
  const arg = spec.args[index];
  if (!arg) return [];
  switch (arg.kind) {
    case "person": {
      // A whole name already typed and nothing more to add: no list (Enter runs).
      const picked = personAtStart(partial, ctx.people);
      if (picked && picked.rest === "" && spec.args.length === 1 && fold(partial) === fold(picked.person.name))
        return [];
      if (picked && picked.rest.trim() !== "") return [];
      return suggestPeople(head, partial, ctx, spec.args.length > 1 ? " " : "");
    }
    case "room":
      return ranked(ctx.rooms, partial, (room) => [room.name, room.id])
        .sort((a, b) => Number(Boolean(a.item.locked)) - Number(Boolean(b.item.locked)) || b.score - a.score)
        .slice(0, MAX_ARG_SUGGESTIONS)
        .map(({ item, indices }) => ({
          key: `room:${item.id}`,
          kind: "room",
          label: item.name,
          detail:
            item.locked ?? (item.count === undefined ? "" : item.count === 1 ? "1 person" : `${item.count} people`),
          value: `${head}${item.name}`,
          match: indices,
          group: "Rooms",
          room: item,
          disabled: item.locked ?? null,
        }));
    case "minutes": {
      const typed = fold(partial);
      return MINUTE_CHOICES.filter((choice) => choice.token.startsWith(typed)).map((choice) => ({
        key: `min:${choice.minutes}`,
        kind: "value",
        label: choice.token,
        detail: minutesLabel(choice.minutes),
        value: `${head}${choice.token}`,
        match: range(0, typed.length),
        group: "Length",
      }));
    }
    case "note":
      return textChoices(head, partial, [
        { group: "Your recent notes", items: ctx.notes ?? [] },
        { group: "Presets", items: STATUS_PRESETS },
      ]);
    case "action":
      return textChoices(head, partial, [{ group: "Emotes", items: ME_ACTIONS }]);
    case "text":
      return [];
  }
}

/** The "@..." being typed at the end of a chat line: where its "@" is, and what follows. */
const MENTION_TAIL = /(?:^|[^\p{L}\p{N}_])@([^@]*)$/u;

/**
 * Who "@..." at the end of a chat line may mean: the palette's rows, completing the full name and a
 * space. A second word keeps the list only while it still spells a name, so writing on after a
 * mention closes it. Nothing for a whole name: Enter sends then.
 */
export function suggestMentions(input: string, ctx: Pick<CommandContext, "people" | "recent">): Suggestion[] {
  const partial = MENTION_TAIL.exec(input)?.[1];
  if (partial === undefined || /^\s/.test(partial)) return [];
  const typed = fold(partial);
  if (/\s/.test(partial)) {
    const start = foldMap(partial).text;
    if (!ctx.people.some((one) => fold(mentionName(one.name)).startsWith(start))) return [];
  }
  if (typed && ctx.people.some((one) => fold(mentionName(one.name)) === typed)) return [];
  const head = input.slice(0, input.length - partial.length);
  return suggestPeople(head, partial, ctx, " ").filter((row) => row.value.length <= CHAT_MAX);
}

const minutesLabel = (minutes: number) =>
  minutes >= 60 ? `${minutes / 60} hour${minutes === 60 ? "" : "s"}` : `${minutes} minutes`;

/**
 * The rest of `suggestion` after what is typed, shown greyed inside the input; "" when the
 * suggestion does not continue the typed text (a fuzzy match) or cannot be picked.
 */
export function ghostText(input: string, suggestion: Suggestion | undefined): string {
  if (!suggestion || suggestion.disabled || !input) return "";
  const { value } = suggestion;
  if (value.length <= input.length) return "";
  return value.slice(0, input.length).toLowerCase() === input.toLowerCase() ? value.slice(input.length) : "";
}

/** The usage line under the input, its parts with the one being typed marked. */
export type HintPart = { text: string; active: boolean };
export function commandHint(input: string, ctx: CommandContext): { spec: CommandSpec; parts: HintPart[] } | null {
  const cursor = cursorOf(input, ctx);
  if (!cursor) return null;
  if (cursor.at === "name") {
    const spec = specOf(cursor.word);
    if (!spec || !mayRunCommand(spec.name, ctx.isAdmin ? "admin" : "member") || missingHost(spec, ctx)) return null;
    return {
      spec,
      parts: [
        { text: `/${spec.name}`, active: true },
        ...spec.args.map((arg) => ({ text: argToken(arg), active: false })),
      ],
    };
  }
  if (cursor.at !== "arg") return null;
  const { spec, index } = cursor;
  return {
    spec,
    parts: [
      { text: `/${spec.name}`, active: false },
      ...spec.args.map((arg, i) => ({ text: argToken(arg), active: i === index })),
    ],
  };
}

/**
 * What is wrong with the line as typed, before it is sent; null while it can still become a
 * command. Kept quiet mid-word: only a finished command word or an argument nothing matches.
 */
export function commandProblem(input: string, ctx: CommandContext): string | null {
  const cursor = cursorOf(input, ctx);
  if (!cursor) return null;
  if (cursor.at === "name") {
    if (cursor.word === "" || suggest(input, ctx).length > 0) return null;
    const known = specOf(cursor.word);
    if (known && missingHost(known, ctx)) return `/${known.name} is not available here.`;
    return known
      ? `/${cursor.word} is for admins only.`
      : `There is no /${cursor.word} command. Type /help for the list.`;
  }
  if (cursor.at === "unknown") return `There is no /${cursor.word} command. Type /help for the list.`;
  if (cursor.at === "forbidden")
    return missingHost(cursor.spec, ctx)
      ? `/${cursor.spec.name} is not available here.`
      : `/${cursor.spec.name} is for admins only.`;
  const { spec, index, partial } = cursor;
  const arg = spec.args[index];
  const typed = partial.trim().replace(/^@/, "");
  if (!arg || typed === "") return null;
  if (arg.kind === "person" && !personAtStart(partial, ctx.people)) {
    const first = typed.split(/\s+/)[0]!;
    if (ranked(ctx.people, first, (one) => [one.name, ...(one.handle ? [one.handle] : [])]).length === 0)
      return `Nobody online matches "${first}".`;
  }
  if (arg.kind === "room" && ranked(ctx.rooms, typed, (room) => [room.name, room.id]).length === 0)
    return `No room called "${typed}".`;
  if (
    arg.kind === "minutes" &&
    parseMinutes(typed) === null &&
    !MINUTE_CHOICES.some((c) => c.token.startsWith(fold(typed)))
  )
    return "Give a length in minutes or hours, like 15m or 2h.";
  return null;
}

// ---------------------------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------------------------

/** A command ready to run, its person and room arguments resolved. */
export type ParsedCommand =
  | {
      name:
        | "help"
        | "afk"
        | "back"
        | "seat"
        | "stand"
        | "map"
        | "collection"
        | "pack"
        | "showcase"
        | "look"
        | "settings"
        | "changelog"
        | "unfollow"
        | "drop"
        | "cinema"
        | "clear";
    }
  | { name: "me"; text: string }
  | { name: "status"; text: string }
  | { name: "wave" | "highfive" | "pat"; person: CommandPerson; action: LobbyInteraction }
  | { name: "dm"; person: CommandPerson; text: string }
  | { name: "where" | "tp" | "bring" | "unmute" | "sit" | "invite" | "follow-me" | "carry"; person: CommandPerson }
  | { name: "follow" | "watch"; person: CommandPerson | null }
  | { name: "emote"; emote: LobbyEmote }
  | { name: "mute" | "kick"; person: CommandPerson; minutes: number }
  | { name: "room"; room: CommandRoom };

export type ParseResult = { ok: true; command: ParsedCommand } | { ok: false; error: string };

const INTERACTION: Record<"wave" | "highfive" | "pat", LobbyInteraction> = {
  wave: "wave",
  highfive: "high-five",
  pat: "pat",
};

/** A known name (or handle) at the start of `rest` (the longest that fits), and what follows it. */
function personAtStart(rest: string, people: readonly CommandPerson[]): { person: CommandPerson; rest: string } | null {
  const bare = rest.replace(/^@/, "");
  const lower = fold(bare);
  const names = people.flatMap((one) => [{ one, name: one.name }, ...(one.handle ? [{ one, name: one.handle }] : [])]);
  names.sort((a, b) => b.name.length - a.name.length);
  for (const { one, name } of names) {
    const folded = fold(name);
    if (folded && (lower === folded || lower.startsWith(`${folded} `)))
      return { person: one, rest: bare.slice(name.length) };
  }
  return null;
}

/** The person `rest` begins with: an exact name, else one clear fuzzy match of the first word. */
function resolvePerson(
  rest: string,
  people: readonly CommandPerson[],
): { ok: true; person: CommandPerson; rest: string } | { ok: false; error: string } {
  if (rest.trim() === "") return { ok: false, error: "Say who: start typing a name." };
  const exact = personAtStart(rest.trim(), people);
  if (exact) return { ok: true, person: exact.person, rest: exact.rest.trim() };
  const [first = "", ...after] = rest.trim().replace(/^@/, "").split(/\s+/);
  const matches = ranked(people, first, (one) => [one.name, ...(one.handle ? [one.handle] : [])]);
  if (matches.length === 0) return { ok: false, error: `Nobody online is called "${first}".` };
  // Scores fall in bands of a hundred by kind of match (exact, prefix, word, ...): two in the top band tie.
  const band = (score: number) => Math.floor(score / 100);
  const top = band(matches[0]!.score);
  const tied = matches.filter((match) => band(match.score) === top);
  if (tied.length > 1)
    return {
      ok: false,
      error: `More than one person matches "${first}": ${tied
        .slice(0, 4)
        .map((match) => match.item.name)
        .join(", ")}.`,
    };
  return { ok: true, person: matches[0]!.item, rest: after.join(" ") };
}

/** "15", "15m", "2h" → minutes; empty → the default; null when it is no length. */
export function parseMinutes(value: string): number | null {
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "") return COMMAND_MINUTES_DEFAULT;
  const match = /^(\d{1,5})\s*(m|min|mins|minutes?|h|hours?)?$/.exec(trimmed);
  if (!match) return null;
  const minutes = Number(match[1]) * (match[2]?.startsWith("h") ? 60 : 1);
  return minutes >= 1 && minutes <= COMMAND_MINUTES_MAX ? minutes : null;
}

/** Reads a typed line (it starts with "/") into a command, or says what is wrong with it. */
export function parseCommand(input: string, ctx: CommandContext): ParseResult {
  const trimmed = input.trim();
  const space = trimmed.indexOf(" ");
  const name = (space < 0 ? trimmed.slice(1) : trimmed.slice(1, space)).toLowerCase();
  const rest = space < 0 ? "" : trimmed.slice(space + 1).trim();
  const spec = specOf(name);
  if (!spec) return { ok: false, error: `There is no /${name || "…"} command. Type /help for the list.` };
  if (!mayRunCommand(spec.name, ctx.isAdmin ? "admin" : "member"))
    return { ok: false, error: `/${spec.name} is for admins only.` };
  if (missingHost(spec, ctx)) return { ok: false, error: `/${spec.name} is not available here.` };
  const usage = `Use it like this: ${usageOf(spec)}`;
  const emote = COMMAND_EMOTE[spec.name];
  if (emote) return { ok: true, command: { name: "emote", emote } };
  switch (spec.name) {
    case "help":
    case "afk":
    case "back":
    case "seat":
    case "stand":
    case "map":
    case "collection":
    case "pack":
    case "showcase":
    case "look":
    case "settings":
    case "changelog":
    case "unfollow":
    case "drop":
    case "cinema":
    case "clear":
      return { ok: true, command: { name: spec.name } };
    case "me":
      return rest ? { ok: true, command: { name: "me", text: rest } } : { ok: false, error: usage };
    case "status":
      return { ok: true, command: { name: "status", text: rest } };
    case "room": {
      if (!rest) return { ok: false, error: usage };
      const [best] = ranked(ctx.rooms, rest, (one) => [one.name, one.id]);
      if (!best) return { ok: false, error: `No room called "${rest}".` };
      if (best.item.locked) return { ok: false, error: `${best.item.name}: ${best.item.locked}.` };
      return { ok: true, command: { name: "room", room: best.item } };
    }
    case "follow":
    case "watch":
      if (!rest) return { ok: true, command: { name: spec.name, person: null } };
      break;
  }
  const found = resolvePerson(rest, ctx.people);
  if (!found.ok) return found;
  const { person: who } = found;
  switch (spec.name) {
    case "wave":
    case "highfive":
    case "pat":
      return { ok: true, command: { name: spec.name, person: who, action: INTERACTION[spec.name] } };
    case "dm":
      return { ok: true, command: { name: "dm", person: who, text: found.rest } };
    case "follow":
    case "watch":
      return { ok: true, command: { name: spec.name, person: who } };
    case "mute":
    case "kick": {
      const minutes = parseMinutes(found.rest);
      if (minutes === null) return { ok: false, error: `${usage} (minutes, or hours like 2h)` };
      return { ok: true, command: { name: spec.name, person: who, minutes } };
    }
    case "where":
    case "tp":
    case "bring":
    case "unmute":
    case "sit":
    case "invite":
    case "follow-me":
    case "carry":
      return { ok: true, command: { name: spec.name, person: who } };
    default:
      return { ok: false, error: usage };
  }
}

/** The /help lines: one per command the person may use, admin ones marked. */
export const helpLines = (isAdmin: boolean, host: HostParts = {}): string[] =>
  commandsFor(isAdmin, host).map(
    (spec) => `${usageOf(spec)}: ${spec.description}${isAdminCommand(spec.name) ? " (admin)" : ""}`,
  );

/** The /help text: the same list as the palette, under its category headings. */
export function helpText(isAdmin: boolean, host: HostParts = {}): string {
  const out = ["Commands you can use (Tab completes, ↑↓ pick):"];
  let category: CommandCategory | null = null;
  const lines = helpLines(isAdmin, host);
  commandsFor(isAdmin, host).forEach((spec, index) => {
    if (spec.category !== category) {
      category = spec.category;
      out.push(`${CATEGORY_LABEL[category]}`);
    }
    out.push(`  ${lines[index]}`);
  });
  return out.join("\n");
}
