import { createElement } from "react";
import {
  drawAnnouncementsBoard,
  drawAnnouncementsScreen,
  drawChangelogScreen,
  drawClock,
  drawLeaderboard,
  drawMyWork,
  drawQuickLinks,
  drawStickies,
} from "./boards/board-draw";
import {
  AnnouncementsPanel,
  ClockPanel,
  LeaderboardPanel,
  MyWorkPanel,
  QuickLinksPanel,
  StickiesPanel,
} from "./boards/board-panels";
import { ChangelogPanel } from "./boards/changelog-panel";
import { LobbyToolsPanel } from "./boards/lobby-tools-panel";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * The widget boards in the rooms: which bound screen shows which widget. Each draws a live
 * miniature on the map (the signed-in person's own data, drawn in their browser only) and opens
 * the full widget in the side panel. world-objects.ts calls `registerBoardHandlers` once, after
 * its registry exists.
 */

/** Bound screens and terminals, by `kind:bind`. */
export function boardHandlers() {
  return {
    "screen:office-wall-1": { verb: () => "Check the clock", Panel: ClockPanel, draw: drawClock },
    "screen:office-wall-2": { verb: () => "See the leaderboard", Panel: LeaderboardPanel, draw: drawLeaderboard },
    "screen:office-wall-3": {
      verb: () => "Read the announcements",
      Panel: AnnouncementsPanel,
      draw: drawAnnouncementsScreen,
    },
    "screen:hall-notices": { verb: () => "Read the notices", Panel: AnnouncementsPanel, draw: drawAnnouncementsBoard },
    // The lobby wall's release notes. Without a host that serves them the screen says so and the panel is empty.
    "screen:whats-new": { verb: () => "See what's new", Panel: ChangelogPanel, draw: drawChangelogScreen },
    "screen:office-board": { verb: () => "See my work items", Panel: MyWorkPanel, draw: drawMyWork },
    "screen:training-screen": { verb: () => "Open my stickies", Panel: StickiesPanel, draw: drawStickies },
    "screen:training-whiteboard": { verb: () => "Open my stickies", Panel: StickiesPanel, draw: drawStickies },
    "screen:garden-links": { verb: () => "Open my quick links", Panel: QuickLinksPanel, draw: drawQuickLinks },
    // No `tool`: the console lists the work panels and opens the one picked in place.
    "terminal:work-console": { verb: () => "Use the work console", Panel: () => createElement(LobbyToolsPanel) },
    // The library's bookshelf opens the wiki in the wide work panel, the same as Apps › Wiki library.
    "bookshelf:wiki": { verb: () => "Browse the wiki", run: ({ openTool }) => openTool("wiki") },
  } satisfies Record<string, ObjectHandler>;
}

/**
 * Plugs every board in through `register` (world-objects.ts passes its `registerObjectHandler`;
 * taking it as an argument keeps this file from importing the registry, so there is no import
 * cycle). Returns the function that takes them out again.
 */
export function registerBoardHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(boardHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
