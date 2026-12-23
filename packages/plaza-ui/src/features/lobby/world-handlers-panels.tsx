import { drawDoodleBoard } from "./doodle-board";
import { DoodlePanel } from "./panel-doodle";
import { CctvPanel } from "./panel-cctv";
import { drawLaptop } from "./laptop-draw";
import { LaptopPanel } from "./panel-laptop";
import { ArcadePanel } from "./panel-arcade";
import { PianoPanel } from "./panel-piano";
import { arcade } from "./arcade-bridge";
import { drawStationBase } from "./stations";
import { WatchPanel } from "./panel-watch";
import { SharePanel } from "./panel-share";
import { drawShareScreen } from "./share-draw";
import { drawTv } from "./watch-draw";
import { trainingTvHandler } from "./training-tv";
import { wardrobeHandlers } from "./world-wardrobe";
import { phoneHandlers } from "./world-phone";
import { paperHandlers } from "./world-paper";
import { stickyHandlers } from "./world-stickies";
import { golfHandlers } from "./panel-minigolf";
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
    "prop:arcade": { verb: () => "Play the arcade", Panel: ArcadePanel, draw: arcade.draw },
    "prop:piano": { verb: () => "Play the keyboard", Panel: PianoPanel, draw: drawStationBase },
    doodle: { verb: () => "Draw on the board", Panel: DoodlePanel, draw: drawDoodleBoard },
    // Watch together: the lounge TV and the training room's TV play YouTube in step for the room.
    tv: { verb: () => "Watch together", Panel: WatchPanel, draw: drawTv },
    // Meeting room screen share: the wall display, the presenter spot and the table screens all open it.
    meetingscreen: { verb: () => "Open the meeting screen", Panel: SharePanel, draw: drawShareScreen },
    // The training room's big TV: watch together, and its share screen (training-tv.tsx). The lectern is a `meetingpodium`.
    "tv:training-display": trainingTvHandler,
    meetingpodium: { verb: () => "Present", Panel: SharePanel },
    sharescreen: { verb: () => "Share your screen", Panel: SharePanel },
    // Shoe racks and mirrors (world-wardrobe.tsx).
    ...wardrobeHandlers(),
    // Desk phones: call a coworker through the host (world-phone.tsx).
    ...phoneHandlers(),
    // Sticky note pads: your stickies from the host (world-stickies.tsx).
    ...stickyHandlers(),
    // Paper stacks: scratch paper to type or draw on, kept in memory only (world-paper.tsx).
    ...paperHandlers(),
    // Mini golf in the garden: the putter rack starts a round, the board shows your bests.
    ...golfHandlers(),
  } satisfies Record<string, ObjectHandler>;
}

/** Plugs every panel in through `register`. Returns the function that takes them out again. */
export function registerPanelHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(panelHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
