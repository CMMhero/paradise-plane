import { z } from "zod";
import { LiveStationInfo, RoomEmoji } from "./radio.ts";
import { streamUrlProblem, type StreamUrlProblem } from "./radio-url.ts";

/**
 * The 24/7 stations: an admin-edited catalog of internet radio stations that are always on. They
 * sit in the rooms grid as "Live 24/7" next to the queue rooms, but they have no queue and never
 * touch the stream worker. The browser plays each one straight from its source: the server only
 * checks the person, then answers the stream URL with a redirect to the station's own link.
 * Nothing is relayed or re-encoded, so the source sees its real listeners and its terms hold.
 *
 * A station is addressed like a room, as `live-<slug>` (`liveStationKey`), so the player, the
 * resume-after-reload memory, the snapshot endpoint and the `radio:<id>` channel all take it as
 * they take a room id. Room ids are `r-…` and house room ids may not start with `live-`.
 *
 * Links are held to more than a pasted stream: https only (no mixed content on the https page),
 * no credentials or odd ports, and the host must be on the allowlist (`DEFAULT_LIVE_HOSTS` plus
 * `RADIO_LIVE_HOSTS`). Admins cannot point a station at an arbitrary host.
 */

export const LIVE_STATION_PREFIX = "live-";

/** A station's slug: what follows `live-`. Short enough that the key still fits a `StationId`. */
export const LiveSlug = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{0,26}$/);
export type LiveSlug = z.infer<typeof LiveSlug>;

export const liveStationKey = (slug: string) => `${LIVE_STATION_PREFIX}${slug}`;
/** The slug of a 24/7 station key, or null when `id` is not one. */
export function liveSlugOf(id: string): string | null {
  if (!id.startsWith(LIVE_STATION_PREFIX)) return null;
  const slug = id.slice(LIVE_STATION_PREFIX.length);
  return LiveSlug.safeParse(slug).success ? slug : null;
}
export const isLiveStationKey = (id: string) => liveSlugOf(id) !== null;

/**
 * Domains a 24/7 station may stream from, each with its subdomains. Every one publishes its
 * stream links for listeners' own players; see docs/radio-live-stations.md for each one's terms.
 * SomaFM is left out on purpose: its terms forbid third-party apps and embedding.
 */
export const DEFAULT_LIVE_HOSTS = [
  "radioparadise.com",
  "srg-ssr.ch",
  "nightride.fm",
  "plaza.one",
  "rri.co.id",
] as const;

/** Whether `host` is one of `allowed` or a subdomain of one. */
export function liveHostAllowed(host: string, allowed: readonly string[]): boolean {
  const name = host.toLowerCase().replace(/\.$/, "");
  return allowed.some((domain) => {
    const d = domain.toLowerCase().replace(/^\.+|\.$/g, "");
    return d.length > 0 && (name === d || name.endsWith(`.${d}`));
  });
}

/**
 * Why a link may not be a 24/7 station's stream, or null when it may. On top of the stream checks
 * (`streamUrlProblem`): https only, the default port only, and an allowlisted host.
 */
export function liveStreamUrlProblem(raw: string, allowed: readonly string[]): StreamUrlProblem | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return "host_not_allowed";
  }
  if (url.protocol !== "https:") return "bad_scheme";
  const problem = streamUrlProblem(url);
  if (problem) return problem;
  if (url.port) return "host_not_allowed";
  return liveHostAllowed(url.hostname, allowed) ? null : "host_not_allowed";
}

/** An optional https link (artwork, homepage): any public host, https only. Null when fine. */
export function httpsLinkProblem(raw: string): StreamUrlProblem | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return "host_not_allowed";
  }
  if (url.protocol !== "https:") return "bad_scheme";
  return streamUrlProblem(url);
}

const Color = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((value) => value.toLowerCase());
const OptionalLink = z.string().trim().max(500).nullable();

/** A 24/7 station as admins see it. `GET /api/radio/live-stations` (admins get disabled ones too). */
export const LiveStation = LiveStationInfo.extend({
  id: z.int(),
  slug: LiveSlug,
  /** `live-<slug>`: what the player, the snapshot and the channel take. */
  key: z.string(),
  name: z.string(),
  emoji: z.string().nullable(),
  stream_url: z.string(),
  enabled: z.boolean(),
  sort: z.int(),
});
export type LiveStation = z.infer<typeof LiveStation>;

const fields = {
  name: z.string().trim().min(1).max(40),
  genre: z.string().trim().max(40),
  description: z.string().trim().max(200),
  stream_url: z.string().trim().min(1).max(500),
  emoji: RoomEmoji.nullable(),
  color: Color,
  artwork_url: OptionalLink,
  source: z.string().trim().max(60),
  homepage_url: OptionalLink,
  enabled: z.boolean(),
  sort: z.int().min(0).max(10_000),
};

/** `POST /api/radio/live-stations` (admins). Links are checked on the server against its allowlist. */
export const LiveStationInput = z.object({
  slug: LiveSlug,
  name: fields.name,
  genre: fields.genre.default(""),
  description: fields.description.default(""),
  stream_url: fields.stream_url,
  emoji: fields.emoji.default(null),
  color: fields.color.default("#6366f1"),
  artwork_url: fields.artwork_url.default(null),
  source: fields.source.default(""),
  homepage_url: fields.homepage_url.default(null),
  enabled: fields.enabled.default(true),
  sort: fields.sort.default(0),
});
export type LiveStationInput = z.infer<typeof LiveStationInput>;

/** `PATCH /api/radio/live-stations/:id` (admins). The slug never changes: it is what people's players remember. */
export const LiveStationPatch = z
  .object(fields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, "empty patch");
export type LiveStationPatch = z.infer<typeof LiveStationPatch>;

/** `POST /api/radio/stations/live-<slug>/heartbeat` while playing; `DELETE` on stop. Answers who listens now. */
export const LiveHeartbeatResult = z.object({ listeners: z.int() });
export type LiveHeartbeatResult = z.infer<typeof LiveHeartbeatResult>;
/** The page says "still listening" this often while a 24/7 station plays. */
export const LIVE_HEARTBEAT_MS = 30_000;
/** A listener with no heartbeat for this long has left. */
export const LIVE_LEASE_MS = 95_000;
