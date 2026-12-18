import { z } from "zod";
import { FlangeClass } from "./public.ts";
import { IssueEstimate, IssuePriority } from "./space-api.ts";

/** Work item weights, XS to XL. */
export const Weight = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(8)]);
export type Weight = z.infer<typeof Weight>;

export const Timeliness = z.enum(["on_time", "late", "very_late", "no_target"]);
export type Timeliness = z.infer<typeof Timeliness>;

/**
 * How the weight of an item was decided.
 *
 * - `estimate_ai_agreed`: estimate and AI within one step, the estimate counts.
 * - `ai_only`: no estimate, the AI weight (3 or less) counts.
 * - `ai_only_held`: no estimate and the AI said more than 3. 3 counts; the rest needs a lead.
 * - `disagreed_lower`: two or more steps apart, the lower one counts until a lead reviews it.
 * - `estimate_ai_unavailable` / `fallback_ai_unavailable`: the AI could not answer, so the
 *   estimate (or 2 without one) counts until the retry job reassesses it.
 * - `not_assessed`: the item earned nothing (closed within ten minutes), so no AI call was made.
 */
export const WeightBasis = z.enum([
  "estimate_ai_agreed",
  "ai_only",
  "ai_only_held",
  "disagreed_lower",
  "estimate_ai_unavailable",
  "fallback_ai_unavailable",
  "not_assessed",
]);
export type WeightBasis = z.infer<typeof WeightBasis>;

export const XpEventKind = z.enum(["issue", "weight_review", "event_bonus", "capped"]);
export type XpEventKind = z.infer<typeof XpEventKind>;

/** Why a ledger row has the amount it has. Snapshotted when the row is written. */
export const XpReason = z.object({
  issue_ref: z.string(),
  issue_name: z.string(),
  weight: Weight,
  basis: WeightBasis,
  estimate: z.object({ label: z.string(), kind: IssueEstimate.shape.kind, weight: Weight }).nullable(),
  ai: z.object({ weight: Weight, reason: z.string() }).nullable(),
  priority: IssuePriority,
  timeliness: Timeliness,
  /** Set when a guard changed the amount. */
  guard: z.enum(["quick_close", "daily_cap"]).nullable(),
  /** Set on `weight_review` rows. `lead_lowered` rows are negative. */
  review: z.enum(["lead_confirmed", "lead_lowered", "ai_reassessed"]).nullable(),
  /** Set on `event_bonus` rows: the sprint that paid the extra and its multiplier in percent. */
  event: z.object({ id: z.string(), title: z.string(), multiplier_pct: z.int() }).nullish(),
});
export type XpReason = z.infer<typeof XpReason>;

export const XpEvent = z.object({
  kind: XpEventKind,
  /** Negative only on a `weight_review` row where a lead lowered the weight. */
  xp: z.int(),
  occurred_at: z.iso.datetime({ offset: true }),
  reason: XpReason,
});
export type XpEvent = z.infer<typeof XpEvent>;

export const FLANGE_CLASSES = [150, 300, 600, 900, 1500, 2500] as const satisfies readonly FlangeClass[];

/** Season XP needed for each class, index-aligned with `FLANGE_CLASSES`. */
export const CLASS_FLOORS = [0, 500, 1500, 3000, 5000, 8000] as const;

/** `GET /api/xp/me`. */
export const XpMe = z.object({
  /** `YYYY-MM`, a calendar month in Asia/Jakarta. */
  season: z.string(),
  /** XP carried in from last season's class (the floor of one class below it). */
  carried: z.int().nonnegative(),
  /** XP earned this season. */
  earned: z.int().nonnegative(),
  /** `carried + earned`; decides the class. */
  season_xp: z.int().nonnegative(),
  flange_class: FlangeClass,
  next: z.object({ flange_class: FlangeClass, at: z.int() }).nullable(),
  /** 0 to 1 within the current class; 1 at the top class. */
  progress: z.number().min(0).max(1),
  recent: z.array(XpEvent),
});
export type XpMe = z.infer<typeof XpMe>;

export const ReviewItem = z.object({
  issue_id: z.string(),
  issue_ref: z.string(),
  issue_name: z.string(),
  earned_at: z.iso.datetime({ offset: true }),
  /** Null when the item had no estimate and only the AI sized it. */
  estimate: z.object({ label: z.string(), weight: Weight }).nullable(),
  ai: z.object({ weight: Weight, reason: z.string() }),
  /** The weight paid now. */
  paid_weight: Weight,
  /** The weight `confirm` moves everyone to: higher pays the difference, lower takes it back. */
  proposed_weight: Weight,
  /** False when nobody in Plaza leads the item's department, so only an admin can decide it. */
  has_lead: z.boolean(),
  recipients: z.array(z.object({ sub: z.string(), name: z.string() })),
});
export type ReviewItem = z.infer<typeof ReviewItem>;

/**
 * `GET /api/xp/review`: items waiting for a lead, limited to the departments the viewer leads
 * (every item for admins), never items that pay the viewer.
 */
export const ReviewList = z.array(ReviewItem);

/** `POST /api/xp/review/:issueId`. `confirm` moves to the proposed weight, `keep` keeps the paid one. */
export const ReviewDecision = z.object({ decision: z.enum(["confirm", "keep"]) });
export type ReviewDecision = z.infer<typeof ReviewDecision>;

export const ReviewResult = z.object({ status: z.enum(["confirmed", "kept"]), final_weight: Weight });
export type ReviewResult = z.infer<typeof ReviewResult>;
