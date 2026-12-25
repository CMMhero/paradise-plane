import { z } from "zod";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Shared play on the room's `prop` objects (v2.35.x): a paper plane thrown, the RC car driven, the
 * duck squeezed, a dart thrown, the cafe's fish fed. Each runs in the thrower's browser at once (see
 * plaza-ui `world-props.ts`) and is relayed to the room as a small `prop` event so everyone else in
 * the room sees the same thing: the same flight, the same squeak, the same dart.
 *
 * The browser sends only which object and a `seed` (what made the outcome: who and when), plus an
 * optional count `n` (the twist, the coin). No free text: what others see is worked out from the
 * object's kind, the seed and `n` with the word tables in the browser. The server checks the object
 * is a prop of this room within reach, rate-limits it and adds where the person stands and faces.
 * Nothing is stored or counted; achievements still go through `secret` and `feat`.
 *
 * This file imports only types, so lobby.ts can import it.
 */

/** Prop plays: four in a burst, then one a second. Extra ones are dropped quietly. */
export const PROP_BURST = 4;
export const PROP_PER_S = 1;
/** A play counts from this many times the object's range (a thrown plane leaves your hand a step on). */
export const PROP_RANGE_FACTOR = 1.5;

/** Object kinds whose plays are relayed. Screens, boards and the like open panels and stay private. */
export const SHARED_PROP_KINDS: readonly RoomObject["kind"][] = ["prop"];

/**
 * The seed that only moves a hand (plaza-ui `touch.ts`): someone stepped up to a thing and used it, while what it
 * opens stays theirs. Taken for every kind the browser handles by itself, and the lift.
 */
export const TOUCH_SEED = "touch";

const coord = z.number().min(-512).max(8192);

/** Browser → server: you played with `object`. */
export const LobbyPropRequest = z.object({
  kind: z.literal("prop"),
  object: z.string().min(1).max(64),
  /** What made the outcome, so every browser draws the same one. Letters, digits and `:._-` only. */
  seed: z
    .string()
    .max(64)
    .regex(/^[\w:.-]*$/),
  /** A count the outcome depends on (the cube's twist, the piggy's coins). */
  n: z.int().min(0).max(100_000).optional(),
});
export type LobbyPropRequest = z.infer<typeof LobbyPropRequest>;

/** Server → room: `sub`, standing at `x`, `y` facing `f`, played with `object` at server time `at`. */
export const LobbyPropEvent = LobbyPropRequest.extend({
  sub: z.string(),
  at: z.number(),
  x: coord,
  y: coord,
  f: z.enum(["up", "down", "left", "right"]),
});
export type LobbyPropEvent = z.infer<typeof LobbyPropEvent>;

/**
 * Server → room (2.48): `sub` just found or did something worth a badge, at server time `at`. Never says what,
 * so a secret still hidden stays hidden; the others see a happy moment. Browsers from before it leave it out.
 */
export const LobbyActEvent = z.object({
  kind: z.literal("act"),
  sub: z.string(),
  act: z.string().max(32),
  at: z.number(),
});
export type LobbyActEvent = z.infer<typeof LobbyActEvent>;
