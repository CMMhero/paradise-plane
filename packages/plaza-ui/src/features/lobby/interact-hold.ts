import { inventoryItem, type InventoryItemId, type RoomObject } from "@plaza/contracts";
import type { InteractTarget } from "./interact-targets";

/**
 * Holding E: the things that go on while it is down, and how far apart their moves are. One table for
 * items and one for the room's objects; whatever is not in them does its thing once, however long E is
 * held: doors, seats, lifts, switches, panels, people, and everything that counts towards something
 * (the piggy's coins, the lounge cube's solve, the plant's secret), so holding never earns a thing.
 */

/**
 * "beat": the toy says itself when the next press is in time (`due` in item-rig.ts). "renew": a machine used
 * through the server, again just before its set runs out. A number: ms between two moves.
 */
export type HoldRule = "once" | "beat" | "renew" | number;

/** Each a move's length, so the next starts as the last one ends; all slower than `ITEM_PER_S` lets through. */
export const ITEM_HOLD: Partial<Record<InventoryItemId, HoldRule>> = {
  "paper-plane": 1_900,
  "fidget-spinner": 1_300,
  "rubber-duck": 760,
  "desk-fan": 2_500,
  "rubik-cube": 700,
  "rc-car": 6_050,
  "snow-globe": 1_500,
  "golden-duck": 760,
  "yo-yo": 1_720,
  "paper-crane": 3_600,
  "bubble-wand": 1_900,
  "magic-8-ball": 3_100,
  "pocket-pet": 1_900,
  "desk-hoop": 2_300,
  kite: 3_000,
  "mini-drone": 4_800,
  "stress-ball": 760,
  "lucky-coin": 2_100,
  "spinning-top": 2_000,
  "squeaky-chicken": 760,
  pinwheel: 1_600,
  maracas: 1_100,
  "music-box": 2_600,
  "toy-robot": 3_000,
  "crystal-ball": 3_700,
  "lava-lamp": 1_700,
  "dragon-egg": 2_500,
  "juggling-balls": "beat",
  "bubble-wrap": 380,
  "bouncy-ball": "beat",
  "bekel-ball": 1_500,
  "lato-lato": "beat",
  "takraw-ball": 780,
  diabolo: 1_400,
  "glow-poi": 3_800,
  "pop-it": 380,
  slime: 1_850,
  angklung: 620,
  kendama: 1_100,
  "newtons-cradle": 3_200,
  "party-popper": 2_500,
};

/**
 * A machine's set lasts 8 s and may be renewed after 7 (`OBJECT_KIND_INFO`): asked for with this much left on
 * the set the server gave, it never breaks off and is never too early, however slow the line is.
 */
export const RENEW_LEFT_MS = 700;
/** An unanswered renewal is asked again after this long, under the server's one use every two seconds. */
const RENEW_RETRY_MS = 2_500;
export const renewDue = (until: number | null, last: number | null, now: number): boolean =>
  now - (last ?? 0) >= RENEW_RETRY_MS && (until === null || until - now <= RENEW_LEFT_MS);

/**
 * Objects by `kind:bind`, or by kind. Relayed props go out at most once a second (`PROP_PER_S`), the
 * server's machines not before their cooldown. The office and hall aquariums stay "once": the whole
 * room shares six feeds an hour, and one held key would use them up.
 */
export const OBJECT_HOLD: Readonly<Record<string, HoldRule>> = {
  exercise: "renew",
  "play:foosball": "renew",
  "play:pingpong": "renew",
  "prop:dartboard": 1_600,
  "prop:duck": 1_300,
  "prop:feeder": 8_200,
  "prop:fishtank": 5_200,
  "prop:globe": 2_400,
  "prop:newton": 3_000,
  "prop:planes": 2_200,
  "prop:pondfeed": 5_200,
  "prop:rccar": 6_100,
  "prop:snowglobe": 2_000,
  "prop:spinner": 1_800,
};

export const objectHold = (object: Pick<RoomObject, "kind" | "bind">): HoldRule =>
  OBJECT_HOLD[`${object.kind}:${object.bind ?? ""}`] ?? OBJECT_HOLD[object.kind] ?? "once";

/** What holding E on a target does. */
export function holdRule(target: InteractTarget): HoldRule {
  if (target.kind === "object") return objectHold(target.object);
  if (target.kind !== "item") return "once";
  const item = inventoryItem(target.item);
  return (item && ITEM_HOLD[item.id as InventoryItemId]) ?? "once";
}

/** Nobody leans on a key this long to play: a book on the keyboard must not keep anyone busy all day. */
export const HOLD_MAX_MS = 3 * 60_000;
/** E is a press until this long; from then on it is held. */
export const HOLD_AFTER_MS = 260;
/** How often the hold looks whether the next move is due. */
export const HOLD_TICK_MS = 40;

export type HoldState = {
  id: string;
  rule: Exclude<HoldRule, "once">;
  since: number;
  /** When it was last done; null while you still walk up to it. */
  last: number | null;
};

/** What a held E does now: nothing yet, the next move, or give up (`stop`). */
export function holdStep(
  hold: HoldState,
  now: number,
  world: {
    /** The target can still be used from here (the item is in hand, the machine in reach). */
    there: boolean;
    /** Still on the way to it. */
    coming: boolean;
    /** For "beat" and "renew": the toy, or the machine, is ready for the next one. */
    due: boolean;
  },
): "wait" | "again" | "stop" {
  if (now - hold.since > HOLD_MAX_MS) return "stop";
  if (hold.last === null) return world.coming ? "wait" : "stop";
  if (!world.there) return "stop";
  if (now - hold.since < HOLD_AFTER_MS) return "wait";
  return (typeof hold.rule === "number" ? now - hold.last >= hold.rule : world.due) ? "again" : "wait";
}
