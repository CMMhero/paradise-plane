import { z } from "zod";
import { Appearance } from "./appearance.ts";
import { BENTO_ROWS_MAX } from "./profile-bento.ts";
import { DEFAULT_PROFILE_THEME, hueColours, ProfileTheme } from "./profile-theme.ts";
import { FlangeClass, PinnedBadge } from "./public.ts";
import { OrgLevel } from "./space-api.ts";
import { ProfileWrapped } from "./wrapped.ts";

/**
 * Profiles (module M9). Every active member has a profile page, public by default at
 * `space.paradiseperkasa.com/<slug>` (and the older `/@<slug>`); the owner can make it colleagues
 * only. The slug is not picked: it is the member's Space display name (the short name Space shows
 * in brackets, e.g. `marvel`, not the full name), folded to `a-z0-9-`. Routes live under
 * `/api/profiles/` (signed in) and `/api/public/profiles/` (Contract 3, open).
 */

export const SLUG_MIN = 3;
export const SLUG_MAX = 30;
export const HEADLINE_MAX = 80;
export const BIO_MAX = 200;
export const LINKS_MAX = 8;
export const LINK_LABEL_MAX = 40;
export const LINK_URL_MAX = 300;
export const TAKEDOWN_REASON_MAX = 500;
/**
 * A slug someone gave up (their display name changed) stays theirs for this many days: nobody
 * else's page can take it. After that it is free again, but until someone takes it, it keeps
 * redirecting to the person's current page, so printed QR codes and old links keep working.
 */
export const OLD_SLUG_DAYS = 30;

/**
 * Words no slug may be, so no page poses as a department, the company or a Space route, and no
 * page shadows a path on Space's origin (`/<slug>` shares the root with Space). The server adds
 * the Space workspace slug and `PROFILE_RESERVED_HANDLES`.
 */
export const RESERVED_SLUGS: readonly string[] = [
  "about",
  "account",
  "accounts",
  "admin",
  "administrator",
  "api",
  "app",
  "assets",
  "audit",
  "auth",
  "billing",
  "ceo",
  "company",
  "contact",
  "create-workspace",
  "dashboard",
  "direksi",
  "edit",
  "favicon",
  "finance",
  "forgot-password",
  "god-mode",
  "godmode",
  "healthz",
  "help",
  "helpdesk",
  "hrd",
  "humas",
  "icons",
  "info",
  "installations",
  "invitations",
  "keuangan",
  "legal",
  "live",
  "login",
  "logout",
  "magic",
  "mod",
  "moderator",
  "new",
  "null",
  "oauth",
  "official",
  "onboarding",
  "paradise",
  "paradise-perkasa",
  "paradiseperkasa",
  "personalia",
  "plane-logos",
  "plaza",
  "postmaster",
  "profile",
  "profiles",
  "public",
  "register",
  "reset-password",
  "robots",
  "root",
  "rtc",
  "security",
  "set-password",
  "settings",
  "sign-in",
  "sign-up",
  "signin",
  "signup",
  "source",
  "space",
  "spaces",
  "staff",
  "static",
  "support",
  "system",
  "undefined",
  "uploads",
  "webmaster",
  "workspace",
  "workspace-invitations",
  "workspaces",
  "www",
];

export type SlugProblem = "length" | "characters" | "edges" | "separators" | "reserved";

/** Words no slug may contain anywhere, even with separators or lookalike characters. */
export const RESERVED_STEMS: readonly string[] = ["paradise", "admin", "support", "plaza", "space", "official"];

/**
 * A slug's skeleton for the reserved checks: separators dropped and simple lookalikes folded
 * (0 to o; 1, l and i to i), so `adm1n`, `p-l-a-z-a` and `0fficial` match what they imitate.
 */
export const slugSkeleton = (slug: string) =>
  slug.toLowerCase().replace(/[._-]/g, "").replace(/0/g, "o").replace(/[1l]/g, "i");

const RESERVED_SKELETONS = new Set(RESERVED_SLUGS.map(slugSkeleton));
const STEM_SKELETONS = RESERVED_STEMS.map(slugSkeleton);

/** True when `slug` is, or imitates, a reserved name. `extraReserved` comes from the server. */
export function isReservedSlug(slug: string, extraReserved: Iterable<string> = []): boolean {
  const skeleton = slugSkeleton(slug);
  if (RESERVED_SKELETONS.has(skeleton)) return true;
  if (STEM_SKELETONS.some((stem) => skeleton.includes(stem))) return true;
  for (const extra of extraReserved) if (slugSkeleton(extra) === skeleton) return true;
  return false;
}

/** What is wrong with `slug` as an address, or null. `extraReserved` comes from the server. */
export function slugProblem(slug: string, extraReserved: Iterable<string> = []): SlugProblem | null {
  if (slug.length < SLUG_MIN || slug.length > SLUG_MAX) return "length";
  if (!/^[a-z0-9-]+$/.test(slug)) return "characters";
  if (!/^[a-z0-9].*[a-z0-9]$/.test(slug)) return "edges";
  if (/--/.test(slug)) return "separators";
  if (isReservedSlug(slug, extraReserved)) return "reserved";
  return null;
}

/**
 * Could `path` (one segment, as typed) name a page at all? Cheap shape check for the routers,
 * before any database work. Dots and underscores are allowed so slugs picked under the old
 * handle rules (`rina.w`) still resolve and redirect.
 */
export const looksLikeSlug = (segment: string) =>
  segment.length >= SLUG_MIN && segment.length <= SLUG_MAX && /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/i.test(segment);

/**
 * A display name (or any text) folded to slug characters: accents dropped (`Zoë` to `zoe`),
 * lowercased, every run of other characters one dash, cut to `SLUG_MAX`, no dash at either end.
 * May come back too short or empty; `slugCandidates` skips those.
 */
export function slugBase(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");
}

/** `marvel`, `marvel-2`, `marvel-3`, ... each cut so the suffix fits `SLUG_MAX`. */
export function* numbered(base: string, upTo = 99): Generator<string> {
  yield base;
  for (let n = 2; n <= upTo; n++) {
    const suffix = `-${n}`;
    yield `${base.slice(0, SLUG_MAX - suffix.length).replace(/-+$/, "")}${suffix}`;
  }
}

/**
 * Every slug a member may get, best first, the same every time for the same inputs: the display
 * name, plain and then numbered. When the display name can't be a slug at all (too short, no Latin
 * letters, reserved or imitating a reserved word, so `admin` never becomes `admin-2`), or all 99
 * are taken, `fallback` stands in: the server's `member-<short hash of the sub>`. Never the email:
 * a slug is a public address, and part of an email address must not end up in one.
 * The caller takes the first one nobody else holds.
 */
export function* slugCandidates(
  person: { displayName: string },
  extraReserved: Iterable<string>,
  fallback: string,
): Generator<string> {
  const reserved = [...extraReserved];
  const base = slugBase(person.displayName);
  const roots = slugProblem(base, reserved) === null ? [base, fallback] : [fallback];
  for (const root of roots) for (const slug of numbered(root)) if (slugProblem(slug, reserved) === null) yield slug;
}

// Letters, marks, numbers, punctuation, symbols and spaces; no control or format characters
// (bidi overrides, zero-width joiners used to spoof), except newlines in the bio.
const PLAIN_LINE = /^[^\p{Cc}\p{Cf}\p{Co}\p{Cn}\u2028\u2029]*$/u;
/** PLAIN_LINE that also allows newlines, checked without an alternation that could backtrack. */
const isPlainText = (value: string) => PLAIN_LINE.test(value.replaceAll("\n", ""));

const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters.`)
    .regex(PLAIN_LINE, "Contains characters that are not allowed.");

/**
 * A link a visitor may follow: `http:` or `https:` only (never `javascript:`, `data:` or the
 * like), no user name or password, a real host name. Stored as the parsed, normalised URL.
 */
export const SafeUrl = z
  .string()
  .trim()
  .min(1, "Add an address.")
  .max(LINK_URL_MAX, `At most ${LINK_URL_MAX} characters.`)
  .transform((value, ctx) => {
    const problem = (message: string) => {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    if (/[\s\p{Cc}\p{Cf}]/u.test(value)) return problem("An address can't contain spaces or control characters.");
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return problem("Not a web address. Start it with https://");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return problem("Only http and https links are allowed.");
    if (url.username || url.password) return problem("Links can't carry a user name or password.");
    if (!/^[a-z0-9.-]+\.[a-z0-9-]{2,}$|^\[[0-9a-f:.]+\]$/i.test(url.hostname)) return problem("Not a web address.");
    if (url.href.length > LINK_URL_MAX) return problem(`At most ${LINK_URL_MAX} characters.`);
    return url.href;
  });

export const ProfileLink = z.object({
  label: line(LINK_LABEL_MAX).min(1, "Give the link a label."),
  url: SafeUrl,
});
export type ProfileLink = z.infer<typeof ProfileLink>;

/** Accent colours by name. The public page picks its colours from this table, never from user text. */
export const PROFILE_ACCENTS = {
  merah: { label: "Red", color: "#c8101e", soft: "#fde8e9" },
  hijau: { label: "Green", color: "#1f7a4d", soft: "#dff3e7" },
  biru: { label: "Blue", color: "#1f62c4", soft: "#dcecfa" },
  ungu: { label: "Purple", color: "#7343a3", soft: "#efe5f8" },
  oranye: { label: "Orange", color: "#b4520f", soft: "#fbe9da" },
  grafit: { label: "Graphite", color: "#2b2727", soft: "#ecebeb" },
  /** Any hue: the colour comes from `theme.hue` (`hueColours`); this entry is the fallback without one. */
  kustom: { label: "Custom", color: "#c8101e", soft: "#fde8e9" },
} as const;
export const ProfileAccent = z.enum(Object.keys(PROFILE_ACCENTS) as [keyof typeof PROFILE_ACCENTS]);
export type ProfileAccent = z.infer<typeof ProfileAccent>;

/** The accent's colours: the table entry, or the custom hue for `kustom`. Unknown values fall back to red. */
export function accentColours(accent: string, hue: number | null | undefined): { color: string; soft: string } {
  if (accent === "kustom" && typeof hue === "number") return hueColours(hue);
  const entry = PROFILE_ACCENTS[accent as ProfileAccent] ?? PROFILE_ACCENTS.merah;
  return { color: entry.color, soft: entry.soft };
}

export const ProfileLayout = z.enum(["card", "minimal", "bold"]);
export type ProfileLayout = z.infer<typeof ProfileLayout>;

/**
 * The blocks a profile shows, below the name and bio. `badges` was renamed `achievements` (2.41):
 * a stored or sent `badges` reads as `achievements` (`ProfileBlock`), so saved pages keep their
 * choice, width and place.
 */
export const ProfileBlockKey = z.enum([
  "avatar",
  "streak",
  "xp",
  "level",
  "cards_owned",
  "achievements",
  "collection",
  "trophies",
  "recent",
  "seasons",
  "heatmap",
  "about",
  "links",
  "department",
  "email",
]);
export type ProfileBlockKey = z.infer<typeof ProfileBlockKey>;

/** Block keys that were renamed, old to new. Applied wherever blocks are read. */
export const RENAMED_BLOCKS: Readonly<Record<string, ProfileBlockKey>> = { badges: "achievements" };

/**
 * Block keys that are gone: `cards`, the card showcase (2.48; the showcase of rare things has the cards). Stored pages,
 * older browsers and older servers still hold or send them, so they are dropped wherever blocks are read, never refused.
 */
export const REMOVED_BLOCKS: readonly string[] = ["cards"];

const isRemoved = (block: unknown) =>
  typeof block === "object" && block !== null && REMOVED_BLOCKS.includes((block as { key?: string }).key ?? "");
/** A list of blocks read without the removed ones; the others keep their order and sizes. */
const withoutRemoved = <T extends z.ZodType>(list: T) =>
  z.preprocess((blocks) => (Array.isArray(blocks) ? blocks.filter((block) => !isRemoved(block)) : blocks), list);

export const PROFILE_BLOCK_LABEL: Record<ProfileBlockKey, string> = {
  avatar: "Profile picture",
  streak: "Work-day streak",
  xp: "Season XP and flange class",
  level: "Level and XP progress",
  cards_owned: "Cards owned",
  achievements: "Achievements",
  collection: "Collection progress",
  trophies: "Trophy shelf",
  recent: "Recent unlocks",
  seasons: "Season history",
  heatmap: "Finished-work heatmap",
  about: "About (bio as a card)",
  links: "Links",
  department: "Division and department",
  email: "Email",
};

/** Blocks that are not cards of their own: they are part of the header (photo, email, placement). */
export const HEADER_BLOCKS: readonly ProfileBlockKey[] = ["avatar", "email", "department"];

/** Blocks that are cards in the bento grid (the rest sit in the header). */
export const CARD_BLOCKS = [
  "streak",
  "xp",
  "level",
  "cards_owned",
  "achievements",
  "collection",
  "trophies",
  "recent",
  "seasons",
  "heatmap",
  "about",
  "links",
] as const satisfies readonly ProfileBlockKey[];

/**
 * Display order, and `on` for whether the block shows on the public page. The internal page
 * shows every block in this order. Department and email are off by default: division internals
 * and the address stay inside Space unless the owner opts in. The photo is on for a new page; a
 * page saved before the photo existed keeps it off until the owner turns it on. Links are on: they
 * were always public before they became a block. Blocks added later (level, collection, trophies
 * and the rest) are on for a new page and off on the public page of one saved before them.
 *
 * `w` is a card's width in columns of the 4-column bento and `h` its height in bento rows
 * (`SECTION_SPANS` sets each card's ranges; missing means the card's usual size, so a page saved
 * before 2.41.4 had no `h` and keeps working). Header blocks ignore both.
 */
export const ProfileBlock = z.object({
  key: z.preprocess((key) => (typeof key === "string" ? (RENAMED_BLOCKS[key] ?? key) : key), ProfileBlockKey),
  on: z.boolean(),
  w: z.int().min(1).max(4).optional(),
  h: z.int().min(1).max(BENTO_ROWS_MAX).optional(),
});
export type ProfileBlock = z.infer<typeof ProfileBlock>;

export const DEFAULT_PROFILE_BLOCKS: readonly ProfileBlock[] = [
  { key: "avatar", on: true },
  { key: "streak", on: true },
  { key: "xp", on: true },
  { key: "level", on: true },
  { key: "cards_owned", on: true },
  { key: "achievements", on: true },
  { key: "collection", on: true },
  { key: "trophies", on: true },
  { key: "recent", on: true },
  { key: "seasons", on: true },
  { key: "heatmap", on: false },
  { key: "about", on: true },
  { key: "links", on: true },
  { key: "department", on: false },
  { key: "email", on: false },
];

/** The default order before 2.41, when a profile had eight blocks. A page still in it never chose an order. */
const LEGACY_ORDER = ["avatar", "achievements", "streak", "xp", "heatmap", "links", "department", "email"];
/** Blocks every page saved before 2.41 already had; the rest are new to such a page. */
const LEGACY_KEYS = new Set<string>([...LEGACY_ORDER, "badges"]);

/** Each block at most once, in the order the owner chose. Missing ones are added back with their defaults. */
export const ProfileBlocks = withoutRemoved(
  z
    .array(ProfileBlock)
    .max(ProfileBlockKey.options.length)
    .refine((blocks) => new Set(blocks.map((block) => block.key)).size === blocks.length, {
      message: "Each block must appear once.",
    }),
);

/**
 * Blocks as stored, made whole: renamed keys read as their new name, unknown keys dropped, missing
 * ones put back with their defaults. A missing block goes right after the last stored block that
 * comes before it in `DEFAULT_PROFILE_BLOCKS`, so new blocks land beside their kin instead of at the bottom. A page
 * still in the old default order (the owner never moved a block) gets the new default order, with
 * every switch and width it had.
 */
export function normalizeBlocks(stored: readonly unknown[] | null | undefined): ProfileBlock[] {
  const seen = new Set<ProfileBlockKey>();
  const blocks: ProfileBlock[] = [];
  for (const raw of stored ?? []) {
    const parsed = ProfileBlock.safeParse(raw);
    if (!parsed.success || seen.has(parsed.data.key)) continue;
    seen.add(parsed.data.key);
    const { w, h, ...rest } = parsed.data;
    blocks.push({ ...rest, ...(w === undefined ? {} : { w }), ...(h === undefined ? {} : { h }) });
  }
  // A page that already had blocks before the photo existed must not start showing one, and a page
  // saved before the newer blocks existed must not publish them until the owner switches them on.
  const legacy = blocks.length > 0;
  const fresh = (block: ProfileBlock): ProfileBlock =>
    legacy && (block.key === "avatar" || !LEGACY_KEYS.has(block.key)) ? { ...block, on: false } : { ...block };
  const storedOrder = blocks.map((block) => block.key);
  const untouched =
    blocks.length >= 6 && storedOrder.join() === LEGACY_ORDER.filter((key) => seen.has(key as ProfileBlockKey)).join();
  if (untouched) {
    const own = new Map(blocks.map((block) => [block.key, block]));
    return DEFAULT_PROFILE_BLOCKS.map((block) => own.get(block.key) ?? fresh(block));
  }
  DEFAULT_PROFILE_BLOCKS.forEach((block, index) => {
    if (seen.has(block.key)) return;
    let at = 0;
    for (const other of DEFAULT_PROFILE_BLOCKS.slice(0, index))
      if (seen.has(other.key)) at = Math.max(at, blocks.findIndex((placed) => placed.key === other.key) + 1);
    blocks.splice(at, 0, fresh(block));
    seen.add(block.key);
  });
  return blocks;
}

/** `PUT /api/profiles/me`: everything but the address, publishing and pinned badges. */
export const ProfileSettings = z.object({
  headline: line(HEADLINE_MAX),
  bio: z
    .string()
    .overwrite((bio) => bio.replace(/\r\n?/g, "\n"))
    .trim()
    .max(BIO_MAX, `At most ${BIO_MAX} characters.`)
    .refine(isPlainText, "Contains characters that are not allowed.")
    .refine((bio) => !/\n{3,}/.test(bio), "At most one blank line in a row."),
  links: z.array(ProfileLink).max(LINKS_MAX, `At most ${LINKS_MAX} links.`),
  accent: ProfileAccent,
  layout: ProfileLayout,
  blocks: ProfileBlocks,
  /** Let search engines index the public page. Off by default (`noindex`). */
  indexable: z.boolean(),
  /** Banner, custom accent hue and card surface. Missing (an older editor) keeps the defaults. */
  theme: ProfileTheme.default(DEFAULT_PROFILE_THEME),
  /**
   * The owner's current Space look (`appearance.ts`), sent by the browser on every save and
   * publish. The public page wears it for every visitor. Missing keeps what is stored.
   */
  appearance: Appearance.nullish().catch(undefined),
});
export type ProfileSettings = z.infer<typeof ProfileSettings>;

/** `POST /api/profiles/<sub>/takedown` (admins). The reason is sent to the owner and kept in the audit log. */
export const Takedown = z.object({
  reason: z.string().trim().min(5, "Say why, in a few words.").max(TAKEDOWN_REASON_MAX).refine(isPlainText),
});

/** Set when a Super Admin unpublished the page. The owner can't publish again until an admin allows it. */
export const ProfileHold = z.object({
  reason: z.string(),
  by: z.string(),
  at: z.iso.datetime({ offset: true }),
});
export type ProfileHold = z.infer<typeof ProfileHold>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Block contents. The public API sends only the blocks switched on; the internal one sends all. */
export const ProfileBlockData = z.discriminatedUnion("key", [
  /** The Space photo, already checked to come from Space's own origin; null when there is none. */
  z.object({ key: z.literal("avatar"), url: z.string().nullable() }),
  /**
   * Every badge held, one per achievement at its best tier (`held`, catalog order), and the pins
   * that go first. `total` is how many fixed achievements exist, for "12 of 80".
   */
  z.object({
    key: z.literal("achievements"),
    pinned: z.array(PinnedBadge),
    held: z.array(PinnedBadge),
    total: z.int().nonnegative().optional(),
  }),
  z.object({ key: z.literal("streak"), current: z.int().nonnegative(), best: z.int().nonnegative() }),
  z.object({
    key: z.literal("xp"),
    /** The season id (`2026-Q4`). */
    season: z.string(),
    season_xp: z.int(),
    flange_class: FlangeClass,
    /** Plaza level and the level XP (work + achievements + games) behind it. Missing from older servers. */
    level: z.int().min(1).optional(),
    level_xp: z.int().nonnegative().optional(),
  }),
  /** The Plaza level this calendar year and how far into it: `level_at` to `next_at` (null at the top). */
  z.object({
    key: z.literal("level"),
    level: z.int().min(1),
    xp: z.int().nonnegative(),
    level_at: z.int().nonnegative(),
    next_at: z.int().positive().nullable(),
  }),
  /** Different cards in the book of the released series, and pockets (card and finish) filled. */
  z.object({
    key: z.literal("cards_owned"),
    unique: z.int().nonnegative(),
    total: z.int().nonnegative(),
    slots: z.int().nonnegative(),
    slot_total: z.int().nonnegative(),
  }),
  /** Collection completion per part, as the Collection page counts it. */
  z.object({
    key: z.literal("collection"),
    parts: z.array(
      z.object({
        id: z.enum(["cards", "styles", "looks", "achievements"]),
        owned: z.int().nonnegative(),
        total: z.int().nonnegative(),
      }),
    ),
    trophies: z.int().nonnegative(),
    /** The lobby pet they walk with, as words (`Cat`); null without one. */
    pet: z.string().nullable(),
  }),
  /** Season trophies (podium places), newest season first. */
  z.object({
    key: z.literal("trophies"),
    trophies: z.array(
      z.object({
        season: z.string(),
        kind: z.enum(["person", "division"]),
        place: z.int().positive(),
        /** The division a division trophy went to. */
        division: z.string().nullable(),
      }),
    ),
  }),
  /** The newest badges earned, newest first. */
  z.object({
    key: z.literal("recent"),
    items: z.array(PinnedBadge.extend({ awarded_at: z.iso.datetime({ offset: true }) })),
  }),
  /** Season XP and final rank per season, newest first (the current season is still running). */
  z.object({
    key: z.literal("seasons"),
    current: z.string(),
    rows: z.array(z.object({ season: z.string(), xp: z.int(), rank: z.int().positive().nullable() })),
  }),
  /** The bio as a card; the bio then leaves the header. */
  z.object({ key: z.literal("about") }),
  z.object({
    key: z.literal("heatmap"),
    today: isoDate,
    /** Items finished plus items moved forward with a comment, per day, Monday first. */
    days: z.array(z.object({ date: isoDate, count: z.int().nonnegative() })),
  }),
  z.object({
    key: z.literal("department"),
    division: z.object({ name: z.string(), emoji: z.string().nullable() }).nullable(),
    departments: z.array(z.string()),
  }),
  z.object({ key: z.literal("email"), address: z.string() }),
  /** The links themselves are `links` on the profile; this block only places their card. */
  z.object({ key: z.literal("links") }),
]);
export type ProfileBlockData = z.infer<typeof ProfileBlockData>;

/** At most this many entries in the recent unlocks and season history blocks. */
export const PROFILE_RECENT_MAX = 5;

const ProfileFace = z.object({
  /** The address: the Space display name as a slug (`marvel`). Null until the server assigned one. */
  slug: z.string().nullable(),
  /** The full name from Space. */
  name: z.string(),
  /** The Space display name (`marvel`): the styled name on the card. Missing from older servers. */
  display_name: z.string().optional(),
  headline: z.string(),
  bio: z.string(),
  links: z.array(ProfileLink),
  accent: ProfileAccent,
  layout: ProfileLayout,
  theme: ProfileTheme,
  /**
   * The Space cover photo, checked to come from a trusted origin. The public page gets it only when
   * the banner shows it; the internal page always (the card model decides what is drawn).
   */
  cover_url: z.string().nullable(),
  /**
   * Favicon per link host (`iconHostOf`), as a path on Plaza's own origin, for the hosts whose icon
   * the server has cached. A host missing here shows the generic link icon.
   */
  link_icons: z.record(z.string(), z.string()),
  /**
   * The Wrapped roles this viewer may see. Missing: none, hidden by the owner, or an older server. A role this
   * build does not know drops the roles, never the profile.
   */
  wrapped: ProfileWrapped.optional().catch(undefined),
});

/**
 * Contract 3: `GET /api/public/profiles/@<slug>`. Only what the owner switched on (the photo
 * is `avatar_url`, not a block); no email,
 * no sub, nothing about the account. 404 when unpublished, unknown or the account is inactive.
 */
export const PublicProfile = ProfileFace.extend({
  slug: z.string(),
  url: z.url(),
  indexable: z.boolean(),
  /** The switched-on blocks in the owner's order, each card with the owner's bento width and height. */
  blocks: withoutRemoved(
    z.array(z.intersection(ProfileBlockData, z.object({ w: z.int().optional(), h: z.int().optional() }))),
  ),
  /** The Space photo, only while the owner switched it on (and only from Space's own origin). */
  avatar_url: z.string().optional(),
  /** The owner's Space look, so every visitor sees the page as the owner's Space looks. */
  appearance: Appearance.optional(),
});
export type PublicProfile = z.infer<typeof PublicProfile>;

/** God Mode level names as the card words them. */
export const ORG_LEVEL_LABEL: Record<OrgLevel, string> = {
  staff: "Staff",
  leader: "Leader",
  supervisor: "Supervisor",
  assistant_manager: "Assistant Manager",
  manager: "Manager",
  branch_manager: "Branch Manager",
  secretary: "Secretary",
  director: "Director",
};

/** `GET /api/profiles/<sub or slug>`: a colleague's internal page, every block with its public switch. */
export const ProfileView = ProfileFace.extend({
  sub: z.string(),
  /** From Space, never edited here. Internal only: the public page shows initials. */
  avatar_url: z.string().nullable(),
  /** Highest God Mode level, from Space. Internal only. */
  level: OrgLevel.nullable(),
  is_self: z.boolean(),
  is_public: z.boolean(),
  /** The public address while published, else null. */
  public_url: z.url().nullable(),
  blocks: withoutRemoved(
    z.array(
      z.intersection(ProfileBlockData, z.object({ on: z.boolean(), w: z.int().optional(), h: z.int().optional() })),
    ),
  ),
  /** Shown to the owner and to admins only. */
  hold: ProfileHold.nullable(),
});
export type ProfileView = z.infer<typeof ProfileView>;

/** `GET /api/profiles/me`: the owner's settings for the editor. */
export const OwnProfile = ProfileSettings.extend({
  sub: z.string(),
  name: z.string(),
  /** The Space display name the address comes from; change it in Space and the address follows. */
  display_name: z.string(),
  slug: z.string().nullable(),
  is_public: z.boolean(),
  /**
   * False while the page is public only because every page starts public; true once the owner
   * published or made it colleagues only themselves. A choice is never overridden.
   */
  public_chosen: z.boolean(),
  public_url: z.url().nullable(),
  /** Where the public page lives with the current slug, published or not. */
  share_url: z.url().nullable(),
  hold: ProfileHold.nullable(),
});
export type OwnProfile = z.infer<typeof OwnProfile>;

/** `handle_change` is a change of address: the server renamed the slug after the Space display name changed. */
export const ProfileAuditAction = z.enum(["publish", "unpublish", "takedown", "release", "handle_change"]);
export type ProfileAuditAction = z.infer<typeof ProfileAuditAction>;

/** `GET /api/profiles/audit` (admins): newest first. */
export const ProfileAuditEntry = z.object({
  id: z.int(),
  action: ProfileAuditAction,
  target_sub: z.string(),
  target_name: z.string(),
  actor_sub: z.string(),
  actor_name: z.string(),
  reason: z.string().nullable(),
  detail: z.record(z.string(), z.unknown()).nullable(),
  at: z.iso.datetime({ offset: true }),
});
export type ProfileAuditEntry = z.infer<typeof ProfileAuditEntry>;
export const ProfileAudit = z.array(ProfileAuditEntry);
