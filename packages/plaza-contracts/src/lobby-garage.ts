/**
 * The garage's working corners (v2.48): an electric car to plug in, a car to wash, a lift with a car
 * on it. Used with E like the coffee machine: the server decides who has it, one person at a time;
 * nothing is stored, no XP and no coins. What happens when inside a use is plaza-ui `garage-beats.ts`.
 *
 * Two of them stay the way you left them, for a while: the car charges until someone unplugs it, the
 * lift stays up until someone lowers it. The clean car shines on after the wash.
 *
 * This file imports nothing, so lobby-objects.ts can import it.
 */

/** Hands on the cable: plugging in, then the car charges by itself. */
export const PLUG_MS = 4_200;
export const UNPLUG_MS = 3_600;
/** A full charge; then the cable goes back by itself. */
export const CHARGE_MS = 20 * 60_000;
/** Foam, rinse and a wipe, then the car shines for the room. */
export const WASH_MS = 14_000;
export const SHINE_MS = 8 * 60_000;
/** The lift on its way up or down. */
export const LIFT_MOVE_MS = 5_000;
/** Nobody at it this long and it comes down by itself. */
export const LIFT_UP_MS = 15 * 60_000;

/** What `choice` says while the cable goes back or the lift comes down. */
export const FLIP_BACK = "back";

/** Where things stand in the garage: a car's or machine's middle on its ground line, and each bay's floor. */
export const GARAGE_BAYS = {
  charge: {
    floor: { x: 322, y: 314, w: 244, h: 102 },
    post: { x: 346, y: 400 },
    car: { x: 470, y: 402 },
  },
  wash: {
    floor: { x: 314, y: 560, w: 296, h: 152 },
    washer: { x: 340, y: 692 },
    car: { x: 492, y: 692 },
    screen: { x: 386, y: 612, w: 214 },
  },
  lift: {
    floor: { x: 684, y: 560, w: 302, h: 152 },
    post: { x: 712, y: 692 },
    car: { x: 844, y: 692 },
    cart: { x: 962, y: 692 },
  },
} as const;
