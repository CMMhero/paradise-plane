import {
  COMMAND_MINUTES_DEFAULT,
  COMMAND_MINUTES_MAX,
  mayRunCommand,
  type LobbyCommandName,
  type LobbyInteraction,
} from "@plaza/contracts";

/**
 * Slash commands in the lobby chat: the list, fuzzy matching for the palette, and parsing a typed
 * line into a command. Pure, so it is tested without a room. Who may run what comes from
 * `COMMAND_ACCESS` in the contracts; the server checks it again and has the last word.
 */

type ArgKind = "person" | "room" | "minutes" | "text";
type Arg = { kind: ArgKind; name: string; optional?: boolean };

export type CommandSpec = {
  name: LobbyCommandName;
  description: string;
  args: readonly Arg[];
};

const person = (name = "person"): Arg => ({ kind: "person", name });
const text = (name: string, optional = false): Arg => ({ kind: "text", name, optional });

/** Every command, in the order /help lists them. */
export const COMMANDS: readonly CommandSpec[] = [
  { name: "help", description: "List the commands you can use", args: [] },
  { name: "me", description: "Say what you do: /me waves", args: [text("action")] },
  { name: "wave", description: "Wave at someone (walks up first)", args: [person()] },
  { name: "highfive", description: "High-five someone (walks up first)", args: [person()] },
  { name: "pat", description: "Give someone a pat (walks up first)", args: [person()] },
  { name: "dm", description: "Open a direct message with someone", args: [person(), text("message", true)] },
  { name: "status", description: "A short note beside your name; empty clears it", args: [text("note", true)] },
  { name: "away", description: "Show as away", args: [] },
  { name: "back", description: "Show as here again", args: [] },
  { name: "where", description: "Which room someone is in", args: [person()] },
  { name: "seat", description: "Walk to the nearest free seat and sit", args: [] },
  { name: "stand", description: "Get up", args: [] },
  { name: "collection", description: "Open your Collection", args: [] },
  { name: "pack", description: "Open your waiting packs", args: [] },
  { name: "showcase", description: "Pin what you own beside your figure", args: [] },
  { name: "look", description: "Change your look and settings", args: [] },
  { name: "tp", description: "Go next to someone, in any room", args: [person()] },
  { name: "room", description: "Go to a room (admin-only rooms too)", args: [{ kind: "room", name: "room" }] },
  { name: "bring", description: "Bring someone next to you", args: [person()] },
  {
    name: "mute",
    description: "Mute someone's chat",
    args: [person(), { kind: "minutes", name: "minutes", optional: true }],
  },
  { name: "unmute", description: "Lift someone's mute", args: [person()] },
  {
    name: "kick",
    description: "Remove someone from the lobby",
    args: [person(), { kind: "minutes", name: "minutes", optional: true }],
  },
];

export const usageOf = (spec: CommandSpec): string =>
  [`/${spec.name}`, ...spec.args.map((arg) => (arg.optional ? `[${arg.name}]` : `<${arg.name}>`))].join(" ");

/** The commands someone may use: admins see all, members only the harmless ones. */
export const commandsFor = (isAdmin: boolean): readonly CommandSpec[] =>
  COMMANDS.filter((spec) => mayRunCommand(spec.name, isAdmin ? "admin" : "member"));

const specOf = (name: string) => COMMANDS.find((spec) => spec.name === name);

// ---------------------------------------------------------------------------------------------
// Fuzzy matching
// ---------------------------------------------------------------------------------------------

/**
 * How well `query` matches `candidate`, higher is better; null for no match. Case and accents are
 * ignored. A prefix beats a word start, which beats a substring, which beats letters in order.
 * Short queries match only the stronger kinds, so `/k` does not offer `/back`.
 */
export function fuzzyScore(query: string, candidate: string): number | null {
  const q = fold(query);
  const c = fold(candidate);
  if (q === "") return 1;
  if (c === q) return 1000;
  if (c.startsWith(q)) return 900 - c.length;
  const word = c.split(/[\s._-]+/).findIndex((part) => part.startsWith(q));
  if (word > 0) return 700 - word * 10 - c.length;
  // One letter matches only a start; two also a substring; three or more letters in order too.
  if (q.length < 2) return null;
  const at = c.indexOf(q);
  if (at >= 0) return 500 - at - c.length;
  if (q.length < 3) return null;
  // Letters in order: closer together scores higher.
  let from = 0;
  let gaps = 0;
  for (const char of q) {
    const found = c.indexOf(char, from);
    if (found < 0) return null;
    gaps += found - from;
    from = found + 1;
  }
  return 200 - gaps - c.length;
}

const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function ranked<T>(items: readonly T[], query: string, keys: (item: T) => readonly string[]): T[] {
  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    let best: number | null = null;
    for (const key of keys(item)) {
      const score = fuzzyScore(query, key);
      if (score !== null && (best === null || score > best)) best = score;
    }
    if (best !== null) scored.push({ item, score: best });
  }
  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.item);
}

// ---------------------------------------------------------------------------------------------
// Autocomplete
// ---------------------------------------------------------------------------------------------

export type CommandPerson = { sub: string; name: string; roomName?: string };
export type CommandRoom = { id: string; name: string };
export type CommandContext = {
  isAdmin: boolean;
  /** Everyone online (any room), you left out. */
  people: readonly CommandPerson[];
  rooms: readonly CommandRoom[];
};

export type Suggestion = {
  key: string;
  label: string;
  detail: string;
  /** The whole input after picking this one. */
  value: string;
};

const MAX_SUGGESTIONS = 8;
const MINUTE_CHOICES = [5, 15, 60, 240] as const;

/** What the palette offers for the input as typed: commands, then the argument under the cursor. */
export function suggest(input: string, ctx: CommandContext): Suggestion[] {
  if (!input.startsWith("/")) return [];
  const space = input.indexOf(" ");
  const word = (space < 0 ? input.slice(1) : input.slice(1, space)).toLowerCase();
  const allowed = commandsFor(ctx.isAdmin);
  if (space < 0) {
    return ranked(allowed, word, (spec) => [spec.name])
      .slice(0, MAX_SUGGESTIONS)
      .map((spec) => ({
        key: `cmd:${spec.name}`,
        label: usageOf(spec),
        detail: spec.description,
        value: spec.args.length > 0 ? `/${spec.name} ` : `/${spec.name}`,
      }));
  }
  const spec = allowed.find((candidate) => candidate.name === word);
  if (!spec) return [];
  const head = `/${spec.name} `;
  const rest = input.slice(space + 1);
  const [first, second] = spec.args;
  if (first?.kind === "room") {
    return ranked(ctx.rooms, rest, (room) => [room.name, room.id])
      .slice(0, MAX_SUGGESTIONS)
      .map((room) => ({ key: `room:${room.id}`, label: room.name, detail: "Room", value: `${head}${room.name}` }));
  }
  if (first?.kind !== "person") return [];
  const picked = personAtStart(rest, ctx.people);
  if (picked) {
    // The person is typed: offer lengths for /mute and /kick, nothing else.
    if (second?.kind !== "minutes" || picked.rest.trim() !== "") return [];
    return MINUTE_CHOICES.map((minutes) => ({
      key: `min:${minutes}`,
      label: minutesLabel(minutes),
      detail: second.name,
      value: `${head}${picked.person.name} ${minutes}`,
    }));
  }
  return ranked(ctx.people, rest.replace(/^@/, ""), (one) => [one.name])
    .slice(0, MAX_SUGGESTIONS)
    .map((one) => ({
      key: `person:${one.sub}`,
      label: one.name,
      detail: one.roomName ?? "",
      value: spec.args.length > 1 ? `${head}${one.name} ` : `${head}${one.name}`,
    }));
}

const minutesLabel = (minutes: number) =>
  minutes >= 60 ? `${minutes / 60} hour${minutes === 60 ? "" : "s"}` : `${minutes} minutes`;

// ---------------------------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------------------------

/** A command ready to run, its person and room arguments resolved. */
export type ParsedCommand =
  | { name: "help" | "away" | "back" | "seat" | "stand" | "collection" | "pack" | "showcase" | "look" }
  | { name: "me"; text: string }
  | { name: "status"; text: string }
  | { name: "wave" | "highfive" | "pat"; person: CommandPerson; action: LobbyInteraction }
  | { name: "dm"; person: CommandPerson; text: string }
  | { name: "where" | "tp" | "bring" | "unmute"; person: CommandPerson }
  | { name: "mute" | "kick"; person: CommandPerson; minutes: number }
  | { name: "room"; room: CommandRoom };

export type ParseResult = { ok: true; command: ParsedCommand } | { ok: false; error: string };

const INTERACTION: Record<"wave" | "highfive" | "pat", LobbyInteraction> = {
  wave: "wave",
  highfive: "high-five",
  pat: "pat",
};

/** A known name at the start of `rest` (the longest that fits), and what follows it. */
function personAtStart(rest: string, people: readonly CommandPerson[]): { person: CommandPerson; rest: string } | null {
  const lower = fold(rest.replace(/^@/, ""));
  const byLength = [...people].sort((a, b) => b.name.length - a.name.length);
  for (const one of byLength) {
    const name = fold(one.name);
    if (lower === name || lower.startsWith(`${name} `))
      return { person: one, rest: rest.replace(/^@/, "").slice(one.name.length) };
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
  const matches = ranked(people, first, (one) => [one.name]);
  if (matches.length === 0) return { ok: false, error: `Nobody online is called "${first}".` };
  // Scores fall in bands of a hundred by kind of match (exact, prefix, word, ...): two in the top band tie.
  const band = (one: CommandPerson) => Math.floor(fuzzyScore(first, one.name)! / 100);
  const top = band(matches[0]!);
  const tied = matches.filter((one) => band(one) === top);
  if (tied.length > 1)
    return {
      ok: false,
      error: `More than one person matches "${first}": ${tied
        .slice(0, 4)
        .map((one) => one.name)
        .join(", ")}.`,
    };
  return { ok: true, person: matches[0]!, rest: after.join(" ") };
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
  const usage = `Use it like this: ${usageOf(spec)}`;
  switch (spec.name) {
    case "help":
    case "away":
    case "back":
    case "seat":
    case "stand":
    case "collection":
    case "pack":
    case "showcase":
    case "look":
      return { ok: true, command: { name: spec.name } };
    case "me":
      return rest ? { ok: true, command: { name: "me", text: rest } } : { ok: false, error: usage };
    case "status":
      return { ok: true, command: { name: "status", text: rest } };
    case "room": {
      if (!rest) return { ok: false, error: usage };
      const [room] = ranked(ctx.rooms, rest, (one) => [one.name, one.id]);
      return room ? { ok: true, command: { name: "room", room } } : { ok: false, error: `No room called "${rest}".` };
    }
    default: {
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
          return { ok: true, command: { name: spec.name, person: who } };
      }
    }
  }
  return { ok: false, error: usage };
}

/** The /help text: one line per command the person may use. */
export const helpLines = (isAdmin: boolean): string[] =>
  commandsFor(isAdmin).map((spec) => `${usageOf(spec)}: ${spec.description}`);
