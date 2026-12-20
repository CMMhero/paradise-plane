import { describe, expect, test } from "vite-plus/test";
import { alertText, claimAlert } from "./alerts";

const store = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe("focus alerts", () => {
  test("says what ended", () => {
    expect(alertText("focus").title).toBe("Focus block done");
    expect(alertText("break").title).toBe("Break over");
  });

  test("an end is announced once, however many roots or tabs watch it", () => {
    Object.assign(globalThis, { window: { localStorage: store() } });
    const ends = "2026-12-20T10:00:00.000Z";
    const now = Date.parse(ends) + 1_000;
    expect(claimAlert(ends, now)).toBe(true);
    expect(claimAlert(ends, now + 500)).toBe(false);
    expect(claimAlert("2026-12-20T10:25:00.000Z", Date.parse("2026-12-20T10:25:01.000Z"))).toBe(true);
  });

  test("an end from long ago is not announced when the tab wakes up", () => {
    Object.assign(globalThis, { window: { localStorage: store() } });
    const ends = "2026-12-20T10:00:00.000Z";
    expect(claimAlert(ends, Date.parse(ends) + 10 * 60_000)).toBe(false);
  });
});
