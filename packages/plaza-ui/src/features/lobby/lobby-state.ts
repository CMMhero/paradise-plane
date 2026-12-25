import { edgesOf } from "./room-edges";
import {
  AVATAR_RADIUS,
  BUBBLE_MS,
  TYPING_EXPIRE_MS,
  EMOTE_GLYPH,
  INTERACTION_GLYPH,
  SIT_RANGE,
  type ChatMention,
  type LobbyChatBubble,
  type LobbyEmote,
  type LobbyInteraction,
  type LobbyPerson,
  type LobbyRoomDef,
  type LobbyServerEvent,
  type ObjectUse,
  type Point,
  type Seat,
  type UseRefusal,
  type RoomFile,
  type LobbyAvatar,
} from "@plaza/contracts";
import { aquariumUsed, setTanks } from "./aquarium-feeds";
import { addDoodleStroke, clearDoodle, setDoodles } from "./doodle-store";
import { enterPaperRoom } from "./paper-store";
import { noteGolfEvent } from "./minigolf-game";
import { startAct } from "./act";
import { replayProp } from "./prop-relay";
import { trainJump } from "./train";
import { ARRIVAL_MS, comingEffect, departurePhase, type Coming } from "./arrival-fx";
import { startTogether } from "./together";
import { replayCardShow, replayItem } from "./world-items";
import { applyWatchEvent, noteWatchRefusal, setWatches } from "./watch-store";
import { applyShareEvent, deliverShareSignal, noteShareRefusal, setShares } from "./share-store";
import { createTrack, createTimeline, insertSample, observe, resetTrack, type Timeline, type Track } from "./interp";
import { acknowledge, createPredictor, rejoin, type Predictor } from "./motion";

export type { Point };

/** An emote floats over a head this long. */
export const EMOTE_MS = 2_000;

export type Entry = {
  person: LobbyPerson;
  /** Where the server said they were, by server time; others are drawn from it. */
  track: Track;
  bubble: { text: string; until: number } | null;
  /** Typing a chat line: the "..." bubble shows until then (renewed by each message, cleared by a line). */
  typing: { until: number } | null;
  /** An emote of theirs, or what someone did to them: drawn as a floating glyph. `emote` is set for emotes. */
  emote: { glyph: string; emote: LobbyEmote | null; until: number } | null;
  /** They just walked in: where, and since when on this browser's clock, for their arrival effect. */
  arrival: { x: number; y: number; at: number; how: Coming } | null;
  /** In a train: how far behind its leader the server walks them (`LobbyMove.b`), else null. */
  back: number | null;
};

/**
 * Someone who went, still shown where they stood: they wait there while it is not clear they really went
 * (`at` null), then their leaving effect runs from `at`. Only a picture: they are in nobody's list, cannot be
 * tapped, and are gone by `until` whatever happens.
 */
export type Leaver = {
  entry: Entry;
  how: Coming;
  at: number | null;
  until: number;
  /** Where they were last drawn, kept from the first frame without them: their track has no more to say. */
  spot: { x: number; y: number } | null;
};
/** The longest a leaver waits for the server's answer. */
const LEAVER_WAIT_MS = 8_000;
/** More people than this on their way out at once: the first to go vanish. */
const MAX_LEAVERS = 12;

/** `seat` is what you did, `said` what the server last said about you; after `until` its word stands. */
export type SeatGuess = { seat: string | null; said: string | null; until: number };
/** Longer than any round trip worth waiting for. */
export const GUESS_MS = 2_500;

export type LobbyState = {
  room: LobbyRoomDef;
  you: string | null;
  people: Map<string, Entry>;
  leavers: Map<string, Leaver>;
  mutedUntil: string | null;
  /** How far behind the server this browser hears it; drives the render time of others. */
  timeline: Timeline;
  /** You, predicted. Created at the first snapshot; kept across a resubscribe to the same room. */
  self: Predictor | null;
  /** The seat you just took or left, shown at once: the server's word on it is a round trip away (`guessSeat`). */
  guess: SeatGuess | null;
  /** How many people the server last said are here (`tick.n`); null before it says. */
  headcount: number | null;
  /** Room objects in use (a coffee brewing), by object id, with local `until` times. */
  objects: Map<string, ObjectUse>;
};

export type ChatFile = RoomFile & { gone?: boolean };

export type ChatLine = {
  id: string;
  sub: string;
  name: string;
  text: string;
  at: string;
  /** A `/me` emote line: "* name text". */
  me?: boolean;
  /** The people it mentions, for the highlight. */
  mentions?: readonly ChatMention[];
  /** The bubble its sender wore when they said it (bubble-palette.ts): the log keeps it after they leave. */
  bubble?: { style: LobbyChatBubble; colour: string };
  /** Their face when they said it: the log keeps it after they leave. */
  picture?: string | null;
  look?: LobbyAvatar;
  /** Its pictures and documents (contracts `lobby-files.ts`); `gone` once they were removed. */
  files?: readonly ChatFile[];
  /** The files are all of it: `text` is filler for the bubble. */
  noText?: boolean;
  /** A line only you see: a command's answer or /help. Never from the server's chat. */
  system?: boolean;
};
export type Interaction = { from: string; to: string; action: LobbyInteraction; fromName: string };

/** What an event changed, so the caller knows which React state to refresh. */
export type Change =
  | "roster"
  | "muted"
  | "motion"
  | "none"
  | { chat: ChatLine }
  | { filesGone: readonly string[] }
  | { seatTaken: string }
  /** Someone is typing a direct message to you, or stopped. */
  | { dmTyping: { sub: string; on: boolean } }
  | { interaction: Interaction }
  | { useRefused: { object: string; reason: UseRefusal } };

export function createLobbyState(room: LobbyRoomDef, self: Predictor | null = null): LobbyState {
  return {
    room,
    you: null,
    people: new Map(),
    leavers: new Map(),
    mutedUntil: null,
    timeline: createTimeline(),
    self,
    guess: null,
    headcount: null,
    objects: new Map(),
  };
}

function bubbleOf(person: LobbyPerson, now: number): Entry["bubble"] {
  if (!person.bubble) return null;
  const until = Math.min(Date.parse(person.bubble.at) + BUBBLE_MS, now + BUBBLE_MS);
  return Number.isFinite(until) && until > now ? { text: person.bubble.text, until } : null;
}

/** Set only while the effect still runs, so whoever was here before you stays quiet. `t` is the server's clock at `now`. */
function arrivalOf({ arrived, arrived_by, x, y }: LobbyPerson, now: number, t: number): Entry["arrival"] {
  if (arrived === undefined) return null;
  const age = Math.max(0, t - arrived);
  return age < ARRIVAL_MS ? { x, y, at: now - age, how: arrived_by ?? "in" } : null;
}

/** Notes when an event was sent; one without the server's clock counts as sent on arrival. */
function heard(state: LobbyState, t: number | undefined, now: number): number {
  const at = t ?? now;
  observe(state.timeline, at, now);
  return at;
}

function entryOf(person: LobbyPerson, now: number, t: number): Entry {
  return {
    person,
    track: createTrack({ t, x: person.x, y: person.y, f: person.facing }),
    bubble: bubbleOf(person, now),
    typing: null,
    emote: null,
    arrival: arrivalOf(person, now, t),
    back: null,
  };
}

/** You sat down on `seat`, or got up (null): shown at once, and kept until the server has had time to agree. */
export function guessSeat(state: LobbyState, seat: string | null, now: number): void {
  const entry = state.you ? state.people.get(state.you) : undefined;
  if (!entry || entry.person.seat === seat) return;
  state.guess = { seat, said: state.guess ? state.guess.said : entry.person.seat, until: now + GUESS_MS };
  entry.person = { ...entry.person, seat };
}
/** Once a frame: a guess that ran out gives way to what the server says. */
export function settleSeat(state: LobbyState, now: number): void {
  const { guess } = state;
  if (!guess || now < guess.until) return;
  state.guess = null;
  const entry = state.you ? state.people.get(state.you) : undefined;
  if (entry && entry.person.seat !== guess.said) entry.person = { ...entry.person, seat: guess.said };
}

/** Apply one server event in place. `now` is `Date.now()`; tests pass their own clock. */
export function applyEvent(state: LobbyState, event: LobbyServerEvent, now: number): Change {
  switch (event.kind) {
    case "snapshot": {
      // Everyone's track starts here, so the clock does too: one left behind by a stall would hold them still.
      state.timeline = createTimeline();
      state.headcount = null;
      state.guess = null;
      const t = heard(state, event.t, now);
      state.you = event.you;
      state.leavers.clear();
      state.mutedUntil = event.muted_until;
      state.people = new Map(event.people.map((person) => [person.sub, entryOf(person, now, t)]));
      state.objects = new Map(
        (event.objects ?? []).map((use) => [
          use.id,
          { by: use.by, until: localUntil(use.until, t, now), choice: use.choice, key: `${use.by}:${use.until}` },
        ]),
      );
      // A new room: its drawing boards replace the last room's.
      setDoodles(event.doodles);
      // Scratch paper on the paper stacks goes when you leave the room (paper-store.ts).
      enterPaperRoom(state.room.id);
      // And its TVs (watch together), with the server's clock to place each video's anchor.
      setWatches(event.watch, event.t, now);
      // And its meeting screen share (screen sharing), with who you are in this room.
      setShares(event.share, { room: state.room.id, you: event.you, t: event.t, now });
      // And its aquariums' recent feeds (lobby-aquarium.ts).
      setTanks(state.room.id, event.tanks, event.t, now);
      const me = state.people.get(event.you)?.person;
      if (me) {
        const ack = event.ack ?? 0;
        if (state.self && state.self.room.id === state.room.id) rejoin(state.self, me, ack);
        else state.self = createPredictor(state.room, { x: me.x, y: me.y }, me.facing, ack);
      }
      return "roster";
    }
    case "join":
      state.leavers.delete(event.person.sub);
      state.people.set(event.person.sub, entryOf(event.person, now, heard(state, event.t, now)));
      return "roster";
    case "leave": {
      const entry = state.people.get(event.sub);
      seeOut(state, event.sub, entry, event.how, now);
      return state.people.delete(event.sub) ? "roster" : "none";
    }
    case "update": {
      const entry = state.people.get(event.person.sub);
      // The server sends `join` for anyone new to the room (an update for someone it has not seen
      // is broadcast as a join), so an update for someone not here is stale: they left, or it came
      // from before the snapshot. Adding them would leave a ghost nobody removes.
      if (!entry) return "none";
      const sat = event.person.seat !== null && event.person.seat !== entry.person.seat;
      // Position belongs to ticks and the bubble to chat events, except that sitting down puts a
      // person on the seat at once.
      entry.person = { ...event.person, x: entry.person.x, y: entry.person.y, bubble: entry.person.bubble };
      if (state.guess && event.person.sub === state.you) {
        state.guess.said = event.person.seat;
        entry.person.seat = state.guess.seat;
      }
      if (sat) {
        entry.person = { ...entry.person, x: event.person.x, y: event.person.y };
        if (event.person.sub !== state.you)
          resetTrack(entry.track, {
            t: state.timeline.renderT,
            x: event.person.x,
            y: event.person.y,
            f: event.person.facing,
          });
      }
      return "roster";
    }
    case "tick": {
      const t = heard(state, event.t, now);
      let moved = false;
      if (event.n !== undefined) state.headcount = event.n;
      for (const move of event.moves) {
        const entry = state.people.get(move.sub);
        if (!entry) continue;
        const facing = move.f ?? entry.person.facing;
        entry.back = move.b ?? null;
        entry.person = { ...entry.person, x: move.x, y: move.y, facing };
        if (move.sub === state.you && state.self) {
          if (move.s !== undefined) acknowledge(state.self, move, move.s, move.r ?? 0);
        }
        // Yours too: walked along in a train you are drawn like the others, from what the server says.
        insertSample(entry.track, { t, x: move.x, y: move.y, f: facing }, state.timeline.renderT);
        moved = true;
      }
      return moved ? "motion" : "none";
    }
    case "chat": {
      const entry = state.people.get(event.sub);
      if (entry) {
        entry.bubble = { text: event.me ? `* ${event.text}` : event.text, until: now + BUBBLE_MS };
        // The line replaces the "..." bubble.
        entry.typing = null;
      }
      const look = entry?.person.avatar;
      return {
        chat: {
          id: event.id,
          sub: event.sub,
          name: event.name,
          text: event.text,
          at: event.at,
          ...(entry ? { picture: entry.person.picture ?? null, look: entry.person.avatar } : {}),
          ...(event.me ? { me: true } : {}),
          ...(event.mentions ? { mentions: event.mentions } : {}),
          ...(event.files?.length ? { files: event.files, ...(event.no_text ? { noText: true } : {}) } : {}),
          ...(look && look.chat_bubble !== "classic"
            ? { bubble: { style: look.chat_bubble, colour: look.color } }
            : {}),
        },
      };
    }
    case "files_gone":
      return { filesGone: event.ids };
    case "emote": {
      const entry = state.people.get(event.sub);
      if (entry) entry.emote = { glyph: EMOTE_GLYPH[event.emote], emote: event.emote, until: now + EMOTE_MS };
      return "motion";
    }
    case "interact": {
      const glyph = INTERACTION_GLYPH[event.action];
      const from = state.people.get(event.from);
      const to = state.people.get(event.to);
      if (from) from.emote = { glyph, emote: null, until: now + EMOTE_MS };
      if (to) to.emote = { glyph, emote: null, until: now + EMOTE_MS };
      if (from && to) startTogether(event.from, event.to, event.action, now);
      return {
        interaction: { from: event.from, to: event.to, action: event.action, fromName: from?.person.name ?? "Someone" },
      };
    }
    case "jump":
      // Someone else hopped (yours started when you pressed Space): drawn over their figure (jump.ts).
      if (event.sub !== state.you && state.people.has(event.sub)) trainJump(state.people, event.sub, now);
      return "none";
    case "typing": {
      // A direct-message ping is for the conversation header, not a bubble over a figure.
      if (event.dm) return { dmTyping: { sub: event.sub, on: event.on } };
      const entry = state.people.get(event.sub);
      if (entry) entry.typing = event.on ? { until: now + TYPING_EXPIRE_MS } : null;
      return "none";
    }
    case "seat_taken":
      // Someone was quicker: up again.
      if (state.guess?.seat === event.seat) {
        state.guess.until = 0;
        settleSeat(state, now);
      }
      return { seatTaken: event.seat };
    case "command_result":
      // The session shows it in the chat log; nothing in the room changes.
      return "none";
    case "muted":
      state.mutedUntil = event.until;
      return "muted";
    case "use": {
      // Server times, moved onto this browser's clock so a skewed clock still shows the full effect.
      const at = Date.parse(event.at);
      state.objects.set(event.object, {
        by: event.sub,
        until: localUntil(event.until, at, now),
        choice: event.choice,
        key: `${event.sub}:${event.until}`,
      });
      aquariumUsed(state.room, event, now, state.you);
      const entry = state.people.get(event.sub);
      if (entry) entry.person = { ...entry.person, status: localCup(event.status, at, now) };
      return "roster";
    }
    case "use_refused":
      return { useRefused: { object: event.object, reason: event.reason } };
    case "doodle":
      // Your own strokes were added when you drew them.
      if (event.sub !== state.you) addDoodleStroke(event.object, event.stroke);
      return "none";
    case "doodle_clear":
      if (event.sub !== state.you) clearDoodle(event.object);
      return "none";
    case "golf":
      noteGolfEvent(event, state.people.get(event.sub)?.person.name ?? "", state.you, now);
      return "none";
    case "prop":
      // Someone else's paper plane, squeak or dart: the same effect here (prop-relay.ts).
      if (state.people.has(event.sub)) replayProp(state.room, event, state.you, now);
      return "none";
    case "act":
      // They found something: a happy moment, for everyone but the finder, whose own is running (act-eggs.ts).
      if (event.sub !== state.you && state.people.has(event.sub))
        startAct(event.sub, event.act, now, { seed: String(event.at) });
      return "none";
    case "item":
      // Someone else's squeak, lap or show-off with the item in their hand (world-items.ts).
      if (state.people.has(event.sub)) replayItem(state.room, event, state.you, now);
      return "none";
    case "card_show": {
      // Someone else's card held up over their head (held-card-toy.ts).
      const entry = state.people.get(event.sub);
      if (entry) replayCardShow(state.room, event, state.you, now, entry.person, entry.person.facing);
      return "none";
    }
    case "moved":
      // Handled by the session (it switches rooms); nothing in this room changes.
      return "none";
    case "watch":
      applyWatchEvent(event.state, event.t, now);
      return "none";
    case "watch_refused":
      noteWatchRefusal(event.object, event.reason, now);
      return "none";
    case "share":
      applyShareEvent(event.state, event.t, now);
      return "none";
    case "share_signal":
      deliverShareSignal(event);
      return "none";
    case "share_refused":
      noteShareRefusal(event.object, event.reason, now);
      return "none";
    case "door":
      return "none";
    // The photo studio keeps its own state (photobooth/booth-store.ts); the session forwards these.
    case "photo_session":
    case "photo_refused":
      return "none";
  }
}

/** Someone went (or, already gone, the server now says how): keeps their picture for the effect they picked. */
function seeOut(
  state: LobbyState,
  sub: string,
  entry: Entry | undefined,
  how: "exit" | "tp" | "wait" | undefined,
  now: number,
) {
  const { leavers } = state;
  if (!entry) {
    const leaver = leavers.get(sub);
    if (!leaver || leaver.at !== null || !how || how === "wait") return;
    leaver.how = how;
    leaver.at = now;
    return;
  }
  // On a back, or with nothing to show: they are simply gone, as before.
  const { avatar } = entry.person;
  const shows = (one: Coming) => comingEffect(avatar, one) !== "none";
  if (!how || sub === state.you || entry.person.riding) return;
  if (how === "wait" ? !shows("exit") && !shows("tp") : !shows(how)) return;
  leavers.set(sub, {
    entry: { ...entry, arrival: null, bubble: null, typing: null, emote: null },
    how: how === "wait" ? "exit" : how,
    at: how === "wait" ? null : now,
    until: now + LEAVER_WAIT_MS,
    spot: null,
  });
  if (leavers.size > MAX_LEAVERS) leavers.delete(leavers.keys().next().value!);
}

/** Drops the leavers whose effect is over, who show none after all, or who waited too long. */
export function pruneLeavers(state: Pick<LobbyState, "leavers">, now: number): void {
  for (const [sub, { entry, how, at, until }] of state.leavers) {
    const effect = comingEffect(entry.person.avatar, how);
    if (at === null ? now >= until : effect === "none" || departurePhase(at, effect, now) === null)
      state.leavers.delete(sub);
  }
}

/** A poured drink's times on this browser's clock, so the hand takes the cup as the machine lets go of it. */
function localCup(status: LobbyPerson["status"], sentAt: number, now: number): LobbyPerson["status"] {
  if (!status?.drink || status.from === undefined) return status;
  const local = (at: string) => new Date(localUntil(at, sentAt, now)).toISOString();
  return { ...status, until: local(status.until), from: local(status.from) };
}

/** A server time `until`, sent at server time `sentAt` and heard at local `now`, on the local clock. */
function localUntil(until: string, sentAt: number, now: number): number {
  const ms = Date.parse(until) - sentAt;
  return Number.isFinite(ms) ? now + Math.max(0, ms) : now;
}

/** The effect running on `object` at `now`: who and how far through (0 to 1), or null. */
export function objectUseAt(
  state: Pick<LobbyState, "objects">,
  object: string,
  now: number,
  durationMs: number,
): { by: string; progress: number } | null {
  const use = state.objects.get(object);
  if (!use || use.until <= now) return null;
  const left = use.until - now;
  return { by: use.by, progress: durationMs > 0 ? Math.min(1, Math.max(0, 1 - left / durationMs)) : 1 };
}

export function bubbleAt(entry: Entry, now: number): string | null {
  return entry.bubble && entry.bubble.until > now ? entry.bubble.text : null;
}

/** Whether `entry` shows the typing bubble now. Expires by itself, so a lost "stopped" never leaves it stuck. */
export const typingAt = (entry: Entry, now: number): boolean => entry.typing !== null && entry.typing.until > now;

export function emoteAt(entry: Entry, now: number): { glyph: string; emote: LobbyEmote | null; age: number } | null {
  return entry.emote && entry.emote.until > now
    ? { glyph: entry.emote.glyph, emote: entry.emote.emote, age: EMOTE_MS - (entry.emote.until - now) }
    : null;
}

/** The people in the room as a stable list, sorted by name, for the presence list. */
export function rosterOf(state: LobbyState): LobbyPerson[] {
  return [...state.people.values()].map((entry) => entry.person).sort((a, b) => a.name.localeCompare(b.name));
}

/** The seat whose spot is under `p`, generous enough for a fingertip. */
export function seatAt(room: LobbyRoomDef, p: Point, radius = 26): Seat | null {
  let best: Seat | null = null;
  let bestD = radius;
  for (const seat of room.seats) {
    const d = Math.hypot(seat.x - p.x, seat.y - p.y);
    if (d <= bestD) {
      best = seat;
      bestD = d;
    }
  }
  return best;
}

/** Seats someone in the room sits on, and those of the building's own people. */
export function takenSeats(state: LobbyState): Set<string> {
  const taken = new Set<string>();
  for (const entry of state.people.values()) if (entry.person.seat) taken.add(entry.person.seat);
  for (const seat of state.room.seats) if (seat.staff) taken.add(seat.id);
  return taken;
}

/** The nearest free seat within reach of `p`, for the Sit button and the E key. */
export function nearestFreeSeat(state: LobbyState, p: Point): Seat | null {
  const taken = takenSeats(state);
  let best: Seat | null = null;
  let bestD = SIT_RANGE;
  for (const seat of state.room.seats) {
    if (taken.has(seat.id)) continue;
    const d = Math.hypot(seat.x - p.x, seat.y - p.y);
    if (d <= bestD) {
      best = seat;
      bestD = d;
    }
  }
  return best;
}

/** The person drawn under `p`, not counting `except` (you). Their head sits above their feet. */
export function personAt(
  positions: readonly { sub: string; pos: Point }[],
  p: Point,
  except: string | null,
): string | null {
  let best: string | null = null;
  let bestD = AVATAR_RADIUS * 1.8;
  for (const { sub, pos } of positions) {
    if (sub === except) continue;
    const d = Math.hypot(pos.x - p.x, pos.y - AVATAR_RADIUS - p.y);
    if (d <= bestD) {
      best = sub;
      bestD = d;
    }
  }
  return best;
}

export type Camera = { scale: number; x: number; y: number };

/** Below this many CSS pixels per lobby unit, characters get too small to read: the camera zooms in and follows. */
export const MIN_SCALE = 0.78;
/** Never zoomed in past this to cover a big screen: small rooms on a very big one get a margin instead. */
export const MAX_SCALE = 2;
/** A stage at least this wide (CSS pixels) is a desk screen: characters stay at full size. */
export const DESK_WIDTH = 500;

/**
 * Which part of the room a `view` (CSS pixels) shows. The room covers the view above
 * `insetBottom` (the action bar floats over the rest), never zoomed out below `MIN_SCALE`, and
 * is centred on `focus` when it does not fit, so you are never hidden behind the bar. `x`/`y` is
 * the room point at the view's top-left corner.
 *
 * `zoom` multiplies that scale (the person's own zoom, see camera.ts). Zoomed in, the camera keeps
 * following `focus` inside the room's edges (and a little over them, where the next room is); zoomed out until the room fits, it centres the room.
 */
export function cameraFor(
  room: LobbyRoomDef,
  view: { width: number; height: number },
  focus: Point | null,
  insetBottom = 0,
  zoom = 1,
): Camera {
  const { width, height } = room.size;
  const shown = Math.max(1, view.height - insetBottom);
  const cover = Math.max(view.width / width, shown / height);
  // A wide stage keeps characters at full size and lets the camera roam the bigger rooms.
  const floor = view.width >= DESK_WIDTH ? 1 : MIN_SCALE;
  const scale = Math.min(MAX_SCALE, Math.max(cover, floor)) * (zoom > 0 && Number.isFinite(zoom) ? zoom : 1);
  // Over a wall with a door in it a strip of the next room comes into view (room-around.ts).
  const { left, right, top } = edgesOf(room);
  const axis = (viewPx: number, size: number, centre: number, before: number, after: number) => {
    const span = viewPx / scale;
    if (span >= size) return (size - span) / 2;
    return Math.min(size + after - span, Math.max(0 - before, centre - span / 2));
  };
  const f = focus ?? { x: width / 2, y: height / 2 };
  return { scale, x: axis(view.width, width, f.x, left, right), y: axis(shown, height, f.y, top, 0) };
}

export const screenToRoom = (camera: Camera, px: number, py: number): Point => ({
  x: camera.x + px / camera.scale,
  y: camera.y + py / camera.scale,
});

/** The inverse of `screenToRoom`: where a room point lands in the view, in CSS pixels. */
export const roomToScreen = (camera: Camera, x: number, y: number): Point => ({
  x: (x - camera.x) * camera.scale,
  y: (y - camera.y) * camera.scale,
});

/** A joystick pushed from `origin` to `point`, as a direction of length 0 to 1. Small pushes count as none. */
export function joystickVector(origin: Point, point: Point, radius: number): Point {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length < radius * 0.18) return { x: 0, y: 0 };
  const k = Math.min(1, length / radius) / length;
  return { x: dx * k, y: dy * k };
}
