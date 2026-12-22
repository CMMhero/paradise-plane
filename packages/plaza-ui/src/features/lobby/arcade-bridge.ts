import type { RoomObject } from "@plaza/contracts";

/**
 * What the arcade panel needs from world-props.ts (the combo, the score bubble, the screen art). The panel
 * cannot import world-props directly: world-props sits in the object registry's import cycle, so it hands these
 * over when it registers its handlers, and the panel calls them through here.
 */
export type ArcadeBridge = {
  play: (object: RoomObject) => void;
  finish: (object: RoomObject, score: number) => void;
  draw: (ctx: CanvasRenderingContext2D, object: RoomObject, now: number) => void;
};

const none: ArcadeBridge = { play: () => {}, finish: () => {}, draw: () => {} };
let current: ArcadeBridge = none;

export const arcade = {
  set: (bridge: ArcadeBridge) => {
    current = bridge;
  },
  play: (object: RoomObject) => current.play(object),
  finish: (object: RoomObject, score: number) => current.finish(object, score),
  draw: (ctx: CanvasRenderingContext2D, object: RoomObject, now: number) => current.draw(ctx, object, now),
};
