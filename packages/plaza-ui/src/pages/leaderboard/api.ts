import {
  CategoryBoard,
  Crowns,
  DepartmentBoard,
  DivisionBoard,
  LeaderboardCategories,
  MyDivisionBoard,
  PeopleBoard,
  SeasonBoard,
  Trophies,
  type LeaderboardCategoryId,
  type LeaderboardPeriodId,
  type Movement,
  type QuarterId,
  type QuarterInfo,
  type WeekId,
} from "@plaza/contracts";
import type { z } from "zod";
import { apiFetch } from "../../lib/api-client";

/** Where the Plaza API lives. One place to change when the API moves under a base path and takes Bearer auth. */

async function request<T>(method: "GET", path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await apiFetch(path, { method, headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}`);
  return schema.parse(await response.json());
}

const seasonQuery = (season: QuarterId | null) => (season ? `&season=${season}` : "");

export const fetchPeople = (season: QuarterId | null) =>
  request("GET", `/leaderboard?scope=people${seasonQuery(season)}`, PeopleBoard);
export const fetchDivisions = (season: QuarterId | null) =>
  request("GET", `/leaderboard?scope=divisions${seasonQuery(season)}`, DivisionBoard);
export const fetchMyDivision = (season: QuarterId | null) =>
  request("GET", `/leaderboard?scope=division${seasonQuery(season)}`, MyDivisionBoard);
export const fetchDepartment = (season: QuarterId | null, department: string | null) =>
  request(
    "GET",
    `/leaderboard?scope=department${seasonQuery(season)}${department ? `&department=${encodeURIComponent(department)}` : ""}`,
    DepartmentBoard,
  );
/** The trophies a person holds; the viewer's own without `sub`. */
export const fetchTrophies = (sub?: string) =>
  request("GET", `/leaderboard/trophies${sub ? `?sub=${encodeURIComponent(sub)}` : ""}`, Trophies);
/** Old weekly crowns, history only. */
export const fetchCrowns = () => request("GET", "/leaderboard/crowns", Crowns);
/** The boards beyond work XP: which categories exist and the periods each offers. */
export const fetchCategories = () => request("GET", "/leaderboard/categories", LeaderboardCategories);
export const fetchCategoryBoard = (category: LeaderboardCategoryId, period: LeaderboardPeriodId) =>
  request("GET", `/leaderboard/c/${category}?period=${period}`, CategoryBoard);
export const fetchSeason = (season: string) => request("GET", `/leaderboard/season?season=${season}`, SeasonBoard);

const DAY_MS = 86_400_000;

function parseId(id: WeekId): { year: number; week: number } {
  const [year, week] = id.split("-W").map(Number) as [number, number];
  return { year, week };
}

/** Monday of an ISO week, as a UTC midnight timestamp. */
function mondayOf(id: WeekId): number {
  const { year, week } = parseId(id);
  const jan4 = Date.UTC(year, 0, 4);
  return jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY_MS + (week - 1) * 7 * DAY_MS;
}

function idOfMonday(monday: number): WeekId {
  const thursday = new Date(monday + 3 * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY_MS)) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export const shiftWeek = (id: WeekId, weeks: number): WeekId => idOfMonday(mondayOf(id) + weeks * 7 * DAY_MS);

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** `7 Dec to 13 Dec` for a week id. */
export function weekRangeLabel(id: WeekId): string {
  const monday = mondayOf(id);
  return `${DAY.format(monday)} to ${DAY.format(monday + 6 * DAY_MS)}`;
}

/** `Week 50, 7 Dec to 13 Dec`. */
export const weekLabel = (id: WeekId): string => `Week ${parseId(id).week}, ${weekRangeLabel(id)}`;

/** Visible text and a screen reader sentence for a rank movement. */
export function movementText(movement: Movement): { glyph: string; spoken: string } {
  switch (movement.direction) {
    case "up":
      return { glyph: `▲ ${movement.by}`, spoken: `Up ${movement.by} ${movement.by === 1 ? "place" : "places"}` };
    case "down":
      return { glyph: `▼ ${movement.by}`, spoken: `Down ${movement.by} ${movement.by === 1 ? "place" : "places"}` };
    case "new":
      return { glyph: "New", spoken: "New on the board" };
    case "same":
      return { glyph: "–", spoken: "Same place as last season" };
  }
}

function parseSeason(id: string): { year: number; quarter: number } {
  const [year, quarter] = id.split("-Q").map(Number) as [number, number];
  return { year, quarter };
}

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/** `Oct–Dec 2026` for a season id. */
export function seasonRangeLabel(id: string): string {
  const { year, quarter } = parseSeason(id);
  const first = Date.UTC(year, (quarter - 1) * 3, 1);
  const last = Date.UTC(year, (quarter - 1) * 3 + 2, 1);
  return `${MONTH.format(first)}–${MONTH.format(last)} ${year}`;
}

/** `Season 4 · Oct–Dec 2026`. */
export const seasonLabel = (id: string): string => `Season ${parseSeason(id).quarter} · ${seasonRangeLabel(id)}`;

export function shiftSeason(id: string, quarters: number): QuarterId {
  const { year, quarter } = parseSeason(id);
  const index = year * 4 + (quarter - 1) + quarters;
  return `${Math.floor(index / 4)}-Q${(index % 4) + 1}`;
}

/** Season ids from `earliest` to `latest`, newest first, at most `limit` of them. */
export function seasonIdsBetween(earliest: string, latest: string, limit = 12): QuarterId[] {
  const ids: QuarterId[] = [];
  for (let id = latest as QuarterId; ids.length < limit; id = shiftSeason(id, -1)) {
    ids.push(id);
    if (id <= earliest) break;
  }
  return ids;
}

/** The season containing `at`, read in Jakarta. */
export function seasonAt(at: Date): QuarterId {
  const [year, month] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  })
    .format(at)
    .split("-")
    .map(Number) as [number, number];
  return `${year}-Q${Math.ceil(month / 3)}`;
}

export const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

const LAST_DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

/** The header line for a season: `Ends in 9 days`, `Last day`, or `Final, ended 31 Dec 2026`. */
export function seasonStatus(season: QuarterInfo, now: Date): { live: boolean; text: string } {
  const end = Date.parse(season.end);
  const left = end - now.getTime();
  if (season.closed || left <= 0) return { live: false, text: `Final, ended ${LAST_DAY.format(end - 1)}` };
  const days = Math.ceil(left / DAY_MS);
  return { live: true, text: days <= 1 ? "Last day" : `Ends in ${days} days` };
}

/** The top three places of a ranked board, at most three people; people tied on a place share it. */
export const podiumFrom = <T extends { rank: number | null }>(entries: readonly T[]): T[] =>
  entries.filter((entry) => entry.rank !== null && entry.rank <= 3).slice(0, 3);
