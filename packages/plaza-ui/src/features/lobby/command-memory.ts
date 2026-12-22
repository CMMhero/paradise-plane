/**
 * What the command palette remembers in this browser: the people you named in a command lately
 * (they come first in the person list) and your own recent `/status` notes. A convenience only:
 * storage may be off (a private window) and then nothing is remembered.
 */

const PEOPLE_KEY = "plaza.lobby.command-people";
const NOTES_KEY = "plaza.lobby.command-notes";
const KEEP = 6;

function read(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(key) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string").slice(0, KEEP)
      : [];
  } catch {
    return [];
  }
}

function write(key: string, values: readonly string[]) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(values));
  } catch {
    // Storage is off or full: the palette simply forgets.
  }
}

/** `value` moved to the front, without repeats, at most `KEEP` long. */
export const remembered = (list: readonly string[], value: string): string[] =>
  [value, ...list.filter((item) => item !== value)].slice(0, KEEP);

export const recentPeople = (): string[] => read(PEOPLE_KEY);
export const rememberPerson = (sub: string) => write(PEOPLE_KEY, remembered(read(PEOPLE_KEY), sub));

export const recentNotes = (): string[] => read(NOTES_KEY);
export const rememberNote = (note: string) => {
  if (note.trim()) write(NOTES_KEY, remembered(read(NOTES_KEY), note.trim()));
};
