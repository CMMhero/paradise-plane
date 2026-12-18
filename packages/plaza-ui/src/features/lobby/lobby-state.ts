import {
  AVATAR_RADIUS,
  BUBBLE_MS,
  LOBBY_SIZE,
  MAX_SPEED,
  type LobbyEmote,
  type LobbyPerson,
  type LobbyServerEvent,
} from "@plaza/contracts";

/** Remote people are drawn this far in the past, so there are always two samples to blend. */
export const INTERP_DELAY_MS = 120;
/** An emote floats over a head this long. */
export const EMOTE_MS = 2_000;
/** Our own walking speed, a little under the server's limit so it never trips it. */
export const LOCAL_SPEED = MAX_SPEED * 0.9;
/** Further than this from the server (about a tick plus latency of walking), and the server corrected us. */
export const SNAP_DISTANCE = 56;
const MAX_SAMPLES = 24;

export type Point = { x: number; y: number };
type Sample = { t: number; x: number; y: number };

export type Entry = {
  person: LobbyPerson;
  samples: Sample[];
  bubble: { text: string; until: number } | null;
  emote: { emote: LobbyEmote; until: number } | null;
};

export type LobbyState = {
  you: string | null;
  people: Map<string, Entry>;
  mutedUntil: string | null;
};

export type ChatLine = { id: string; sub: string; name: string; text: string; at: string };

/** What an event changed, so the caller knows which React state to refresh. */
export type Change = "roster" | "muted" | "motion" | "none" | { chat: ChatLine };

export function createLobbyState(): LobbyState {
  return { you: null, people: new Map(), mutedUntil: null };
}

function bubbleOf(person: LobbyPerson, now: number): Entry["bubble"] {
  if (!person.bubble) return null;
  const until = Math.min(Date.parse(person.bubble.at) + BUBBLE_MS, now + BUBBLE_MS);
  return Number.isFinite(until) && until > now ? { text: person.bubble.text, until } : null;
}

function entryOf(person: LobbyPerson, now: number): Entry {
  return { person, samples: [{ t: now, x: person.x, y: person.y }], bubble: bubbleOf(person, now), emote: null };
}

function pushSample(entry: Entry, now: number, x: number, y: number) {
  entry.samples.push({ t: now, x, y });
  if (entry.samples.length > MAX_SAMPLES) entry.samples.splice(0, entry.samples.length - MAX_SAMPLES);
  entry.person = { ...entry.person, x, y };
}

/** Apply one server event in place. `now` is `Date.now()`; tests pass their own clock. */
export function applyEvent(state: LobbyState, event: LobbyServerEvent, now: number): Change {
  switch (event.kind) {
    case "snapshot":
      state.you = event.you;
      state.mutedUntil = event.muted_until;
      state.people = new Map(event.people.map((person) => [person.sub, entryOf(person, now)]));
      return "roster";
    case "join":
      state.people.set(event.person.sub, entryOf(event.person, now));
      return "roster";
    case "leave":
      return state.people.delete(event.sub) ? "roster" : "none";
    case "update": {
      const entry = state.people.get(event.person.sub);
      if (!entry) {
        state.people.set(event.person.sub, entryOf(event.person, now));
      } else {
        // Position belongs to ticks and the bubble to chat events; an update carries neither.
        entry.person = { ...event.person, x: entry.person.x, y: entry.person.y, bubble: entry.person.bubble };
      }
      return "roster";
    }
    case "tick": {
      let moved = false;
      for (const move of event.moves) {
        const entry = state.people.get(move.sub);
        if (!entry) continue;
        pushSample(entry, now, move.x, move.y);
        moved = true;
      }
      return moved ? "motion" : "none";
    }
    case "chat": {
      const entry = state.people.get(event.sub);
      if (entry) entry.bubble = { text: event.text, until: now + BUBBLE_MS };
      return { chat: { id: event.id, sub: event.sub, name: event.name, text: event.text, at: event.at } };
    }
    case "emote": {
      const entry = state.people.get(event.sub);
      if (entry) entry.emote = { emote: event.emote, until: now + EMOTE_MS };
      return "motion";
    }
    case "muted":
      state.mutedUntil = event.until;
      return "muted";
  }
}

/** Where to draw someone at `now`: blended between the two samples around `now - INTERP_DELAY_MS`. */
export function positionAt(state: LobbyState, sub: string, now: number): Point | null {
  const entry = state.people.get(sub);
  if (!entry) return null;
  const { samples } = entry;
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  const target = now - INTERP_DELAY_MS;
  if (target <= first.t) return { x: first.x, y: first.y };
  if (target >= last.t) return { x: last.x, y: last.y };
  for (let i = samples.length - 1; i > 0; i -= 1) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    if (target >= a.t) {
      const f = (target - a.t) / (b.t - a.t || 1);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  return { x: last.x, y: last.y };
}

/** The newest position the server told us, for reconciling our own avatar. */
export function latestPosition(state: LobbyState, sub: string): Point | null {
  const entry = state.people.get(sub);
  const last = entry?.samples[entry.samples.length - 1];
  return last ? { x: last.x, y: last.y } : null;
}

export function bubbleAt(entry: Entry, now: number): string | null {
  return entry.bubble && entry.bubble.until > now ? entry.bubble.text : null;
}

export function emoteAt(entry: Entry, now: number): { emote: LobbyEmote; age: number } | null {
  return entry.emote && entry.emote.until > now
    ? { emote: entry.emote.emote, age: EMOTE_MS - (entry.emote.until - now) }
    : null;
}

/** The people in the room as a stable list, sorted by name, for the presence list. */
export function rosterOf(state: LobbyState): LobbyPerson[] {
  return [...state.people.values()].map((entry) => entry.person).sort((a, b) => a.name.localeCompare(b.name));
}

const clampAxis = (value: number, max: number) => Math.min(max - AVATAR_RADIUS, Math.max(AVATAR_RADIUS, value));
export const clampToRoom = (p: Point): Point => ({
  x: clampAxis(p.x, LOBBY_SIZE.width),
  y: clampAxis(p.y, LOBBY_SIZE.height),
});

export type Input = {
  /** Direction from keys, each -1, 0 or 1. */
  dx: number;
  dy: number;
  /** A clicked spot to walk to; ignored while a key direction is held. */
  target: Point | null;
};

/** Advance our own avatar by `dtMs`. Returns the new position and the target still to reach. */
export function stepLocal(pos: Point, input: Input, dtMs: number): { pos: Point; target: Point | null } {
  const reach = (LOCAL_SPEED * dtMs) / 1000;
  if (input.dx !== 0 || input.dy !== 0) {
    const length = Math.hypot(input.dx, input.dy);
    return {
      pos: clampToRoom({ x: pos.x + (input.dx / length) * reach, y: pos.y + (input.dy / length) * reach }),
      target: null,
    };
  }
  if (!input.target) return { pos, target: null };
  const goal = clampToRoom(input.target);
  const distance = Math.hypot(goal.x - pos.x, goal.y - pos.y);
  if (distance <= reach) return { pos: goal, target: null };
  return {
    pos: { x: pos.x + ((goal.x - pos.x) / distance) * reach, y: pos.y + ((goal.y - pos.y) / distance) * reach },
    target: goal,
  };
}

/** Keep our prediction unless the server put us somewhere else (it corrected a move). */
export function reconcile(local: Point, server: Point): Point {
  return Math.hypot(local.x - server.x, local.y - server.y) > SNAP_DISTANCE ? { ...server } : local;
}
