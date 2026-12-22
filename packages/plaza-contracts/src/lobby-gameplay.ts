import { z } from "zod";

/**
 * Lobby gameplay and feel (v2.39): the room-change cooldown, the typing indicator and the player
 * showcase. Deeds and easter eggs live in lobby-deeds.ts.
 *
 * This file imports nothing from lobby.ts at run time, so lobby.ts can import it.
 */

// ---------------------------------------------------------------------------------------------
// Room-change cooldown
// ---------------------------------------------------------------------------------------------

/**
 * After a door or lift transition no other one is accepted for this long (counted from the later
 * of the pass being granted and the person arriving). The server enforces it per person across
 * rooms (`createTravelDesk`); the browser gates on the same number (`door-gate.ts`, the session)
 * so a refusal is rare and the fade never starts for a request the server would ignore.
 */
export const ROOM_CHANGE_COOLDOWN_MS = 800;

// ---------------------------------------------------------------------------------------------
// Jump (Space)
// ---------------------------------------------------------------------------------------------

/**
 * Jumps per person: a burst of 4, then 2 a second. The browser already waits `JUMP_COOLDOWN_MS`
 * between its own, so only a scripted socket ever meets this.
 */
export const JUMP_BURST = 4;
export const JUMP_PER_S = 2;

/**
 * Browser to server: I hopped (Space, or a double tap on myself). Carries nothing: the hop is
 * drawn on the person where every browser already shows them, so the logical position never moves.
 */
export const LobbyJumpRequest = z.object({ kind: z.literal("jump") });
export type LobbyJumpRequest = z.infer<typeof LobbyJumpRequest>;

/**
 * Server to the room: `sub` hopped at server time `at` (ms since the epoch). A browser from before
 * jumping fails to parse the kind and drops the event, as it does any kind it does not know.
 */
export const LobbyJumpEvent = z.object({ kind: z.literal("jump"), sub: z.string(), at: z.number() });
export type LobbyJumpEvent = z.infer<typeof LobbyJumpEvent>;

// ---------------------------------------------------------------------------------------------
// Typing indicator
// ---------------------------------------------------------------------------------------------

/** The browser sends "typing" at most this often while keys are pressed. */
export const TYPING_SEND_EVERY_MS = 2_000;
/** No typing message for this long and the indicator is gone (browser and server both expire it). */
export const TYPING_EXPIRE_MS = 4_000;
/** The server drops a "typing on" that arrives sooner than this after the last accepted one. */
export const TYPING_MIN_GAP_MS = 1_500;
/** Typing messages per person: a small burst, then this many a second. */
export const TYPING_BURST = 4;
export const TYPING_PER_S = 1;

/**
 * Browser to server: I am typing (`on`) or stopped (`on: false`: sent, blurred, cleared). Without
 * `to` it is the room chat: everyone in the room sees a "..." bubble over the figure. With `to`
 * (a person's sub) it is a direct message: only that person hears it, wherever they are in the
 * lobby, and shows "typing..." in the conversation header. Never stored.
 */
export const LobbyTypingRequest = z.object({
  kind: z.literal("typing"),
  on: z.boolean(),
  to: z.string().min(1).max(200).optional(),
});

/** Server to browser: `sub` started or stopped typing. `dm` is set when it is for you alone. */
export const LobbyTypingEvent = z.object({
  kind: z.literal("typing"),
  sub: z.string(),
  on: z.boolean(),
  dm: z.boolean().optional(),
});

// ---------------------------------------------------------------------------------------------
// Showcase
// ---------------------------------------------------------------------------------------------

/** Items a person may pin beside their figure (slots 0 to 5 in `lobby_showcase`, migration 0110). */
export const SHOWCASE_MAX = 6;

/**
 * What can be pinned: anything the person owns in Plaza. `ref` is what the server stores per kind:
 * - `card`: `<card id>:<finish>`, a card the person owns (`card_owned`)
 * - `trophy`: `<season trophy code>:<season id>`, a season trophy they were awarded
 * - `badge`: the code of a held event badge or crown (`dynamic_badge`, `CROWN_DEFS`)
 * - `achievement`: `<achievement code>:<tier>`, an earned catalog tier (`badge_award`). Hidden egg
 *   achievements (`telur-<id>`, the lobby deeds) are in this kind too.
 * - `look`: `<field>:<value>`, a gated lobby look part (hat, pet, aura, outfit...) the person has
 *   unlocked or wears
 * - `border`, `name_style`, `card_style`, `background`: the cosmetic id, unlocked or worn
 * - `cover`: a card book cover id, unlocked
 * - `item`: a lobby inventory item id the person owns (`lobby_inventory`, lobby-inventory.ts)
 * Free basics (always open, level 1) are not pinnable: they are not something one owns.
 */
export const SHOWCASE_KINDS = [
  "card",
  "trophy",
  "badge",
  "achievement",
  "look",
  "border",
  "name_style",
  "card_style",
  "background",
  "cover",
  "item",
] as const;
export const ShowcaseKind = z.enum(SHOWCASE_KINDS);
export type ShowcaseKind = z.infer<typeof ShowcaseKind>;

/** The stored pick: kind and ref only. The server resolves the rest from what the person owns. */
export const ShowcaseRef = z.object({ kind: ShowcaseKind, ref: z.string().min(1).max(100) });
export type ShowcaseRef = z.infer<typeof ShowcaseRef>;

/**
 * A pinned item as others see it (in presence, so keep it small). `art` is a card id for cards
 * (the browser draws the card from `CARD_BY_ID`), the cosmetic id for `border`, `name_style`,
 * `card_style`, `background` and `cover`, `<field>:<value>` for `look`, and null for the rest;
 * `tone` is the rarity (cards, styles, looks) or the tier word (`bronze`, `silver`, `gold`) used to
 * tint the chip.
 */
export const ShowcaseItem = z.object({
  kind: ShowcaseKind,
  ref: z.string().min(1).max(100),
  label: z.string().min(1).max(60),
  emoji: z.string().max(8),
  tone: z.string().max(16),
  art: z.string().max(60).nullable(),
  finish: z.string().max(16).nullable(),
  /** One short line for the inspect popover ("Season 3, 2nd place", "Series 1 No. 12"). */
  detail: z.string().max(120),
});
export type ShowcaseItem = z.infer<typeof ShowcaseItem>;

/** `GET /api/lobby/showcase`: the viewer's own pins, resolved. */
export const ShowcaseMe = z.object({ items: z.array(ShowcaseItem).max(SHOWCASE_MAX) });
export type ShowcaseMe = z.infer<typeof ShowcaseMe>;

/** `GET /api/lobby/showcase/candidates`: everything the viewer owns that could be pinned. */
export const ShowcaseCandidates = z.object({ candidates: z.array(ShowcaseItem).max(500) });
export type ShowcaseCandidates = z.infer<typeof ShowcaseCandidates>;

/** `PUT /api/lobby/showcase`: up to `SHOWCASE_MAX` picks, in order. Refs the person does not own are refused. */
export const PutShowcase = z.object({ items: z.array(ShowcaseRef).max(SHOWCASE_MAX) });
export type PutShowcase = z.infer<typeof PutShowcase>;

/** `GET /api/lobby/showcase/<sub>`: someone else's pins, for the inspect popover. */
export const ShowcaseOf = z.object({
  sub: z.string(),
  name: z.string(),
  items: z.array(ShowcaseItem).max(SHOWCASE_MAX),
});
export type ShowcaseOf = z.infer<typeof ShowcaseOf>;
