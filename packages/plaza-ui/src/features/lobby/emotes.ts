import { EMOTE_GLYPH, INTERACTION_GLYPH, LobbyEmote, type LobbyInteraction } from "@plaza/contracts";
import type { GestureKind } from "./figure-draw";

/** How the character moves while an emote shows. The glyph always floats up over the head. */
export type EmoteMotion = "bounce" | "spin" | "sway" | "nod" | "still";

export type EmoteGroup = "reactions" | "social" | "work" | "fun";

export type EmoteInfo = { id: LobbyEmote; label: string; group: EmoteGroup; motion: EmoteMotion; glyph: string };

export const EMOTE_GROUPS: readonly { id: EmoteGroup; label: string }[] = [
  { id: "reactions", label: "Reactions" },
  { id: "social", label: "Social" },
  { id: "work", label: "Work" },
  { id: "fun", label: "Fun" },
];

const INFO: Record<LobbyEmote, Omit<EmoteInfo, "id" | "glyph">> = {
  "thumbs-up": { label: "Thumbs up", group: "reactions", motion: "nod" },
  heart: { label: "Heart", group: "reactions", motion: "bounce" },
  laugh: { label: "Laugh", group: "reactions", motion: "bounce" },
  clap: { label: "Clap", group: "reactions", motion: "bounce" },
  party: { label: "Party", group: "reactions", motion: "spin" },
  ok: { label: "OK", group: "reactions", motion: "nod" },
  thinking: { label: "Thinking", group: "reactions", motion: "sway" },
  shrug: { label: "Shrug", group: "reactions", motion: "sway" },
  surprised: { label: "Surprised", group: "reactions", motion: "bounce" },
  cry: { label: "Cry", group: "reactions", motion: "sway" },
  angry: { label: "Angry", group: "reactions", motion: "sway" },
  sleepy: { label: "Sleepy", group: "reactions", motion: "still" },
  wave: { label: "Wave", group: "social", motion: "sway" },
  "high-five": { label: "High five", group: "social", motion: "bounce" },
  bow: { label: "Bow", group: "social", motion: "nod" },
  salute: { label: "Salute", group: "social", motion: "nod" },
  cheer: { label: "Cheer", group: "social", motion: "bounce" },
  dance: { label: "Dance", group: "social", motion: "spin" },
  thanks: { label: "Thank you", group: "social", motion: "nod" },
  focus: { label: "Focus", group: "work", motion: "still" },
  idea: { label: "Idea", group: "work", motion: "bounce" },
  coffee: { label: "Coffee", group: "work", motion: "still" },
  break: { label: "Coffee break", group: "work", motion: "sway" },
  lunch: { label: "Lunch", group: "work", motion: "bounce" },
  done: { label: "Done", group: "work", motion: "bounce" },
  brb: { label: "Be right back", group: "work", motion: "still" },
  music: { label: "Music", group: "fun", motion: "sway" },
  sparkle: { label: "Sparkle", group: "fun", motion: "spin" },
  rocket: { label: "Rocket", group: "fun", motion: "bounce" },
  ghost: { label: "Ghost", group: "fun", motion: "sway" },
  fire: { label: "Fire", group: "fun", motion: "bounce" },
};

export const EMOTES: readonly EmoteInfo[] = LobbyEmote.options.map((id) => ({
  id,
  glyph: EMOTE_GLYPH[id],
  ...INFO[id],
}));

export const emoteInfo = (id: LobbyEmote): EmoteInfo => EMOTES.find((emote) => emote.id === id)!;

/**
 * The small body motion an emote plays `age` ms in, as a lift (units up) and a turn (radians).
 * Smooth, and eased in and out over the first three quarters of its `life` so it never pops.
 */
export function emoteBody(motion: EmoteMotion, age: number, life: number): { lift: number; turn: number } | null {
  const phase = age / life;
  if (phase > 0.75) return null;
  // 0 at the start and end of the motion, 1 through the middle.
  const env = Math.sin(Math.min(1, phase / 0.75) * Math.PI) ** 0.5;
  switch (motion) {
    case "bounce":
      return { lift: Math.abs(Math.sin(age / 110)) * 6 * env, turn: 0 };
    case "spin":
      return { lift: 2 * env, turn: Math.sin(age / 90) * 0.35 * env };
    case "sway":
      return { lift: 0, turn: Math.sin(age / 160) * 0.2 * env };
    case "nod":
      return { lift: Math.max(0, Math.sin(age / 120)) * 3 * env, turn: 0 };
    case "still":
      return null;
  }
}

/** The arm gestures emotes play (the figure's own arm moves; no second arm is drawn). */
const EMOTE_GESTURES: Partial<Record<LobbyEmote, GestureKind>> = {
  wave: "wave",
  "high-five": "high-five",
  cheer: "cheer",
  party: "cheer",
  clap: "clap",
  salute: "salute",
};

/** What the arms do for an interaction, on both sides of it (the sender and the one it was for). */
const INTERACTION_GESTURES: Partial<Record<LobbyInteraction, GestureKind>> = {
  wave: "wave",
  "high-five": "high-five",
  pat: "pat",
};
const BY_GLYPH = new Map(
  (Object.keys(INTERACTION_GLYPH) as LobbyInteraction[]).map((action) => [
    INTERACTION_GLYPH[action],
    INTERACTION_GESTURES[action] ?? null,
  ]),
);

/**
 * The arm gesture for what someone shows: an emote of theirs, or (with `emote` null) an
 * interaction, told apart by its glyph. Null when the arms stay as they are.
 */
export function gestureOf(shown: { emote: LobbyEmote | null; glyph: string } | null | undefined): GestureKind | null {
  if (!shown) return null;
  if (shown.emote) return EMOTE_GESTURES[shown.emote] ?? null;
  return BY_GLYPH.get(shown.glyph) ?? null;
}

/** The emotes on keys 1 to 9 until the person picks their own. */
export const DEFAULT_FAVOURITES: readonly LobbyEmote[] = [
  "wave",
  "thumbs-up",
  "laugh",
  "heart",
  "clap",
  "party",
  "coffee",
  "idea",
  "brb",
];
const FAVOURITES_KEY = "plaza-lobby-emote-favourites";

type Store = Pick<Storage, "getItem" | "setItem"> | null;

const storage = (): Store => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

/** Nine favourites, from this browser; unknown or repeated ids are replaced by defaults. */
export function readFavourites(store: Store = storage()): LobbyEmote[] {
  let saved: unknown = null;
  try {
    saved = JSON.parse(store?.getItem(FAVOURITES_KEY) ?? "null");
  } catch {
    saved = null;
  }
  const picked = Array.isArray(saved) ? saved.filter((id): id is LobbyEmote => LobbyEmote.safeParse(id).success) : [];
  const unique = [...new Set(picked)].slice(0, 9);
  for (const id of DEFAULT_FAVOURITES) if (unique.length < 9 && !unique.includes(id)) unique.push(id);
  return unique;
}

export function saveFavourites(favourites: readonly LobbyEmote[], store: Store = storage()): void {
  try {
    store?.setItem(FAVOURITES_KEY, JSON.stringify(favourites.slice(0, 9)));
  } catch {
    // Only a convenience.
  }
}

/** Puts `id` in slot `slot` (0 to 8); if it was already a favourite, the two swap places. */
export function setFavourite(favourites: readonly LobbyEmote[], slot: number, id: LobbyEmote): LobbyEmote[] {
  const next = [...favourites];
  const was = next.indexOf(id);
  if (was >= 0) next[was] = next[slot]!;
  next[slot] = id;
  return next;
}

/** Emotes whose label, id or group matches `query`, in picker order. */
export function searchEmotes(query: string): EmoteInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...EMOTES];
  return EMOTES.filter(
    (emote) => emote.label.toLowerCase().includes(q) || emote.id.includes(q) || emote.group.startsWith(q),
  );
}

/**
 * The favourite a number key plays while the emote picker is open: 1 to 9 pick a slot at once, but
 * not while a search is typed (the digits are part of it) or a slot is being edited.
 */
export function quickEmote(
  key: string,
  favourites: readonly LobbyEmote[],
  state: { query: string; editing: boolean },
): LobbyEmote | null {
  if (state.query || state.editing || !/^[1-9]$/.test(key)) return null;
  return favourites[Number(key) - 1] ?? null;
}
