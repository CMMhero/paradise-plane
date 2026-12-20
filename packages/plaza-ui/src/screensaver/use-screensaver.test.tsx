import { Window } from "happy-dom";
import { act, createElement, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { SWALLOW_MS } from "./idle";
import { SCREENSAVER_KEY, screensaverStore } from "./settings";
import { requestScreensaverPreview, useScreensaver } from "./use-screensaver";

const window = new Window({ url: "https://space.test/" });
const MIN = 60_000;

let root: Root;
let latest = false;
let clicks: number;

function Harness({ available = true, callActive = false }: { available?: boolean; callActive?: boolean }): ReactNode {
  const { showing } = useScreensaver({ available, callActive });
  useEffect(() => {
    latest = showing;
  });
  return null;
}

const mount = (props: Parameters<typeof Harness>[0] = {}) =>
  act(async () => {
    root.render(createElement(Harness, props));
  });
const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const press = (type: string, init: Record<string, unknown> = {}) => {
  const event = new window.Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, init);
  act(() => void window.dispatchEvent(event));
  return event;
};

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    localStorage: window.localStorage,
    Event: window.Event,
    PointerEvent: window.PointerEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
});
afterAll(() => window.close());

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-19T09:00:00Z"));
  latest = false;
  clicks = 0;
  window.addEventListener("click", () => clicks++);
  root = createRoot(window.document.body.appendChild(window.document.createElement("div")) as unknown as HTMLElement);
});
afterEach(async () => {
  await act(async () => root.unmount());
  window.localStorage.clear();
  vi.useRealTimers();
});

describe("useScreensaver", () => {
  test("shows after the chosen minutes, and the first click wakes it without reaching the page", async () => {
    screensaverStore.write({ minutes: 5, enabled: true });
    await mount();
    await advance(4 * MIN);
    expect(latest).toBe(false);
    await advance(2 * MIN);
    expect(latest).toBe(true);

    await advance(1000);
    press("pointerdown");
    expect(latest).toBe(false);
    press("click");
    expect(clicks).toBe(0);

    await advance(SWALLOW_MS + 200);
    press("click");
    expect(clicks).toBe(1);
  });

  test("input keeps pushing it back", async () => {
    screensaverStore.write({ minutes: 5, enabled: true });
    await mount();
    for (let i = 0; i < 3; i++) {
      await advance(4 * MIN);
      press("keydown");
    }
    expect(latest).toBe(false);
  });

  test("stays off, with no input listeners, while the setting is off", async () => {
    const add = vi.spyOn(window, "addEventListener");
    await mount();
    const names = add.mock.calls.map(([name]) => name);
    for (const input of ["pointermove", "pointerdown", "keydown", "click", "wheel", "touchstart"]) {
      expect(names).not.toContain(input);
    }
    await advance(2 * 60 * MIN);
    expect(latest).toBe(false);
  });

  test("follows a change made in another tab", async () => {
    await mount();
    await advance(10 * MIN);
    expect(latest).toBe(false);
    window.localStorage.setItem(SCREENSAVER_KEY, '{"minutes":5,"enabled":true}');
    act(() => void window.dispatchEvent(new window.StorageEvent("storage", { key: SCREENSAVER_KEY })));
    await advance(4 * MIN);
    expect(latest).toBe(false);
    await advance(2 * MIN);
    expect(latest).toBe(true);
  });

  test("preview shows it at once with the setting off, and any input closes it", async () => {
    await mount();
    act(() => void requestScreensaverPreview());
    expect(latest).toBe(true);
    await advance(1000);
    press("keydown");
    expect(latest).toBe(false);
  });

  test("a call keeps it away and takes it back", async () => {
    screensaverStore.write({ minutes: 5, enabled: true });
    await mount({ callActive: true });
    await advance(30 * MIN);
    expect(latest).toBe(false);
    await mount({ callActive: false });
    await advance(6 * MIN);
    expect(latest).toBe(true);
    await mount({ callActive: true });
    await advance(6000);
    expect(latest).toBe(false);
  });

  test("does nothing when Plaza or the Display is unavailable", async () => {
    screensaverStore.write({ minutes: 5, enabled: true });
    await mount({ available: false });
    await advance(10 * MIN);
    expect(latest).toBe(false);
    act(() => void requestScreensaverPreview());
    expect(latest).toBe(false);
  });
});
