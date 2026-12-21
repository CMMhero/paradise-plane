import { z } from "zod";

/**
 * Contract 2: Space's `/api/internal/plaza/` endpoints. Shapes follow `paradise/PLAZA.md` in
 * the Space repo. Times are ISO 8601 with an offset, dates are `YYYY-MM-DD`.
 */

export const SpaceDivision = z.object({
  id: z.string(),
  kode: z.string(),
  nama: z.string(),
  /** Can be "". */
  emoji: z.string(),
});
export type SpaceDivision = z.infer<typeof SpaceDivision>;

/** God Mode levels, lowest first. */
export const OrgLevel = z.enum([
  "staff",
  "leader",
  "supervisor",
  "assistant_manager",
  "manager",
  "branch_manager",
  "secretary",
  "director",
]);
export type OrgLevel = z.infer<typeof OrgLevel>;

export const SpaceDepartment = z.object({
  id: z.string(),
  /** Null for a department that has no project yet. */
  project_id: z.string().nullable(),
  nama: z.string(),
  /** The person's level in this department. */
  level: OrgLevel.nullable(),
  /** The person can approve staff work in this department. */
  is_lead: z.boolean(),
});
export type SpaceDepartment = z.infer<typeof SpaceDepartment>;

export const SpaceUser = z.object({
  sub: z.string(),
  email: z.string(),
  display_name: z.string(),
  full_name: z.string(),
  avatar_url: z.string().nullable(),
  /** The Space profile cover photo, absolute. Missing from older Space versions. */
  cover_url: z.string().nullable().optional(),
  is_active: z.boolean(),
  /** Highest God Mode level; null without a placement. */
  level: OrgLevel.nullable(),
  division: SpaceDivision.nullable(),
  departments: z.array(SpaceDepartment),
  /** Every department this person leads (approves staff work in), placed there or not. */
  lead_of: z.array(z.string()),
});
export type SpaceUser = z.infer<typeof SpaceUser>;

export const SpaceUserList = z.array(SpaceUser);

/** `GET workspace/`: the office's workspace. `logo_url` is absolute https, or null without a logo. */
export const SpaceWorkspace = z.object({
  name: z.string(),
  logo_url: z.string().nullable(),
});
export type SpaceWorkspace = z.infer<typeof SpaceWorkspace>;

export const IssuePriority = z.enum(["urgent", "high", "medium", "low", "none"]);
export type IssuePriority = z.infer<typeof IssuePriority>;

export const StateGroup = z.enum(["backlog", "unstarted", "started", "completed", "cancelled", "triage"]);
export type StateGroup = z.infer<typeof StateGroup>;

/**
 * `value` is the estimate point's stored text: "5" for points, "M" for categories, minutes for
 * time. `key` is the point's position in its system, ascending from the smallest. `points` is
 * `value` as a number for points and time systems, null for categories or unreadable text.
 */
export const IssueEstimate = z.object({
  value: z.string(),
  kind: z.enum(["points", "categories", "time"]),
  key: z.int(),
  points: z.number().nullable(),
});
export type IssueEstimate = z.infer<typeof IssueEstimate>;

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });

/**
 * A comment on an item, trimmed by Space (docs/xp-comments-spec.md). Optional on `SpaceIssue`: a
 * Space build without it reads as no activity, so Plaza can deploy first.
 */
export const SpaceIssueComment = z.object({
  /** The author's sub; null for system comments. */
  by: z.string().nullable(),
  at: isoDateTime,
  /** Plain text, cut to 500 characters. */
  text: z.string(),
  is_bot: z.boolean().optional(),
});
export type SpaceIssueComment = z.infer<typeof SpaceIssueComment>;

/** A time log with a note, read by Plaza as a progress update. */
export const SpaceIssueWorklog = z.object({
  by: z.string().nullable(),
  at: isoDateTime,
  minutes: z.int().nonnegative(),
  /** Plain text, cut to 500 characters. */
  note: z.string(),
});
export type SpaceIssueWorklog = z.infer<typeof SpaceIssueWorklog>;

export const SpaceIssue = z.object({
  id: z.string(),
  project_id: z.string(),
  ref: z.string(),
  name: z.string(),
  /** HTML stripped; "" when empty. */
  description_text: z.string(),
  priority: IssuePriority,
  /** Null for an item without a state. */
  state_group: StateGroup.nullable(),
  estimate: IssueEstimate.nullable(),
  start_date: isoDate.nullable(),
  target_date: isoDate.nullable(),
  completed_at: isoDateTime.nullable(),
  /**
   * Who moved the item into completed; for an approval-held item the staff member who submitted
   * it, not the approver. Null while not completed and for older or job-made completions.
   */
  completed_by: z.string().nullable(),
  created_at: isoDateTime,
  /** Null for items the system created. */
  created_by: z.string().nullable(),
  assignee_ids: z.array(z.string()),
  sub_issue_count: z.int().nonnegative(),
  logged_minutes: z.int().nonnegative(),
  /** The latest approval request on the item; `none` when it never needed one. */
  approval_status: z.enum(["none", "pending", "approved", "rejected"]),
  /** When that request was approved, null otherwise. */
  approved_at: isoDateTime.nullable(),
  /** The item or its project is archived. Archived items are still returned. */
  archived: z.boolean(),
  /** Newest 50 non-deleted comments, oldest first. Absent from a Space build that does not send them. */
  comments: z.array(SpaceIssueComment).optional(),
  /** Newest 30 time logs with a note, oldest first. Absent as above. */
  worklogs: z.array(SpaceIssueWorklog).optional(),
});
export type SpaceIssue = z.infer<typeof SpaceIssue>;

/**
 * `GET issues/completed/?limit=&after_at=&after_id=`: completed items ordered by (completed_at, id),
 * each with the shape of `GET issues/<id>/`. `next` is the cursor for the following page, null on the last.
 */
export const SpaceCompletedIssuePage = z.object({
  results: z.array(SpaceIssue),
  next: z.object({ after_at: z.string(), after_id: z.string() }).nullable(),
});
export type SpaceCompletedIssuePage = z.infer<typeof SpaceCompletedIssuePage>;

/** `GET users/<sub>/issues/?open=1`: open items assigned to the person, closest due date first, at most 200. */
export const SpaceOpenIssue = z.object({
  id: z.string(),
  project_id: z.string(),
  project_name: z.string(),
  ref: z.string(),
  name: z.string(),
  priority: IssuePriority,
  /** A Space build that leaves it out, or sends a group Plaza doesn't know, reads as `unstarted`. */
  state_group: z.enum(["backlog", "unstarted", "started"]).catch("unstarted"),
  target_date: isoDate.nullable(),
});
export type SpaceOpenIssue = z.infer<typeof SpaceOpenIssue>;

export const SpaceOpenIssueList = z.array(SpaceOpenIssue);

/** `POST issues/<id>/worklogs/` body. Idempotent on (person, item, `started_at`). */
export const SpaceWorklogRequest = z.object({
  user_sub: z.string(),
  minutes: z.int().min(1).max(1440),
  started_at: isoDateTime,
  note: z.string(),
});
export type SpaceWorklogRequest = z.infer<typeof SpaceWorklogRequest>;

/** `POST issues/<id>/worklogs/` response: 201 for a new log, 200 with the existing log on a repeat. */
export const SpaceWorklog = z.object({
  id: z.string(),
  issue_id: z.string(),
  user_sub: z.string(),
  minutes: z.int(),
  started_at: isoDateTime,
  note: z.string(),
});
export type SpaceWorklog = z.infer<typeof SpaceWorklog>;
