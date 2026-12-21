import { addStroke, PAPER_IDLE_MS, PAPER_TEXT_MAX, type DoodleStroke } from "@plaza/contracts";
import { useSyncExternalStore } from "react";

/**
 * The scratch paper on the room's paper stacks (contracts lobby-paper.ts). It is memory only:
 *
 * - LOCAL: nothing is sent or stored. Only you see what you write, so nothing needs a relay.
 * - Gone when you leave the room (`enterPaperRoom`, fed by each room snapshot), when the page
 *   reloads, and after `PAPER_IDLE_MS` untouched. Expiry is checked on read, so there is no timer.
 *
 * Keys are `room:objectId`. Every change swaps in a new sheet object, so a component can tell by
 * identity that a sheet changed (like doodle-store.ts).
 */

export type Sheet = {
  readonly text: string;
  readonly strokes: readonly DoodleStroke[];
  /** The clock reading of the last change, for the idle expiry. */
  readonly touched: number;
};

const sheets = new Map<string, Sheet>();
const listeners = new Set<() => void>();
let currentRoom: string | null = null;

const notify = () => listeners.forEach((listener) => listener());

export const paperKey = (room: string, id: string) => `${room}:${id}`;

const hasContent = (sheet: Sheet) => sheet.text.length > 0 || sheet.strokes.length > 0;

/** The sheet for `key`, or null when it is blank, was cleared or sat untouched past `PAPER_IDLE_MS`. */
export function paperSheet(key: string, now = Date.now()): Sheet | null {
  const sheet = sheets.get(key);
  if (!sheet) return null;
  if (now - sheet.touched >= PAPER_IDLE_MS) {
    sheets.delete(key);
    return null;
  }
  return sheet;
}

/** Whether there is anything on the sheet right now (drives the scribble on the stack). */
export const paperHasContent = (key: string, now = Date.now()): boolean => {
  const sheet = paperSheet(key, now);
  return sheet !== null && hasContent(sheet);
};

function put(key: string, next: Sheet): void {
  if (hasContent(next)) sheets.set(key, next);
  else sheets.delete(key);
  notify();
}

/** Replaces the typed text (cut to `PAPER_TEXT_MAX`). */
export function setPaperText(key: string, text: string, now = Date.now()): void {
  const sheet = paperSheet(key, now);
  put(key, { text: text.slice(0, PAPER_TEXT_MAX), strokes: sheet?.strokes ?? [], touched: now });
}

/** Adds a pen or eraser stroke (the oldest go first past the doodle board's stroke cap). */
export function addPaperStroke(key: string, stroke: DoodleStroke, now = Date.now()): void {
  const sheet = paperSheet(key, now);
  const strokes = [...(sheet?.strokes ?? [])];
  addStroke(strokes, stroke);
  put(key, { text: sheet?.text ?? "", strokes, touched: now });
}

/** Wipes one sheet: its text and its drawing. */
export function clearPaper(key: string): void {
  if (sheets.delete(key)) notify();
}

/** Wipes every sheet (tests, and what leaving a room does). */
export function resetPapers(): void {
  currentRoom = null;
  if (sheets.size === 0) return;
  sheets.clear();
  notify();
}

/**
 * A room snapshot arrived. Entering a different room than the last one wipes every sheet; the same
 * room again (a reconnect) keeps them. Returns whether it wiped.
 */
export function enterPaperRoom(room: string): boolean {
  const changed = currentRoom !== null && currentRoom !== room;
  currentRoom = room;
  if (!changed || sheets.size === 0) return false;
  sheets.clear();
  notify();
  return true;
}

export function subscribePaper(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The sheet for `key`, re-rendering when it changes. Null when blank or expired. */
export function usePaperSheet(key: string): Sheet | null {
  return useSyncExternalStore(subscribePaper, () => paperSheet(key));
}
