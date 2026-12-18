import {
  AchievementsMe,
  Heatmap,
  HolidayList,
  LeaveBook,
  PinnedBadge,
  StreakMe,
  type Holiday,
  type LeaveInput,
  type SeenBadges,
} from "@plaza/contracts";
import { z } from "zod";
import { apiFetch } from "./api-client";

async function request<T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const response = await apiFetch(path, {
    method,
    headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}`);
  return schema.parse(response.status === 204 ? undefined : await response.json());
}

export const STREAK_KEY = ["streaks", "me"] as const;
export const HEATMAP_KEY = ["streaks", "heatmap"] as const;
export const ACHIEVEMENTS_KEY = ["achievements", "me"] as const;
export const HOLIDAYS_KEY = ["streaks", "holidays"] as const;
export const LEAVE_KEY = ["streaks", "leave"] as const;

export const fetchStreak = () => request("GET", "/streaks/me", StreakMe);
export const fetchHeatmap = () => request("GET", "/streaks/me/heatmap", Heatmap);
export const fetchAchievements = () => request("GET", "/achievements/me", AchievementsMe);
export const putPinned = (codes: string[]) =>
  request("PUT", "/achievements/me/pinned", z.array(PinnedBadge), { codes });
export const postSeen = (badges: SeenBadges["badges"]) =>
  request("POST", "/achievements/me/seen", z.undefined(), { badges });

export const fetchHolidays = () => request("GET", "/streaks/holidays", HolidayList);
export const saveHoliday = (holiday: Holiday) => request("POST", "/streaks/holidays", HolidayList, holiday);
export const deleteHoliday = (date: string) =>
  request("DELETE", `/streaks/holidays/${encodeURIComponent(date)}`, HolidayList);
export const fetchLeave = () => request("GET", "/streaks/leave", LeaveBook);
export const addLeave = (leave: LeaveInput) => request("POST", "/streaks/leave", LeaveBook, leave);
export const deleteLeave = (id: number) => request("DELETE", `/streaks/leave/${id}`, LeaveBook);

export const TIER_LABEL = (tier: number) => `SCH ${tier}`;
