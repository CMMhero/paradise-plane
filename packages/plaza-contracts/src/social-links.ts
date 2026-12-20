/**
 * Social accounts recognised from a profile link's address, so the card can show the platform and
 * `@username` instead of the bare label. Pure parsing of a URL the owner saved (already checked by
 * `SafeUrl`); nothing is fetched. An address that isn't a profile on a known platform (a post, a
 * search, the home page) is a plain link.
 */

export const SOCIAL_PLATFORMS = {
  instagram: "Instagram",
  linkedin: "LinkedIn",
  github: "GitHub",
  x: "X",
  tiktok: "TikTok",
  youtube: "YouTube",
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  threads: "Threads",
  telegram: "Telegram",
} as const;
export type SocialPlatform = keyof typeof SOCIAL_PLATFORMS;

export type SocialAccount = {
  platform: SocialPlatform;
  /** How the account reads on the card: `@marvel`, `in/marvel`, or a phone number for WhatsApp. */
  username: string;
};

/** The host without `www.`/`m.`/`mobile.`, lowercased. */
const bareHost = (host: string) => host.toLowerCase().replace(/^(?:www\.|m\.|mobile\.)/, "");

const USER = /^[A-Za-z0-9._-]{1,64}$/;
/** First path segments that are pages of the platform, not accounts. */
const NOT_ACCOUNTS: Partial<Record<SocialPlatform, ReadonlySet<string>>> = {
  instagram: new Set(["p", "reel", "reels", "explore", "stories", "accounts", "direct", "tv"]),
  github: new Set([
    "orgs",
    "settings",
    "marketplace",
    "explore",
    "topics",
    "features",
    "pricing",
    "login",
    "about",
    "sponsors",
    "search",
    "notifications",
  ]),
  x: new Set(["home", "explore", "search", "i", "intent", "share", "hashtag", "settings", "messages", "notifications"]),
  facebook: new Set(["sharer", "share", "groups", "events", "watch", "marketplace", "pages", "login", "photo.php"]),
  threads: new Set(["search", "login"]),
  telegram: new Set(["joinchat", "share", "s", "addstickers"]),
};

const account = (platform: SocialPlatform, name: string | undefined, prefix = "@"): SocialAccount | null => {
  if (!name) return null;
  const clean = decodeSafe(name).replace(/^@/, "");
  if (!USER.test(clean) || NOT_ACCOUNTS[platform]?.has(clean.toLowerCase())) return null;
  return { platform, username: `${prefix}${clean}` };
};

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The social account `url` points at, or null for any other link (or an address that doesn't parse). */
export function socialAccount(url: string): SocialAccount | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = bareHost(parsed.hostname);
  const parts = parsed.pathname.split("/").filter(Boolean);
  const [first, second] = parts;
  switch (host) {
    case "instagram.com":
      return parts.length === 1 ? account("instagram", first) : null;
    case "threads.net":
    case "threads.com":
      return parts.length === 1 && first?.startsWith("@") ? account("threads", first) : null;
    case "github.com":
      return parts.length === 1 ? account("github", first) : null;
    case "x.com":
    case "twitter.com":
      return parts.length === 1 ? account("x", first) : null;
    case "tiktok.com":
      return parts.length === 1 && first?.startsWith("@") ? account("tiktok", first) : null;
    case "youtube.com":
      if (parts.length === 1 && first?.startsWith("@")) return account("youtube", first);
      if (parts.length === 2 && (first === "c" || first === "user")) return account("youtube", second);
      return null;
    case "linkedin.com":
      if (parts.length === 2 && first === "in") return account("linkedin", second, "in/");
      if (parts.length === 2 && first === "company") return account("linkedin", second, "company/");
      return null;
    case "facebook.com":
    case "fb.com":
      return parts.length === 1 && !first?.includes(".") ? account("facebook", first) : null;
    case "t.me":
    case "telegram.me":
      return parts.length === 1 ? account("telegram", first) : null;
    case "wa.me": {
      const number = first?.replace(/\D/g, "");
      return parts.length === 1 && number && number.length >= 7 && number.length <= 15
        ? { platform: "whatsapp", username: `+${number}` }
        : null;
    }
    case "api.whatsapp.com": {
      const number = parsed.searchParams.get("phone")?.replace(/\D/g, "");
      return parts[0] === "send" && number && number.length >= 7 && number.length <= 15
        ? { platform: "whatsapp", username: `+${number}` }
        : null;
    }
    default:
      return null;
  }
}

/**
 * The host whose favicon a link shows: the address's host, lowercased, without `www.`. Plaza's
 * server fetches and caches it; browsers only ever load it from Plaza's own origin.
 */
export function iconHostOf(url: string): string | null {
  try {
    const { hostname, protocol } = new URL(url);
    if (protocol !== "https:" && protocol !== "http:") return null;
    return hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}
