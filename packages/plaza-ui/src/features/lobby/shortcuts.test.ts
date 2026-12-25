import { Window } from "happy-dom";
import { describe, expect, test } from "vite-plus/test";
import { bindShortcut, boundShortcut, EMOTE_KEYS, meaningOf, SHORTCUTS, WALK_KEYS } from "./shortcuts";

const press = (key: string, extra: Partial<Parameters<typeof meaningOf>[0]> = {}) =>
  meaningOf({ key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, target: null, ...extra });

describe("lobby shortcuts", () => {
  test("no key is bound twice, and none takes a walking or emote key", () => {
    const taken = SHORTCUTS.flatMap((entry) =>
      [entry.key, ...(entry.also ?? [])].map((key) => `${entry.shift && !entry.anyShift ? "shift+" : ""}${key}`),
    );
    expect(new Set(taken).size).toBe(taken.length);
    for (const entry of SHORTCUTS) {
      if (!entry.shift) expect(WALK_KEYS[entry.key], entry.id).toBeUndefined();
      for (const key of [entry.key, ...(entry.also ?? [])])
        expect((EMOTE_KEYS as readonly string[]).includes(key), entry.id).toBe(false);
    }
    expect(new Set(SHORTCUTS.map((entry) => entry.id)).size).toBe(SHORTCUTS.length);
  });

  test("each key means what the table says", () => {
    expect(press("t")).toEqual({ kind: "shortcut", id: "chat" });
    expect(press("T")).toEqual({ kind: "shortcut", id: "chat" });
    expect(press("A", { shiftKey: true })).toEqual({ kind: "shortcut", id: "apps" });
    expect(press("a")).toEqual({ kind: "walk", key: "a" });
    expect(press("ArrowUp")).toEqual({ kind: "walk", key: "arrowup" });
    expect(press("?", { shiftKey: true })).toEqual({ kind: "shortcut", id: "help" });
    expect(press("Escape")).toEqual({ kind: "shortcut", id: "close" });
    expect(press("3")).toEqual({ kind: "emote", slot: 2 });
    expect(press("q")).toBeNull();
  });

  test("/ starts a command (with or without Shift); ? stays the cheat sheet; never while typing", () => {
    expect(press("/")).toEqual({ kind: "shortcut", id: "command" });
    expect(press("/", { shiftKey: true })).toEqual({ kind: "shortcut", id: "command" });
    expect(press("?", { shiftKey: true })).toEqual({ kind: "shortcut", id: "help" });
    const window = new Window();
    const field = window.document.createElement("input");
    window.document.body.append(field);
    expect(press("/", { target: field as unknown as EventTarget })).toBeNull();
    window.close();
  });

  test("Tab and Shift+Tab both cycle the targets in reach", () => {
    expect(press("Tab")).toEqual({ kind: "shortcut", id: "cycle" });
    expect(press("Tab", { shiftKey: true })).toEqual({ kind: "shortcut", id: "cycle" });
  });

  test("the chat panel's tabs, the rooms and map (M or R), full screen and the cheat sheet keep their keys", () => {
    expect(press("g")).toEqual({ kind: "shortcut", id: "messages" });
    expect(press("m")).toEqual({ kind: "shortcut", id: "map" });
    expect(press("p")).toEqual({ kind: "shortcut", id: "people" });
    expect(press("r")).toEqual({ kind: "shortcut", id: "map" });
    expect(press("f")).toEqual({ kind: "shortcut", id: "fullscreen" });
    for (const id of ["chat", "messages", "people"] as const)
      expect(SHORTCUTS.find((entry) => entry.id === id)?.action).toMatch(/chat panel/);
    expect(SHORTCUTS.find((entry) => entry.id === "map")?.action).toMatch(/^Rooms and map/);
  });

  test("zoom keys: + (with or without Shift, or =), − and 0, all in the cheat sheet", () => {
    expect(press("+", { shiftKey: true })).toEqual({ kind: "shortcut", id: "zoomIn" });
    expect(press("+")).toEqual({ kind: "shortcut", id: "zoomIn" });
    expect(press("=")).toEqual({ kind: "shortcut", id: "zoomIn" });
    expect(press("-")).toEqual({ kind: "shortcut", id: "zoomOut" });
    expect(press("0")).toEqual({ kind: "shortcut", id: "zoomReset" });
    expect(press("+", { ctrlKey: true })).toBeNull();
    expect(press("0", { metaKey: true })).toBeNull();
    const sheet = SHORTCUTS.map((entry) => entry.id);
    expect(sheet).toEqual(expect.arrayContaining(["zoomIn", "zoomOut", "zoomReset"]));
    for (const id of ["zoomIn", "zoomOut", "zoomReset"])
      expect(SHORTCUTS.find((entry) => entry.id === id)?.action).toMatch(/zoom/i);
  });

  test("cinematic mode and the camera keys leave their plain letters alone", () => {
    expect(press("C", { shiftKey: true })).toEqual({ kind: "shortcut", id: "cinema" });
    expect(press("c")).toEqual({ kind: "shortcut", id: "recenter" });
    expect(press("P", { shiftKey: true })).toEqual({ kind: "shortcut", id: "picture" });
    expect(press("R", { shiftKey: true })).toEqual({ kind: "shortcut", id: "clip" });
    expect(press("[")).toEqual({ kind: "shortcut", id: "watchPrev" });
    expect(press("]")).toEqual({ kind: "shortcut", id: "watchNext" });
  });

  test("ignored while typing, and with Ctrl, Alt or Meta held", () => {
    const { document } = new Window();
    const input = document.createElement("input");
    const area = document.createElement("textarea");
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    document.body.append(input, area, editable);
    for (const target of [input, area, editable] as unknown as EventTarget[]) {
      expect(press("t", { target })).toBeNull();
      expect(press("w", { target })).toBeNull();
      expect(press("1", { target })).toBeNull();
    }
    expect(press("t", { ctrlKey: true })).toBeNull();
    expect(press("r", { metaKey: true })).toBeNull();
    expect(press("w", { altKey: true })).toBeNull();
    const button = document.createElement("button") as unknown as EventTarget;
    expect(press("t", { target: button })).toEqual({ kind: "shortcut", id: "chat" });
  });

  test("a feature outside the page can take a free shortcut, and give it back", () => {
    let opened = 0;
    const release = bindShortcut("messages", () => (opened += 1));
    boundShortcut("messages")?.();
    expect(opened).toBe(1);
    release();
    expect(boundShortcut("messages")).toBeNull();
  });
});
