import { findMentions, type ChatMention } from "@plaza/contracts";
import { fullDate } from "../common/time";
import type { ChatLine } from "./lobby-state";

/*
 * The room chat as rows to draw, by the same rules as Space's Chat (its `baris.ts`): one person's lines shortly after each
 * other are a group with one name and photo at its top, and one tail and time at its end. Pure.
 */

/** Further apart than this, two lines of one person are two moments. */
const GROUP_GAP_MS = 5 * 60_000;

export type ChatRow =
  | { kind: "day"; key: string; label: string }
  /** Above the first line that came in while the chat was closed. */
  | { kind: "new"; key: string }
  /** A command's answer, or a `/me` line. */
  | { kind: "note"; key: string; line: ChatLine }
  | { kind: "message"; key: string; line: ChatLine; mine: boolean; first: boolean; last: boolean };

type MessageRow = Extract<ChatRow, { kind: "message" }>;

export function chatRows(
  lines: readonly ChatLine[],
  {
    you,
    firstNew = null,
    today,
  }: { you: string | null; firstNew?: string | null; /** `fullDate` of now. */ today: string },
): ChatRow[] {
  const rows: ChatRow[] = [];
  let day = today;
  /** The message the next one may join. */
  let open: { row: MessageRow; at: number } | null = null;
  for (const line of lines) {
    const date = new Date(line.at);
    const label = fullDate(date);
    // A chat of today alone needs no "Today" over it.
    if (label !== day) {
      rows.push({ kind: "day", key: `day-${line.id}`, label: label === today ? "Today" : label });
      day = label;
      open = null;
    }
    if (line.id === firstNew) {
      rows.push({ kind: "new", key: "new" });
      open = null;
    }
    if (line.system || line.me) {
      rows.push({ kind: "note", key: line.id, line });
      open = null;
      continue;
    }
    const at = date.getTime();
    const joins: boolean = open !== null && open.row.line.sub === line.sub && at - open.at <= GROUP_GAP_MS;
    if (joins) open!.row.last = false;
    const row: MessageRow = { kind: "message", key: line.id, line, mine: line.sub === you, first: !joins, last: true };
    rows.push(row);
    open = { row, at };
  }
  return rows;
}

export type ChatPart =
  | { kind: "text"; text: string }
  | { kind: "link"; text: string }
  | { kind: "mention"; text: string; sub: string };

/** Only web addresses, up to the first space or bracket; what ends a sentence is not part of one. */
const LINK = /https?:\/\/[^\s<>"]+/giu;
const SENTENCE_END = /[.,;:!?'*)\]}]+$/;

/** A line's text in pieces: web links, and the names it mentions (never inside a link). */
export function chatParts(text: string, mentions: readonly ChatMention[] = []): ChatPart[] {
  const marks: { start: number; end: number; part: ChatPart }[] = [...text.matchAll(LINK)].flatMap((match) => {
    // "(see https://a.b/c)" ends before the bracket, "https://a.b/c_(d)" keeps its own.
    let link = match[0].replace(SENTENCE_END, "");
    if (link.includes("(") && match[0][link.length] === ")") link += ")";
    if (!URL.canParse(link)) return [];
    return { start: match.index, end: match.index + link.length, part: { kind: "link", text: link } };
  });
  for (const { person, start, end } of mentions.length > 0 ? findMentions(text, mentions) : [])
    if (!marks.some((mark) => start < mark.end && end > mark.start))
      marks.push({ start, end, part: { kind: "mention", text: text.slice(start, end), sub: person.sub } });
  marks.sort((a, b) => a.start - b.start);
  const parts: ChatPart[] = [];
  let at = 0;
  for (const { start, end, part } of marks) {
    if (start > at) parts.push({ kind: "text", text: text.slice(at, start) });
    parts.push(part);
    at = end;
  }
  if (at < text.length) parts.push({ kind: "text", text: text.slice(at) });
  return parts;
}
