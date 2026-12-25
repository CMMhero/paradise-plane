import {
  LOBBY_CHANNEL,
  LOBBY_ROOM_IDS,
  type LobbyDirectoryEvent,
  readDirectory,
  LobbyRoomId,
  LobbyServerEvent,
  roomById,
  roomChannel,
  ROOM_CHANGE_COOLDOWN_MS,
  TYPING_EXPIRE_MS,
  TYPING_SEND_EVERY_MS,
  type LobbyAvatar,
  type LobbyFloorId,
  type LobbyMe,
  type LobbyPerson,
  type CommandRefusal,
  type LobbyAskKind,
  type LobbySettings,
  type UseRefusal,
  heardRoom,
} from "@plaza/contracts";
import type { ChannelMessage, RealtimeClient, RealtimeStatus } from "../../lib/realtime";
import { emitPhotoEvent } from "./photobooth/photo-events";
import { outbox, predict, seal, unsend, waitingMs, type Intent } from "./motion";
import type { ActivitySource } from "./presence-activity";
import {
  applyEvent,
  guessSeat,
  createLobbyState,
  rosterOf,
  type ChatLine,
  type Interaction,
  type LobbyState,
} from "./lobby-state";

/**
 * The lobby for the whole tab, outside React. The lobby page and the presence button in Space's
 * header both read it, so there is one room subscription per tab and chat keeps arriving while
 * the person is on another page. It is connected while the page holds it, or while the presence
 * button (or any Plaza root in Space, see `LobbyAutoPresence`) holds it and the person keeps
 * "stay in the lobby while I'm online" on, which is the default. While connected it tells the
 * room whether the person is at the tab (`activity`), so others see them online or away.
 */

export const CHAT_KEEP = 50;
/** What you pressed goes to the server this often. Prediction makes the rate invisible to you. */
export const INPUT_EVERY_MS = 100;
/** Input unanswered this long (or a dropped socket) shows "Connection weak". */
const WEAK_AFTER_MS = 900;
/** A door request with no answer this long is given up. */
const DOOR_TIMEOUT_MS = 5_000;
/**
 * A room switch the page fades over (a door, the lift) is given up after this long whatever
 * happened (no answer, a join that failed, a snapshot that never came), so the fade always lifts.
 */
export const TRAVEL_MAX_MS = 8_000;
/**
 * Room events the snapshot already covers. Any that arrive before it (between the subscription and
 * the snapshot, or left over from an earlier subscription to the same room) are dropped: applying
 * them to an empty room could add someone the snapshot then has no reason to remove.
 */
const COVERED_BY_SNAPSHOT = new Set<LobbyServerEvent["kind"]>([
  "join",
  "leave",
  "update",
  "tick",
  "use",
  "doodle",
  "doodle_clear",
  "watch",
  "share",
  "prop",
  "act",
  "item",
  "card_show",
  "typing",
]);
const FLUSH_MS = 120;
/**
 * The session checks itself this often while connected. Counted in checks, not on the clock: after
 * a sleep the clock has jumped but nothing has had a chance to arrive yet.
 */
export const HEAL_EVERY_MS = 1_000;
/** Checks in a row without a word from the room (it speaks four times a second) before the socket is tested. */
const QUIET_CHECKS = 3;
/** Checks in a row out of step (no snapshot, silence, a wrong headcount) before a fresh snapshot is asked for... */
const RESYNC_CHECKS = 3;
/** ...and before the room is joined anew, when asking did not help. */
const REJOIN_CHECKS = 8;
/** Each rejoin that did not help doubles the wait for the next, up to this many checks. */
const REJOIN_CHECKS_MAX = 240;
const ROOM_KEY = "plaza-lobby-room";
const PENDING = Symbol("pending");
const ME_RETRY_MS = 60_000;

export type ChatNotice = "rate_limited" | "read_only" | null;

/** How the connection feels: `weak` while the server is slow to answer, `offline` while the socket is down. */
export type LinkQuality = "good" | "weak" | "offline";

/** Where the person stands with the room. */
export type SessionPhase =
  /** Not connected: nothing holds the session, or only the header does and the person turned staying online off. */
  | "off"
  | "joining"
  | "in"
  /** The room refused: it is full. */
  | "full"
  /** An admin removed them until `kickedUntil`. */
  | "kicked";

/** What takes you into another room: a door you walk through, the lift, the map or a list, or the server (a ride, another tab). */
export type WayIn = "door" | "lift" | "pick" | "moved";

export type SessionView = {
  me: LobbyMe | null;
  meError: boolean;
  room: LobbyRoomId;
  phase: SessionPhase;
  status: RealtimeStatus;
  you: string | null;
  people: LobbyPerson[];
  mutedUntil: string | null;
  lines: ChatLine[];
  unread: number;
  directory: LobbyDirectoryEvent | null;
  kickedUntil: string | null;
  notice: ChatNotice;
  link: LinkQuality;
  /** Walking through a door: the page fades the room out until the next one's snapshot. */
  travelling: boolean;
  /** How the room change under way, or the last one, came about (room-cover.ts picks its transition by it). */
  way: WayIn;
  /** People typing a direct message to you right now (their subs). */
  dmTyping: readonly string[];
};

/** One-off things the page shows as a toast. */
export type SessionEvent =
  | { kind: "seat_taken" }
  | { kind: "interaction"; interaction: Interaction }
  | { kind: "door_refused"; room: LobbyRoomId; reason: "full" | "far" | "cooldown" | "admins" | "timeout" }
  /** The server said no to using an object (see lobby-objects.ts). */
  | { kind: "use_refused"; object: string; reason: UseRefusal }
  /** A slash command's answer asks you to walk to a spot of this room (an admin's /tp or /bring). */
  | { kind: "walk_to"; x: number; y: number }
  /** Someone's `/invite`: they ask you to come to `room` (nothing moves until you pick Go). */
  | { kind: "invited"; by: string; byName: string; room: LobbyRoomId }
  /** Someone's `/follow-me` or `/carry`; `forced` (an admin's follow-me) starts without asking you. */
  | { kind: "asked"; what: LobbyAskKind; by: string; byName: string; forced: boolean }
  /** Someone mentioned you in the chat, of this room or (`room`) another one. */
  | { kind: "mentioned"; byName: string; text: string; room: LobbyRoomId | null };

/** What a refused slash command says in the chat log when the server gave no sentence of its own. */
export const COMMAND_REFUSED: Record<CommandRefusal, string> = {
  admins: "That command is for admins only.",
  not_found: "Nobody by that name is online.",
  self: "You can't do that to yourself.",
  full: "That room is full right now.",
  cooldown: "One room change at a time. Try again in a moment.",
  muted: "You are muted, so that has to wait.",
  rate_limited: "Slow down a little. Try again in a moment.",
  unknown: "That is not a command. Type /help for the list.",
  failed: "That did not go through. Try again.",
};

export type Holder = "page" | "presence";

export type RealtimeHold = {
  client: RealtimeClient;
  status: () => RealtimeStatus;
  onStatus: (fn: (status: RealtimeStatus) => void) => () => void;
  release: () => void;
};

export type SessionDeps = {
  holdRealtime: () => RealtimeHold;
  fetchMe: () => Promise<LobbyMe>;
  putAvatar: (avatar: LobbyAvatar) => Promise<LobbyAvatar>;
  putSettings: (settings: LobbySettings) => Promise<LobbySettings>;
  now?: () => number;
  /** Throttles React updates; tests pass one that runs at once. */
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
  hidden?: () => boolean;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  /** Runs `fn` every `ms` until the returned function is called (the self-check). Tests run it by hand. */
  every?: (fn: () => void, ms: number) => () => void;
  /** Whether the person is at the tab; reported to the room while connected. None: never reported. */
  activity?: ActivitySource | null;
};

/**
 * Unread chat: a line from someone else counts unless the chat is on screen. Your own lines never
 * count, and reading clears the count.
 */
export function unreadAfter(unread: number, line: Pick<ChatLine, "sub">, you: string | null, reading: boolean): number {
  if (reading) return 0;
  return line.sub === you ? unread : unread + 1;
}

/** Whether the session should be connected, from who holds it and what the person chose. */
export function wantsConnection(
  holds: Record<Holder, number>,
  me: Pick<LobbyMe, "stay_online"> | null,
  kickedUntil: string | null,
  now: number,
): boolean {
  if (kickedUntil && Date.parse(kickedUntil) > now) return false;
  if (holds.page > 0) return true;
  return holds.presence > 0 && me !== null && me.stay_online;
}

/** The next room to try after `full` refused, or null when every room has been tried. */
export function nextRoom(
  tried: ReadonlySet<LobbyRoomId>,
  counts: Partial<Record<LobbyRoomId, number>>,
): LobbyRoomId | null {
  const open = LOBBY_ROOM_IDS.filter((id) => !tried.has(id));
  if (open.includes("hallway") && (counts.hallway ?? 0) < roomById("hallway").capacity) return "hallway";
  open.sort((a, b) => (counts[a] ?? 0) / roomById(a).capacity - (counts[b] ?? 0) / roomById(b).capacity);
  return open[0] ?? null;
}

export type LobbySession = ReturnType<typeof createLobbySession>;

export function createLobbySession(deps: SessionDeps) {
  const now = deps.now ?? Date.now;
  const schedule = deps.schedule ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = deps.cancel ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const every =
    deps.every ??
    ((fn, ms) => {
      const handle = setInterval(fn, ms);
      return () => clearInterval(handle);
    });
  const hidden = deps.hidden ?? (() => typeof document !== "undefined" && document.hidden);
  const storage = deps.storage === undefined ? (typeof window === "undefined" ? null : safeStorage()) : deps.storage;

  const holds: Record<Holder, number> = { page: 0, presence: 0 };
  let readers = 0;
  let me: LobbyMe | null = null;
  let meError = false;
  let loadingMe: Promise<void> | null = null;
  let room: LobbyRoomId = storedRoom(storage);
  /** The room was chosen by the person (or restored); a saved place no longer overrides it. */
  let roomChosen = false;
  const state: { current: LobbyState } = { current: createLobbyState(roomById(room)) };
  let phase: SessionPhase = "off";
  let status: RealtimeStatus = "idle";
  let lines: ChatLine[] = [];
  let unread = 0;
  let directory: LobbyDirectoryEvent | null = null;
  let kickedUntil: string | null = null;
  let notice: ChatNotice = null;
  let triedFull = new Set<LobbyRoomId>();
  let link: LinkQuality = "good";
  let lastInputAt = 0;
  /** A door asked for and not answered yet. */
  let doorAsk: { door: string; timer: unknown } | null = null;
  let travelling = false;
  let way: WayIn = "pick";
  /** When the last room change was granted or arrived (the cooldown counts from the later); 0 before any. A refusal sets nothing. */
  let lastTravelAt = 0;
  /** Who is typing a direct message to you, by sub, with when that lapses (a lost "stopped" never sticks). */
  const dmTypers = new Map<string, number>();
  let dmTypingTimer: unknown = null;
  /** Our own typing: when the last "on" went out for the room chat (and per DM recipient), and the pending "off". */
  const typingSent = new Map<string, number>();
  /** Set with /afk until /back or until you move: every presence report says away, whatever the tab does. */
  let awayByHand = false;
  let localSeq = 0;
  /** The fallback that lifts the fade (see `TRAVEL_MAX_MS`); only the current one acts. */
  let travelGuard: { timer: unknown } | null = null;
  /** Subscribed (or resubscribing after a drop) and no snapshot yet: room events wait for it. */
  let awaitingSnapshot = false;
  /** The self-check: checks in a row the room said nothing, and checks in a row out of step with it. */
  let heardSince = false;
  let quietChecks = 0;
  let strayChecks = 0;
  let rejoinAfter = REJOIN_CHECKS;
  let offHeal: (() => void) | null = null;

  let hold: RealtimeHold | null = null;
  let offRoom: (() => void) | null = null;
  let offDirectory: (() => void) | null = null;
  let offStatus: (() => void) | null = null;
  let offActivity: (() => void) | null = null;
  let kickTimer: unknown = null;
  let noticeTimer: unknown = null;

  const listeners = new Set<() => void>();
  const eventListeners = new Set<(event: SessionEvent) => void>();
  let view: SessionView = buildView();
  let flushTimer: unknown = null;
  let stale = false;

  function buildView(): SessionView {
    return {
      me,
      meError,
      room,
      phase,
      status,
      you: state.current.you,
      people: rosterOf(state.current),
      mutedUntil: state.current.mutedUntil,
      lines,
      unread,
      directory,
      kickedUntil,
      notice,
      link,
      travelling,
      way,
      dmTyping: [...dmTypers.keys()],
    };
  }

  /** React hears about changes at most every `FLUSH_MS`, and not at all while the tab is hidden. */
  function changed(immediate = false) {
    stale = true;
    if (hidden()) return;
    if (immediate) return flush();
    if (flushTimer !== null) return;
    flushTimer = PENDING;
    const handle = schedule(flush, FLUSH_MS);
    // A scheduler that ran `flush` already has cleared the slot.
    if (flushTimer === PENDING) flushTimer = handle;
  }
  function flush() {
    if (flushTimer !== null && flushTimer !== PENDING) cancel(flushTimer);
    flushTimer = null;
    if (!stale) return;
    stale = false;
    view = buildView();
    for (const listener of listeners) listener();
  }

  function onRoomMessage(message: ChannelMessage) {
    switch (message.type) {
      case "event": {
        const parsed = LobbyServerEvent.safeParse(message.data);
        if (!parsed.success) return;
        const event = parsed.data;
        heardSince = true;
        // The photo studio keeps its own state (photobooth/booth-store.ts); a snapshot also tells it the sessions running.
        if (event.kind === "photo_session" || event.kind === "photo_refused") return emitPhotoEvent(event);
        if (event.kind === "snapshot") emitPhotoEvent(event);
        if (event.kind === "door") return onDoor(event);
        if (event.kind === "moved") return onMoved(event.room);
        if (event.kind === "command_result") {
          const text = event.text ?? (event.ok || !event.reason ? null : COMMAND_REFUSED[event.reason]);
          if (text) addLocalLine(text);
          if (event.walk) emit({ kind: "walk_to", x: event.walk.x, y: event.walk.y });
          const invitedTo = event.invite ? LobbyRoomId.safeParse(event.invite.room) : null;
          if (event.invite && invitedTo?.success)
            emit({ kind: "invited", by: event.invite.by, byName: event.invite.byName, room: invitedTo.data });
          if (event.ask) emit({ kind: "asked", ...event.ask });
          const mentionedIn = event.mention ? LobbyRoomId.safeParse(event.mention.room) : null;
          if (event.mention && mentionedIn?.success) {
            // Unlike a command's answer, someone said this to you: it counts as unread.
            if (readers === 0) unread += 1;
            emit({ kind: "mentioned", byName: event.mention.byName, text: text ?? "", room: mentionedIn.data });
            changed();
          }
          return;
        }
        if (awaitingSnapshot && COVERED_BY_SNAPSHOT.has(event.kind)) return;
        const change = applyEvent(state.current, event, now());
        if (event.kind === "snapshot") {
          phase = "in";
          triedFull = new Set();
          awaitingSnapshot = false;
          // Arriving starts the cooldown again: an automatic walk that ends in the next door waits out the fade.
          if (travelling) lastTravelAt = now();
          endTravel();
          // Inputs walked offline or never confirmed go again, so you carry on from where you are.
          sendInputs(true);
          // Every join (a reconnect, a new room) says whether you are at the tab.
          if (deps.activity) sendPresence(deps.activity.away());
          changed(true);
        }
        if (change === "roster" || change === "muted") return changed();
        if (typeof change !== "object") return;
        if ("chat" in change) {
          lines = [...lines, change.chat].slice(-CHAT_KEEP);
          unread = unreadAfter(unread, change.chat, state.current.you, readers > 0);
          const { you } = state.current;
          if (change.chat.sub !== you && change.chat.mentions?.some((one) => one.sub === you))
            emit({ kind: "mentioned", byName: change.chat.name, text: change.chat.text, room: null });
          return changed();
        }
        if ("filesGone" in change) {
          const gone = new Set(change.filesGone);
          lines = lines.map((line) =>
            line.files?.some((file) => gone.has(file.id))
              ? { ...line, files: line.files.map((file) => (gone.has(file.id) ? { ...file, gone: true } : file)) }
              : line,
          );
          return changed();
        }
        if ("dmTyping" in change) return dmTypingChanged(change.dmTyping.sub, change.dmTyping.on);
        if ("seatTaken" in change) return emit({ kind: "seat_taken" });
        if ("interaction" in change) return emit({ kind: "interaction", interaction: change.interaction });
        if ("useRefused" in change) return emit({ kind: "use_refused", ...change.useRefused });
        return;
      }
      case "subscribed":
        if (phase !== "in") phase = "joining";
        return changed();
      case "unsubscribed":
        if (message.reason === "kicked") return kicked(message.until);
        if (message.reason === "too_many") return roomFull();
        // `moved` follows the `moved` event, which already switched rooms.
        return;
      case "error":
        // The join itself failed: no snapshot is coming, so the fade must not wait for one.
        if (message.code === "server_error") {
          endTravel();
          return changed(true);
        }
        if (message.code === "rate_limited" || message.code === "read_only") showNotice(message.code);
        else if (message.code === "muted") {
          state.current.mutedUntil = message.until;
          changed();
        }
        return;
    }
  }

  function onDoor(event: Extract<LobbyServerEvent, { kind: "door" }>) {
    // An answer nobody waits for (a repeat, or one after the timeout) changes nothing.
    if (!doorAsk || doorAsk.door !== event.door) return;
    dropDoorAsk();
    if (event.open) {
      // The change is granted: the cooldown runs from now, and again from arriving.
      lastTravelAt = now();
      return switchTo(event.room);
    }
    endTravel();
    changed(true);
    emit({ kind: "door_refused", room: event.room, reason: event.reason ?? "full" });
  }

  /** Another tab (or a reconnect) put you in `next`: this tab follows, so you are in one room. */
  function onMoved(next: LobbyRoomId) {
    if (next === room) return;
    // Taken along (a ride, a train) or followed from another tab: the same fade as walking through yourself.
    way = "moved";
    if (phase === "in") startTravel();
    switchTo(next);
  }

  /** Someone's direct-message typing came or went; it lapses by itself `TYPING_EXPIRE_MS` after the last ping. */
  function dmTypingChanged(sub: string, on: boolean) {
    if (on) dmTypers.set(sub, now() + TYPING_EXPIRE_MS);
    else dmTypers.delete(sub);
    scheduleDmExpiry();
    changed();
  }
  function scheduleDmExpiry() {
    if (dmTypingTimer !== null) cancel(dmTypingTimer);
    dmTypingTimer = null;
    if (dmTypers.size === 0) return;
    const next = Math.min(...dmTypers.values());
    dmTypingTimer = schedule(
      () => {
        dmTypingTimer = null;
        const at = now();
        let any = false;
        for (const [sub, until] of dmTypers)
          if (until <= at) {
            dmTypers.delete(sub);
            any = true;
          }
        // Re-armed only after something lapsed: a timer that fired early (or a scheduler that fires at once) stops here.
        if (any) {
          scheduleDmExpiry();
          changed(true);
        }
      },
      Math.max(50, next - now()),
    );
  }

  function dropDoorAsk() {
    if (doorAsk) cancel(doorAsk.timer);
    doorAsk = null;
  }

  /** The fade goes up; it comes down at the next snapshot, a refusal, or `TRAVEL_MAX_MS` at most. */
  function startTravel() {
    travelling = true;
    if (travelGuard) cancel(travelGuard.timer);
    const guard: { timer: unknown } = { timer: null };
    guard.timer = schedule(() => {
      // Assigned after `schedule` returns, so a scheduler that runs at once (tests) finds no guard.
      if (travelGuard !== guard) return;
      travelGuard = null;
      if (!travelling) return;
      dropDoorAsk();
      travelling = false;
      changed(true);
      emit({ kind: "door_refused", room, reason: "timeout" });
    }, TRAVEL_MAX_MS);
    travelGuard = guard;
  }

  function endTravel() {
    if (travelGuard) cancel(travelGuard.timer);
    travelGuard = null;
    travelling = false;
  }

  /** Seals what was gathered and sends what the server has not confirmed. `force` sends now, not on the beat. */
  function sendInputs(force = false) {
    const self = state.current.self;
    const at = now();
    if (!self || (!force && at - lastInputAt < INPUT_EVERY_MS)) return;
    lastInputAt = at;
    seal(self);
    if (!hold || phase !== "in") return;
    const inputs = outbox(self, at);
    if (inputs.length > 0 && !hold.client.publish(roomChannel(room), { kind: "input", inputs })) unsend(self, inputs);
  }

  function sendPresence(away: boolean) {
    if (!hold || phase !== "in") return;
    hold.client.publish(roomChannel(room), { kind: "presence", away: away || awayByHand });
  }

  /** A line in the chat log only you see (a command's answer); it never counts as unread. */
  function addLocalLine(text: string) {
    localSeq += 1;
    const line: ChatLine = {
      id: `local-${localSeq}`,
      sub: "",
      name: "",
      text,
      at: new Date(now()).toISOString(),
      system: true,
    };
    lines = [...lines, line].slice(-CHAT_KEEP);
    changed(true);
  }

  /**
   * Keeps this browser's room true without a refresh. Ticks repeat everyone's place every second, so
   * a lost position mends itself; this mends the rest: a socket that died without a word, a snapshot
   * that never came, someone missing or left over. First the socket is tested, then a fresh
   * snapshot is asked for, and at last the room is joined anew.
   */
  function heal() {
    if (!hold || (phase !== "in" && phase !== "joining") || status !== "open") {
      quietChecks = strayChecks = 0;
      return;
    }
    quietChecks = heardSince ? 0 : quietChecks + 1;
    heardSince = false;
    if (quietChecks >= QUIET_CHECKS) hold.client.wake();
    const { headcount, people } = state.current;
    const stray = awaitingSnapshot || quietChecks > 0 || (headcount !== null && headcount !== people.size);
    strayChecks = stray ? strayChecks + 1 : 0;
    if (!stray) rejoinAfter = REJOIN_CHECKS;
    if (strayChecks >= rejoinAfter) {
      rejoinAfter = Math.min(REJOIN_CHECKS_MAX, rejoinAfter * 2);
      strayChecks = quietChecks = 0;
      offRoom?.();
      subscribeRoom();
      changed(true);
    } else if (strayChecks > 0 && strayChecks % RESYNC_CHECKS === 0)
      hold.client.publish(roomChannel(room), { kind: "sync" });
  }

  function updateLink() {
    const self = state.current.self;
    const next: LinkQuality =
      status !== "open" && phase === "in"
        ? "offline"
        : self && waitingMs(self, now()) > WEAK_AFTER_MS
          ? "weak"
          : "good";
    if (next === link) return;
    link = next;
    changed(true);
  }

  function onDirectoryMessage(message: ChannelMessage) {
    if (message.type === "unsubscribed" && message.reason === "kicked") return kicked(message.until);
    if (message.type !== "event") return;
    const event = readDirectory(message.data);
    if (!event) return;
    directory = event;
    changed();
  }

  function emit(event: SessionEvent) {
    for (const listener of eventListeners) listener(event);
  }

  function showNotice(next: ChatNotice) {
    notice = next;
    changed(true);
    if (noticeTimer !== null) cancel(noticeTimer);
    noticeTimer = schedule(() => {
      noticeTimer = null;
      notice = null;
      changed(true);
    }, 4_000);
  }

  function kicked(until: string | null) {
    kickedUntil = until ?? new Date(now() + 60_000).toISOString();
    disconnect();
    phase = "kicked";
    changed(true);
    if (kickTimer !== null) cancel(kickTimer);
    kickTimer = schedule(
      () => {
        kickTimer = null;
        reconcile();
      },
      Math.max(1_000, Date.parse(kickedUntil) - now() + 500),
    );
  }

  function roomFull() {
    endTravel();
    triedFull.add(room);
    offRoom?.();
    offRoom = null;
    // Only the header holds the session: quietly try a room with space instead.
    const counts = Object.fromEntries((directory?.rooms ?? []).map((entry) => [entry.id, entry.count]));
    const next = holds.page === 0 ? nextRoom(triedFull, counts) : null;
    if (next) return switchTo(next);
    phase = "full";
    changed(true);
  }

  function subscribeRoom() {
    if (!hold) return;
    // Same room again (a reconnect): keep your prediction, so you resume where you are.
    const self = state.current.self?.room.id === room ? state.current.self : null;
    state.current = createLobbyState(roomById(room), self);
    phase = "joining";
    awaitingSnapshot = true;
    offRoom = hold.client.subscribe(roomChannel(room), onRoomMessage);
  }

  function connect() {
    if (hold) return;
    hold = deps.holdRealtime();
    status = hold.status();
    offStatus = hold.onStatus((next) => {
      status = next;
      // The socket dropped: the new one subscribes again and sends a fresh snapshot to wait for.
      if (next !== "open") awaitingSnapshot = true;
      // A new socket subscribes again by itself; the snapshot then carries on from your prediction.
      updateLink();
      changed();
    });
    offDirectory = hold.client.subscribe(LOBBY_CHANNEL, onDirectoryMessage);
    offActivity = deps.activity?.subscribe(({ away }) => sendPresence(away)) ?? null;
    subscribeRoom();
    quietChecks = strayChecks = 0;
    rejoinAfter = REJOIN_CHECKS;
    offHeal = every(heal, HEAL_EVERY_MS);
    changed(true);
  }

  function disconnect() {
    offHeal?.();
    offHeal = null;
    offRoom?.();
    offDirectory?.();
    offStatus?.();
    offActivity?.();
    offRoom = offDirectory = offStatus = offActivity = null;
    hold?.release();
    hold = null;
    dropDoorAsk();
    endTravel();
    typingSent.clear();
    dmTypers.clear();
    awaitingSnapshot = false;
    state.current = createLobbyState(roomById(room));
    phase = "off";
    status = "idle";
    changed(true);
  }

  function switchTo(next: LobbyRoomId) {
    // A "typing" in the room we leave ends with it (the server clears it on leave); the next room starts clean.
    typingSent.clear();
    // The old room's answer to a door request can no longer arrive: it is not waited for.
    dropDoorAsk();
    room = next;
    if (hold) {
      offRoom?.();
      offRoom = null;
      subscribeRoom();
    } else {
      state.current = createLobbyState(roomById(room));
    }
    changed(true);
  }

  /** Connects or disconnects to match who holds the session. Safe to call any number of times. */
  function reconcile() {
    if (kickedUntil && Date.parse(kickedUntil) <= now()) {
      kickedUntil = null;
      if (phase === "kicked") phase = "off";
    }
    // Whether the header may connect depends on the person's switch: learn it first.
    if (!me && !meError && holds.page + holds.presence > 0) return void loadMe();
    const wanted = wantsConnection(holds, me, kickedUntil, now());
    if (wanted && me) connect();
    else if (hold) disconnect();
  }

  function loadMe(): Promise<void> {
    loadingMe ??= deps
      .fetchMe()
      .then((loaded) => {
        me = loaded;
        meError = false;
        if (loaded.kicked_until && Date.parse(loaded.kicked_until) > now()) kickedUntil = loaded.kicked_until;
        // The server remembers where the person was; that beats this browser's last pick.
        if (!roomChosen && loaded.last && !hold) {
          room = heardRoom(loaded.last).room;
          state.current = createLobbyState(roomById(room));
        }
        roomChosen = true;
      })
      .catch(() => {
        meError = true;
        // Try again later, not in a loop: the header may sit on every page for hours.
        schedule(() => {
          meError = false;
          reconcile();
        }, ME_RETRY_MS);
      })
      .finally(() => {
        loadingMe = null;
        changed(true);
        reconcile();
      });
    return loadingMe;
  }

  /**
   * Asks the server to let you through a door or into the lift (`id` names it in the answer).
   * The room fades out until the answer: open switches rooms, shut fades back with a toast.
   */
  function travel(
    id: string,
    request: { kind: "door"; door: string } | { kind: "lift"; object: string; floor: LobbyFloorId },
  ) {
    if (doorAsk || travelling || phase !== "in") return;
    // The server refuses a change inside the cooldown too; not asking keeps the fade from starting for nothing.
    if (lastTravelAt > 0 && now() - lastTravelAt >= 0 && now() - lastTravelAt < ROOM_CHANGE_COOLDOWN_MS) return;
    sendInputs(true);
    if (!hold?.client.publish(roomChannel(room), request)) return;
    way = request.kind;
    startTravel();
    changed(true);
    doorAsk = {
      door: id,
      timer: schedule(() => {
        if (!doorAsk || doorAsk.door !== id) return;
        doorAsk = null;
        endTravel();
        changed(true);
        emit({ kind: "door_refused", room, reason: "timeout" });
      }, DOOR_TIMEOUT_MS),
    };
  }

  if (typeof document !== "undefined")
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && stale) flush();
      // No frames run while hidden: the last steps before it go out now.
      if (document.hidden) sendInputs(true);
    });

  return {
    /** Everything the server told us, mutated in place; the canvas reads it every frame. */
    state,
    getView: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onEvent(listener: (event: SessionEvent) => void) {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },
    /** Hold the session open. Returns the release; call it once. */
    hold(holder: Holder) {
      holds[holder] += 1;
      reconcile();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds[holder] -= 1;
        reconcile();
      };
    },
    /** The chat is on screen: lines arriving now are read. */
    reading() {
      readers += 1;
      if (unread > 0) {
        unread = 0;
        changed(true);
      }
      let done = false;
      return () => {
        if (done) return;
        done = true;
        readers -= 1;
      };
    },
    publish(data: unknown) {
      return hold?.client.publish(roomChannel(room), data) ?? false;
    },
    /** Sit down on `seat`, or get up (null): your figure does it now, the server hears of it. */
    seat(seat: string | null) {
      // The last steps up to it go first: heard after the claim they would push you off its middle.
      if (seat !== null) sendInputs(true);
      hold?.client.publish(roomChannel(room), seat === null ? { kind: "stand" } : { kind: "sit", seat });
      guessSeat(state.current, seat, now());
      changed();
    },
    /** Shows `text` in the chat log for you alone (slash command answers, /help). */
    say(text: string) {
      addLocalLine(text);
    },
    /** /clear: empties the chat log in this browser only (nobody else's, nothing on the server). */
    clearLog() {
      lines = [];
      changed(true);
    },
    /** /afk: hold the person away by hand, or let the tab's activity decide again. */
    setAway(on: boolean) {
      awayByHand = on;
      sendPresence(deps.activity?.away() ?? false);
    },
    /** /afk: flips the by-hand away state and says so to the room; returns whether you are now away. */
    toggleAway(): boolean {
      this.setAway(!awayByHand);
      return awayByHand;
    },
    /**
     * One frame of your own walking: predicted at once, sent on the beat. Your character keeps
     * walking while the connection is down; the walk is sent when it comes back.
     */
    walk(intent: Intent, dtMs: number) {
      const self = state.current.self;
      if (!self || travelling) return;
      // Moving your character ends /afk: you are back.
      if (awayByHand && intent !== null && ("tx" in intent || intent.dx !== 0 || intent.dy !== 0)) {
        awayByHand = false;
        sendPresence(deps.activity?.away() ?? false);
      }
      predict(self, intent, dtMs);
      sendInputs();
      updateLink();
    },
    /** Go through a door of this room: asks the server, which answers with the room behind it. */
    enterDoor(door: string) {
      travel(door, { kind: "door", door });
    },
    /** Ride this room's lift `object` to `floor`: answered like a door, with the floor's landing room. */
    rideLift(object: string, floor: LobbyFloorId) {
      travel(object, { kind: "lift", object, floor });
    },
    /** Use an object of this room (a coffee machine). Your walk so far goes first, so the server judges where you stand. */
    useObject(object: string, choice?: string) {
      if (travelling || phase !== "in") return false;
      sendInputs(true);
      return hold?.client.publish(roomChannel(room), { kind: "use", object, ...(choice ? { choice } : {}) }) ?? false;
    },
    /**
     * Tells the room (or, with `to`, one person's conversation) you are typing or stopped. "On" goes out
     * at most every `TYPING_SEND_EVERY_MS` per target however many keys are pressed; "off" goes at once
     * and only if an "on" is outstanding. Clear it on send, blur, close and leaving the room.
     */
    typing(on: boolean, to?: string) {
      const key = to ?? "";
      const at = now();
      const last = typingSent.get(key);
      if (on) {
        if (phase !== "in" || (last !== undefined && at - last < TYPING_SEND_EVERY_MS)) return;
        typingSent.set(key, at);
      } else {
        if (last === undefined) return;
        typingSent.delete(key);
        if (phase !== "in") return;
      }
      hold?.client.publish(roomChannel(room), { kind: "typing", on, ...(to ? { to } : {}) });
    },
    /** Forgets every outstanding "on" (the room or the socket changed under it) so the next keystroke sends again. */
    resetTyping() {
      typingSent.clear();
    },
    pickRoom(next: LobbyRoomId) {
      roomChosen = true;
      triedFull = new Set();
      try {
        storage?.setItem(ROOM_KEY, next);
      } catch {
        // Only a convenience.
      }
      if (next === room && phase !== "full") return;
      way = "pick";
      switchTo(next);
    },
    refreshMe: loadMe,
    /** Newer unlocks, level and season from a poll. The look and the settings stay: a save may be on its way. */
    adoptProgress(fresh: Pick<LobbyMe, "unlocks" | "season">) {
      if (!me) return;
      me = { ...me, unlocks: fresh.unlocks, season: fresh.season };
      changed();
    },
    /** Saves the look at once on screen; puts the old one back if the server says no. */
    async saveAvatar(avatar: LobbyAvatar) {
      if (!me) return;
      const before = me.avatar;
      me = { ...me, avatar };
      changed(true);
      try {
        const saved = await deps.putAvatar(avatar);
        if (me.avatar === avatar) me = { ...me, avatar: saved };
      } catch (err) {
        if (me.avatar === avatar) me = { ...me, avatar: before };
        throw err;
      } finally {
        changed(true);
      }
    },
    async saveSettings(settings: LobbySettings) {
      if (!me) return;
      const before = me.stay_online;
      me = { ...me, stay_online: settings.stay_online };
      reconcile();
      changed(true);
      try {
        await deps.putSettings(settings);
      } catch (err) {
        me = { ...me, stay_online: before };
        reconcile();
        throw err;
      } finally {
        changed(true);
      }
    },
  };
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function storedRoom(storage: Pick<Storage, "getItem"> | null): LobbyRoomId {
  try {
    const parsed = LobbyRoomId.safeParse(storage?.getItem(ROOM_KEY));
    return parsed.success ? parsed.data : "hallway";
  } catch {
    return "hallway";
  }
}
