import { z } from "zod";

/*
 * Pictures and documents in a room's chat (2.48). They belong to the chat line and go with it: only people who were in the
 * room when it was said can open them, they leave with the line (`ROOM_FILE_LINES` later lines), after `ROOM_FILE_MAX_AGE_MS` at the
 * latest, and with a restart of the server. Nothing is kept in a database or in Space.
 */

export const ROOM_FILE_MAX_BYTES = 8 * 1024 * 1024;
export const ROOM_FILES_PER_LINE = 4;
/** A browser keeps this many chat lines (`CHAT_KEEP`), so a file is out of everyone's chat after as many newer ones. */
export const ROOM_FILE_LINES = 50;
export const ROOM_FILE_MAX_AGE_MS = 24 * 3_600_000;
/** An upload that was never sent. */
export const ROOM_FILE_DRAFT_MS = 10 * 60_000;
/** All rooms together; the oldest go first. */
export const ROOM_FILES_TOTAL_BYTES = 200 * 1024 * 1024;

export const RoomFileId = z.string().regex(/^[A-Za-z0-9_-]{32}$/);

export const RoomFile = z.object({
  id: RoomFileId,
  name: z.string().max(120),
  kind: z.enum(["image", "file"]),
  size: z.int().nonnegative(),
  /** A picture's size in pixels, so its place is there before it loads. */
  w: z.int().positive().optional(),
  h: z.int().positive().optional(),
});
export type RoomFile = z.infer<typeof RoomFile>;

export const RoomFileRefusal = z.enum(["type", "too_big", "rate_limited", "muted", "too_many", "failed"]);
export type RoomFileRefusal = z.infer<typeof RoomFileRefusal>;

/** What the file picker offers. The server looks at the content, whatever the name says. */
export const ROOM_FILE_ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv";

/** The line of a message without words, for the bubble and for browsers that do not know files: "shared 2 pictures". */
export function roomFilesText(files: readonly Pick<RoomFile, "kind">[]): string {
  const pictures = files.every((file) => file.kind === "image");
  const one = pictures ? "picture" : "file";
  return files.length === 1 ? `shared a ${one}` : `shared ${files.length} ${one}s`;
}
