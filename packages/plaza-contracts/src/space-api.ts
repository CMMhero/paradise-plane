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
  /** The comment holds an image or file. */
  has_media: z.boolean().optional(),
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

/** A file on the item, its description or one of its comments. No names or links, only who and when. */
export const SpaceIssueAttachment = z.object({
  by: z.string().nullable(),
  at: isoDateTime,
  on: z.enum(["item", "description", "comment"]),
});
export type SpaceIssueAttachment = z.infer<typeof SpaceIssueAttachment>;

/**
 * What the decider did to the item before deciding (Space 2.47). Comments and files are read from the item's own
 * lists over the same window. Space leaves out changes that were undone, state moves and automatic changes.
 */
export const SpaceApprovalReview = z.object({
  /** The window opens here and closes with the decision. */
  since: isoDateTime,
  /** One entry per field that ended up different; `words` changed in a title or description, null for other fields. */
  edits: z.array(z.object({ field: z.string(), words: z.int().nonnegative().nullable() })),
  /** Links they added. */
  links: z.int().nonnegative(),
});
export type SpaceApprovalReview = z.infer<typeof SpaceApprovalReview>;

/** One approval request on the item, decided or still waiting. */
export const SpaceIssueApproval = z.object({
  status: z.enum(["pending", "approved", "rejected"]),
  requested_by: z.string().nullable(),
  requested_at: isoDateTime,
  by: z.string().nullable(),
  at: isoDateTime.nullable(),
  /** The approver's note or the reason for a rejection, cut to 500 characters. */
  note: z.string(),
  /** Seconds since the same person's previous decision on any item; null for their first. */
  seconds_since_previous: z.number().nonnegative().nullable(),
  /** Null while pending; absent from a Space build older than 2.47. */
  review: SpaceApprovalReview.nullish(),
});
export type SpaceIssueApproval = z.infer<typeof SpaceIssueApproval>;

/** A due date change, oldest first. `auto`: Space filled or moved the date itself when the item finished. */
export const SpaceDueChange = z.object({
  at: isoDateTime,
  by: z.string().nullable(),
  from: isoDate.nullable(),
  to: isoDate.nullable(),
  auto: z.boolean(),
});
export type SpaceDueChange = z.infer<typeof SpaceDueChange>;

export const SpacePriorityChange = z.object({ at: isoDateTime, from: IssuePriority, to: IssuePriority });
export type SpacePriorityChange = z.infer<typeof SpacePriorityChange>;

/** What the XP rules VX01_v2 need beyond the item itself (docs/xp-rules-v2.md). */
export const SpaceIssueXpFacts = z.object({
  description_has_media: z.boolean(),
  attachments: z.array(SpaceIssueAttachment),
  link_count: z.int().nonnegative(),
  approvals: z.array(SpaceIssueApproval),
  due_changes: z.array(SpaceDueChange),
  priority_changes: z.array(SpacePriorityChange),
  /** When the item first moved to a started state; null when it never did. */
  started_at: isoDateTime.nullable(),
  parent_id: z.string().nullable(),
  sub_issues: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Items this one waited for; `completed_at` is null while one is still open. */
  blocked_by: z.array(z.object({ id: z.string(), completed_at: isoDateTime.nullable() })),
  /** Asia/Jakarta days on which a person changed or commented on the item, ascending. */
  update_days: z.array(isoDate),
  /** Items the creator made in the Asia/Jakarta month this item was made. */
  creator_month_items: z.int().nonnegative(),
});
export type SpaceIssueXpFacts = z.infer<typeof SpaceIssueXpFacts>;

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
  /** Absent from a Space build older than 2.43. */
  xp: SpaceIssueXpFacts.optional(),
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

/** `POST users/<id>/pack-reminder/` answer (2.48): `off` when their Plaza switch is off, `recent` within 7 days. */
export const SpacePackReminder = z.object({ sent: z.boolean(), reason: z.enum(["off", "recent"]).nullish() });
export type SpacePackReminder = z.infer<typeof SpacePackReminder>;

/** A division or department in the work-year answer: the person's slice of what the unit finished. */
const SpaceWorkUnit = z.object({
  id: z.string(),
  nama: z.string(),
  /** Items completed in the year in the unit's projects. */
  completed_items: z.int().nonnegative(),
  /** Of those, the ones assigned to this person. */
  my_completed: z.int().nonnegative(),
  /** `my_completed / completed_items`, 0 to 1; null when the unit completed nothing. */
  share: z.number().min(0).max(1).nullable(),
  /** 1 + people with more completed items; null when this person completed none. */
  rank: z.int().positive().nullable(),
  /** People with at least one completed item. */
  of: z.int().nonnegative(),
});
const SpaceWorkItemRef = z.object({ ref: z.string(), name: z.string() });

/**
 * `GET users/<sub>/work-year/?year=`: one person's work numbers for one Asia/Jakarta calendar
 * year (paradise/PLAZA.md, "work-year"). Used by Plaza Wrapped. Counts, ranks and shares only:
 * Space sends no other person's name or id.
 */
export const SpaceWorkYear = z.object({
  year: z.int(),
  user_sub: z.string(),
  organization: z.object({
    level: OrgLevel.nullable(),
    division: SpaceWorkUnit.extend({ kode: z.string(), emoji: z.string() }).nullable(),
    departments: z.array(SpaceWorkUnit.extend({ level: OrgLevel.nullable(), project_id: z.string().nullable() })),
  }),
  items: z.object({
    created: z.int().nonnegative(),
    /** Items given to the person in the year. */
    assigned: z.int().nonnegative(),
    /** Items assigned to the person that reached completed in the year. */
    completed: z.int().nonnegative(),
    /** The assigned items' status group today. */
    by_state_group: z.object({
      backlog: z.int().nonnegative(),
      unstarted: z.int().nonnegative(),
      started: z.int().nonnegative(),
      completed: z.int().nonnegative(),
      cancelled: z.int().nonnegative(),
    }),
    first_created: SpaceWorkItemRef.extend({ at: isoDateTime }).nullable(),
    last_created: SpaceWorkItemRef.extend({ at: isoDateTime }).nullable(),
    /** Shortest and longest time from created to completed. */
    fastest: SpaceWorkItemRef.extend({ seconds: z.int().nonnegative(), completed_at: isoDateTime }).nullable(),
    longest: SpaceWorkItemRef.extend({ seconds: z.int().nonnegative(), completed_at: isoDateTime }).nullable(),
    on_time: z.object({
      rated: z.int().nonnegative(),
      on_time: z.int().nonnegative(),
      rate: z.number().min(0).max(1).nullable(),
    }),
    projects: z.object({
      count: z.int().nonnegative(),
      top: z.array(z.object({ id: z.string(), name: z.string(), items: z.int().nonnegative() })),
    }),
  }),
  approvals: z.object({
    /** Requests where the person was the requester. */
    requested: z.object({
      total: z.int().nonnegative(),
      approved: z.int().nonnegative(),
      rejected: z.int().nonnegative(),
      pending: z.int().nonnegative(),
    }),
    /** Requests the person approved or rejected. */
    decided: z.object({
      total: z.int().nonnegative(),
      approved: z.int().nonnegative(),
      rejected: z.int().nonnegative(),
      avg_hours: z.number().nonnegative().nullable(),
    }),
  }),
  comments: z.int().nonnegative(),
  worklog: z.object({ entries: z.int().nonnegative(), minutes: z.int().nonnegative() }),
  rhythm: z.object({
    active_days: z.int().nonnegative(),
    longest_streak: z.int().nonnegative(),
    /** 1 Monday to 7 Sunday. */
    busiest_weekday: z.int().min(1).max(7).nullable(),
    busiest_month: z.int().min(1).max(12).nullable(),
    by_month: z.array(z.int().nonnegative()).length(12),
    by_weekday: z.array(z.int().nonnegative()).length(7),
  }),
});
export type SpaceWorkYear = z.infer<typeof SpaceWorkYear>;
