import { z } from "zod";
import { Appearance } from "./appearance.ts";
import { FlangeClass, PinnedBadge } from "./public.ts";
import { OrgLevel } from "./space-api.ts";

/**
 * Profiles (module M9). Every active member has an internal profile page inside Space; the owner
 * can make it public at `space.paradiseperkasa.com/@<handle>`. Routes live under `/api/profiles/`
 * (signed in) and `/api/public/profiles/` (Contract 3, open).
 */

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;
export const HEADLINE_MAX = 80;
export const BIO_MAX = 200;
export const LINKS_MAX = 8;
export const LINK_LABEL_MAX = 40;
export const LINK_URL_MAX = 300;
export const TAKEDOWN_REASON_MAX = 500;
/** After picking or changing a handle, the next change waits this many days. */
export const HANDLE_CHANGE_EVERY_DAYS = 7;
/** An old handle redirects to the new one, and nobody else can take it, for this many days. */
export const OLD_HANDLE_DAYS = 30;

/**
 * Handles nobody can pick, so no one poses as a department, the company or a Space route.
 * The server adds the Space workspace slug and `PROFILE_RESERVED_HANDLES`.
 */
export const RESERVED_HANDLES: readonly string[] = [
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
  "dashboard",
  "direksi",
  "edit",
  "finance",
  "god-mode",
  "godmode",
  "help",
  "helpdesk",
  "hrd",
  "humas",
  "info",
  "keuangan",
  "legal",
  "login",
  "logout",
  "mod",
  "moderator",
  "new",
  "null",
  "official",
  "onboarding",
  "paradise",
  "paradise-perkasa",
  "paradise.perkasa",
  "paradise_perkasa",
  "paradiseperkasa",
  "personalia",
  "plaza",
  "postmaster",
  "profile",
  "profiles",
  "public",
  "root",
  "security",
  "settings",
  "sign-in",
  "sign-up",
  "signin",
  "signup",
  "space",
  "staff",
  "static",
  "support",
  "system",
  "undefined",
  "webmaster",
  "workspace",
  "workspaces",
  "www",
];

export type HandleProblem = "length" | "characters" | "edges" | "separators" | "reserved";

export const HANDLE_PROBLEM_TEXT: Record<HandleProblem, string> = {
  length: `Use ${HANDLE_MIN} to ${HANDLE_MAX} characters.`,
  characters: "Use lowercase letters a to z, digits, dots, underscores and dashes only.",
  edges: "Start and end with a letter or a digit.",
  separators: "Don't put two dots, underscores or dashes in a row.",
  reserved: "That handle is reserved.",
};

/** Words no handle may contain anywhere, even with separators or lookalike characters. */
export const RESERVED_STEMS: readonly string[] = ["paradise", "admin", "support", "plaza", "space", "official"];

/**
 * A handle's skeleton for the reserved checks: separators dropped and simple lookalikes folded
 * (0 to o; 1, l and i to i), so `adm1n`, `p.l.a.z.a` and `0fficial` match what they imitate.
 */
export const handleSkeleton = (handle: string) =>
  handle.toLowerCase().replace(/[._-]/g, "").replace(/0/g, "o").replace(/[1l]/g, "i");

const RESERVED_SKELETONS = new Set(RESERVED_HANDLES.map(handleSkeleton));
const STEM_SKELETONS = RESERVED_STEMS.map(handleSkeleton);

/** True when `handle` is, or imitates, a reserved name. `extraReserved` comes from the server. */
export function isReservedHandle(handle: string, extraReserved: Iterable<string> = []): boolean {
  const skeleton = handleSkeleton(handle);
  if (RESERVED_SKELETONS.has(skeleton)) return true;
  if (STEM_SKELETONS.some((stem) => skeleton.includes(stem))) return true;
  for (const extra of extraReserved) if (handleSkeleton(extra) === skeleton) return true;
  return false;
}

/** What is wrong with `handle` (already lowercased), or null. `extraReserved` comes from the server. */
export function handleProblem(handle: string, extraReserved: Iterable<string> = []): HandleProblem | null {
  if (handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) return "length";
  if (!/^[a-z0-9._-]+$/.test(handle)) return "characters";
  if (!/^[a-z0-9].*[a-z0-9]$/.test(handle)) return "edges";
  if (/[._-]{2}/.test(handle)) return "separators";
  if (isReservedHandle(handle, extraReserved)) return "reserved";
  return null;
}

/** A handle as typed: trimmed, lowercased, then checked against the rules and the built-in reserved list. */
export const Handle = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((handle, ctx) => {
    const problem = handleProblem(handle);
    if (problem) ctx.addIssue({ code: "custom", message: HANDLE_PROBLEM_TEXT[problem], params: { problem } });
  });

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
} as const;
export const ProfileAccent = z.enum(Object.keys(PROFILE_ACCENTS) as [keyof typeof PROFILE_ACCENTS]);
export type ProfileAccent = z.infer<typeof ProfileAccent>;

export const ProfileLayout = z.enum(["card", "minimal", "bold"]);
export type ProfileLayout = z.infer<typeof ProfileLayout>;

/** The blocks a profile shows, below the name, bio and links. */
export const ProfileBlockKey = z.enum(["avatar", "badges", "streak", "xp", "heatmap", "department", "email"]);
export type ProfileBlockKey = z.infer<typeof ProfileBlockKey>;

export const PROFILE_BLOCK_LABEL: Record<ProfileBlockKey, string> = {
  avatar: "Profile picture",
  badges: "Badges",
  streak: "Work-day streak",
  xp: "Flange class and season XP",
  heatmap: "Finished-work heatmap",
  department: "Division and department",
  email: "Email",
};

/** Blocks that are not cards of their own: they are part of the header (photo, email, placement). */
export const HEADER_BLOCKS: readonly ProfileBlockKey[] = ["avatar", "email", "department"];

/**
 * Display order, and `on` for whether the block shows on the public page. The internal page
 * shows every block in this order. Department and email are off by default: division internals
 * and the address stay inside Space unless the owner opts in. The photo is on for a new page; a
 * page saved before the photo existed keeps it off until the owner turns it on.
 */
export const ProfileBlock = z.object({ key: ProfileBlockKey, on: z.boolean() });
export type ProfileBlock = z.infer<typeof ProfileBlock>;

export const DEFAULT_PROFILE_BLOCKS: readonly ProfileBlock[] = [
  { key: "avatar", on: true },
  { key: "badges", on: true },
  { key: "streak", on: true },
  { key: "xp", on: true },
  { key: "heatmap", on: false },
  { key: "department", on: false },
  { key: "email", on: false },
];

/** Each block once, in the order the owner chose. */
export const ProfileBlocks = z
  .array(ProfileBlock)
  .length(ProfileBlockKey.options.length)
  .refine((blocks) => new Set(blocks.map((block) => block.key)).size === blocks.length, {
    message: "Each block must appear once.",
  });

/** Blocks as stored, made whole: unknown keys dropped, missing ones appended with their defaults. */
export function normalizeBlocks(stored: readonly unknown[] | null | undefined): ProfileBlock[] {
  const seen = new Set<ProfileBlockKey>();
  const blocks: ProfileBlock[] = [];
  for (const raw of stored ?? []) {
    const parsed = ProfileBlock.safeParse(raw);
    if (!parsed.success || seen.has(parsed.data.key)) continue;
    seen.add(parsed.data.key);
    blocks.push(parsed.data);
  }
  // A page that already had blocks before the photo existed must not start showing one.
  const legacy = blocks.length > 0;
  for (const block of DEFAULT_PROFILE_BLOCKS)
    if (!seen.has(block.key))
      blocks.push(block.key === "avatar" && legacy ? { key: "avatar", on: false } : { ...block });
  return blocks;
}

/** `PUT /api/profiles/me`: everything but the handle, publishing and pinned badges. */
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
  /**
   * The owner's current Space look (`appearance.ts`), sent by the browser on every save and
   * publish. The public page wears it for every visitor. Missing keeps what is stored.
   */
  appearance: Appearance.nullish().catch(undefined),
});
export type ProfileSettings = z.infer<typeof ProfileSettings>;

/** `PUT /api/profiles/me/handle`. */
export const PutHandle = z.object({ handle: Handle });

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
  z.object({ key: z.literal("badges"), pinned: z.array(PinnedBadge), held: z.array(PinnedBadge) }),
  z.object({ key: z.literal("streak"), current: z.int().nonnegative(), best: z.int().nonnegative() }),
  z.object({
    key: z.literal("xp"),
    /** `YYYY-MM`, the monthly season. */
    season: z.string(),
    season_xp: z.int(),
    flange_class: FlangeClass,
  }),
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
]);
export type ProfileBlockData = z.infer<typeof ProfileBlockData>;

const ProfileFace = z.object({
  handle: z.string().nullable(),
  name: z.string(),
  headline: z.string(),
  bio: z.string(),
  links: z.array(ProfileLink),
  accent: ProfileAccent,
  layout: ProfileLayout,
});

/**
 * Contract 3: `GET /api/public/profiles/@<handle>`. Only what the owner switched on (the photo
 * is `avatar_url`, not a block); no email,
 * no sub, nothing about the account. 404 when unpublished, unknown or the account is inactive.
 */
export const PublicProfile = ProfileFace.extend({
  handle: z.string(),
  url: z.url(),
  indexable: z.boolean(),
  blocks: z.array(ProfileBlockData),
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

/** `GET /api/profiles/<sub or handle>`: a colleague's internal page, every block with its public switch. */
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
  blocks: z.array(z.intersection(ProfileBlockData, z.object({ on: z.boolean() }))),
  /** Shown to the owner and to admins only. */
  hold: ProfileHold.nullable(),
});
export type ProfileView = z.infer<typeof ProfileView>;

/** `GET /api/profiles/me`: the owner's settings for the editor. */
export const OwnProfile = ProfileSettings.extend({
  sub: z.string(),
  name: z.string(),
  handle: z.string().nullable(),
  is_public: z.boolean(),
  public_url: z.url().nullable(),
  /** Where the public page would live with the current handle, published or not. */
  share_url: z.url().nullable(),
  hold: ProfileHold.nullable(),
  /** Null when the handle can change now. */
  handle_change_at: z.iso.datetime({ offset: true }).nullable(),
  /** Server-side reserved handles on top of `RESERVED_HANDLES` (the workspace slug and the like). */
  reserved: z.array(z.string()),
});
export type OwnProfile = z.infer<typeof OwnProfile>;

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
