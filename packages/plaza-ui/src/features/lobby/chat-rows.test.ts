import { expect, test } from "vite-plus/test";
import { chatParts, chatRows, type ChatRow } from "./chat-rows";
import type { ChatLine } from "./lobby-state";
import { staysAtEnd } from "./use-chat-scroll";

test("a keyboard that opens leaves the reader at the end; scrolling up does not", () => {
  const box = { scrollHeight: 1000, clientHeight: 200, scrollTop: 600 };
  // 400 high until now, at the end: the same place, 200 px of it covered.
  expect(staysAtEnd(box, 600, true)).toBe(true);
  expect(staysAtEnd({ ...box, scrollTop: 500 }, 600, true)).toBe(false);
  expect(staysAtEnd({ ...box, scrollTop: 760 }, 800, true)).toBe(true);
  // Coming back down counts only at the end.
  expect(staysAtEnd(box, 500, false)).toBe(false);
  expect(staysAtEnd({ ...box, scrollTop: 800 }, 600, false)).toBe(true);
});

const line = (id: string, sub: string, at: string, more: Partial<ChatLine> = {}): ChatLine => ({
  id,
  sub,
  name: sub,
  text: id,
  at: `2026-12-25T${at}:00.000Z`,
  ...more,
});
/** "ana 1 first last" for a message, the kind for the others. */
const said = (rows: ChatRow[]) =>
  rows.map((row) =>
    row.kind === "message"
      ? [row.line.id, row.mine && "mine", row.first && "first", row.last && "last"].filter(Boolean).join(" ")
      : row.kind === "day"
        ? row.label
        : row.kind,
  );
const TODAY = "Fri 25 Dec";

test("one person's lines within five minutes are a group: name at the first, tail at the last", () => {
  const rows = chatRows(
    [
      line("1", "ana", "03:00"),
      line("2", "ana", "03:04"),
      line("3", "me", "03:05"),
      line("4", "ana", "03:05"),
      line("5", "ana", "03:11"),
    ],
    { you: "me", today: TODAY },
  );
  expect(said(rows)).toEqual(["1 first", "2 last", "3 mine first last", "4 first last", "5 first last"]);
});

test("a note, a new day and the new messages line end a group", () => {
  const rows = chatRows(
    [
      line("1", "ana", "03:00"),
      line("2", "", "03:00", { system: true }),
      line("3", "ana", "03:01"),
      line("4", "ana", "03:01"),
      // 17:01 UTC is the next day in Jakarta.
      line("5", "ana", "16:59"),
      line("6", "ana", "17:01"),
    ],
    { you: "me", firstNew: "4", today: "Sat 26 Dec" },
  );
  expect(said(rows)).toEqual([
    TODAY,
    "1 first last",
    "note",
    "3 first last",
    "new",
    "4 first last",
    "5 first last",
    "Today",
    "6 first last",
  ]);
});

test("links and names are marked; nothing but web addresses becomes a link", () => {
  const ana = { sub: "ana", name: "Ana Putri" };
  expect(chatParts("see https://a.co/x?y=1, @Ana Putri!", [ana])).toEqual([
    { kind: "text", text: "see " },
    { kind: "link", text: "https://a.co/x?y=1" },
    { kind: "text", text: ", " },
    { kind: "mention", text: "@Ana Putri", sub: "ana" },
    { kind: "text", text: "!" },
  ]);
  expect(chatParts("(https://a.co/b_(c))").find((part) => part.kind === "link")?.text).toBe("https://a.co/b_(c)");
  expect(chatParts("(https://a.co/b)").find((part) => part.kind === "link")?.text).toBe("https://a.co/b");
  for (const text of ["javascript:alert(1)", "data:text/html,x", "a.co", "https://"])
    expect(chatParts(text)).toEqual([{ kind: "text", text }]);
  expect(chatParts("https://a.co/@Ana Putri", [ana]).map((part) => part.kind)).toEqual(["link", "text"]);
});
