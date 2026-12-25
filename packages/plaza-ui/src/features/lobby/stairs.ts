import { flightAt, type LobbyRoomDef, type Point } from "@plaza/contracts";
import type { Body } from "./act-body";
import { playFrame } from "./world-play";

/**
 * People (and their pets) on the fire stairs, drawn (contracts lobby-stairs.ts). Seen from the front a flight goes
 * up the screen, so where they stand already says how high they are; what is left is each step: up onto it, and a
 * hand on the rail. All of it follows from their place, so every browser draws the same.
 */

/** How far a step lifts them, in room units. */
const STEP_UP = 2.6;

/** How much higher than its place `p` is drawn, a step at a time; 0 off the stairs. */
export function stepLift(room: Pick<LobbyRoomDef, "flights">, p: Point): number {
  const on = room.flights ? flightAt(room, p) : null;
  return on ? STEP_UP * Math.abs(Math.sin(Math.PI * on.k * on.flight.steps)) : 0;
}

/** Draws someone at `p`, on their step if that is where they are. */
export function onStairs(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, p: Point, draw: () => void): void {
  const lift = playFrame()?.reducedMotion ? 0 : stepLift(room, p);
  if (lift === 0) return draw();
  ctx.save();
  ctx.translate(0, -lift);
  draw();
  ctx.restore();
}

/** A hand on the rail beside them, sliding along. */
export function railHand(b: Body): void {
  if (b.toe === 0) b.hand(13.4, 0.5, 0.85);
  else b.hand(b.toe * 7.5, -1.5, 0.85);
}
