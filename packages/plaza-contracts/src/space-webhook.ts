import { z } from "zod";

/** Space events a Plaza module can subscribe to (Plane `webhook_activity`). */
export const SpaceEventName = z.enum([
  "project",
  "issue",
  "issue_comment",
  "module",
  "module_issue",
  "cycle",
  "cycle_issue",
]);
export type SpaceEventName = z.infer<typeof SpaceEventName>;

/**
 * Plane's `webhook_activity` fills every key, but with nulls wherever the change has no value
 * (a creation has no `field`, a deletion no values), so each is optional and nullable.
 */
export const SpaceWebhookActivity = z.looseObject({
  field: z.string().nullish(),
  new_value: z.unknown().optional(),
  old_value: z.unknown().optional(),
  actor: z.looseObject({ id: z.string() }).nullish(),
  old_identifier: z.string().nullish(),
  new_identifier: z.string().nullish(),
});
export type SpaceWebhookActivity = z.infer<typeof SpaceWebhookActivity>;

/**
 * Body of `POST /hooks/space` (Contract 1), as Plane's `webhook_send_task` builds it. `event`
 * is any string: Plane sends more kinds than `SpaceEventName` (for example `intake_issue`), and
 * a delivery no module subscribes to is stored and then ignored. `data` is the serialized
 * object, only `{id}` for a deletion.
 */
export const SpaceWebhookEnvelope = z.looseObject({
  event: z.string().min(1),
  action: z.string().min(1),
  webhook_id: z.string(),
  workspace_id: z.string(),
  workspace_slug: z.string().nullish(),
  data: z.record(z.string(), z.unknown()).nullish(),
  activity: SpaceWebhookActivity.nullish(),
});
export type SpaceWebhookEnvelope = z.infer<typeof SpaceWebhookEnvelope>;
