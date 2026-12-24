import { z } from "zod";
import { ALL_CARD_BY_ID } from "./series.ts";
import { FINISHES, type CardDef, type Finish } from "./cards.ts";

/**
 * A card in the hand (2.47). Besides the inventory item (`lobby-inventory.ts`) a person can hold one
 * Paradise TCG card they own, picked by card and finish. The server keeps it in `lobby_held_card`
 * (a foreign key on the book's row, so only an owned print can be held) and puts it in presence as
 * the optional `LobbyPerson.card`. Holding a card puts the inventory item away, and the other way round.
 *
 * Older browsers: `card` is a new optional key, which they strip, so they simply show an empty hand.
 * The strings are not enums for the same reason the item id is not: a newer card or finish never
 * fails a parse. `heldCardOf` turns whatever arrives into a real card or null.
 *
 * The show-off (the card held up large over the head) is its own request and event, `card_show`: a
 * plain relay with the server's time, only for a person who holds a card.
 */

/** What presence carries: the card id and the finish, as stored. */
export const LobbyHeldCard = z
  .object({
    id: z.string().max(64),
    finish: z.string().max(16),
  })
  .nullable();
export type LobbyHeldCard = z.infer<typeof LobbyHeldCard>;

/** `PUT /api/lobby/inventory/card`: hold an owned card, or put it away (null). 409 when not owned. */
export const PutHeldCard = z.object({
  card: z.object({ id: z.string().min(1).max(64), finish: z.enum(FINISHES) }).nullable(),
});
export type PutHeldCard = z.infer<typeof PutHeldCard>;

/** Changing what you hold, at most this often (the inventory's own limit). */
export const HELD_CARD_MIN_GAP_MS = 500;

/** Browser → server: you held your card up. */
export const LobbyCardShowRequest = z.object({ kind: z.literal("card_show") });
export type LobbyCardShowRequest = z.infer<typeof LobbyCardShowRequest>;

/** Server → room: `sub` held their card up at server time `at`. */
export const LobbyCardShowEvent = z.object({ kind: z.literal("card_show"), sub: z.string(), at: z.number() });
export type LobbyCardShowEvent = z.infer<typeof LobbyCardShowEvent>;

/** Holding it up again within this many ms is dropped (the show itself lasts about two seconds). */
export const CARD_SHOW_GAP_MS = 1_200;

/** The held card as a real card and finish, or null for an empty hand, an unknown card or a finish it never comes in. */
export function heldCardOf(
  held: { id: string; finish: string } | null | undefined,
): { card: CardDef; finish: Finish } | null {
  if (!held) return null;
  const card = ALL_CARD_BY_ID.get(held.id);
  if (!card) return null;
  const finish = FINISHES.find((f) => f === held.finish);
  return finish ? { card, finish } : null;
}
