import { PAPER_IDLE_MS, PAPER_TEXT_MAX, type DoodleStroke } from "@plaza/contracts";
import { afterEach, expect, test, vi } from "vite-plus/test";
import {
  addPaperStroke,
  clearPaper,
  enterPaperRoom,
  paperHasContent,
  paperKey,
  paperSheet,
  resetPapers,
  setPaperText,
  subscribePaper,
} from "./paper-store";

afterEach(() => resetPapers());

const stroke: DoodleStroke = { c: 2, w: 0, p: [10, 10, 200, 200] };
const key = paperKey("office", "paper-1");

test("text and strokes live on one sheet per desk, kept apart from other desks", () => {
  setPaperText(key, "call Rani", 1_000);
  addPaperStroke(key, stroke, 1_100);
  expect(paperSheet(key, 1_200)).toMatchObject({ text: "call Rani", strokes: [stroke], touched: 1_100 });
  expect(paperSheet(paperKey("office", "paper-2"), 1_200)).toBeNull();
  expect(paperSheet(paperKey("cafe", "paper-1"), 1_200)).toBeNull();
  expect(paperHasContent(key, 1_200)).toBe(true);
});

test("each change swaps in a new sheet and tells listeners; typing is capped", () => {
  const heard = vi.fn();
  const off = subscribePaper(heard);
  setPaperText(key, "a", 0);
  const first = paperSheet(key, 0);
  setPaperText(key, "ab", 1);
  expect(paperSheet(key, 1)).not.toBe(first);
  setPaperText(key, "x".repeat(PAPER_TEXT_MAX + 50), 2);
  expect(paperSheet(key, 2)!.text).toHaveLength(PAPER_TEXT_MAX);
  expect(heard).toHaveBeenCalledTimes(3);
  off();
  setPaperText(key, "c", 3);
  expect(heard).toHaveBeenCalledTimes(3);
});

test("emptying the text of a sheet with no drawing removes it; a drawing keeps it", () => {
  setPaperText(key, "hi", 0);
  setPaperText(key, "", 1);
  expect(paperSheet(key, 1)).toBeNull();
  addPaperStroke(key, stroke, 2);
  setPaperText(key, "", 3);
  expect(paperHasContent(key, 3)).toBe(true);
});

test("Clear wipes text and drawing", () => {
  setPaperText(key, "hi", 0);
  addPaperStroke(key, stroke, 0);
  clearPaper(key);
  expect(paperHasContent(key, 1)).toBe(false);
});

test("an untouched sheet expires after the idle limit; touching it resets the clock", () => {
  setPaperText(key, "hi", 0);
  expect(paperHasContent(key, PAPER_IDLE_MS - 1)).toBe(true);
  setPaperText(key, "hi there", PAPER_IDLE_MS - 1);
  expect(paperHasContent(key, PAPER_IDLE_MS * 1.5)).toBe(true);
  expect(paperHasContent(key, PAPER_IDLE_MS * 2)).toBe(false);
  expect(paperSheet(key, PAPER_IDLE_MS * 2)).toBeNull();
});

test("an expired sheet starts fresh when written to again", () => {
  setPaperText(key, "old", 0);
  addPaperStroke(key, stroke, PAPER_IDLE_MS + 5);
  expect(paperSheet(key, PAPER_IDLE_MS + 5)).toMatchObject({ text: "", strokes: [stroke] });
});

test("leaving the room wipes every sheet; a reconnect to the same room keeps them", () => {
  expect(enterPaperRoom("office")).toBe(false);
  setPaperText(key, "hi", Date.now());
  expect(enterPaperRoom("office")).toBe(false);
  expect(paperHasContent(key)).toBe(true);
  expect(enterPaperRoom("cafe")).toBe(true);
  expect(paperHasContent(key)).toBe(false);
  // Coming back to the office later finds a blank sheet.
  expect(enterPaperRoom("office")).toBe(false);
  expect(paperHasContent(key)).toBe(false);
});

test("the stroke cap of the doodle board applies", () => {
  for (let i = 0; i < 450; i++) addPaperStroke(key, stroke, 0);
  expect(paperSheet(key, 0)!.strokes.length).toBe(400);
});
