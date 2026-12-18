import { z } from "zod";
import { FlangeClass } from "./public.ts";
import { SpaceDivision } from "./space-api.ts";

/** Weekly leaderboards. A week is Monday 00:00 to Sunday 24:00 in Asia/Jakarta (ISO week). */

/** `YYYY-Www`, an ISO week such as `2026-W51`. */
export const WeekId = z.string().regex(/^\d{4}-W\d{2}$/);
export type WeekId = z.infer<typeof WeekId>;

export const LeaderboardScope = z.enum(["people", "divisions", "department"]);
export type LeaderboardScope = z.infer<typeof LeaderboardScope>;

/** How a rank moved against last week. `new` when there was no rank last week. */
export const Movement = z.object({
  direction: z.enum(["up", "down", "same", "new"]),
  /** Places moved; 0 for `same` and `new`. */
  by: z.int().nonnegative(),
});
export type Movement = z.infer<typeof Movement>;

export const WeekInfo = z.object({
  id: WeekId,
  /** Monday 00:00 Asia/Jakarta. */
  start: z.iso.datetime({ offset: true }),
  /** The following Monday 00:00; the week is `start <= t < end`. */
  end: z.iso.datetime({ offset: true }),
  closed: z.boolean(),
  /** The week Plaza is in now. */
  current_week_id: WeekId,
  /** The first week that has any XP, or the current week when there is none. */
  earliest_week_id: WeekId,
});
export type WeekInfo = z.infer<typeof WeekInfo>;

export const BoardPerson = z.object({
  /** Null when the person has no XP this week. */
  rank: z.int().positive().nullable(),
  sub: z.string(),
  name: z.string(),
  avatar_url: z.string().nullable(),
  division: SpaceDivision.nullable(),
  xp: z.int(),
  /** Share of this week's targeted items finished on time, 0 to 1; null without any. */
  on_time_rate: z.number().min(0).max(1).nullable(),
  movement: Movement,
  is_me: z.boolean(),
});
export type BoardPerson = z.infer<typeof BoardPerson>;

export const BoardDivision = z.object({
  rank: z.int().positive().nullable(),
  division: SpaceDivision,
  /** XP of the division's members this week. */
  xp: z.int(),
  /** Active members counted, the divisor of `score`. */
  member_count: z.int().positive(),
  /** `xp / member_count`, to two decimals. This is what ranks. */
  score: z.number(),
  movement: Movement,
  is_mine: z.boolean(),
});
export type BoardDivision = z.infer<typeof BoardDivision>;

export const MyDepartment = z.object({ id: z.string(), nama: z.string() });
export type MyDepartment = z.infer<typeof MyDepartment>;

export const PeopleBoard = z.object({
  scope: z.literal("people"),
  week: WeekInfo,
  entries: z.array(BoardPerson),
  /** The caller's own row, ranked or not; null when the account is hidden from boards. */
  me: BoardPerson.nullable(),
});
export type PeopleBoard = z.infer<typeof PeopleBoard>;

export const DivisionBoard = z.object({
  scope: z.literal("divisions"),
  week: WeekInfo,
  entries: z.array(BoardDivision),
  me: BoardDivision.nullable(),
});
export type DivisionBoard = z.infer<typeof DivisionBoard>;

export const DepartmentBoard = z.object({
  scope: z.literal("department"),
  week: WeekInfo,
  /** The board's department; null when the caller has none. */
  department: MyDepartment.nullable(),
  /** The caller's departments, for a picker. */
  mine: z.array(MyDepartment),
  /** Every active member of the department, ranked by XP; members without XP follow, unranked. */
  entries: z.array(BoardPerson),
  me: BoardPerson.nullable(),
});
export type DepartmentBoard = z.infer<typeof DepartmentBoard>;

export const Leaderboard = z.discriminatedUnion("scope", [PeopleBoard, DivisionBoard, DepartmentBoard]);
export type Leaderboard = z.infer<typeof Leaderboard>;

export const CrownPerson = z.object({
  place: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  sub: z.string(),
  name: z.string(),
  avatar_url: z.string().nullable(),
  xp: z.int(),
});
export type CrownPerson = z.infer<typeof CrownPerson>;

export const CrownMember = z.object({ sub: z.string(), name: z.string(), avatar_url: z.string().nullable() });

/** `GET /api/leaderboard/crowns`: who was crowned for one closed week. Empty until the crown job has run. */
export const Crowns = z.object({
  week: WeekId,
  people: z.array(CrownPerson),
  division: z.object({ division: SpaceDivision, score: z.number(), members: z.array(CrownMember) }).nullable(),
});
export type Crowns = z.infer<typeof Crowns>;

export const SeasonMember = z.object({
  sub: z.string(),
  name: z.string(),
  avatar_url: z.string().nullable(),
  division: SpaceDivision.nullable(),
  season_xp: z.int().nonnegative(),
  is_me: z.boolean(),
});
export type SeasonMember = z.infer<typeof SeasonMember>;

/** `GET /api/leaderboard/season`: the month's season, people grouped by flange class, highest first. */
export const SeasonBoard = z.object({
  /** `YYYY-MM`. */
  season: z.string(),
  classes: z.array(z.object({ flange_class: FlangeClass, members: z.array(SeasonMember) })),
});
export type SeasonBoard = z.infer<typeof SeasonBoard>;

export const HiddenAccount = z.object({
  sub: z.string(),
  name: z.string(),
  hidden_by: z.string(),
  hidden_at: z.iso.datetime({ offset: true }),
});
export type HiddenAccount = z.infer<typeof HiddenAccount>;
