import { z } from "zod";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Aquariums (v2.35): glass tanks of tropical fish a person walks up to and feeds with E.
 *
 * An aquarium is a server object (`kind: "aquarium"`, lobby-objects.ts). A feed goes through the
 * same `use` relay as the coffee machine, so everyone in the room sees the flakes fall at the same
 * moment. On top of the kind's per-person cooldown the server keeps each tank's recent feed times
 * and refuses a feed (`full`) once the tank had `AQUARIUM_FEEDS_PER_HOUR` in the last hour, so the
 * fish are never fed forty times a minute. Someone arriving gets the times in the snapshot
 * (`tanks`), and every browser derives the same calm, hungry or cloudy tank from them.
 *
 * The fish themselves are drawn in the browser only (plaza-ui `fish.ts`): a seeded simulation on
 * the shared clock, so nothing about them travels.
 *
 * This file imports only types, so lobby-objects.ts and lobby.ts can import it.
 */

/** Flakes fall and the fish feed for this long after a feed (the object's busy time). */
export const AQUARIUM_FEED_MS = 30_000;
/** One person may feed the same tank again after this long. */
export const AQUARIUM_COOLDOWN_MS = 20_000;
/** Feeds a tank takes in any rolling hour, from everyone together. */
export const AQUARIUM_FEEDS_PER_HOUR = 6;
export const AQUARIUM_HOUR_MS = 60 * 60_000;
/** A feed clouds the water a little for this long; several close together cloud it visibly. */
export const AQUARIUM_CLOUD_MS = 40 * 60_000;
/** Feed times kept per tank (the hour's cap is the most that matters). */
export const AQUARIUM_KEEP = 12;

/** Which fish live in a tank. `bind` on the object picks one; unknown binds get the desk stock. */
export const AQUARIUM_STOCKS = ["feature", "desk", "cafe"] as const;
export type AquariumStock = (typeof AQUARIUM_STOCKS)[number];

export const AQUARIUM_SPECIES = ["tetra", "angelfish", "betta", "corydoras", "shrimp", "snail"] as const;
export type AquariumSpecies = (typeof AQUARIUM_SPECIES)[number];

export const SPECIES_INFO: Record<AquariumSpecies, { name: string; emoji: string }> = {
  tetra: { name: "Neon tetras", emoji: "🐟" },
  angelfish: { name: "Angelfish", emoji: "🐠" },
  betta: { name: "Betta", emoji: "🐡" },
  corydoras: { name: "Corydoras", emoji: "🐟" },
  shrimp: { name: "Cherry shrimp", emoji: "🦐" },
  snail: { name: "Nerite snail", emoji: "🐌" },
};

/** How many of each species a stock holds. Small on purpose: every fish is simulated and drawn every frame. */
export const STOCK_COUNTS: Record<AquariumStock, Partial<Record<AquariumSpecies, number>>> = {
  feature: { tetra: 9, angelfish: 2, betta: 1, corydoras: 2, shrimp: 1, snail: 1 },
  desk: { tetra: 5, betta: 1, shrimp: 1, snail: 1 },
  cafe: { tetra: 6, angelfish: 1, corydoras: 1, shrimp: 1, snail: 1 },
};

export const aquariumStock = (object: Pick<RoomObject, "bind">): AquariumStock =>
  (AQUARIUM_STOCKS as readonly string[]).includes(object.bind ?? "") ? (object.bind as AquariumStock) : "desk";

/** "Neon tetras, Angelfish, Betta…" for the tank's info line. */
export const stockNames = (stock: AquariumStock): string =>
  AQUARIUM_SPECIES.filter((species) => (STOCK_COUNTS[stock][species] ?? 0) > 0)
    .map((species) => SPECIES_INFO[species].name)
    .join(", ");

/** How many of `feeds` (ms since the epoch) fall in the `windowMs` up to and including `now`. */
export function feedsWithin(feeds: readonly number[], now: number, windowMs: number): number {
  let count = 0;
  for (const at of feeds) if (at <= now && now - at < windowMs) count++;
  return count;
}

/** Whether the tank takes another feed at `now`: fewer than the hour's cap so far. */
export const tankHungry = (feeds: readonly number[], now: number): boolean =>
  feedsWithin(feeds, now, AQUARIUM_HOUR_MS) < AQUARIUM_FEEDS_PER_HOUR;

/**
 * How cloudy the water is at `now`, 0 (clear) to 1: each feed weighs 1 when fresh and nothing after
 * `AQUARIUM_CLOUD_MS`; up to three of them leave the water clear, every one past that clouds it.
 * Visual only, the same on every screen because it reads only the feed times.
 */
export function tankCloudiness(feeds: readonly number[], now: number): number {
  let weight = 0;
  for (const at of feeds) {
    const age = now - at;
    if (age >= 0 && age < AQUARIUM_CLOUD_MS) weight += 1 - age / AQUARIUM_CLOUD_MS;
  }
  return Math.min(1, Math.max(0, (weight - 3) / 3));
}

/** Adds a feed at `at`, keeping the list sorted and the newest `AQUARIUM_KEEP`. Both sides use it. */
export function addFeed(feeds: number[], at: number): void {
  let i = feeds.length;
  while (i > 0 && feeds[i - 1]! > at) i--;
  feeds.splice(i, 0, at);
  if (feeds.length > AQUARIUM_KEEP) feeds.splice(0, feeds.length - AQUARIUM_KEEP);
}

/** A tank's recent feeds in the snapshot, oldest first, so someone arriving sees the same tank. */
export const LobbyTankState = z.object({
  object: z.string(),
  fed: z.array(z.iso.datetime()).max(AQUARIUM_KEEP),
});
export type LobbyTankState = z.infer<typeof LobbyTankState>;

/**
 * An aquarium whose footprint (glass, hood and stand) is `[x, y, w, h]`, fed from `stand`.
 * `stock` picks the fish; the size follows the footprint.
 */
export const aquarium = (
  id: string,
  label: string,
  stock: AquariumStock,
  [x, y, w, h]: readonly [number, number, number, number],
  stand: { x: number; y: number },
): RoomObject => ({ id, kind: "aquarium", bind: stock, label, x, y, w, h, stand });
