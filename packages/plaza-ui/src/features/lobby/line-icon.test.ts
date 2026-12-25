import { GUIDE_PLACES, GUIDE_THINGS, LOBBY_ROOMS, objectKind } from "@plaza/contracts";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { hasLineIcon } from "./line-icon";

test("every room, thing in a room and guide row has an icon of its own", () => {
  const missing = new Set<string>();
  const check = (emoji: string, what: string) => !hasLineIcon(emoji) && missing.add(`${emoji} ${what}`);
  for (const room of LOBBY_ROOMS) {
    check(room.emoji, room.id);
    for (const object of room.objects) check(objectKind(object.kind).emoji, object.kind);
    for (const area of room.areas ?? []) check(area.emoji, area.id);
  }
  for (const row of [...GUIDE_PLACES, ...GUIDE_THINGS]) check(row.emoji, row.id);
  expect([...missing]).toEqual([]);
});

/** Where people pick or send emoji, what stands over somebody's head as their status, and the names of icons. */
const KEEP =
  /(emotes|act-emotes|emoji-button|line-icon|poses|calendar-format|world-draw|together|interact-targets|held-card-toy)\.tsx?$/;
const KEEP_LINE = /emoji: "|glyph: "|person\.focus\.status|DANCE|^\s*(\*|\/\/|\/\*)/;
// Not the music signs (\u2669 to \u266F): those are plain characters.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u2600-\u2668\u2670-\u26FF\u2702-\u2705\u2728\u2B50]/u;
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });

test("the lobby's own words carry no emoji", () => {
  const found = files(import.meta.dirname)
    .filter((path) => !KEEP.test(path))
    .flatMap((path) =>
      readFileSync(path, "utf8")
        .split("\n")
        .flatMap((line, i) => (EMOJI.test(line) && !KEEP_LINE.test(line) ? [`${path}:${i + 1} ${line.trim()}`] : [])),
    );
  expect(found).toEqual([]);
});
