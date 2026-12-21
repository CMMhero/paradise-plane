import { z } from "zod";

/** The notification bell (module M5). */

export const Notification = z.object({
  id: z.uuid(),
  /** `reminder`, `order` and `event` belong to removed features; old rows keep those kinds. */
  kind: z.enum(["reminder", "focus", "worklog", "profile", "order", "event", "cards"]),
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
