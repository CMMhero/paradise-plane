import { EventInput } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { initialState, problemWith, toInput } from "./editor-state";
import { audienceText, span, timeline, when } from "./format";

describe("editor state", () => {
  test("a filled-in form becomes a valid request with Jakarta offsets", () => {
    const form = {
      ...initialState(),
      title: "Sprint Desember",
      start: "2026-12-21T00:00",
      end: "2026-12-23T00:00",
      badgeName: "Juara",
    };
    const input = toInput(form);
    expect(input?.starts_at).toBe("2026-12-21T00:00:00+07:00");
    expect(EventInput.safeParse(input).success).toBe(true);
    expect(problemWith(form)).toBeNull();
  });

  test("says what is wrong before sending", () => {
    const base = {
      ...initialState(),
      badgeName: "Juara",
      title: "Sprint Desember",
      start: "2026-12-21T00:00",
      end: "2026-12-23T00:00",
    };
    expect(problemWith({ ...base, end: "2026-12-20T00:00" })).toContain("after the start");
    expect(problemWith({ ...base, start: "" })).toContain("real date");
    expect(problemWith({ ...base, type: "theme_week", goals: [] })).toContain("goals");
  });
});

describe("format", () => {
  test("times read in Jakarta, whatever the browser zone", () => {
    expect(when("2026-12-20T17:00:00Z")).toContain("21 Dec");
    expect(when("2026-12-20T17:00:00Z")).toContain("00:00 WIB");
  });

  test("countdown text", () => {
    expect(span(0)).toBe("");
    expect(span(5 * 60_000)).toBe("5 min");
    expect(span(26 * 3_600_000)).toBe("1 d 2 h");
    const now = new Date("2026-12-21T00:00:00Z");
    expect(timeline({ status: "live", starts_at: "2026-12-20T00:00:00Z", ends_at: "2026-12-21T05:00:00Z" }, now)).toBe(
      "5 h 00 min left",
    );
  });

  test("audience text names the picks", () => {
    expect(audienceText({ kind: "all" })).toBe("Everyone");
    const names = { divisions: new Map([["v1", "Ops"]]), departments: new Map([["d1", "IT"]]) };
    expect(audienceText({ kind: "selected", divisions: ["v1"], departments: ["d1"] }, names)).toBe("Ops, IT");
  });
});
