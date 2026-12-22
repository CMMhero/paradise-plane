import { isAway, type LobbyAvatar, type LobbyOnline } from "@plaza/contracts";
import type { HostCallKind, HostCallState, HostPhoneContact } from "../../host-lobby-tools";

/**
 * The desk phones' pure logic (v2.35): the contact list, recent calls and how the phone moves.
 * world-phone.tsx holds the state and draws; placements are in contracts `lobby-phone.ts`.
 */

export type PhonePresence = "online" | "away" | "offline";

export type PhoneContact = {
  /** The host user id, the same as the Plaza `sub`. */
  id: string;
  name: string;
  initials: string;
  /** Their lobby look when they are online, else null. The list shows `photo`, not the character. */
  avatar: LobbyAvatar | null;
  /** Their real Space profile picture: Plaza's checked one, else the host's. */
  photo: string | null;
  presence: PhonePresence;
  detail: string | null;
};

export const IDLE_CALL: HostCallState = { status: "idle", with: null, name: null, video: false };

/** "Budi Santoso" → "BS"; one word → its first two letters. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0]!.slice(0, 2) : `${words[0]![0]}${words[words.length - 1]![0]}`;
  return letters.toUpperCase();
}

/** Lower case without accents, so "jose" finds "José". */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const RANK: Record<PhonePresence, number> = { online: 0, away: 1, offline: 2 };

/**
 * Who the phone lists: everyone online in the lobby (from the directory) and everyone the host
 * offers, merged by id, without you, matching `query` (name or detail, any word start or part),
 * online first, then away, then offline, each by name.
 */
export function phoneContacts(
  online: readonly LobbyOnline[],
  host: readonly HostPhoneContact[] | null,
  you: string | null,
  query = "",
): PhoneContact[] {
  const byId = new Map<string, PhoneContact>();
  for (const contact of host ?? [])
    byId.set(contact.id, {
      id: contact.id,
      name: contact.name,
      initials: initialsOf(contact.name),
      avatar: null,
      photo: contact.avatar,
      presence: "offline",
      detail: contact.detail ?? null,
    });
  for (const person of online) {
    const known = byId.get(person.sub);
    byId.set(person.sub, {
      id: person.sub,
      name: known?.name ?? person.name,
      initials: person.initials,
      avatar: person.avatar,
      photo: person.picture ?? known?.photo ?? person.photo ?? null,
      presence: isAway(person) ? "away" : "online",
      detail: known?.detail ?? null,
    });
  }
  if (you) byId.delete(you);
  const needle = fold(query.trim());
  return [...byId.values()]
    .filter((contact) => !needle || fold(`${contact.name} ${contact.detail ?? ""}`).includes(needle))
    .sort((a, b) => RANK[a.presence] - RANK[b.presence] || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------------------------
// Recent calls (kept in this browser, per account)
// ---------------------------------------------------------------------------------------------

export type RecentCall = { id: string; name: string; kind: HostCallKind; at: number };

export const RECENT_MAX = 5;

/** `call` on top of `list`, one entry per person (the newest), at most `RECENT_MAX`. */
export function addRecent(list: readonly RecentCall[], call: RecentCall): RecentCall[] {
  return [call, ...list.filter((entry) => entry.id !== call.id)].slice(0, RECENT_MAX);
}

/** Keeps only well-formed entries (what comes back from storage may be anything). */
export function readRecent(raw: unknown): RecentCall[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is RecentCall =>
        typeof entry === "object" &&
        entry !== null &&
        typeof entry.id === "string" &&
        typeof entry.name === "string" &&
        (entry.kind === "voice" || entry.kind === "video") &&
        typeof entry.at === "number",
    )
    .slice(0, RECENT_MAX);
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago". */
export function ago(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

// ---------------------------------------------------------------------------------------------
// How a phone moves
// ---------------------------------------------------------------------------------------------

/** The handset takes this long to lift or settle. */
export const LIFT_MS = 260;

export type PhoneMotion = {
  /** 0 = in its cradle, 1 = lifted off it. */
  lift: number;
  /** Sideways shake of the whole phone while it rings, in room units. */
  shake: number;
  /** The call light is lit this frame. */
  light: boolean;
};

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/**
 * One phone's motion at `now`. `held`: this phone is in use (its panel is open, or a call placed
 * from it is on). `since`: when `held` last changed. A ringing call shakes every phone in the room
 * in bursts (two short rings, a pause) and blinks its light; reduced motion keeps the light only.
 */
export function phoneMotion(
  call: Pick<HostCallState, "status">,
  held: boolean,
  since: number,
  now: number,
  still: boolean,
): PhoneMotion {
  const t = ease((now - since) / LIFT_MS);
  const lift = still ? (held ? 1 : 0) : held ? t : 1 - t;
  if (call.status === "ringing" && !held) {
    const cycle = now % 2_000;
    const ringing = cycle < 400 || (cycle > 600 && cycle < 1_000);
    return {
      lift: 0,
      shake: still || !ringing ? 0 : Math.sin(now / 22) * 0.9,
      light: Math.floor(now / 250) % 2 === 0,
    };
  }
  return { lift, shake: 0, light: held && call.status !== "idle" };
}
