import { z } from "zod";

/**
 * Seasonal themes: which holiday the lobby (and the Display accent) dresses up for on a given day.
 * Pure calendar code, no clock of its own: callers pass the date. Days are calendar days in
 * Asia/Jakarta unless a caller passes another zone.
 *
 * Moving dates come from tables, not from a live computation, so the server and every client agree
 * and a test can pin them. Sources (see docs/seasons.md):
 *
 * - Idulfitri, Iduladha, Waisak and Imlek in 2026 and 2027: the SKB 3 Menteri on national holidays
 *   (the same dates as the `office_holiday` seed in migration 0007).
 * - Idulfitri and Iduladha in 2028-2035 and every 1 Ramadan: the Umm al-Qura calendar (ICU's
 *   `islamic-umalqura`). Indonesia's sidang isbat can land a day later; every window spans several
 *   days and admins can force a season, so a one-day miss only shifts the edge.
 * - Imlek in 2028-2035: the published Chinese calendar (Hong Kong Observatory tables).
 * - Easter: the Gregorian computus (Meeus/Jones/Butcher), checked against the SKB for 2026-2027.
 */

export const SEASON_IDS = [
  "lebaran",
  "iduladha",
  "imlek",
  "christmas",
  "new-year",
  "merdeka",
  "easter",
  "waisak",
  "kartini",
  "valentine",
  "halloween",
  "ramadan",
] as const;
export const SeasonId = z.enum(SEASON_IDS);
export type SeasonId = z.infer<typeof SeasonId>;

/** Earlier wins when two windows overlap (Imlek over Valentine, Lebaran over Christmas in 2033). */
export const SEASON_PRIORITY: readonly SeasonId[] = SEASON_IDS;

export type SeasonInfo = {
  id: SeasonId;
  name: string;
  /** Shown once per season per person in the lobby. */
  greeting: string;
  emoji: string;
  /** Accent for the Display and the greeting banner. */
  accent: string;
};

export const SEASONS: Readonly<Record<SeasonId, SeasonInfo>> = {
  lebaran: {
    id: "lebaran",
    name: "Idulfitri",
    greeting: "Selamat Hari Raya Idulfitri! Mohon maaf lahir dan batin.",
    emoji: "🌙",
    accent: "#1f8a5b",
  },
  iduladha: {
    id: "iduladha",
    name: "Iduladha",
    greeting: "Selamat Hari Raya Iduladha!",
    emoji: "🕌",
    accent: "#2a7f62",
  },
  imlek: {
    id: "imlek",
    name: "Imlek",
    greeting: "Gong Xi Fa Cai! Selamat Tahun Baru Imlek.",
    emoji: "🧧",
    accent: "#c8102e",
  },
  christmas: {
    id: "christmas",
    name: "Natal",
    greeting: "Selamat Natal! Merry Christmas.",
    emoji: "🎄",
    accent: "#c0392b",
  },
  "new-year": {
    id: "new-year",
    name: "Tahun Baru",
    greeting: "Selamat Tahun Baru!",
    emoji: "🎆",
    accent: "#d4a017",
  },
  merdeka: {
    id: "merdeka",
    name: "HUT RI",
    greeting: "Dirgahayu Republik Indonesia! Merdeka!",
    emoji: "🇮🇩",
    accent: "#ce1126",
  },
  easter: {
    id: "easter",
    name: "Paskah",
    greeting: "Selamat Paskah!",
    emoji: "🐣",
    accent: "#8e6cc9",
  },
  waisak: {
    id: "waisak",
    name: "Waisak",
    greeting: "Selamat Hari Raya Waisak.",
    emoji: "🪷",
    accent: "#e0a526",
  },
  kartini: {
    id: "kartini",
    name: "Hari Kartini",
    greeting: "Selamat Hari Kartini!",
    emoji: "🌺",
    accent: "#b5487a",
  },
  valentine: {
    id: "valentine",
    name: "Valentine",
    greeting: "Happy Valentine's Day!",
    emoji: "💝",
    accent: "#e0457b",
  },
  halloween: {
    id: "halloween",
    name: "Halloween",
    greeting: "Happy Halloween!",
    emoji: "🎃",
    accent: "#e8731c",
  },
  ramadan: {
    id: "ramadan",
    name: "Ramadan",
    greeting: "Marhaban ya Ramadan. Selamat menunaikan ibadah puasa.",
    emoji: "🏮",
    accent: "#2c6e8f",
  },
};

/** A calendar day, `YYYY-MM-DD`. */
type Ymd = string;

/**
 * 1 Syawal (Idulfitri). 2026-2027: SKB 3 Menteri. 2028-2035: Umm al-Qura.
 * Keyed by Gregorian year; 2033 has two (1454 H in January, 1455 H in December).
 */
export const IDULFITRI: readonly Ymd[] = [
  "2026-03-21",
  "2027-03-10",
  "2028-02-26",
  "2029-02-14",
  "2030-02-04",
  "2031-01-24",
  "2032-01-14",
  "2033-01-03",
  "2033-12-23",
  "2034-12-12",
  "2035-12-01",
];

/** 10 Zulhijah (Iduladha). 2026-2027: SKB 3 Menteri. 2028-2035: Umm al-Qura. */
export const IDULADHA: readonly Ymd[] = [
  "2026-05-27",
  "2027-05-17",
  "2028-05-05",
  "2029-04-24",
  "2030-04-13",
  "2031-04-02",
  "2032-03-22",
  "2033-03-12",
  "2034-03-01",
  "2035-02-19",
];

/** 1 Ramadan, Umm al-Qura. 2030 has two (1451 H in January, 1452 H in December). */
export const RAMADAN_START: readonly Ymd[] = [
  "2026-02-18",
  "2027-02-08",
  "2028-01-28",
  "2029-01-16",
  "2030-01-05",
  "2030-12-26",
  "2031-12-16",
  "2032-12-04",
  "2033-11-23",
  "2034-11-12",
  "2035-11-01",
];

/** Tahun Baru Imlek. 2026-2027: SKB 3 Menteri. 2028-2035: Hong Kong Observatory. */
export const IMLEK: readonly Ymd[] = [
  "2026-02-17",
  "2027-02-06",
  "2028-01-26",
  "2029-02-13",
  "2030-02-03",
  "2031-01-23",
  "2032-02-11",
  "2033-01-31",
  "2034-02-19",
  "2035-02-08",
];

/** Hari Raya Waisak, SKB 3 Menteri only: no season in years the SKB has not published yet. */
export const WAISAK: readonly Ymd[] = ["2026-05-31", "2027-05-20"];

/** The first and last year the moving tables cover. */
export const SEASON_TABLE_YEARS = { from: 2026, to: 2035 } as const;

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 for a `YYYY-MM-DD`. */
function dayNumber(ymd: Ymd): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

function ymdOf(day: number): Ymd {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();

/** The calendar day of `date` in `timeZone`, `YYYY-MM-DD`. */
export function localDay(date: Date, timeZone = "Asia/Jakarta"): Ymd {
  let fmt = fmtCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    fmtCache.set(timeZone, fmt);
  }
  return fmt.format(date);
}

/** Easter Sunday of `year` (Gregorian computus, Meeus/Jones/Butcher). */
export function easterSunday(year: number): Ymd {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** One active window. `start` and `end` are inclusive calendar days. */
export const ActiveSeason = z.object({
  id: SeasonId,
  name: z.string(),
  start: z.string(),
  end: z.string(),
});
export type ActiveSeason = z.infer<typeof ActiveSeason>;

type Window = { id: SeasonId; start: number; end: number };

/** `anchor` plus `before` days ahead of it and `after` days past it. */
const around = (id: SeasonId, anchor: Ymd, before: number, after: number): Window => {
  const day = dayNumber(anchor);
  return { id, start: day - before, end: day + after };
};

const fixed = (id: SeasonId, year: number, from: string, to: string): Window => ({
  id,
  start: dayNumber(`${year}-${from}`),
  end: dayNumber(`${year}-${to}`),
});

/**
 * Every window that touches `year`. Windows (before the day / the day / after):
 *
 * | season | window |
 * | --- | --- |
 * | lebaran | 3 days before 1 Syawal to 7 after (cuti bersama and halalbihalal week) |
 * | iduladha | 3 before to 1 after |
 * | imlek | 7 before to 1 after |
 * | christmas | Dec 15 to Dec 26 |
 * | new-year | Dec 28 to Jan 3 |
 * | merdeka | Aug 10 to Aug 17 |
 * | easter | 3 before (Good Friday falls in it) to Easter Sunday |
 * | waisak | 2 before to the day |
 * | kartini | Apr 19 to Apr 21 |
 * | valentine | Feb 10 to Feb 14 |
 * | halloween | Oct 24 to Oct 31 |
 * | ramadan | 1 Ramadan to the day before the Lebaran window, the lantern lead-up |
 */
function windowsOf(year: number): Window[] {
  const inYear = (list: readonly Ymd[]) => list.filter((ymd) => Math.abs(Number(ymd.slice(0, 4)) - year) <= 1);
  const windows: Window[] = [
    fixed("christmas", year, "12-15", "12-26"),
    // One window across the turn of the year, so its start (and the greeting key) stays the same.
    { id: "new-year", start: dayNumber(`${year - 1}-12-28`), end: dayNumber(`${year}-01-03`) },
    { id: "new-year", start: dayNumber(`${year}-12-28`), end: dayNumber(`${year + 1}-01-03`) },
    fixed("merdeka", year, "08-10", "08-17"),
    fixed("kartini", year, "04-19", "04-21"),
    fixed("valentine", year, "02-10", "02-14"),
    fixed("halloween", year, "10-24", "10-31"),
    around("easter", easterSunday(year), 3, 0),
  ];
  for (const ymd of inYear(IDULFITRI)) windows.push(around("lebaran", ymd, 3, 7));
  for (const ymd of inYear(IDULADHA)) windows.push(around("iduladha", ymd, 3, 1));
  for (const ymd of inYear(IMLEK)) windows.push(around("imlek", ymd, 7, 1));
  for (const ymd of inYear(WAISAK)) windows.push(around("waisak", ymd, 2, 0));
  for (const ymd of inYear(RAMADAN_START)) {
    const start = dayNumber(ymd);
    // Runs up to the Lebaran window that follows it (about 30 days later).
    const lebaran = IDULFITRI.map(dayNumber).find((day) => day > start && day - start < 40);
    windows.push({ id: "ramadan", start, end: (lebaran ?? start + 29) - 4 });
  }
  return windows;
}

/** Every season active on `date`, highest priority first. Usually zero or one. */
export function seasonsOn(date: Date, timeZone = "Asia/Jakarta"): ActiveSeason[] {
  const ymd = localDay(date, timeZone);
  const day = dayNumber(ymd);
  const year = Number(ymd.slice(0, 4));
  const seen = new Set<SeasonId>();
  return windowsOf(year)
    .filter((w) => w.start <= day && day <= w.end)
    .sort((a, b) => SEASON_PRIORITY.indexOf(a.id) - SEASON_PRIORITY.indexOf(b.id))
    .filter((w) => (seen.has(w.id) ? false : (seen.add(w.id), true)))
    .map((w) => ({ id: w.id, name: SEASONS[w.id].name, start: ymdOf(w.start), end: ymdOf(w.end) }));
}

/** The season the lobby wears on `date`, or null on an ordinary day. */
export function seasonFor(date: Date, timeZone = "Asia/Jakarta"): ActiveSeason | null {
  return seasonsOn(date, timeZone)[0] ?? null;
}

/** What an admin chose: follow the calendar, force one season, or no decor at all. */
export const SeasonMode = z.union([z.literal("auto"), z.literal("off"), SeasonId]);
export type SeasonMode = z.infer<typeof SeasonMode>;

/** The season everyone sees, as served with `/api/lobby/me` and `/api/seasons/current`. */
export const LobbySeason = z.object({
  id: SeasonId,
  name: z.string(),
  /** Inclusive calendar days; a forced season has no window and repeats today for both. */
  start: z.string(),
  end: z.string(),
  greeting: z.string(),
  accent: z.string(),
  emoji: z.string(),
  /** `forced` when an admin picked it, `auto` when the calendar did. */
  source: z.enum(["auto", "forced"]),
});
export type LobbySeason = z.infer<typeof LobbySeason>;

/** The admin setting with the season it results in today. */
export const SeasonSettings = z.object({
  mode: SeasonMode,
  current: LobbySeason.nullable(),
  /** What `auto` would pick today, so the admin sees it while forcing another. */
  calendar: LobbySeason.nullable(),
});
export type SeasonSettings = z.infer<typeof SeasonSettings>;

export const SeasonModeInput = z.object({ mode: SeasonMode });
export type SeasonModeInput = z.infer<typeof SeasonModeInput>;

const decorate = (season: ActiveSeason, source: LobbySeason["source"]): LobbySeason => ({
  ...season,
  greeting: SEASONS[season.id].greeting,
  accent: SEASONS[season.id].accent,
  emoji: SEASONS[season.id].emoji,
  source,
});

/** The calendar's pick for `date`, or null. */
export function calendarSeason(date: Date, timeZone = "Asia/Jakarta"): LobbySeason | null {
  const season = seasonFor(date, timeZone);
  return season ? decorate(season, "auto") : null;
}

/** The season everyone sees under admin `mode` on `date`. */
export function resolveSeason(mode: SeasonMode, date: Date, timeZone = "Asia/Jakarta"): LobbySeason | null {
  if (mode === "off") return null;
  if (mode === "auto") return calendarSeason(date, timeZone);
  // A forced season keeps its real window when it happens to be on; otherwise it is "today only".
  const real = seasonsOn(date, timeZone).find((season) => season.id === mode);
  const today = localDay(date, timeZone);
  return decorate(real ?? { id: mode, name: SEASONS[mode].name, start: today, end: today }, "forced");
}

/**
 * The key a client stores once it has shown a season's greeting, so each person sees it once per
 * season: the id plus the window start (a forced season keys on its id alone).
 */
export function seasonGreetingKey(season: Pick<LobbySeason, "id" | "start" | "source">): string {
  return season.source === "forced" ? `plaza.season.${season.id}` : `plaza.season.${season.id}.${season.start}`;
}

/**
 * Avatar parts tied to a season. Data only: the avatar code (customiser, figure drawing, part
 * availability) owns what happens with it.
 *
 * - `featured`: parts that exist today and suit the season; the customiser can highlight them.
 * - `exclusive`: parts made for the season. Everyone may pick them while it is on; outside it they
 *   open only at a high level (the `lobby-unlocks.ts` table), so they stay rare.
 *
 * Slots match `LobbyAvatar` fields (`hat`, `extra`, `aura`, `outfit`, `pet`).
 */
export type SeasonalPart = { slot: "hat" | "extra" | "aura" | "outfit" | "pet"; id: string };

export const SEASONAL_PARTS: Readonly<Record<SeasonId, { featured: SeasonalPart[]; exclusive: SeasonalPart[] }>> = {
  christmas: {
    featured: [
      { slot: "aura", id: "snow" },
      { slot: "extra", id: "scarf" },
      { slot: "outfit", id: "sweater" },
      { slot: "pet", id: "snowman" },
      { slot: "pet", id: "gingerbread" },
    ],
    exclusive: [
      { slot: "hat", id: "santa" },
      { slot: "hat", id: "reindeer" },
    ],
  },
  "new-year": {
    featured: [
      { slot: "hat", id: "party" },
      { slot: "aura", id: "sparkle" },
    ],
    exclusive: [{ slot: "hat", id: "glitter-tiara" }],
  },
  valentine: {
    featured: [{ slot: "aura", id: "hearts" }],
    exclusive: [{ slot: "hat", id: "heart-band" }],
  },
  imlek: {
    featured: [
      { slot: "pet", id: "barongsai" },
      { slot: "aura", id: "sparkle" },
    ],
    exclusive: [
      { slot: "hat", id: "imlek-cap" },
      { slot: "outfit", id: "cheongsam" },
    ],
  },
  ramadan: {
    featured: [{ slot: "aura", id: "glow" }],
    exclusive: [{ slot: "hat", id: "peci" }],
  },
  lebaran: {
    featured: [
      { slot: "outfit", id: "batik" },
      { slot: "aura", id: "glow" },
    ],
    exclusive: [
      { slot: "hat", id: "peci" },
      { slot: "outfit", id: "koko" },
    ],
  },
  iduladha: {
    featured: [{ slot: "outfit", id: "batik" }],
    exclusive: [{ slot: "hat", id: "peci" }],
  },
  easter: {
    featured: [{ slot: "hat", id: "flower" }],
    exclusive: [{ slot: "hat", id: "bunny-ears" }],
  },
  waisak: {
    featured: [{ slot: "aura", id: "glow" }],
    exclusive: [{ slot: "hat", id: "lotus" }],
  },
  kartini: {
    featured: [
      { slot: "hat", id: "flower" },
      { slot: "outfit", id: "batik" },
    ],
    exclusive: [{ slot: "outfit", id: "kebaya" }],
  },
  merdeka: {
    featured: [
      { slot: "pet", id: "ondel-ondel" },
      { slot: "hat", id: "headband" },
    ],
    exclusive: [{ slot: "hat", id: "merdeka-band" }],
  },
  halloween: {
    featured: [
      { slot: "hat", id: "wizard" },
      { slot: "extra", id: "cape" },
      { slot: "aura", id: "flames" },
      { slot: "pet", id: "pumpkin" },
      { slot: "pet", id: "bat" },
    ],
    exclusive: [
      { slot: "hat", id: "witch" },
      { slot: "hat", id: "pumpkin" },
    ],
  },
};

/** The part ids a season brings, featured and exclusive, as `slot:id`. Empty for no season. */
export function seasonalParts(season: SeasonId | null): string[] {
  if (!season) return [];
  const { featured, exclusive } = SEASONAL_PARTS[season];
  return [...featured, ...exclusive].map((part) => `${part.slot}:${part.id}`);
}
