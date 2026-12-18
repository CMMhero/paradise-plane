import { z } from "zod";
import { GameId } from "./games.ts";
import { BadgeTier } from "./public.ts";
import { SapTrack, SAP_TRACK_INFO } from "./sap-lab.ts";
import { SpaceDivision } from "./space-api.ts";

/**
 * Events (module M10): admin-run, time-boxed competitions and challenges. Routes are under
 * `/api/events`. Times are ISO strings; a window is `starts_at <= t < ends_at` and the office
 * clock is Asia/Jakarta. Prizes are badges only.
 */

export const EVENT_TYPES = ["sprint", "tournament", "theme_week"] as const;
export const EventType = z.enum(EVENT_TYPES);
export type EventType = z.infer<typeof EventType>;

/** The largest XP multiplier a sprint may carry, in percent (150 is 1.5x). */
export const MAX_MULTIPLIER_PCT = 150;
export const EVENT_TITLE_MAX = 80;
export const EVENT_DESCRIPTION_MAX = 1000;
export const EVENT_MAX_GOALS = 6;
/** A window longer than this is almost certainly a typo. */
export const EVENT_MAX_DAYS = 62;

/**
 * Who takes part. `selected` is the union: a person counts when their division is listed or
 * any of their departments is. Space ids, as in `SpaceDivision.id` and `SpaceDepartment.id`.
 */
export const EventAudience = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("all") }),
  z.object({
    kind: z.literal("selected"),
    divisions: z.array(z.string().min(1)).max(100),
    departments: z.array(z.string().min(1)).max(300),
  }),
]);
export type EventAudience = z.infer<typeof EventAudience>;

/** Games a tournament can use. `sap-daily` is the Daily SAP in SAP Lab. */
export const TournamentGame = z.enum([...GameId.options, "sap-daily"]);
export type TournamentGame = z.infer<typeof TournamentGame>;

export const TOURNAMENT_GAME_INFO: Record<TournamentGame, { label: string; unit: string; better: "lower" | "higher" }> =
  {
    "kata-pipa": { label: "Kata Pipa", unit: "guesses", better: "lower" },
    "sambung-pipa": { label: "Sambung Pipa", unit: "turns over par", better: "lower" },
    "sap-daily": { label: "Daily SAP", unit: "correct in a day", better: "higher" },
  };

/**
 * One goal of a theme week, each checked against data Plaza already has:
 * `close_with_comment` finished items the person also commented on that day,
 * `finish_items` finished items, `focus_sessions` completed attended focus blocks,
 * `sap_daily_days` Daily SAP days answered in full, `sap_track` every item of a track answered
 * correctly at least once (its target is the track's item count, read when standings are made).
 */
export const ThemeGoal = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("close_with_comment"), target: z.int().min(1).max(100) }),
  z.object({ kind: z.literal("finish_items"), target: z.int().min(1).max(100) }),
  z.object({ kind: z.literal("focus_sessions"), target: z.int().min(1).max(100) }),
  z.object({ kind: z.literal("sap_daily_days"), target: z.int().min(1).max(31) }),
  z.object({ kind: z.literal("sap_track"), track: SapTrack }),
]);
export type ThemeGoal = z.infer<typeof ThemeGoal>;

/** Stable identity of a goal inside its event. Two goals of one kind (and track) are not allowed. */
export const goalKey = (goal: ThemeGoal): string => (goal.kind === "sap_track" ? `sap_track:${goal.track}` : goal.kind);

/** What the goal says, for lists and the editor. `target` is the resolved count for `sap_track`. */
export function goalLabel(goal: ThemeGoal, resolvedTarget?: number): string {
  // Not a default parameter: Node's type stripping can't parse an `in` expression there.
  const target = resolvedTarget ?? ("target" in goal ? goal.target : 0);
  switch (goal.kind) {
    case "close_with_comment":
      return `Close ${target} ${target === 1 ? "item" : "items"} with a comment`;
    case "finish_items":
      return `Finish ${target} ${target === 1 ? "item" : "items"}`;
    case "focus_sessions":
      return `${target} focus ${target === 1 ? "session" : "sessions"}`;
    case "sap_daily_days":
      return `Finish the Daily SAP on ${target} ${target === 1 ? "day" : "days"}`;
    case "sap_track":
      return `Finish the SAP ${SAP_TRACK_INFO[goal.track].label} track`;
  }
}

export const EventScoring = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("sprint"),
    /** 100 means none. Applied to task XP earned inside the window, as `event_bonus` ledger rows. */
    multiplier_pct: z.int().min(100).max(MAX_MULTIPLIER_PCT).default(100),
  }),
  z.object({ type: z.literal("tournament"), game: TournamentGame }),
  z.object({
    type: z.literal("theme_week"),
    goals: z.array(ThemeGoal).min(1).max(EVENT_MAX_GOALS),
  }),
]);
export type EventScoring = z.infer<typeof EventScoring>;

/** Teams in the standings: a Space division or a department. */
export const GroupBy = z.enum(["division", "department"]);
export type GroupBy = z.infer<typeof GroupBy>;

/** The event's own badge. Sprint and tournament give it at gold, silver and bronze; a theme week to everyone who completes every goal. */
export const EventReward = z.object({
  badge_name: z.string().trim().min(2).max(40),
  badge_emoji: z.string().trim().min(1).max(8),
});
export type EventReward = z.infer<typeof EventReward>;

const iso = z.iso.datetime({ offset: true });

/** `POST /api/events` (admin). `PATCH` takes the same fields, all optional, with the restrictions in docs/ARCHITECTURE.md. */
export const EventInput = z
  .object({
    title: z.string().trim().min(3).max(EVENT_TITLE_MAX),
    description: z.string().trim().max(EVENT_DESCRIPTION_MAX).default(""),
    emoji: z.string().trim().min(1).max(8),
    starts_at: iso,
    ends_at: iso,
    audience: EventAudience,
    group_by: GroupBy.default("division"),
    scoring: EventScoring,
    reward: EventReward.nullable().default(null),
  })
  .superRefine((value, ctx) => {
    const start = Date.parse(value.starts_at);
    const end = Date.parse(value.ends_at);
    if (end <= start) ctx.addIssue({ code: "custom", path: ["ends_at"], message: "must be after the start" });
    else if (end - start > EVENT_MAX_DAYS * 86_400_000)
      ctx.addIssue({ code: "custom", path: ["ends_at"], message: `at most ${EVENT_MAX_DAYS} days` });
    if (value.scoring.type === "theme_week") {
      const keys = value.scoring.goals.map(goalKey);
      if (new Set(keys).size !== keys.length)
        ctx.addIssue({ code: "custom", path: ["scoring", "goals"], message: "goals repeat" });
    }
  });
export type EventInput = z.infer<typeof EventInput>;
export type EventInputJson = z.input<typeof EventInput>;

export const EventPatch = z.object({
  title: z.string().trim().min(3).max(EVENT_TITLE_MAX).optional(),
  description: z.string().trim().max(EVENT_DESCRIPTION_MAX).optional(),
  emoji: z.string().trim().min(1).max(8).optional(),
  starts_at: iso.optional(),
  ends_at: iso.optional(),
  audience: EventAudience.optional(),
  group_by: GroupBy.optional(),
  scoring: EventScoring.optional(),
  reward: EventReward.nullable().optional(),
});
export type EventPatch = z.infer<typeof EventPatch>;

/**
 * `scheduled` before the start, `live` inside the window, `finalizing` once it ended and the
 * result is not frozen yet, `final` after, `cancelled` when an admin stopped it.
 */
export const EventStatus = z.enum(["scheduled", "live", "finalizing", "final", "cancelled"]);
export type EventStatus = z.infer<typeof EventStatus>;

export const EventBadgeInfo = z.object({
  code: z.string(),
  name: z.string(),
  emoji: z.string(),
});
export type EventBadgeInfo = z.infer<typeof EventBadgeInfo>;

/** The tier a placement earns: gold 160, silver 80, bronze 40. A completion badge is 40. */
export const PLACE_TIER = { 1: 160, 2: 80, 3: 40 } as const satisfies Record<number, BadgeTier>;
export const COMPLETED_TIER = 40 as const satisfies BadgeTier;
export const TIER_MEDAL: Record<BadgeTier, "gold" | "silver" | "bronze"> = { 160: "gold", 80: "silver", 40: "bronze" };

export const EventSummary = z.object({
  id: z.uuid(),
  type: EventType,
  title: z.string(),
  emoji: z.string(),
  status: EventStatus,
  starts_at: iso,
  ends_at: iso,
  audience: EventAudience,
  group_by: GroupBy,
  reward: EventBadgeInfo.nullable(),
  /** 100 when the sprint has no multiplier or the event is not a sprint. */
  multiplier_pct: z.int(),
  /** Whether the viewer is in the audience. */
  joined: z.boolean(),
});
export type EventSummary = z.infer<typeof EventSummary>;

export const EventList = z.array(EventSummary);
export type EventList = z.infer<typeof EventList>;

export const EventDetail = EventSummary.extend({
  description: z.string(),
  scoring: EventScoring,
  /** The reward's name and emoji as edited, for the editor. */
  reward_input: EventReward.nullable(),
  /** Goals with their resolved targets, for a theme week. Empty otherwise. */
  goals: z.array(z.object({ key: z.string(), label: z.string(), target: z.int().positive() })),
  created_by: z.string(),
  cancelled_at: iso.nullable(),
  finalized_at: iso.nullable(),
  /** What an admin can still change. Everything before the start; after it, text, reward and a later end. */
  locked: z.boolean(),
});
export type EventDetail = z.infer<typeof EventDetail>;

export const StandingEntry = z.object({
  /** Competition rank: ties share a rank and the next rank is skipped (1, 1, 3). Null when unranked. */
  rank: z.int().positive().nullable(),
  /** `sub` for a person, the division or department id for a group. */
  key: z.string(),
  name: z.string(),
  emoji: z.string(),
  avatar_url: z.string().nullable(),
  /** The number that ranks. */
  score: z.number(),
  /** The score as text, such as "420 XP" or "3 of 4 goals". */
  label: z.string(),
  /** People in the group with a result, over everyone in it. Null for a person. */
  members: z.int().nullable(),
  /** Per goal progress, in the order of `EventDetail.goals`. Theme week people only. */
  progress: z.array(z.int().nonnegative()).nullable(),
  /** The medal this entry earned. Set only once the event is final. */
  medal: z.enum(["gold", "silver", "bronze", "completed"]).nullable(),
  is_me: z.boolean(),
  division: SpaceDivision.nullable(),
});
export type StandingEntry = z.infer<typeof StandingEntry>;

/** `GET /api/events/:id/standings`. */
export const EventStandings = z.object({
  event_id: z.uuid(),
  status: EventStatus,
  /** True once finalised: these rows are the stored result and no longer move. */
  frozen: z.boolean(),
  computed_at: iso,
  /** What the score is, such as "XP in the window" or "Best Kata Pipa, fewest guesses". */
  metric: z.string(),
  better: z.enum(["higher", "lower"]),
  people: z.array(StandingEntry),
  groups: z.array(StandingEntry),
  me: StandingEntry.nullable(),
  /** Count of people in the audience. */
  participants: z.int().nonnegative(),
});
export type EventStandings = z.infer<typeof EventStandings>;

/** `GET /api/events/audiences` (admin): what the audience picker offers. */
export const EventAudiences = z.object({
  divisions: z.array(SpaceDivision),
  departments: z.array(z.object({ id: z.string(), nama: z.string() })),
});
export type EventAudiences = z.infer<typeof EventAudiences>;

export const EventErrorCode = z.enum([
  "bad_request",
  "forbidden",
  "not_found",
  "read_only",
  "starts_in_past",
  "locked",
  "ends_not_later",
  "ended",
  "finalized",
  "cancelled",
  "multiplier_overlap",
  "empty_audience",
]);
export type EventErrorCode = z.infer<typeof EventErrorCode>;

export const EventError = z.object({ error: EventErrorCode, detail: z.string().optional() });
export type EventError = z.infer<typeof EventError>;
