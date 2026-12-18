import { z } from "zod";

/** Notes, reminders and notifications (module M5). Notes and reminders are private to their owner. */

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

export const REMINDER_TITLE_MAX = 200;

export const Reminder = z.object({
  id: z.uuid(),
  title: z.string(),
  due_at: z.iso.datetime(),
  note_id: z.uuid().nullable(),
  item: NoteIssue.nullable(),
});
export type Reminder = z.infer<typeof Reminder>;

/**
 * `POST /api/reminders`. `due_at` is what the person saw in the preview (parsed with
 * `extractReminder` or `parseWhen`); the server only checks that it is ahead and within a year.
 * At most one of `note_id` and `issue_id`.
 */
export const ReminderInput = z.object({
  title: z.string().trim().min(1).max(REMINDER_TITLE_MAX),
  due_at: z.iso.datetime({ offset: true }),
  note_id: z.uuid().nullable().default(null),
  issue_id: z.string().min(1).nullable().default(null),
});
export type ReminderInput = z.input<typeof ReminderInput>;

/** `GET /api/reminders`: the person's reminders that have not gone off yet, soonest first. Delivered ones live in the bell. */
export const ReminderList = z.array(Reminder);

/** `GET /api/reminders/upcoming?limit=` (default 5, at most 20): the person's next undelivered reminders, soonest first. For Standby. */
export const UpcomingReminder = z.object({
  id: z.uuid(),
  title: z.string(),
  due_at: z.iso.datetime(),
  item_ref: z.string().nullable(),
});
export type UpcomingReminder = z.infer<typeof UpcomingReminder>;
export const UpcomingReminders = z.array(UpcomingReminder);

export const Notification = z.object({
  id: z.uuid(),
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
