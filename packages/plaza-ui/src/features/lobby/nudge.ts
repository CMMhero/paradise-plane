import type { LobbyRoomDef, RoomObject } from "@plaza/contracts";
import { answerOf } from "./nudge-kinds";
import { onCanvasReset } from "./canvas-reset";

import { addMote } from "./motes";
import { hash1, spring, stepSpring, type Spring } from "./procedural";
import { richPaint } from "./room-art-kit";
import { paintObject } from "./room-art-world";
import { sharpScale } from "./sharp-scale";
import { sinceTouch } from "./touch";
import { sinceUse } from "./world-play";

/**
 * The small answers of small things. Somebody hurries past and the painting swings on its nail, the calendar's
 * pages lift, the paper on the desk flutters, the gnome nods; a tap gives a bigger one. Each is a sprung lean of
 * the thing's own drawing from its nail or its foot, so it settles by itself.
 *
 * These things are left out of the still room (room-art.ts asks `isNudgy`) and drawn here every frame, with
 * whatever moves on them (clock hands, a radio's needle) leaning along. What they do when used stays as it is.
 */

type Ctx = CanvasRenderingContext2D;
/** How near somebody has to pass, room units, from the thing's nearest edge: the aisle in front of a desk. */
const NEAR = 58;
/** Things on the wall answer from the floor under them: this far down, and no wider than their own box. */
const UNDER = 140;
const BESIDE = 20;
type Passer = { pos: { x: number; y: number }; walking: boolean };
type State = { lean: Spring; near: boolean; tapped: number };
const states = new Map<string, State>();
let stateRoom: LobbyRoomDef | null = null;
let steppedAt = 0;

const passes = (o: RoomObject, x: number, y: number, hung: boolean): boolean => {
  const dx = Math.max(o.x - x, 0, x - o.x - o.w);
  const dy = Math.max(o.y - y, 0, y - o.y - o.h);
  return hung ? dx < BESIDE && dy < UNDER : dx * dx + dy * dy < NEAR * NEAR;
};

/** The lean of `o` this frame, stepped by `dt` seconds. */
export function stepNudge(o: RoomObject, people: readonly Passer[], now: number, dt: number, still: boolean): number {
  const answer = answerOf(o);
  if (!answer) return 0;
  let state = states.get(o.id);
  if (!state) states.set(o.id, (state = { lean: spring(0), near: false, tapped: -Infinity }));
  if (still) {
    state.lean.x = state.lean.v = 0;
    return 0;
  }
  let push = 0;
  for (const { pos, walking } of people) {
    if (!walking) continue;
    if (passes(o, pos.x, pos.y, answer.from === "top")) push = pos.x <= o.x + o.w / 2 ? 1 : -1;
  }
  const swing = Math.sqrt(answer.stiff);
  if (push !== 0 && !state.near) {
    state.lean.v += push * answer.give * swing;
    if (answer.sheds && stateRoom && hash1(Math.floor(now / 100), o.x) < 0.22)
      addMote(answer.sheds, stateRoom.id, o.x + o.w / 2, o.y + o.h * 0.4, now, {
        floor: o.y + o.h + 26,
        vx: push * 34,
        up: 26,
        size: 1.7,
        color: "#fbf7ea",
      });
  }
  state.near = push !== 0;
  const since = Math.min(sinceTouch(o.id, now), sinceUse(o.id, now));
  if (since >= 0 && since < 400 && now - state.tapped > 700) {
    state.tapped = now;
    state.lean.v += (hash1(Math.floor(now / 50), 3) > 0.5 ? 1 : -1) * answer.give * swing * 1.9;
  }
  stepSpring(state.lean, 0, answer.stiff, answer.damp, dt);
  const quiet = Math.abs(state.lean.x) + Math.abs(state.lean.v) / swing;
  if (quiet < 0.0015) {
    state.lean.x = state.lean.v = 0;
    return 0;
  }
  return state.lean.x + (answer.paper ? Math.sin(now / 38 + o.x) * quiet * 0.35 : 0);
}

/** Room round the drawing for what its painter puts past the object's own box. */
const EDGE = 9;
const sprites = new Map<RoomObject, { scale: number; image: HTMLCanvasElement | null }>();
onCanvasReset(() => sprites.clear());

function spriteOf(o: RoomObject, scale: number): HTMLCanvasElement | null {
  let sprite = sprites.get(o);
  if (sprite?.scale !== scale) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil((o.w + EDGE * 2) * scale);
    canvas.height = Math.ceil((o.h + EDGE * 2) * scale);
    const g = canvas.getContext("2d");
    if (g) {
      g.setTransform(scale, 0, 0, scale, (EDGE - o.x) * scale, (EDGE - o.y) * scale);
      paintObject(richPaint(g, { scale }).p, o);
    }
    sprites.set(o, (sprite = { scale, image: g ? canvas : null }));
  }
  return sprite.image;
}

/** Steps the clock of this room's things; call once a frame before drawing them. */
export function beginNudges(room: LobbyRoomDef, now: number): number {
  if (stateRoom !== room) {
    stateRoom = room;
    states.clear();
    sprites.clear();
    steppedAt = now;
  }
  const dt = Math.min(0.04, Math.max(0, now - steppedAt) / 1_000);
  steppedAt = now;
  return dt;
}

/**
 * Draws a thing that answers, leaning, and then `parts` (what moves on it) in the same lean. False for anything
 * else: the caller draws that as it always did.
 */
export function drawNudged(
  ctx: Ctx,
  o: RoomObject,
  people: readonly Passer[],
  now: number,
  dt: number,
  still: boolean,
  k: number,
  parts: (() => void) | null,
): boolean {
  const answer = answerOf(o);
  if (!answer) return false;
  const lean = stepNudge(o, people, now, dt, still);
  const sprite =
    typeof document === "undefined" ? null : spriteOf(o, sharpScale(k, o.w + EDGE * 2, o.h + EDGE * 2, 4_000_000));
  ctx.save();
  if (lean !== 0) {
    const cx = o.x + o.w / 2;
    if (answer.from === "top") {
      // On its nail: a real turn.
      ctx.translate(cx, o.y + 1);
      ctx.rotate(lean);
      ctx.translate(-cx, -o.y - 1);
    } else {
      // On its foot: the top goes, the foot stays.
      const foot = o.y + o.h;
      ctx.transform(1, 0, -lean, 1, lean * foot, 0);
    }
  }
  if (sprite) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sprite, o.x - EDGE, o.y - EDGE, o.w + EDGE * 2, o.h + EDGE * 2);
  }
  parts?.();
  ctx.restore();
  return true;
}

/** For tests. */
export const resetNudges = (): void => {
  states.clear();
  sprites.clear();
  stateRoom = null;
  steppedAt = 0;
};
