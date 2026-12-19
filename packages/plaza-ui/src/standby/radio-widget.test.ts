import { describe, expect, test } from "vite-plus/test";
import { widgetElapsed } from "./radio-widget";

const start = Date.parse("2026-12-19T09:00:00.000Z");
const track = (over: { paused?: boolean; started_at?: string | null } = {}) => ({
  track_id: 1,
  title: "Song",
  channel: "Band",
  artwork_url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
  duration_s: 200,
  started_at: "2026-12-19T09:00:00.000Z",
  paused: false,
  ...over,
});

describe("radio tile clock", () => {
  test("runs on the tablet's clock and stays within the track", () => {
    expect(widgetElapsed(track(), "2026-12-19T09:00:05.000Z", start + 30_000)).toBe(30);
    expect(widgetElapsed(track(), "2026-12-19T09:00:05.000Z", start - 5_000)).toBe(0);
    expect(widgetElapsed(track(), "2026-12-19T09:00:05.000Z", start + 999_000)).toBe(200);
  });

  test("a paused track holds where the server last saw it; no audio yet is zero", () => {
    expect(widgetElapsed(track({ paused: true }), "2026-12-19T09:00:42.000Z", start + 300_000)).toBe(42);
    expect(widgetElapsed(track({ started_at: null }), "2026-12-19T09:00:42.000Z", start + 300_000)).toBe(0);
  });
});
