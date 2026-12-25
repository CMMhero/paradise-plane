import { z } from "zod";
import { FINISHES, RARITIES } from "./cards.ts";
import { SpaceWorkYear } from "./space-api.ts";

/*
 * Plaza Wrapped: the year in review. The window, the stats payload (what the story shows and what
 * "Save my Wrapped" freezes) and the persona list. The server computes the stats
 * (`apps/server/src/modules/wrapped`); the story lives in `packages/plaza-ui/src/pages/wrapped`.
 */

/** Wrapped opens on 18 December, 00:00 Asia/Jakarta. */
export const WRAPPED_OPENS = { month: 12, day: 18 } as const;
/** Wrapped closes after 14 January, so the last open moment is 14 January 23:59:59 Asia/Jakarta. */
export const WRAPPED_CLOSES = { month: 1, day: 14 } as const;
/** The first year that has a Wrapped (and a Player of the Year). */
export const FIRST_WRAPPED_YEAR = 2026;

/** Jakarta is UTC+7 all year (no daylight saving), so window bounds are fixed instants. */
const OFFICE_OFFSET = "+07:00";
const jakartaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const pad = (n: number) => String(n).padStart(2, "0");

/** 18 December of `year`, 00:00 Jakarta. */
export const wrappedOpensAt = (year: number): Date =>
  new Date(`${year}-${pad(WRAPPED_OPENS.month)}-${pad(WRAPPED_OPENS.day)}T00:00:00${OFFICE_OFFSET}`);

/** 15 January of `year + 1`, 00:00 Jakarta: the first moment the window of `year` is shut. */
export const wrappedClosesAt = (year: number): Date =>
  new Date(`${year + 1}-${pad(WRAPPED_CLOSES.month)}-${pad(WRAPPED_CLOSES.day + 1)}T00:00:00${OFFICE_OFFSET}`);

/** 1 January of `year + 1`, 00:00 Jakarta: the moment `year` has ended. */
export const yearEndsAt = (year: number): Date => new Date(`${year + 1}-01-01T00:00:00${OFFICE_OFFSET}`);

export const WrappedWindow = z.object({
  /** True from 18 Dec through 14 Jan (Asia/Jakarta). */
  open: z.boolean(),
  /**
   * The year the window is about: while open, the year of the 31 December it surrounds (so 18 Dec
   * 2026 to 14 Jan 2027 is 2026). While shut, the next one to open.
   */
  year: z.int(),
  /** When the window of `year` opens and shuts (exclusive), ISO instants. */
  opens_at: z.iso.datetime({ offset: true }),
  closes_at: z.iso.datetime({ offset: true }),
  /** Whether `year` has ended (1 January 00:00 Jakarta has passed): its numbers are final. */
  year_ended: z.boolean(),
});
export type WrappedWindow = z.infer<typeof WrappedWindow>;

/**
 * Where `now` sits against the Wrapped calendar. 18 Dec 2026 00:00 to 31 Dec 2026 shows 2026,
 * 1 Jan to 14 Jan 2027 still shows 2026 (the year that just ended), and 15 Jan 2027 00:00 shuts
 * it until 18 Dec 2027 opens 2027.
 */
export function wrappedWindow(now: Date): WrappedWindow {
  const [y, m, d] = jakartaDate.format(now).split("-").map(Number) as [number, number, number];
  let year: number;
  if (m === 12 && d >= WRAPPED_OPENS.day) year = y;
  else if (m === 1 && d <= WRAPPED_CLOSES.day) year = y - 1;
  else year = y;
  const opens = wrappedOpensAt(year);
  const closes = wrappedClosesAt(year);
  const t = now.getTime();
  return {
    open: t >= opens.getTime() && t < closes.getTime(),
    year,
    opens_at: opens.toISOString(),
    closes_at: closes.toISOString(),
    year_ended: t >= yearEndsAt(year).getTime(),
  };
}

/** The personas, in the order the rules try them (first match wins; `fresh-start` always matches). */
export const PERSONA_IDS = [
  "streak-keeper",
  "gatekeeper",
  "heavy-lifter",
  "night-owl",
  "early-bird",
  "sprinter",
  "steady-hand",
  "closer",
  "voice-of-the-team",
  "collector",
  "badge-hunter",
  "puzzle-pro",
  "explorer",
  "all-rounder",
  "rising-star",
  "fresh-start",
] as const;
export const PersonaId = z.enum(PERSONA_IDS);
export type PersonaId = z.infer<typeof PersonaId>;

export const PERSONAS: Record<PersonaId, { title: string; emoji: string; blurb: string }> = {
  "streak-keeper": { title: "Streak Keeper", emoji: "🔥", blurb: "You showed up, day after day after day." },
  gatekeeper: {
    title: "Gatekeeper",
    emoji: "🛡️",
    blurb: "Nothing got through without your say-so. The team's quality bar.",
  },
  "heavy-lifter": { title: "Heavy Lifter", emoji: "🏋️", blurb: "You took the big ones. L and XL, no problem." },
  "night-owl": { title: "Night Owl", emoji: "🦉", blurb: "Your best work came after the lights went down." },
  "early-bird": { title: "Early Bird", emoji: "🌅", blurb: "Done before the first coffee went cold." },
  sprinter: { title: "Sprinter", emoji: "⚡", blurb: "When you go, you go: huge days, all at once." },
  "steady-hand": { title: "Steady Hand", emoji: "🎯", blurb: "On time, every time. Leads love you." },
  closer: { title: "Closer", emoji: "✅", blurb: "You don't leave things half done. Item after item, closed." },
  "voice-of-the-team": {
    title: "Voice of the Team",
    emoji: "💬",
    blurb: "Every thread had a comment from you. Nobody was left guessing.",
  },
  collector: { title: "Collector", emoji: "🃏", blurb: "Packs ripped, pockets filled. The book is your trophy." },
  "badge-hunter": {
    title: "Achievement Hunter",
    emoji: "🏅",
    blurb: "If there was an achievement, you went and got it.",
  },
  "puzzle-pro": { title: "Puzzle Pro", emoji: "🧩", blurb: "The daily games never stood a chance." },
  explorer: { title: "Explorer", emoji: "🧭", blurb: "Every room, every floor, every corner of the lobby." },
  "all-rounder": {
    title: "All-Rounder",
    emoji: "🌈",
    blurb: "Work, games, achievements: a bit of everything, all of it good.",
  },
  "rising-star": { title: "Rising Star", emoji: "🌱", blurb: "A strong start. Next year is yours." },
  "fresh-start": { title: "Fresh Start", emoji: "✨", blurb: "Your story at Paradise is just beginning." },
};

/** The same persona in a line that fits anybody's profile: `PERSONAS` blurbs talk to the person themselves. */
export const PERSONA_ABOUT: Record<PersonaId, string> = {
  "streak-keeper": "Shows up, day after day after day.",
  gatekeeper: "The quality bar: nothing gets through unchecked.",
  "heavy-lifter": "Takes the big ones. L and XL, no problem.",
  "night-owl": "Does the best work after the lights go down.",
  "early-bird": "Done before the first coffee goes cold.",
  sprinter: "Huge days, all at once.",
  "steady-hand": "On time, every time.",
  closer: "Nothing left half done. Item after item, closed.",
  "voice-of-the-team": "A comment on every thread. Nobody left guessing.",
  collector: "The card book keeps getting thicker.",
  "badge-hunter": "If there is a badge for it, it gets earned.",
  "puzzle-pro": "The daily games never stand a chance.",
  explorer: "Every room, every floor, every corner of the lobby.",
  "all-rounder": "Work, games, achievements: a bit of everything.",
  "rising-star": "A strong start, with more to come.",
  "fresh-start": "The story at Paradise is just beginning.",
};

/** The newest year whose Wrapped has opened (it may have shut again), or null before the first one ever. */
export function newestWrappedYear(now: Date): number | null {
  const { open, year } = wrappedWindow(now);
  const newest = open ? year : year - 1;
  return newest >= FIRST_WRAPPED_YEAR ? newest : null;
}

/** One year's Wrapped role on a profile. */
export const ProfileRole = z.object({
  year: z.int(),
  persona: PersonaId,
  /** What earns the role, from the rule that picked it. Never the person's own numbers. */
  why: z.string(),
});
export type ProfileRole = z.infer<typeof ProfileRole>;

/** The Wrapped roles on a profile: only years the person has watched, so nobody learns theirs from somebody else. */
export const ProfileWrapped = z.object({
  /** Newest year first; the first is the one the header shows. */
  roles: z.array(ProfileRole),
  /** To the owner only: the open Wrapped they have not watched yet, which will show their role. */
  pending: z.int().nullable(),
});
export type ProfileWrapped = z.infer<typeof ProfileWrapped>;

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Rarity = z.enum(RARITIES);
const Finish = z.enum(FINISHES);
const Flange = z.union([
  z.literal(150),
  z.literal(300),
  z.literal(600),
  z.literal(900),
  z.literal(1500),
  z.literal(2500),
]);

/** Version of the stats shape. A saved snapshot keeps the version it was saved with. */
export const WRAPPED_STATS_VERSION = 1;

/**
 * Everything one person's Wrapped shows for one year. Computed live while the window is open and
 * frozen as is by "Save my Wrapped". Every number is finite; a missing figure is null, never NaN.
 */
export const WrappedStats = z.object({
  v: z.literal(WRAPPED_STATS_VERSION),
  year: z.int(),
  generated_at: z.iso.datetime({ offset: true }),
  person: z.object({ sub: z.string(), name: z.string(), avatar_url: z.string().nullable() }),
  /** The year's level XP and where it came from (the same figures as the XP page). */
  xp: z.object({
    total: z.int().nonnegative(),
    work: z.int().nonnegative(),
    achievements: z.int().nonnegative(),
    games: z.int().nonnegative(),
    /** Found in packs. Added in 2.47. */
    packs: z.int().nonnegative().default(0),
    /** The first items of each week. Added in 2.48. */
    weekly: z.int().nonnegative().default(0),
  }),
  level: z.object({
    /** Level at the start of the year: levels start again on 1 January, so 1. */
    start: z.int().min(1),
    reached: z.int().min(1),
    /** 0 to 1 inside `reached`. */
    progress: z.number().min(0).max(1),
    /** The level reached the year before, null without any XP that year. */
    previous_year: z.int().min(1).nullable(),
  }),
  /** Level XP per calendar month, January first (12 entries). */
  months: z.array(z.object({ month: z.int().min(1).max(12), xp: z.int().nonnegative(), items: z.int().nonnegative() })),
  work: z.object({
    items: z.int().nonnegative(),
    heaviest: z.object({ name: z.string(), ref: z.string(), weight: z.int(), xp: z.int(), day: Day }).nullable(),
    /** Busiest month by level XP, 1 to 12; null without XP. */
    busiest_month: z.int().min(1).max(12).nullable(),
    /** Busiest weekday by items finished, 1 Monday to 7 Sunday; null without items. */
    busiest_weekday: z.int().min(1).max(7).nullable(),
    best_day: z.object({ day: Day, xp: z.int().positive() }).nullable(),
    /** On-time share of items that had a target date, 0 to 1; null when none had one. */
    on_time_rate: z.number().min(0).max(1).nullable(),
    /** Items that had a target date. */
    rated: z.int().nonnegative(),
    /** Items by size: weight 1, 2, 3, 5, 8. */
    by_weight: z.object({ xs: z.int(), s: z.int(), m: z.int(), l: z.int(), xl: z.int() }),
    /** Items finished 19:00 to 04:59 and 05:00 to 07:59 Jakarta. */
    night_items: z.int().nonnegative(),
    early_items: z.int().nonnegative(),
  }),
  streak: z.object({
    /** Longest run of counted office days inside the year. */
    longest: z.int().nonnegative(),
    days_active: z.int().nonnegative(),
    /** The run still going at the end of the year (or today, while the year runs). Added in 2.41; 0 in older snapshots. */
    current: z.int().nonnegative().default(0),
  }),
  /** The four quarters of the year (only those that have started). */
  quarters: z.array(
    z.object({
      season: z.string(),
      /** Rank on the people board; null without season XP. */
      rank: z.int().positive().nullable(),
      /** People ranked that season. */
      of: z.int().nonnegative(),
      flange_class: Flange,
      season_xp: z.int().nonnegative(),
    }),
  ),
  achievements: z.object({
    earned: z.int().nonnegative(),
    badges: z.array(z.object({ code: z.string(), tier: z.int(), name: z.string(), emoji: z.string() })),
    /** Share of active people holding it, 0 to 1. */
    rarest: z
      .object({ code: z.string(), tier: z.int(), name: z.string(), emoji: z.string(), share: z.number().min(0).max(1) })
      .nullable(),
    first: z.object({ name: z.string(), emoji: z.string(), at: z.iso.datetime({ offset: true }) }).nullable(),
    last: z.object({ name: z.string(), emoji: z.string(), at: z.iso.datetime({ offset: true }) }).nullable(),
  }),
  cards: z.object({
    packs_opened: z.int().nonnegative(),
    cards_pulled: z.int().nonnegative(),
    new_cards: z.int().nonnegative(),
    best_pull: z.object({ card_id: z.string(), rarity: Rarity, finish: Finish, serial: z.int().nullable() }).nullable(),
    /** Different cards held now over the series size, 0 to 1. */
    completion: z.number().min(0).max(1),
    trophies: z.array(z.object({ season: z.string(), kind: z.enum(["person", "division"]), place: z.int() })),
    /* Added in 2.41; every field below has a default so a snapshot saved before it still parses. */
    /** Different cards held now, and the size of the series (completion is their ratio). */
    owned_unique: z.int().nonnegative().default(0),
    series_size: z.int().nonnegative().default(0),
    /** The rarest card held now (any year); null with an empty book. */
    rarest_owned: z.object({ card_id: z.string(), rarity: Rarity }).nullable().default(null),
    /** The collection (category) most of the held cards belong to; null with an empty book. */
    favourite_collection: z
      .object({ id: z.string(), name: z.string(), count: z.int().positive() })
      .nullable()
      .default(null),
  }),
  games: z.object({
    won: z.int().nonnegative(),
    played: z.int().nonnegative(),
    /** Daily games by game id, best first. Added in 2.41. */
    by_game: z
      .array(z.object({ game: z.string(), won: z.int().nonnegative(), played: z.int().nonnegative() }))
      .default([]),
  }),
  /** Lobby rooms and people first met this year; null where Plaza keeps nothing per year. */
  lobby: z.object({
    rooms: z.int().nonnegative(),
    people_met: z.int().nonnegative(),
    /* Added in 2.41, from `achievement_seen` rows first written this year. */
    /** Days (Jakarta) in the lobby or on the radio that left no other trace. */
    days_active: z.int().nonnegative().default(0),
    emotes_tried: z.int().nonnegative().default(0),
    stations: z.int().nonnegative().default(0),
    secrets: z.int().nonnegative().default(0),
    golf_rounds: z.int().nonnegative().default(0),
    golf_aces: z.int().nonnegative().default(0),
    golf_under_par_days: z.int().nonnegative().default(0),
    /** Plaza keeps these as running totals, not per year: they are all-time, so the story says "so far". */
    all_time: z
      .object({
        lobby_minutes: z.int().nonnegative(),
        radio_minutes: z.int().nonnegative(),
        emotes: z.int().nonnegative(),
        chats: z.int().nonnegative(),
      })
      .default({ lobby_minutes: 0, radio_minutes: 0, emotes: 0, chats: 0 }),
  }),
  /** Focus timer blocks finished and attended this year. Added in 2.41. */
  focus: z.object({ blocks: z.int().nonnegative(), minutes: z.int().nonnegative() }).default({ blocks: 0, minutes: 0 }),
  /** Photo studio photos taken this year. Added in 2.41. */
  photos: z.object({ taken: z.int().nonnegative() }).default({ taken: 0 }),
  /**
   * This person's work in Space for the year (division, department, items, status, approvals,
   * rhythm). Null when Space was unreachable or the snapshot predates 2.41; the work slides are
   * skipped then.
   */
  space_work: SpaceWorkYear.nullable().default(null),
  /** "Top N%" among people with level XP this year; null with no XP or too few people to say. */
  percentile: z.object({ top: z.int().min(1).max(100), of: z.int().positive() }).nullable(),
  persona: PersonaId,
  /**
   * No longer shown: Wrapped is about the person, not the leaderboard's #1. New stats send it empty;
   * snapshots saved before 2.45 may still hold winners. Kept so older bundles can read new stats.
   */
  player_of_year: z.object({
    is_winner: z.boolean(),
    winners: z.array(z.object({ sub: z.string(), name: z.string(), avatar_url: z.string().nullable(), xp: z.int() })),
  }),
});
export type WrappedStats = z.infer<typeof WrappedStats>;

/** `GET /api/wrapped/me?year=&as=`. */
export const WrappedMe = z.object({
  window: WrappedWindow,
  year: z.int(),
  /**
   * `saved`: the person's frozen snapshot. `live`: computed now, inside the window. `preview`: an
   * admin looking outside the window or as someone else (read-only). `closed`: nothing to show.
   */
  source: z.enum(["saved", "live", "preview", "closed"]),
  stats: WrappedStats.nullable(),
  saved_at: z.iso.datetime({ offset: true }).nullable(),
  /** Whether "Save my Wrapped" is allowed now (own, live, not saved yet). */
  can_save: z.boolean(),
});
export type WrappedMe = z.infer<typeof WrappedMe>;

export const SavedWrapped = z.object({
  year: z.int(),
  saved_at: z.iso.datetime({ offset: true }),
  persona: PersonaId,
  level: z.int(),
  xp: z.int(),
});
export type SavedWrapped = z.infer<typeof SavedWrapped>;

/** `GET /api/wrapped/status`: cheap, for the banner and the entry card. */
export const WrappedStatus = z.object({
  window: WrappedWindow,
  saved: z.array(SavedWrapped),
  /** Whether the person watched (or saved) the Wrapped of `window.year` to the end. */
  watched: z.boolean(),
  /** Years this person was Player of the Year (awarded once the year ended). */
  player_of_year: z.array(z.int()),
});
export type WrappedStatus = z.infer<typeof WrappedStatus>;

/** `POST /api/wrapped/me/save`. */
export const SaveWrapped = z.object({ year: z.int() });
export type SaveWrapped = z.infer<typeof SaveWrapped>;

/** `POST /api/wrapped/me/watched`: the person reached the last slide. */
export const WatchedWrapped = z.object({ year: z.int() });
export type WatchedWrapped = z.infer<typeof WatchedWrapped>;

/** What the Plaza home page shows for Wrapped. */
export type WrappedHomeMode = "modal" | "banner" | "none";

/**
 * The home page's Wrapped rule. While the window is open: the welcome overlay until the person has
 * watched it (or saved it), unless they pressed "Later" in this browser session, in which case the
 * replay banner shows instead; once watched, the small replay banner for the rest of the window.
 * Outside the window: nothing (saved ones replay from the Collection and the profile).
 */
export function wrappedHomeMode(input: {
  windowOpen: boolean;
  watched: boolean;
  dismissedThisSession: boolean;
}): WrappedHomeMode {
  if (!input.windowOpen) return "none";
  if (input.watched || input.dismissedThisSession) return "banner";
  return "modal";
}

/** `GET|POST /api/wrapped/admin/player-of-year?year=`: the winners (dry run) or what the award wrote. */
export const PlayerOfYearRun = z.object({
  year: z.int(),
  ended: z.boolean(),
  winners: z.array(z.object({ sub: z.string(), name: z.string(), xp: z.int() })),
  written: z.int().nonnegative(),
});
export type PlayerOfYearRun = z.infer<typeof PlayerOfYearRun>;
