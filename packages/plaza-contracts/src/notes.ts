import { z } from "zod";

/** Notes and notifications (module M5). Notes are private to their owner. */

export const NOTE_TITLE_MAX = 200;
export const NOTE_BODY_MAX = 20_000;

export const NoteIssue = z.object({ id: z.string(), ref: z.string(), name: z.string() });
export type NoteIssue = z.infer<typeof NoteIssue>;

export const Note = z.object({
  id: z.uuid(),
  title: z.string(),
  /** Markdown source. The web renders it without raw HTML. */
  body: z.string(),
  item: NoteIssue.nullable(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});
export type Note = z.infer<typeof Note>;

/** `POST /api/notes` and `PUT /api/notes/:id`. `issue_id` must be one of the person's open Space items. */
export const NoteInput = z.object({
  title: z.string().trim().min(1).max(NOTE_TITLE_MAX),
  body: z.string().max(NOTE_BODY_MAX).default(""),
  issue_id: z.string().min(1).nullable().default(null),
});
export type NoteInput = z.input<typeof NoteInput>;

export const NoteList = z.array(Note);

export const Notification = z.object({
  id: z.uuid(),
  /** `reminder`, `order` and `event` belong to removed features; old rows keep those kinds. */
  kind: z.enum(["reminder", "focus", "worklog", "profile", "order", "event"]),
  title: z.string(),
  body: z.string().nullable(),
  /** A path inside Plaza the notification opens. */
  link: z.string().nullable(),
  created_at: z.iso.datetime(),
  read_at: z.iso.datetime().nullable(),
});
export type Notification = z.infer<typeof Notification>;

/** `GET /api/notifications`: newest first, at most 50. */
export const NotificationFeed = z.object({ items: z.array(Notification), unread: z.int().nonnegative() });
export type NotificationFeed = z.infer<typeof NotificationFeed>;

/** `POST /api/notifications/read`: the given ids, or everything when `all`. */
export const MarkRead = z.union([
  z.object({ ids: z.array(z.uuid()).min(1).max(100) }),
  z.object({ all: z.literal(true) }),
]);
export type MarkRead = z.infer<typeof MarkRead>;

export const NotesErrorCode = z.enum([
  "not_found",
  "item_not_open",
  "space_unavailable",
  "bad_request",
  "past",
  "too_far",
]);
export type NotesErrorCode = z.infer<typeof NotesErrorCode>;
export const NotesError = z.object({ error: NotesErrorCode });
export type NotesError = z.infer<typeof NotesError>;
