import {
  ReviewList,
  ReviewResult,
  XpMe,
  type LevelXp,
  type ReviewDecision,
  type Weight,
  type XpEvent,
  type XpFactors,
  type XpHeldItem,
  type XpReason,
  type XpZeroWhy,
} from "@plaza/contracts";
import type { z } from "zod";
import { apiFetch } from "./api-client";

async function request<T>(method: "GET" | "POST", path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const response = await apiFetch(path, {
    method,
    headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}`);
  return schema.parse(await response.json());
}

export const fetchXpMe = () => request("GET", "/xp/me", XpMe);
export const fetchReviewList = () => request("GET", "/xp/review", ReviewList);
export const postReview = (issueId: string, decision: ReviewDecision["decision"]) =>
  request("POST", `/xp/review/${encodeURIComponent(issueId)}`, ReviewResult, { decision });

/** Where a person's level XP came from, in display order. */
export const levelParts = (level: LevelXp) =>
  [
    { key: "work", label: "Work", xp: level.work },
    { key: "achievements", label: "Achievements", xp: level.achievements },
    { key: "games", label: level.games_paid ? `Games, half of ${level.games_paid}` : "Games", xp: level.games },
    // Only once a pack paid something: most people have none.
    ...(level.packs > 0 ? [{ key: "packs", label: "Packs", xp: level.packs } as const] : []),
    ...(level.weekly > 0 ? [{ key: "weekly", label: "Weekly bonus", xp: level.weekly } as const] : []),
  ] as const;

/** "120 XP to level 3", or "Top level". */
export const toNextLevel = (level: LevelXp) =>
  level.next_at === null
    ? "Top level"
    : `${(level.next_at - level.total).toLocaleString("en-US")} XP to level ${level.level + 1}`;

export const SIZE: Record<Weight, string> = { 1: "XS", 2: "S", 3: "M", 5: "L", 8: "XL" };

function estimateText(estimate: NonNullable<XpReason["estimate"]>): string {
  if (estimate.kind === "points") return `${estimate.label} points`;
  if (estimate.kind === "time") return `${estimate.label} min`;
  return estimate.label;
}

/** Why a repeated item paid less: the same name finished again by the same person. */
function describeDuplicate(reason: XpReason): string {
  if (reason.repeat === "earlier") return "Same item name already paid before: a job pays once";
  if (reason.repeat === "within_week") return "Same item name again within 7 days: pays at most half the first one";
  return "Same item name already paid today: no XP for the repeat";
}

/** ": 3 comments by 2 people, 1 progress update", or "" without any. */
function activityDetail(reason: XpReason): string {
  const a = reason.activity;
  if (!a) return "";
  const parts = [
    a.comments > 0 &&
      `${a.comments} ${a.comments === 1 ? "comment" : "comments"} by ${a.commenters} ${a.commenters === 1 ? "person" : "people"}`,
    a.updates > 0 && `${a.updates} progress ${a.updates === 1 ? "update" : "updates"}`,
  ].filter(Boolean);
  return parts.length > 0 ? `: ${parts.join(", ")}` : "";
}

const ROLE_LINE: Record<Exclude<XpFactors["role"], "worker">, string> = {
  approver: "You approved it",
  rejecter: "You sent it back with a reason",
  commenter: "Your comment or file helped",
  assigner: "You wrote the task and gave it to someone",
};

const counted = (n: number, one: string, many = `${one}s`) => (n > 0 ? `${n} ${n === 1 ? one : many}` : null);

/** "Approved after review: 1 comment, 2 edits", or the plain line when the decision was only a note or a click. */
export function roleLine(f: XpFactors): string {
  if (f.role === "worker") return "";
  if (!f.review) return ROLE_LINE[f.role];
  const did = [
    counted(f.review.comments, "comment"),
    counted(f.review.edits, "edit"),
    counted(f.review.files, "file or link", "files and links"),
  ].filter(Boolean);
  return `${f.role === "rejecter" ? "Sent back" : "Approved"} after review: ${did.join(", ")}`;
}

/** What a decision on a small or unsized item pays: the minimum, so a percent of the weight explains nothing. */
const paidMinimum = (f: XpFactors): boolean =>
  (f.role === "approver" || f.role === "rejecter") && Math.round((f.weight * f.share_pct) / 100) < 1;

/** Standard minutes as people say them: "15 min", "2 h", "1.5 h". */
export const hoursText = (minutes: number): string =>
  minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 6) / 10} h`;

/** "2 h × 1.5 × 10 = 30 weight", then every factor that changed the amount. */
export function describeFactors(f: XpFactors): string {
  const weight = `${hoursText(f.minutes)} × ${f.difficulty_pct / 100} × 10 = ${f.weight} weight`;
  if (paidMinimum(f)) {
    const did = f.review ? roleLine(f) : f.role === "approver" ? "Approved" : "Sent back with a reason";
    return `${did} · 1 XP`;
  }
  if (f.role !== "worker") return `${roleLine(f)}${f.review ? " ·" : ":"} ${f.share_pct}% of ${f.weight} weight`;
  const days = `${f.days_late} ${f.days_late === 1 ? "day" : "days"} late`;
  const due = { on_time: "on time", late: days, recorded_late: "recorded later, not late", no_due_date: "" }[f.due];
  const parts = [
    f.share_pct < 100 && `your share ${f.share_pct}%`,
    due && `${due} ${f.time_pct}%`,
    f.quality_pct < 100 && `sent back once ${f.quality_pct}%`,
    f.repeat_pct < 100 && `done before ${f.repeat_pct}%`,
    f.urgency_pct > 100 && `urgent ${f.urgency_pct}%`,
    f.stale_pct > 0 && `left untouched −${f.stale_pct}%`,
  ].filter(Boolean);
  return [weight, ...parts].join(" · ");
}

/** What a waiting item needs before it pays. */
export const HOLD_TEXT: Record<XpHeldItem["hold"], string> = {
  description: "Write what you did in the description",
  evidence: "Recorded after the work was done: add a file, a link or a comment with the result",
  daily_hours: "More than 10 standard hours in a day: explain it in a comment on the item",
};

/** One line on how a grant's amount came about, for example "Estimate M, AI agreed". */
export function describeGrant(event: Pick<XpEvent, "kind" | "reason">): string {
  const { reason } = event;
  if (event.kind === "capped") return "Over the 800 XP daily cap, kept for the record";
  if (event.kind === "event_bonus" && reason.event)
    return `${reason.event.title}: ${reason.event.multiplier_pct / 100}× bonus on this item`;
  if (reason.rules) {
    const line = reason.guard === "duplicate" ? "Same work recorded twice, no XP" : describeFactors(reason.rules);
    return reason.review === "rescored_v2" ? `Recalculated with the new rules: ${line}` : line;
  }
  if (reason.review === "timeliness_corrected")
    return "Counted as on time: recorded late and closed the same day. The missing XP was added";
  if (reason.review === "duplicate_removed" || reason.guard === "duplicate") return describeDuplicate(reason);
  if (reason.review === "activity_bonus") return `Bonus for discussion and progress updates${activityDetail(reason)}`;
  if (reason.review === "lead_confirmed") return `Lead confirmed size ${SIZE[reason.weight]}`;
  if (reason.review === "lead_lowered") return `Lead lowered the size to ${SIZE[reason.weight]}`;
  if (reason.review === "ai_reassessed") return `AI checked it later: size ${SIZE[reason.weight]}`;
  if (reason.guard === "quick_close") return "Closed within 10 minutes of creation, no XP";

  const estimate = reason.estimate && `Estimate ${estimateText(reason.estimate)}`;
  const ai = reason.ai && SIZE[reason.ai.weight];
  const line = {
    estimate_ai_agreed: `${estimate}, AI agreed`,
    ai_only: `No estimate, AI sized it ${ai}`,
    ai_only_held: `No estimate, AI said ${ai}: counted as ${SIZE[reason.weight]} until a lead reviews`,
    disagreed_lower: `${estimate}, AI said ${ai}: counted as ${SIZE[reason.weight]} until a lead reviews`,
    estimate_ai_unavailable: `${estimate}, AI check pending`,
    fallback_ai_unavailable: "No estimate, counted as S until the AI checks it",
    not_assessed: "Not sized",
  }[reason.basis];
  const withBonus =
    reason.activity && reason.activity.bonus > 0
      ? `${line}. Includes +${reason.activity.bonus} XP bonus for discussion and progress updates${activityDetail(reason)}`
      : line;
  return reason.guard === "daily_cap" ? `${withBonus}. Part of it went over the daily cap` : withBonus;
}

const TIMELINESS: Record<XpReason["timeliness"], string> = {
  on_time: "on time",
  late: "late",
  very_late: "over a week late",
  no_target: "no due date",
};

export const factorsText = (reason: XpReason) =>
  `${reason.priority === "none" ? "no" : reason.priority} priority, ${TIMELINESS[reason.timeliness]}`;

type FreshRow = NonNullable<XpMe["fresh"]>[number];

/**
 * The ledger rows the "+N XP" toast may announce: additions only, never a correction, a capped or a backfilled row. An
 * older server sends none, so they are read off its recent rows.
 */
export const freshRows = (me: Pick<XpMe, "recent" | "fresh">): readonly FreshRow[] =>
  me.fresh ??
  me.recent
    .filter((event) => event.kind !== "capped" && event.xp > 0 && !event.reason.backfill)
    .map((event) => ({ xp: event.xp, label: event.reason.issue_name, created_at: event.created_at }));

/** What the "+N XP" toast shows for the rows written since `since` (an ISO time). */
export function freshXp(rows: readonly FreshRow[], since: string): { xp: number; first: FreshRow } | null {
  const fresh = rows.filter((row) => row.created_at > since);
  const first = fresh[0];
  return first ? { xp: fresh.reduce((sum, row) => sum + row.xp, 0), first } : null;
}

/** The newest `created_at` in the list, or `fallback` when it is empty. */
export const newestWritten = (rows: readonly FreshRow[], fallback: string) =>
  rows.reduce((latest, row) => (row.created_at > latest ? row.created_at : latest), fallback);

/** Why an item paid nothing, in plain words. */
export const ZERO_TEXT: Record<XpZeroWhy, string> = {
  duplicate: "Same as an earlier item",
  own_rework: "Fixing your own earlier work",
  repeat: "Done many times in the last 90 days, the repeats have reached their maximum",
  over_hours: "More than 10 hours recorded that day",
  over_cap: "Over the daily XP cap of that day",
  quick_close: "Closed within 10 minutes of being written",
  taken_back: "A lead lowered its size",
  small: "Too small to make a whole XP",
};

const BONUS_ROLE: Record<Exclude<XpFactors["role"], "worker">, string> = {
  approver: "approving it",
  rejecter: "sending it back",
  commenter: "your comment or file",
  assigner: "writing the task",
};

/** Why an item's amount is what it is. A corrected item says what it was and became, in one line. */
export function describeItem(event: XpEvent): string {
  const { changes } = event;
  if (!changes) return describeGrant(event);
  const own = changes.filter((c) => c.kind === "issue" || c.kind === "weight_review");
  const work = own.reduce((sum, c) => sum + c.xp, 0);
  // Said for the last correction that moved the amount. (No `findLastIndex`: Space compiles this with an older lib.)
  const at = own.map((c) => c.kind === "weight_review" && c.xp !== 0).lastIndexOf(true);
  const last = own[at];
  const before = own.slice(0, Math.max(0, at)).reduce((sum, c) => sum + c.xp, 0);
  let line = describeGrant({ kind: event.kind, reason: { ...event.reason, review: null } });
  if (last?.paid_in_full) line = `Paid in full after review · ${line}`;
  else if (last?.review === "rescored_v2") line = `Rescored under the new rules: ${before} to ${work} XP · ${line}`;
  else if (last && before > 0 && last.review)
    line = `${describeGrant({ kind: "weight_review", reason: { ...event.reason, rules: null, review: last.review } })}: ${before} to ${before + last.xp} XP`;
  if (event.kind === "event_bonus") return line;
  const extra = changes.filter((c) => c.kind === "event_bonus" && c.xp > 0);
  if (extra.length === 0) return line;
  const total = extra.reduce((sum, c) => sum + c.xp, 0);
  const names = [...new Set(extra.map((c) => (c.role && c.role !== "worker" ? BONUS_ROLE[c.role] : "an event bonus")))];
  return `${line}. ${total} XP of it for ${names.join(" and ")}`;
}

/** One work item in Recent XP: its main row and what all its rows added up to. */
export type GrantGroup = {
  event: XpEvent;
  /** XP counted for the item: its finish row plus size reviews, never the audit-only `capped` rows. */
  total: number;
  /** How many audit rows (over the daily cap, size reviews) were folded into this one. */
  folded: number;
};

/**
 * Recent XP lists work items, not ledger rows. A finished item writes a finish row and often more rows after it (a
 * size review, a note that part went over the daily cap), which read as the same item again and again. This folds
 * the rows of one item into one: the finish row stands for it, the counted XP is summed, and audit-only rows are
 * dropped. A row with no item reference (an event bonus) stands alone. Order follows the first row seen.
 */
export function groupRecentGrants(events: readonly XpEvent[]): GrantGroup[] {
  const groups = new Map<string, XpEvent[]>();
  for (const event of events) {
    const key =
      event.kind === "event_bonus" || !event.reason.issue_ref ? `solo:${groups.size}` : event.reason.issue_ref;
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return [...groups.values()].map((rows) => {
    // A recalculated item is explained by the new rules, not by the finish row the old ones wrote.
    const main =
      rows.find((row) => row.reason.review === "rescored_v2") ??
      rows.find((row) => row.kind === "issue") ??
      rows.find((row) => row.kind !== "capped") ??
      rows[0]!;
    const total = rows.filter((row) => row.kind !== "capped").reduce((sum, row) => sum + row.xp, 0);
    return { event: main, total: main.kind === "capped" ? main.xp : total, folded: rows.length - 1 };
  });
}
