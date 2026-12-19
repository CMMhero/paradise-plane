import { Window } from "happy-dom";
import { afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { SCREENSAVER_KEY, SCREENSAVER_OFF, idleMsOf, parseScreensaver, screensaverStore } from "./settings";

const window = new Window({ url: "https://space.test/" });
beforeAll(() => {
  Object.assign(globalThis, { window, localStorage: window.localStorage, Event: window.Event });
});
afterEach(() => window.localStorage.clear());

describe("parseScreensaver", () => {
  test("reads a good value", () => {
    expect(parseScreensaver('{"minutes":15,"enabled":true}')).toEqual({ minutes: 15, enabled: true });
  });

  test.each([
    ["missing", null],
    ["empty", ""],
    ["not JSON", "{oops"],
    ["a number", "7"],
    ["null", "null"],
    ["an array", "[]"],
    ["minutes not offered", '{"minutes":7,"enabled":true}'],
    ["minutes as text", '{"minutes":"5","enabled":true}'],
    ["enabled as text", '{"minutes":5,"enabled":"true"}'],
    ["enabled with zero minutes", '{"minutes":0,"enabled":true}'],
    ["disabled", '{"minutes":5,"enabled":false}'],
    ["fields missing", "{}"],
  ])("means off for %s", (_name, raw) => {
    expect(parseScreensaver(raw)).toEqual(SCREENSAVER_OFF);
  });

  test("turns minutes into milliseconds, or nothing while off", () => {
    expect(idleMsOf({ minutes: 10, enabled: true })).toBe(600_000);
    expect(idleMsOf(SCREENSAVER_OFF)).toBeNull();
  });
});

describe("screensaverStore", () => {
  test("round-trips through localStorage under the agreed key and clears when off", () => {
    screensaverStore.write({ minutes: 30, enabled: true });
    expect(window.localStorage.getItem(SCREENSAVER_KEY)).toBe('{"minutes":30,"enabled":true}');
    expect(screensaverStore.read()).toEqual({ minutes: 30, enabled: true });
    screensaverStore.write(SCREENSAVER_OFF);
    expect(window.localStorage.getItem(SCREENSAVER_KEY)).toBeNull();
  });

  test("tells subscribers about writes here and in other tabs, but not about other keys", () => {
    let calls = 0;
    const stop = screensaverStore.subscribe(() => calls++);
    screensaverStore.write({ minutes: 5, enabled: true });
    expect(calls).toBe(1);
    window.dispatchEvent(new window.StorageEvent("storage", { key: SCREENSAVER_KEY }));
    expect(calls).toBe(2);
    window.dispatchEvent(new window.StorageEvent("storage", { key: "other" }));
    expect(calls).toBe(2);
    stop();
    screensaverStore.write(SCREENSAVER_OFF);
    expect(calls).toBe(2);
  });
});
