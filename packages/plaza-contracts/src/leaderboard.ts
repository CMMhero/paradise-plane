import { z } from "zod";
import { FlangeClass } from "./public.ts";
import { SpaceDivision } from "./space-api.ts";

/**
 * Leaderboards by season. A season is a calendar quarter in Asia/Jakarta: Q1 Jan to Mar, Q2 Apr
 * to Jun, Q3 Jul to Sep, Q4 Oct to Dec. Weekly crowns (`WeekId`) are history only: no new ones are written.
 */

/** `YYYY-Www`, an ISO week such as `2026-W51`. Only old weekly crowns carry one. */
export const WeekId = z.string().regex(/^\d{4}-W\d{2}$/);
export type WeekId = z.infer<typeof WeekId>;

/** `YYYY-Qn`, a calendar quarter such as `2026-Q4`. */
export const QuarterId = z.string().regex(/^\d{4}-Q[1-4]$/);
export type QuarterId = z.infer<typeof QuarterId>;

export const LeaderboardScope = z.enum(["people", "divisions", "department"]);
export type LeaderboardScope = z.infer<typeof LeaderboardScope>;

/** How a rank moved against last season. `new` when there was no rank last season. */
export const Movement = z.object({
  direction: z.enum(["up", "down", "same", "new"]),
  /** Places moved; 0 for `same` and `new`. */
  by: z.int().nonnegative(),
});
export type Movement = z.infer<typeof Movement>;

export const QuarterInfo = z.object({
  id: QuarterId,
  /** First day 00:00 Asia/Jakarta. */
  start: z.iso.datetime({ offset: true }),
  /** The next quarter's first day 00:00; the season is `start <= t < end`. */
  end: z.iso.datetime({ offset: true }),
  closed: z.boolean(),
  /** The season Plaza is in now. */
  current_season_id: QuarterId,
  /** The first season that has any XP, or the current season when there is none. */
  earliest_season_id: QuarterId,
});
export type QuarterInfo = z.infer<typeof QuarterInfo>;

export const BoardPerson = z.object({
  /** Null when the person has no XP this season. */
  rank: z.int().positive().nullable(),
  sub: z.string(),
  name: z.string(),
  avatar_url: z.string().nullable(),
  division: SpaceDivision.nullable(),
  xp: z.int(),
  /** Share of this season's targeted items finished on time, 0 to 1; null without any. */
  on_time_rate: z.number().min(0).max(1).nullable(),
  movement: Movement,
  is_me: z.boolean(),
});
export type BoardPerson = z.infer<typeof BoardPerson>;

export const BoardDivision = z.object({
  rank: z.int().positive().nullable(),
  division: SpaceDivision,
  /** XP of the division's members this season. */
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
  season: QuarterInfo,
  entries: z.array(BoardPerson),
  /** The caller's own row, ranked or not; null when the account is hidden from boards. */
  me: BoardPerson.nullable(),
});
export type PeopleBoard = z.infer<typeof PeopleBoard>;

export const DivisionBoard = z.object({
  scope: z.literal("divisions"),
  season: QuarterInfo,
  entries: z.array(BoardDivision),
  me: BoardDivision.nullable(),
});
export type DivisionBoard = z.infer<typeof DivisionBoard>;

export const DepartmentBoard = z.object({
  scope: z.literal("department"),
  season: QuarterInfo,
  /** The board's department; null when the caller has none. */
  department: MyDepartment.nullable(),
  /** The caller's departments, for a picker. */
  mine: z.array(MyDepartment),
  /** Every active member of the department, ranked by XP; members without XP follow, unranked. */
  entries: z.array(BoardPerson),
  me: BoardPerson.nullable(),
});
export type DepartmentBoard = z.infer<typeof DepartmentBoard>;

/** The people of the caller's own division, ranked by XP like the department board. */
export const MyDivisionBoard = z.object({
  scope: z.literal("division"),
  season: QuarterInfo,
  /** The caller's division; null when they have none. */
  division: SpaceDivision.nullable(),
  /** Every active member of the division, ranked by XP; members without XP follow, unranked. */
  entries: z.array(BoardPerson),
  me: BoardPerson.nullable(),
});
export type MyDivisionBoard = z.infer<typeof MyDivisionBoard>;

export const Leaderboard = z.discriminatedUnion("scope", [
  PeopleBoard,
  DivisionBoard,
  MyDivisionBoard,
  DepartmentBoard,
]);
export type Leaderboard = z.infer<typeof Leaderboard>;

export const TrophyPlace = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export const TrophyPerson = z.object({
  place: TrophyPlace,
  sub: z.string(),
  name: z.string(),
  avatar_url: z.string().nullable(),
  xp: z.int(),
});
export type TrophyPerson = z.infer<typeof TrophyPerson>;

export const TrophyMember = z.object({ sub: z.string(), name: z.string(), avatar_url: z.string().nullable() });

/**
 * `GET /api/leaderboard/podium`: who won the trophies of one closed season, top three people and
 * the top division. Empty until the trophy job has run.
 */
export const SeasonPodium = z.object({
  season: QuarterId,
  people: z.array(TrophyPerson),
  division: z.object({ division: SpaceDivision, score: z.number(), members: z.array(TrophyMember) }).nullable(),
});
export type SeasonPodium = z.infer<typeof SeasonPodium>;

/** One trophy a person holds. `person` trophies are the top three (gold, silver, bronze); `division` is the winning division's. */
export const SeasonTrophy = z.object({
  season: QuarterId,
  kind: z.enum(["person", "division"]),
  place: TrophyPlace,
  /** The person's season XP, or the division's XP per member. */
  score: z.number(),
  /** The winning division as it was at award time; null on a person trophy of someone without one. */
  division: SpaceDivision.nullable(),
  awarded_at: z.iso.datetime({ offset: true }),
});
export type SeasonTrophy = z.infer<typeof SeasonTrophy>;

/** `GET /api/leaderboard/trophies?sub=`: every season trophy a person holds, newest season first. */
export const Trophies = z.object({ sub: z.string(), trophies: z.array(SeasonTrophy) });
export type Trophies = z.infer<typeof Trophies>;

/** `GET /api/leaderboard/crowns`: who was crowned for one old week. History only; the weekly job is retired. */
export const Crowns = z.object({
  week: WeekId,
  people: z.array(
    z.object({
      place: TrophyPlace,
      sub: z.string(),
      name: z.string(),
      avatar_url: z.string().nullable(),
      xp: z.int(),
    }),
  ),
  division: z.object({ division: SpaceDivision, score: z.number(), members: z.array(TrophyMember) }).nullable(),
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

/** `GET /api/leaderboard/season`: the quarter's season, people grouped by flange class, highest first. */
export const SeasonBoard = z.object({
  /** `YYYY-Qn`. */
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
