import { useQuery } from "@tanstack/react-query";
import {
  DailyPackClaim,
  DailyPackStatus,
  PackBonus,
  PackCategory,
  PackKind,
  FINISHES,
  RARITIES,
} from "@plaza/contracts";
import { z } from "zod";
import { apiFetch } from "./api-client";

/*
 * The cards API (`apps/server/src/modules/cards`). The schemas are kept here, next to the only code
 * that reads them, and match the shared shapes in the 2.37 spec; the catalog types come from
 * `@plaza/contracts`.
 */

const RarityEnum = z.enum(RARITIES);
const FinishEnum = z.enum(FINISHES);
export const COVER_IDS = ["bara", "senja", "sumi", "hutan", "leather", "gold"] as const;
const CoverEnum = z.enum(COVER_IDS);
export type CoverId = z.infer<typeof CoverEnum>;

export const CardsMe = z.object({
  rules_since: z.string().nullish(),
  packs: z.array(
    z.object({
      id: z.string(),
      year: z.number(),
      level: z.number(),
      granted_at: z.string(),
      /** Older servers send neither of these: a level-up pack. */
      kind: PackKind.default("standard"),
      /** The collection the pack draws from; null is Mixed. */
      category: PackCategory.default(null),
      source: z.string().nullable().default(null),
      /** Shown on the sealed pack: "2026-Q4 #1", "Level 10". */
      note: z.string().nullable().default(null),
    }),
  ),
  owned: z.array(
    z.object({
      card_id: z.string(),
      finish: FinishEnum,
      count: z.number(),
      first_at: z.string(),
      serials: z.array(z.number()),
      // Absent from an older server.
      editions: z.array(z.string()).default([]),
    }),
  ),
  totals: z.object({
    unique: z.number(),
    slots: z.number(),
    total_cards: z.number(),
    /** Keyed by collection id; a series that is not out yet simply has no keys, so no fixed list here. */
    by_collection: z.record(z.string(), z.object({ owned: z.number(), total: z.number() })),
  }),
  cover: CoverEnum,
  covers: z.array(
    z.object({
      id: CoverEnum,
      name: z.string(),
      unlocked: z.boolean(),
      requirement: z.string(),
      /** When a gated cover opened (ISO); null without a record; missing from older servers. */
      unlocked_at: z.string().nullable().optional(),
    }),
  ),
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
      editions: z.array(z.string()).default([]),
      is_new: z.boolean(),
    }),
  ),
  /** Absent from an older server. */
  bonus: PackBonus.default({ xp: 0, coins: 0 }),
});
export type OpenedPack = z.infer<typeof OpenedPack>;

/** The toaster and the page ask within a moment of each other: one answer serves both. An invalidation still asks anew. */
export const FRESH_MS = 10_000;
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
    staleTime: FRESH_MS,
    refetchOnWindowFocus: true,
  });
}

export const DAILY_PACK_KEY = ["cards", "daily"] as const;

/** A daily pack call the server refused: `inactive` (403, no activity yet), `disabled` (409), or `http_<status>`. */
export class DailyPackError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export async function fetchDailyPack(): Promise<DailyPackStatus> {
  const response = await apiFetch("/cards/daily", { headers: { Accept: "application/json" } });
  if (!response.ok) throw new DailyPackError(response.status, `http_${response.status}`);
  return DailyPackStatus.parse(await response.json());
}

/** Claims today's free pack. Idempotent on the server: a second call answers 200 with `created: false`. */
export async function claimDailyPack(): Promise<DailyPackClaim> {
  const response = await apiFetch("/cards/daily/claim", { method: "POST", headers: { Accept: "application/json" } });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    throw new DailyPackError(response.status, typeof body?.error === "string" ? body.error : `http_${response.status}`);
  }
  return DailyPackClaim.parse(await response.json());
}

/** Today's free pack: whether it can be claimed, the streak and the next reset. Refreshed every few minutes and on focus. */
export function useDailyPack(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: DAILY_PACK_KEY,
    queryFn: fetchDailyPack,
    enabled: options.enabled ?? true,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}
