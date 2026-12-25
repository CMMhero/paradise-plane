import type { RackRunToday } from "./games.ts";
import type { BayZone, RackRunGoods, RackRunLoad, RackRunMaterial } from "./rack-run.ts";

/**
 * What the signs, the tag and the scale already say about a load, read for a player who is stuck. It uses
 * only what is on the screen; `apps/server/tests/rack-run.test.ts` checks it against the server's rules.
 */

const STEEL: Record<RackRunMaterial, string> = {
  carbon: "Carbon",
  stainless: "Stainless",
  lowtemp: "Low-temp",
  alloy: "Alloy",
};

/** Whether a rack's sign ("Carbon flanges Class 300, 600") covers these goods. */
export function signFits(sign: string, goods: Pick<RackRunGoods, "kind" | "material" | "rating">): boolean {
  if (!sign.startsWith(STEEL[goods.material])) return false;
  const family = goods.kind === "flange" || goods.kind === "valve" ? goods.kind : "fitting";
  if (/flange|fitting|valve/.test(sign) && !sign.includes(family)) return false;
  const at = sign.indexOf("Class ");
  if (at < 0) return true;
  const classes = sign.slice(at + "Class ".length).split(", ");
  return classes.some((rating) => goods.rating === `Class ${rating}`);
}

/** Where a delivery belongs. `bay` and `level` are null in the quality area, where any free spot will do. */
export type RackRunPlace = { zone: BayZone; rack: string; bay: string | null; level: number | null };

type Signs = Pick<RackRunToday, "signs" | "limits">;

export function placeFor(load: RackRunLoad, today: Signs): RackRunPlace | null {
  if (load.dir === "out") return { zone: "out", rack: "OUT", bay: null, level: null };
  if (load.hold) return { zone: "quality", rack: "Q", bay: null, level: null };
  const { heavy, light } = today.limits;
  const level = load.weight! > heavy ? 1 : load.weight! < light ? 3 : 2;
  const long = load.kind === "pipe";
  const rack = long ? "E" : "ABCD"[today.signs.racks.findIndex((sign) => signFits(sign, load))];
  const size = (long ? today.signs.slots : today.signs.bays).indexOf(load.size);
  if (!rack || size < 0) return null;
  return { zone: long ? "cantilever" : "rack", rack, bay: `${rack}-0${size + 1}`, level };
}

export const RACK_RUN_HINT_STEPS = 3;

/** One plain line, telling a little more with every step: the rack, then the bay, then the level. */
export function hintFor(load: RackRunLoad, today: Signs, step: number): string | null {
  const place = placeFor(load, today);
  if (!place) return null;
  if (place.zone === "out") return "Take the older lot to an OUT lane.";
  if (place.zone === "quality") return "HOLD tag: it waits in the quality area.";
  const { heavy, light } = today.limits;
  if (step <= 1)
    return place.zone === "cantilever"
      ? "Pipe goes on rack E, the cantilever."
      : `${today.signs.racks["ABCD".indexOf(place.rack)]}: rack ${place.rack}.`;
  if (step === 2) return `${load.size} is bay ${place.bay}.`;
  const weight = `${load.weight!.toLocaleString("en-US")} kg`;
  const why =
    place.level === 1
      ? `over ${heavy.toLocaleString("en-US")}`
      : place.level === 3
        ? `under ${light.toLocaleString("en-US")}`
        : `between ${light.toLocaleString("en-US")} and ${heavy.toLocaleString("en-US")}`;
  return `${place.bay}, level ${place.level}: ${weight} is ${why}.`;
}
