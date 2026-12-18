import {
  EventInput,
  type EventDetail,
  type EventInputJson,
  type EventType,
  type SapTrack,
  type ThemeGoal,
  type TournamentGame,
} from "@plaza/contracts";
import { addMinutesInput, fromJakartaInput, toJakartaInput } from "../pesan-bareng/jakarta";

export type GoalForm = { kind: ThemeGoal["kind"]; target: string; track: SapTrack };

export type FormState = {
  title: string;
  emoji: string;
  description: string;
  type: EventType;
  start: string;
  end: string;
  audienceKind: "all" | "selected";
  divisions: string[];
  departments: string[];
  groupBy: "division" | "department";
  multiplierPct: number;
  game: TournamentGame;
  goals: GoalForm[];
  rewardOn: boolean;
  badgeName: string;
  badgeEmoji: string;
};

export const MULTIPLIERS = [100, 110, 120, 125, 150] as const;

const goalForm = (goal: ThemeGoal): GoalForm => ({
  kind: goal.kind,
  target: "target" in goal ? String(goal.target) : "5",
  track: goal.kind === "sap_track" ? goal.track : "p2p",
});

export function initialState(event?: EventDetail): FormState {
  if (!event)
    return {
      title: "",
      emoji: "🏁",
      description: "",
      type: "sprint",
      start: addMinutesInput(new Date(), 60),
      end: addMinutesInput(new Date(), 60 + 5 * 24 * 60),
      audienceKind: "all",
      divisions: [],
      departments: [],
      groupBy: "division",
      multiplierPct: 100,
      game: "kata-pipa",
      goals: [{ kind: "close_with_comment", target: "5", track: "p2p" }],
      rewardOn: true,
      badgeName: "",
      badgeEmoji: "🏅",
    };
  const { scoring, audience } = event;
  return {
    title: event.title,
    emoji: event.emoji,
    description: event.description,
    type: event.type,
    start: toJakartaInput(new Date(event.starts_at)),
    end: toJakartaInput(new Date(event.ends_at)),
    audienceKind: audience.kind,
    divisions: audience.kind === "selected" ? audience.divisions : [],
    departments: audience.kind === "selected" ? audience.departments : [],
    groupBy: event.group_by,
    multiplierPct: scoring.type === "sprint" ? scoring.multiplier_pct : 100,
    game: scoring.type === "tournament" ? scoring.game : "kata-pipa",
    goals:
      scoring.type === "theme_week"
        ? scoring.goals.map(goalForm)
        : [{ kind: "close_with_comment", target: "5", track: "p2p" }],
    rewardOn: event.reward_input !== null,
    badgeName: event.reward_input?.badge_name ?? "",
    badgeEmoji: event.reward_input?.badge_emoji ?? "🏅",
  };
}

const goalOf = (g: GoalForm): ThemeGoal =>
  g.kind === "sap_track" ? { kind: g.kind, track: g.track } : { kind: g.kind, target: Number(g.target) };

/** The request body for the form, or null when a date is not a real Jakarta date and time. The server checks the rest. */
export function toInput(form: FormState): EventInputJson | null {
  const starts = fromJakartaInput(form.start);
  const ends = fromJakartaInput(form.end);
  if (!starts || !ends) return null;
  return {
    title: form.title,
    description: form.description,
    emoji: form.emoji,
    starts_at: starts,
    ends_at: ends,
    audience:
      form.audienceKind === "all"
        ? { kind: "all" }
        : { kind: "selected", divisions: form.divisions, departments: form.departments },
    group_by: form.groupBy,
    scoring:
      form.type === "sprint"
        ? { type: "sprint", multiplier_pct: form.multiplierPct }
        : form.type === "tournament"
          ? { type: "tournament", game: form.game }
          : { type: "theme_week", goals: form.goals.map(goalOf) },
    reward: form.rewardOn ? { badge_name: form.badgeName, badge_emoji: form.badgeEmoji } : null,
  };
}

/** First problem with the form in plain words, or null. Mirrors the contract so the editor can say it before sending. */
export function problemWith(form: FormState): string | null {
  const input = toInput(form);
  if (!input) return "Start and end need a real date and time.";
  const parsed = EventInput.safeParse(input);
  if (parsed.success) return null;
  const issue = parsed.error.issues[0];
  const field = issue?.path.join(".") ?? "";
  return `${field ? `${field}: ` : ""}${issue?.message ?? "not valid"}`;
}
