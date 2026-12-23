import { z } from "zod";

/**
 * Mentions in the lobby chat (v2.45): "@Full Name" in a line. The browser names who it means by
 * `sub`; the server keeps those who are online and whose name really is in the line. Both sides,
 * and the chat log's highlight, read a line with `findMentions`.
 */

/** People one chat line can mention. */
export const CHAT_MENTIONS_MAX = 5;

/** What a browser sends beside the text: the subs it means. */
export const ChatMentionSubs = z.array(z.string().min(1).max(200)).max(CHAT_MENTIONS_MAX);
export const ChatMention = z.object({ sub: z.string(), name: z.string() });
export type ChatMention = z.infer<typeof ChatMention>;

/** `name` as it is written after the "@": chat lines collapse runs of spaces, so names do too. */
export const mentionName = (name: string): string => name.trim().replace(/\s+/g, " ");

const WORD = /[\p{L}\p{N}_]/u;

export type FoundMention<T> = { person: T; /** Of the "@". */ start: number; end: number };

/**
 * Each "@Name" of `people` in `text`, in order. Case is ignored and the longest name wins; among
 * equal names the first in `people`. An "@" inside a word (an email address) is no mention.
 */
export function findMentions<T extends { name: string }>(text: string, people: readonly T[]): FoundMention<T>[] {
  const names = people
    .map((person) => ({ person, name: mentionName(person.name).toLowerCase() }))
    .filter((one) => one.name !== "")
    .sort((a, b) => b.name.length - a.name.length);
  const found: FoundMention<T>[] = [];
  let at = text.indexOf("@");
  while (at >= 0) {
    let next = at + 1;
    if (at === 0 || !WORD.test(text[at - 1]!)) {
      const hit = names.find(({ name }) => {
        const end = at + 1 + name.length;
        return text.slice(at + 1, end).toLowerCase() === name && !WORD.test(text[end] ?? "");
      });
      if (hit) {
        next = at + 1 + hit.name.length;
        found.push({ person: hit.person, start: at, end: next });
      }
    }
    at = text.indexOf("@", next);
  }
  return found;
}
