import { drawDoodleBoard } from "./doodle-board";
import { DoodlePanel } from "./panel-doodle";
import { CctvPanel } from "./panel-cctv";
import { drawLaptop } from "./laptop-draw";
import { LaptopPanel } from "./panel-laptop";
import { PianoPanel } from "./panel-piano";
import { WatchPanel } from "./panel-watch";
import { drawTv } from "./watch-draw";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * The object panels: the security cameras, the library laptops, the lounge keyboard, the
 * training room's drawing board and the TVs (watch together). world-objects.ts calls `registerPanelHandlers(registerObjectHandler)`
 * once its registry exists; taking `register` as an argument keeps this file from importing it at
 * run time, so there is no import cycle.
 */

export function panelHandlers() {
  return {
    // Kind level: the hallway camera and the office's monitor wall both open the cameras.
    camera: { verb: () => "Watch the cameras", Panel: CctvPanel },
    "prop:laptop": { verb: () => "Use the laptop", Panel: LaptopPanel, draw: drawLaptop },
    "prop:piano": { verb: () => "Play the keyboard", Panel: PianoPanel },
    doodle: { verb: () => "Draw on the board", Panel: DoodlePanel, draw: drawDoodleBoard },
    // Watch together: the lounge TV and the training room's TV play YouTube in step for the room.
    tv: { verb: () => "Watch together", Panel: WatchPanel, draw: drawTv },
  } satisfies Record<string, ObjectHandler>;
}

/** Plugs every panel in through `register`. Returns the function that takes them out again. */
export function registerPanelHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(panelHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
