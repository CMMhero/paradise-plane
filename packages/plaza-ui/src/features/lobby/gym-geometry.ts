import type { RoomObject } from "@plaza/contracts";

/**
 * Where the parts of the gym's machines are, room units, from their object box. The still art
 * (room-art-upstairs.ts, room-art-props.ts), the moving parts and the bodies on them (gym-props.ts)
 * all read these, so a hand, a bar and its hooks never drift apart. `gy` is the floor under a machine.
 */
type Box = Pick<RoomObject, "x" | "y" | "w" | "h">;

export const bikeAt = (o: Box) => ({
  cx: o.x + 17,
  cy: o.y + o.h - 17,
  gy: o.y + o.h - 4,
  wx: o.x + 38,
  wy: o.y + o.h - 16,
});
export const crossAt = (o: Box) => ({
  cx: o.x + 20,
  cy: o.y + o.h - 13,
  gy: o.y + o.h - 4,
  wx: o.x + 46,
  wy: o.y + o.h - 17,
});
export const rowerAt = (o: Box) => ({
  foot: o.x + 86,
  rail: o.y + 26,
  gy: o.y + o.h - 4,
  wx: o.x + o.w - 15,
  wy: o.y + 18,
});
export const benchAt = (o: Box) => ({ cx: o.x + o.w / 2, rack: o.y + 21, pad: o.y + 6 });
export const squatAt = (o: Box) => ({ cx: o.x + o.w / 2, rack: o.y + 68 });
export const pullupAt = (o: Box) => ({ cx: o.x + o.w / 2, bar: o.y + 27 });
