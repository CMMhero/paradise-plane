import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "./api-client";

/*
 * The cards API (`apps/server/src/modules/cards`). The schemas are kept here, next to the only code
 * that reads them, and match the shared shapes in the 2.37 spec; the catalog types come from
 * `@plaza/contracts`.
 */

const RarityEnum = z.enum(["common", "uncommon", "rare", "epic", "legendary", "mythic"]);
const FinishEnum = z.enum(["standard", "foil", "holo", "special", "rainbow"]);
export const COVER_IDS = ["bara", "senja", "sumi", "hutan", "leather", "gold"] as const;
const CoverEnum = z.enum(COVER_IDS);
export type CoverId = z.infer<typeof CoverEnum>;

const CollectionEnum = z.enum(["fittings", "flanges", "valves", "sealing", "pipe", "plate", "yard", "office"]);

export const CardsMe = z.object({
  packs: z.array(z.object({ id: z.string(), year: z.number(), level: z.number(), granted_at: z.string() })),
  owned: z.array(
    z.object({
      card_id: z.string(),
      finish: FinishEnum,
      count: z.number(),
      first_at: z.string(),
      serials: z.array(z.number()),
    }),
  ),
  totals: z.object({
    unique: z.number(),
    slots: z.number(),
    total_cards: z.number(),
    by_collection: z.record(CollectionEnum, z.object({ owned: z.number(), total: z.number() })),
  }),
  cover: CoverEnum,
  covers: z.array(z.object({ id: CoverEnum, name: z.string(), unlocked: z.boolean(), requirement: z.string() })),
});
export type CardsMe = z.infer<typeof CardsMe>;
export type OwnedCard = CardsMe["owned"][number];

export const OpenedPack = z.object({
  pack_id: z.string(),
  cards: z.array(
    z.object({
      slot: z.number(),
      card_id: z.string(),
      rarity: RarityEnum,
      finish: FinishEnum,
      serial: z.number().nullable(),
      is_new: z.boolean(),
    }),
  ),
});
export type OpenedPack = z.infer<typeof OpenedPack>;

export const CARDS_ME_KEY = ["cards", "me"] as const;

export async function fetchCardsMe(): Promise<CardsMe> {
  const response = await apiFetch("/cards/me", { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`GET /cards/me returned ${response.status}`);
  return CardsMe.parse(await response.json());
}

/** Opens a pack. Idempotent on the server: an opened pack answers with the pulls it already made. */
export async function openPack(packId: string): Promise<OpenedPack> {
  const response = await apiFetch(`/cards/packs/${encodeURIComponent(packId)}/open`, {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`POST /cards/packs/:id/open returned ${response.status}`);
  return OpenedPack.parse(await response.json());
}

/** Picks the book cover. Rejects with `locked` when the server answers 403. */
export async function putCover(cover: CoverId): Promise<void> {
  const response = await apiFetch("/cards/cover", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cover }),
  });
  if (response.status === 403) throw new Error("locked");
  if (!response.ok) throw new Error(`PUT /cards/cover returned ${response.status}`);
}

/**
 * The viewer's collection. The server tops up the viewer's packs on every call, so this one query
 * also tells the nav, the CTA and the toast how many packs wait. Polled once a minute and on focus.
 */
export function useCardsMe(options: { poll?: boolean } = {}) {
  return useQuery({
    queryKey: CARDS_ME_KEY,
    queryFn: fetchCardsMe,
    refetchInterval: options.poll === false ? false : 60_000,
    refetchOnWindowFocus: true,
  });
}
