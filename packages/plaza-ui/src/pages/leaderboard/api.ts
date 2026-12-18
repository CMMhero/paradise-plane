import {
  Crowns,
  DepartmentBoard,
  DivisionBoard,
  HiddenAccount,
  PeopleBoard,
  SeasonBoard,
  type Movement,
  type WeekId,
} from "@plaza/contracts";
import { z } from "zod";
import { apiFetch } from "../../lib/api-client";

/** Where the Plaza API lives. One place to change when the API moves under a base path and takes Bearer auth. */

async function request<T>(method: "GET" | "PUT" | "DELETE", path: string, schema?: z.ZodType<T>): Promise<T> {
  const response = await apiFetch(path, { method, headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}`);
  return (schema ? schema.parse(await response.json()) : undefined) as T;
}

const weekQuery = (week: WeekId | null) => (week ? `&week=${week}` : "");

export const fetchPeople = (week: WeekId | null) =>
  request("GET", `/leaderboard?scope=people${weekQuery(week)}`, PeopleBoard);
export const fetchDivisions = (week: WeekId | null) =>
  request("GET", `/leaderboard?scope=divisions${weekQuery(week)}`, DivisionBoard);
export const fetchDepartment = (week: WeekId | null, department: string | null) =>
  request(
    "GET",
    `/leaderboard?scope=department${weekQuery(week)}${department ? `&department=${encodeURIComponent(department)}` : ""}`,
    DepartmentBoard,
  );
export const fetchCrowns = () => request("GET", "/leaderboard/crowns", Crowns);
export const fetchSeason = (season: string) => request("GET", `/leaderboard/season?season=${season}`, SeasonBoard);
export const fetchHidden = () => request("GET", "/leaderboard/hidden", z.array(HiddenAccount));
export const hideAccount = (sub: string) => request("PUT", `/leaderboard/hidden/${encodeURIComponent(sub)}`);
export const unhideAccount = (sub: string) => request("DELETE", `/leaderboard/hidden/${encodeURIComponent(sub)}`);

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

/** Week ids from `earliest` to `latest`, newest first, at most `limit` of them. */
export function weekIdsBetween(earliest: WeekId, latest: WeekId, limit = 52): WeekId[] {
  const ids: WeekId[] = [];
  for (let id = latest; ids.length < limit; id = shiftWeek(id, -1)) {
    ids.push(id);
    if (id <= earliest) break;
  }
  return ids;
}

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
      return { glyph: "–", spoken: "Same place as last week" };
  }
}

const SEASON_FORMAT = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
export const seasonLabel = (season: string) => SEASON_FORMAT.format(new Date(`${season}-01T00:00:00Z`));

export function shiftSeason(season: string, months: number): string {
  const [year, month] = season.split("-").map(Number) as [number, number];
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);
