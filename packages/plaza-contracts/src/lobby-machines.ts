import { z } from "zod";

/**
 * The pretend machines (v2.47): a fingerprint reader, a face reader at the lobby's gates, a water
 * filter and an espresso machine. They are toys drawn on a canvas: no camera, no real fingerprint or
 * face data, nothing stored, no door waits for them, no attendance, no XP and no coins.
 *
 * The object kinds are rows in lobby-objects.ts; this file holds what you pick at the two that pour,
 * and how long each use runs. What happens when inside a use is plaza-ui `machine-beats.ts`.
 *
 * This file imports nothing from lobby-objects.ts, so that can import it.
 */

export const LOBBY_DRINKS = [
  "espresso",
  "americano",
  "latte",
  "cappuccino",
  "water-hot",
  "water-normal",
  "water-cold",
] as const;
export const LobbyDrink = z.enum(LOBBY_DRINKS);
export type LobbyDrink = z.infer<typeof LobbyDrink>;

export type ObjectChoice = {
  /** Sent as `choice`. */
  id: LobbyDrink | "pat" | "go";
  label: string;
  emoji: string;
  /** How long the machine runs for it. */
  busyMs: number;
};

export const COFFEES = [
  { id: "espresso", label: "Espresso", emoji: "☕", busyMs: 5_400 },
  { id: "americano", label: "Americano", emoji: "☕", busyMs: 6_200 },
  { id: "latte", label: "Latte", emoji: "🥛", busyMs: 7_800 },
  { id: "cappuccino", label: "Cappuccino", emoji: "☕", busyMs: 7_800 },
] as const satisfies readonly ObjectChoice[];

export const WATERS = [
  { id: "water-normal", label: "Normal water", emoji: "💧", busyMs: 4_800 },
  { id: "water-cold", label: "Cold water", emoji: "🧊", busyMs: 4_800 },
  { id: "water-hot", label: "Hot water", emoji: "♨️", busyMs: 4_800 },
] as const satisfies readonly ObjectChoice[];

export const FINGER_MS = 5_000;
export const FACE_MS = 6_000;
