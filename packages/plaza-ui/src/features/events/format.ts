import type { EventAudience, EventDetail, EventStatus, EventSummary, EventType, GroupBy } from "@plaza/contracts";
import { TOURNAMENT_GAME_INFO } from "@plaza/contracts";

export const TYPE_INFO: Record<EventType, { label: string; blurb: string }> = {
  sprint: { label: "Sprint challenge", blurb: "Teams compete on the XP they earn inside the window." },
  tournament: { label: "Game tournament", blurb: "The best result in a daily game inside the window wins." },
  theme_week: { label: "Theme week", blurb: "A set of goals to reach. Reach them all to earn the badge." },
};

export const STATUS_INFO: Record<EventStatus, { label: string; className: string }> = {
  scheduled: { label: "Coming up", className: "bg-layer-2 text-secondary" },
  live: { label: "Live", className: "bg-success-primary/10 text-success-primary" },
  finalizing: { label: "Counting up", className: "bg-warning-primary/10 text-warning-primary" },
  final: { label: "Final", className: "bg-accent-primary/10 text-accent-primary" },
  cancelled: { label: "Cancelled", className: "bg-danger-primary/10 text-danger-primary" },
};

const stamp = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "Mon 21 Dec, 00:00 WIB" for an ISO instant. */
export const when = (iso: string) => `${stamp.format(new Date(iso))} WIB`;

export const windowText = (event: Pick<EventSummary, "starts_at" | "ends_at">) =>
  `${when(event.starts_at)} to ${when(event.ends_at)}`;

/** "3 d 4 h", "5 h 10 min", "12 min": the time between two instants, for countdowns. Empty when it has passed. */
export function span(ms: number): string {
  if (ms <= 0) return "";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${String(minutes % 60).padStart(2, "0")} min`;
  const days = Math.floor(hours / 24);
  return hours % 24 === 0 ? `${days} d` : `${days} d ${hours % 24} h`;
}

/** The line a card shows under the title about time: when it starts, how long is left, or when it ended. */
export function timeline(event: Pick<EventSummary, "status" | "starts_at" | "ends_at">, now: Date): string {
  const start = Date.parse(event.starts_at);
  const end = Date.parse(event.ends_at);
  if (event.status === "scheduled") return `Starts in ${span(start - now.getTime())}`;
  if (event.status === "live") return `${span(end - now.getTime()) || "Moments"} left`;
  return `Ended ${when(event.ends_at)}`;
}

export function audienceText(
  audience: EventAudience,
  names?: { divisions: Map<string, string>; departments: Map<string, string> },
): string {
  if (audience.kind === "all") return "Everyone";
  const parts = [
    ...audience.divisions.map((id) => names?.divisions.get(id) ?? "a division"),
    ...audience.departments.map((id) => names?.departments.get(id) ?? "a department"),
  ];
  return parts.length === 0 ? "Nobody" : parts.join(", ");
}

export const groupName = (by: GroupBy) => (by === "division" ? "Divisions" : "Departments");

/** One sentence on how the event is scored. */
export function describeScoring(event: Pick<EventDetail, "scoring" | "group_by">): string {
  const { scoring } = event;
  const teams = event.group_by === "division" ? "divisions" : "departments";
  switch (scoring.type) {
    case "sprint":
      return `XP earned inside the window, from the XP ledger. ${teams[0]!.toUpperCase()}${teams.slice(1)} rank on XP per member.${
        scoring.multiplier_pct > 100
          ? ` Task XP earned inside the window counts ${scoring.multiplier_pct / 100}x, paid as separate bonus rows and still held to the 400 XP daily cap.`
          : " No extra XP is given."
      }`;
    case "tournament": {
      const game = TOURNAMENT_GAME_INFO[scoring.game];
      return `Your best ${game.label} result inside the window counts (${game.better === "lower" ? "fewer" : "more"} ${game.unit} is better). ${teams[0]!.toUpperCase()}${teams.slice(1)} rank on the average of their players' best results.`;
    }
    case "theme_week":
      return `Goals reached inside the window. ${teams[0]!.toUpperCase()}${teams.slice(1)} rank on goals per member.`;
  }
}

export const MEDAL: Record<"gold" | "silver" | "bronze" | "completed", { emoji: string; label: string }> = {
  gold: { emoji: "🥇", label: "Gold" },
  silver: { emoji: "🥈", label: "Silver" },
  bronze: { emoji: "🥉", label: "Bronze" },
  completed: { emoji: "✅", label: "Completed" },
};
