import { describe, expect, test } from "vite-plus/test";
import type { HostInboxItem } from "../../../host-lobby-tools";
import { badgeLabel, initials, snoozeUntil, sortInbox } from "./inbox-format";

const row = (id: string, at: string, read: boolean): HostInboxItem => ({
  id,
  actor: { name: "Ana", avatar: null },
  text: "commented",
  subject: null,
  projectName: null,
  at,
  read,
  mention: false,
  snoozedUntil: null,
  href: `/acme/notifications/${id}`,
});

describe("sortInbox", () => {
  test("unread first, then newest first, without touching the input", () => {
    const input = [
      row("old-read", "2026-01-01T10:00:00Z", true),
      row("new-read", "2026-01-03T10:00:00Z", true),
      row("old-unread", "2026-01-01T09:00:00Z", false),
      row("new-unread", "2026-01-02T09:00:00Z", false),
    ];
    const before = input.map((r) => r.id);
    expect(sortInbox(input).map((r) => r.id)).toEqual(["new-unread", "old-unread", "new-read", "old-read"]);
    expect(input.map((r) => r.id)).toEqual(before);
  });

  test("keeps the host's order for equal times", () => {
    const at = "2026-01-01T10:00:00Z";
    expect(sortInbox([row("a", at, false), row("b", at, false)]).map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("badgeLabel", () => {
  test("hides zero and caps at 99+", () => {
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(-3)).toBeNull();
    expect(badgeLabel(Number.NaN)).toBeNull();
    expect(badgeLabel(7)).toBe("7");
    expect(badgeLabel(99)).toBe("99");
    expect(badgeLabel(100)).toBe("99+");
  });
});

describe("initials", () => {
  test("first and last word", () => {
    expect(initials("Ana Budi Santoso")).toBe("AS");
    expect(initials("budi")).toBe("B");
    expect(initials("  ")).toBe("?");
  });
});

describe("snoozeUntil", () => {
  test("later today is three hours on; tomorrow is 09:00 the next day", () => {
    const now = new Date(2026, 0, 5, 14, 30).getTime();
    expect(Date.parse(snoozeUntil("later", now)) - now).toBe(3 * 3_600_000);
    const tomorrow = new Date(snoozeUntil("tomorrow", now));
    expect([tomorrow.getDate(), tomorrow.getHours(), tomorrow.getMinutes()]).toEqual([6, 9, 0]);
  });
});
