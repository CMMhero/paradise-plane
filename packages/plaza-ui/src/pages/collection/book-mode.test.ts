import { describe, expect, test } from "vite-plus/test";
import { bookMode, perViewOf, SINGLE_MAX_PX, watchBookMode, type BookMode } from "./book-mode";

describe("book mode from the hub's width", () => {
  test("one page up to 34rem, a spread above it; an unmeasured hub is a spread", () => {
    expect(SINGLE_MAX_PX).toBe(34 * 16);
    expect(bookMode(320)).toBe("single");
    expect(bookMode(360)).toBe("single");
    // The lobby side panel: 24-28rem wide less its padding.
    expect(bookMode(416)).toBe("single");
    expect(bookMode(SINGLE_MAX_PX)).toBe("single");
    expect(bookMode(SINGLE_MAX_PX + 1)).toBe("spread");
    expect(bookMode(820)).toBe("spread");
    expect(bookMode(1100)).toBe("spread");
    expect(bookMode(0)).toBe("spread");
    expect(perViewOf("single")).toBe(1);
    expect(perViewOf("spread")).toBe(2);
  });

  test("the stylesheet switches at the same width", async () => {
    const { readFileSync } = await import("node:fs");
    const css = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
    expect(css("flip-book.css")).toContain(`@container cb-hub (width <= ${SINGLE_MAX_PX}px)`);
    expect(css("daily-pack.css")).toContain(`@container cb-hub (width > ${SINGLE_MAX_PX}px)`);
  });
});

describe("watching the hub", () => {
  function setup(start: BookMode = "spread") {
    let callback: ResizeObserverCallback = () => {};
    const frames: FrameRequestCallback[] = [];
    let disconnected = false;
    const changes: BookMode[] = [];
    const env = {
      ResizeObserver: class {
        constructor(cb: ResizeObserverCallback) {
          callback = cb;
        }
        observe() {}
        disconnect() {
          disconnected = true;
        }
      },
      requestAnimationFrame: (cb: FrameRequestCallback) => frames.push(cb),
      cancelAnimationFrame: () => void frames.splice(0),
    };
    const stop = watchBookMode({} as Element, start, (mode) => changes.push(mode), env);
    const resize = (...widths: number[]) =>
      callback(
        widths.map((width) => ({ contentRect: { width } }) as ResizeObserverEntry),
        {} as ResizeObserver,
      );
    const frame = () => frames.splice(0).forEach((cb) => cb(0));
    return { stop, resize, frame, changes, frames, disconnected: () => disconnected };
  }

  test("a drag across many widths reports only the crossings, once a frame", () => {
    const hub = setup("spread");
    for (const width of [1100, 1000, 900, 820, 700, 600]) hub.resize(width);
    expect(hub.frames).toHaveLength(0);
    hub.resize(540);
    hub.resize(420);
    expect(hub.frames).toHaveLength(1);
    hub.frame();
    expect(hub.changes).toEqual(["single"]);
    hub.resize(380);
    expect(hub.frames).toHaveLength(0);
    hub.resize(820);
    hub.frame();
    expect(hub.changes).toEqual(["single", "spread"]);
  });

  test("a crossing undone within the same frame reports nothing", () => {
    const hub = setup("spread");
    hub.resize(500);
    hub.resize(700);
    hub.frame();
    expect(hub.changes).toEqual([]);
  });

  test("stopping disconnects and drops a pending report", () => {
    const hub = setup("spread");
    hub.resize(400);
    hub.stop();
    expect(hub.disconnected()).toBe(true);
    expect(hub.frames).toHaveLength(0);
  });

  test("no ResizeObserver (old browser, server): nothing is watched", () => {
    const stop = watchBookMode({} as Element, "spread", () => {}, {
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: () => {},
    });
    expect(() => stop()).not.toThrow();
  });
});
