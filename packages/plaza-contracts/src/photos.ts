import { z } from "zod";
import { ROOM_CHANGE_COOLDOWN_MS } from "./lobby-gameplay.ts";

/**
 * The photo studio (v2.40): the lounge's photo booth is a studio corner where up to eight people
 * pose together, a host starts a synced countdown, every browser composes the picture on a canvas
 * and each person can save it to their own gallery.
 *
 * Two halves share this file:
 *
 * - the live session on the room channel (`photo_*` requests and events). It lives in memory, like
 *   watch and share: a host, up to `PHOTO_MAX_PEOPLE` people, three states (`lobby`, `countdown`,
 *   `done`) and a 60 s idle expiry. Nothing about the picture itself travels here, only choices.
 * - the gallery (`/api/photos`): PNG or WebP bytes up to `PHOTO_MAX_BYTES`, one row per person.
 *
 * Ids are stored in saved photo rows (`layout`) or relayed between browsers: never rename one.
 */

export const PHOTO_BOOTH_OBJECT = "photobooth";
export const PHOTO_MAX_PEOPLE = 8;
/** A session with no action for this long is gone. Every valid action pushes it out again. */
export const PHOTO_IDLE_MS = 60_000;
/** The 3-2-1 before the first shot. */
export const PHOTO_COUNTDOWN_MS = 3_000;
/** Strip layouts: time between two shots. */
export const PHOTO_SHOT_GAP_MS = 2_000;
/** After the last shot, the browsers need this long to compose before the session counts as done. */
export const PHOTO_COMPOSE_MS = 1_200;
/** Within this many room units of the booth's stand you are invited and may join. */
export const PHOTO_INVITE_RANGE = 260;
/** Somebody who has just come into the room (a door, the lift) cannot be pulled into a photo for the room-change cooldown. */
export const PHOTO_ARRIVAL_GRACE_MS = ROOM_CHANGE_COOLDOWN_MS;
export const PHOTO_BUBBLE_MAX = 40;
export const PHOTO_CAPTION_MAX = 120;

export const PHOTO_POSES = [
  "stand",
  "peace",
  "wave",
  "crossed",
  "hips",
  "thumbs",
  "heart",
  "shy",
  "cheer",
  "point",
  "dab",
  "salute",
  "sit",
  "lean",
  "jump",
] as const;
export const PhotoPose = z.enum(PHOTO_POSES);
export type PhotoPose = z.infer<typeof PhotoPose>;

export const PHOTO_EXPRESSIONS = ["smile", "grin", "wink", "surprise", "cool", "silly"] as const;
export const PhotoExpression = z.enum(PHOTO_EXPRESSIONS);
export type PhotoExpression = z.infer<typeof PhotoExpression>;

export const PHOTO_BACKDROPS = [
  "butter",
  "mint",
  "blush",
  "ocean",
  "grape",
  "peach",
  "office",
  "sunset",
  "confetti",
  "starfield",
  "retro",
  "season",
  "night-city",
] as const;
export const PhotoBackdrop = z.enum(PHOTO_BACKDROPS);
export type PhotoBackdrop = z.infer<typeof PhotoBackdrop>;

export const PHOTO_FRAMES = [
  "none",
  "classic",
  "polaroid",
  "film",
  "neon",
  "gold",
  "pixel",
  "comic",
  "season",
] as const;
export const PhotoFrame = z.enum(PHOTO_FRAMES);
export type PhotoFrame = z.infer<typeof PhotoFrame>;

export const PHOTO_FILTERS = ["none", "sepia", "mono", "cool", "warm", "vivid", "vintage"] as const;
export const PhotoFilter = z.enum(PHOTO_FILTERS);
export type PhotoFilter = z.infer<typeof PhotoFilter>;

export const PHOTO_STICKERS = ["partyhat", "sunglasses", "crown", "speech", "confetti", "hearts"] as const;
export const PhotoSticker = z.enum(PHOTO_STICKERS);
export type PhotoSticker = z.infer<typeof PhotoSticker>;

export const PHOTO_LAYOUTS = ["single", "grid4", "vertical4", "wide"] as const;
export const PhotoLayout = z.enum(PHOTO_LAYOUTS);
export type PhotoLayout = z.infer<typeof PhotoLayout>;

/** How many shots a layout takes. */
export const photoShots = (layout: PhotoLayout): number => (layout === "grid4" || layout === "vertical4" ? 4 : 1);

/** What the host sets for everybody. */
export const PhotoConfig = z.object({
  layout: PhotoLayout,
  backdrop: PhotoBackdrop,
  frame: PhotoFrame,
  filter: PhotoFilter,
  stickers: z.array(PhotoSticker).max(PHOTO_STICKERS.length),
  /** The speech bubble's text (only drawn with the `speech` sticker). */
  bubble: z.string().max(PHOTO_BUBBLE_MAX),
});
export type PhotoConfig = z.infer<typeof PhotoConfig>;

export const DEFAULT_PHOTO_CONFIG: PhotoConfig = {
  layout: "single",
  backdrop: "butter",
  frame: "classic",
  filter: "none",
  stickers: [],
  bubble: "",
};

export const PhotoPerson = z.object({
  sub: z.string().min(1).max(200),
  name: z.string().max(80),
  pose: PhotoPose,
  expression: PhotoExpression,
});
export type PhotoPerson = z.infer<typeof PhotoPerson>;

export const PHOTO_STATES = ["lobby", "countdown", "done"] as const;
export type PhotoState = (typeof PHOTO_STATES)[number];

/** One booth's live session, as the room sees it. */
export const PhotoSessionState = z.object({
  id: z.string().min(1).max(64),
  object: z.string().min(1).max(40),
  host: z.string(),
  state: z.enum(PHOTO_STATES),
  /** Server clock (ms since the epoch) when the countdown began; null in `lobby`. */
  startsAt: z.number().nullable(),
  /**
   * The one cell of a four-shot strip this round retakes (0-based), or null/absent for a full round.
   * A retake takes a single shot; everybody's browser puts it in that cell and keeps the other three.
   */
  retake: z.number().int().min(0).max(3).nullable().optional(),
  config: PhotoConfig,
  /** In join order; the first is the host unless they handed it on by leaving. */
  people: z.array(PhotoPerson).max(PHOTO_MAX_PEOPLE),
});
export type PhotoSessionState = z.infer<typeof PhotoSessionState>;

// ---------------------------------------------------------------------------------------------
// Arrangement
// ---------------------------------------------------------------------------------------------

export type PhotoSpot = {
  /** Offset from the booth's floor centre, in room units. */
  dx: number;
  dy: number;
  /** 0 is the back row (standing), 1 the front row (crouching or seated). */
  row: 0 | 1;
};

/** Distance between two neighbours on a row. */
export const PHOTO_SPOT_GAP = 46;
/** Distance between the back and the front row. */
export const PHOTO_ROW_GAP = 38;

/**
 * Where each of `count` people stands, in join order, as offsets from the middle of the floor in
 * front of the backdrop. One to four people make one row, five to eight two: the back row (standing)
 * takes the larger half, the front row (crouching) the rest, centred under the gaps. Within a row
 * the order runs from the middle outwards, so the first people to arrive stand centre-stage and
 * latecomers fill the edges.
 */
export function photoSpots(count: number): PhotoSpot[] {
  const n = Math.max(0, Math.min(PHOTO_MAX_PEOPLE, Math.floor(count)));
  if (n === 0) return [];
  const row = (size: number, rowIndex: 0 | 1, dy: number): PhotoSpot[] =>
    Array.from({ length: size }, (_, i) => ({
      dx: (i - (size - 1) / 2) * PHOTO_SPOT_GAP,
      dy,
      row: rowIndex,
    }));
  if (n <= 4) return centreFirst(row(n, 0, 0));
  const back = Math.ceil(n / 2);
  const front = n - back;
  const spots = [...centreFirst(row(back, 0, -PHOTO_ROW_GAP / 2)), ...centreFirst(row(front, 1, PHOTO_ROW_GAP / 2))];
  // Join order alternates rows so a pair of friends is never split front/back by arrival order.
  const interleaved: PhotoSpot[] = [];
  const backSpots = spots.filter((s) => s.row === 0);
  const frontSpots = spots.filter((s) => s.row === 1);
  for (let i = 0; i < back; i++) {
    interleaved.push(backSpots[i]!);
    if (frontSpots[i]) interleaved.push(frontSpots[i]!);
  }
  return interleaved;
}

/** `spots` (left to right) reordered from the middle outwards: centre, then alternating sides. */
function centreFirst(spots: PhotoSpot[]): PhotoSpot[] {
  return [...spots].sort((a, b) => Math.abs(a.dx) - Math.abs(b.dx) || a.dx - b.dx);
}

// ---------------------------------------------------------------------------------------------
// Countdown, shots and clocks
// ---------------------------------------------------------------------------------------------

/** The cell a retake fills, when `retake` names a cell `layout` has; else null (a full round). */
export const retakeCell = (layout: PhotoLayout, retake: number | null | undefined): number | null =>
  retake === null || retake === undefined || retake < 0 || retake >= photoShots(layout) || photoShots(layout) < 2
    ? null
    : retake;

/**
 * Server times (ms) of each shot of a session whose countdown began at `startsAt`. A retake of one
 * cell (`retake`) takes a single shot after the same 3-2-1.
 */
export function photoShotTimes(startsAt: number, layout: PhotoLayout, retake?: number | null): number[] {
  const count = retakeCell(layout, retake) === null ? photoShots(layout) : 1;
  return Array.from({ length: count }, (_, i) => startsAt + PHOTO_COUNTDOWN_MS + i * PHOTO_SHOT_GAP_MS);
}

/** When the last shot has been taken and composed: the session turns `done`. */
export function photoEndsAt(startsAt: number, layout: PhotoLayout, retake?: number | null): number {
  const times = photoShotTimes(startsAt, layout, retake);
  return times[times.length - 1]! + PHOTO_COMPOSE_MS;
}

/**
 * The browser's guess of how far the server's clock is ahead of its own: `serverAt - localAt` for
 * a message that carried `serverAt`, received at `localAt`. Network delay makes it too small by
 * the trip time, so the smallest of several samples (the fastest trip) is kept by `betterOffset`.
 */
export const clockOffset = (serverAt: number, localAt: number): number => serverAt - localAt;
export const betterOffset = (best: number | null, sample: number): number =>
  best === null ? sample : Math.max(best, sample);

export type CountdownView =
  | { phase: "waiting"; label: null; ms: number }
  | { phase: "count"; label: "3" | "2" | "1"; ms: number }
  | { phase: "shot"; label: null; index: number; ms: number }
  | { phase: "over"; label: null; ms: number };

/**
 * What the countdown shows at server time `now`: the digits while counting, `shot` for the short
 * window after each shutter (so the flash and the pose hold line up), `waiting` between two shots
 * of a strip, `over` once everything is taken. `ms` is the time to the next event.
 */
export function countdownAt(startsAt: number, layout: PhotoLayout, now: number, retake?: number | null): CountdownView {
  const times = photoShotTimes(startsAt, layout, retake);
  const first = times[0]!;
  if (now < first) {
    const left = first - now;
    const label = left > 2000 ? "3" : left > 1000 ? "2" : "1";
    return { phase: "count", label, ms: left };
  }
  for (let i = times.length - 1; i >= 0; i--) {
    if (now >= times[i]!) {
      const next = times[i + 1];
      const since = now - times[i]!;
      if (since < PHOTO_FLASH_MS) return { phase: "shot", label: null, index: i, ms: PHOTO_FLASH_MS - since };
      if (next !== undefined) return { phase: "waiting", label: null, ms: next - now };
      return { phase: "over", label: null, ms: 0 };
    }
  }
  return { phase: "waiting", label: null, ms: first - now };
}
export const PHOTO_FLASH_MS = 350;

// ---------------------------------------------------------------------------------------------
// Room channel
// ---------------------------------------------------------------------------------------------

const objectId = z.string().min(1).max(40);
const sid = z.string().min(1).max(64);

/** Browser → server: I use the booth: start a session here, or join the one running. */
export const PhotoOpenRequest = z.object({ kind: z.literal("photo_open"), object: objectId });
/** Browser → server: I accept the invitation (or step into a session I walked up to). */
export const PhotoJoinRequest = z.object({ kind: z.literal("photo_join"), object: objectId, sid });
/** Browser → server: I step out. The host leaving hands the session to the next person, or ends it. */
export const PhotoLeaveRequest = z.object({ kind: z.literal("photo_leave"), object: objectId, sid });
/** Browser → server: my pose and expression (any time, also during the countdown between shots). */
export const PhotoSetRequest = z.object({
  kind: z.literal("photo_set"),
  object: objectId,
  sid,
  pose: PhotoPose.optional(),
  expression: PhotoExpression.optional(),
});
/** Browser → server: the host changes the look of the picture (backdrop, frame, filter, stickers, layout). */
export const PhotoConfigRequest = z.object({
  kind: z.literal("photo_config"),
  object: objectId,
  sid,
  config: PhotoConfig.partial(),
});
/**
 * Browser → server: the host starts the countdown (also for a retake). `cell` retakes just that cell
 * of a four-shot strip; without it the whole picture is taken again.
 */
export const PhotoStartRequest = z.object({
  kind: z.literal("photo_start"),
  object: objectId,
  sid,
  cell: z.number().int().min(0).max(3).optional(),
});
/** Browser → server: the host stops a countdown or goes back to posing after a result. */
export const PhotoCancelRequest = z.object({ kind: z.literal("photo_cancel"), object: objectId, sid });
/** Browser → server: the host closes the session for everybody. */
export const PhotoEndRequest = z.object({ kind: z.literal("photo_end"), object: objectId, sid });

/** Every request, for the room channel's union. */
export const PHOTO_REQUESTS = [
  PhotoOpenRequest,
  PhotoJoinRequest,
  PhotoLeaveRequest,
  PhotoSetRequest,
  PhotoConfigRequest,
  PhotoStartRequest,
  PhotoCancelRequest,
  PhotoEndRequest,
] as const;
export type PhotoRequest = z.infer<(typeof PHOTO_REQUESTS)[number]>;

export const PhotoRefusal = z.enum([
  /** Not close enough to the booth. */
  "far",
  /** The session has `PHOTO_MAX_PEOPLE` people. */
  "full",
  /** Only the host can do that. */
  "not_host",
  /** That session has ended or never existed. */
  "stale",
  /** You just came into the room: wait a moment. */
  "cooldown",
  /** Not a photo booth. */
  "bad",
]);
export type PhotoRefusal = z.infer<typeof PhotoRefusal>;

/**
 * Server → room: booth `object`'s session changed (`session` null: there is none any more). `t` is
 * the server's clock as it was sent, for the countdown's offset.
 */
export const LobbyPhotoEvent = z.object({
  kind: z.literal("photo_session"),
  t: z.number(),
  object: objectId,
  session: PhotoSessionState.nullable(),
});
export type LobbyPhotoEvent = z.infer<typeof LobbyPhotoEvent>;
/** Server → one person: why a request did not go through. */
export const LobbyPhotoRefusedEvent = z.object({
  kind: z.literal("photo_refused"),
  object: objectId,
  reason: PhotoRefusal,
});
export type LobbyPhotoRefusedEvent = z.infer<typeof LobbyPhotoRefusedEvent>;

// ---------------------------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------------------------

/** Hard cap on the image bytes of one photo. */
export const PHOTO_MAX_BYTES = 1_572_864;
/** One person's gallery holds at most this many photos. */
export const PHOTO_GALLERY_MAX = 50;
export const PHOTO_PAGE_SIZE = 24;
export const PHOTO_MIMES = ["image/png", "image/webp"] as const;
export type PhotoMime = (typeof PHOTO_MIMES)[number];

/** Who was in a photo. */
export const PhotoParticipant = z.object({ sub: z.string().min(1).max(200), name: z.string().max(80) });
export type PhotoParticipant = z.infer<typeof PhotoParticipant>;

/** What the browser says about a photo it uploads (the bytes come as the multipart `image`). */
export const PhotoUploadMeta = z.object({
  taken_at: z.iso.datetime(),
  participants: z.array(PhotoParticipant).min(1).max(PHOTO_MAX_PEOPLE),
  layout: PhotoLayout,
  caption: z.string().max(PHOTO_CAPTION_MAX),
  /** The pose ids used, for the "all poses" achievement; at most one per person per shot. */
  poses: z
    .array(PhotoPose)
    .max(PHOTO_MAX_PEOPLE * 4)
    .default([]),
  /** The gallery is full: delete the oldest photo and save this one. */
  replace_oldest: z.boolean().default(false),
});
export type PhotoUploadMeta = z.infer<typeof PhotoUploadMeta>;

export const PhotoItem = z.object({
  id: z.string(),
  taken_at: z.iso.datetime(),
  participants: z.array(PhotoParticipant),
  layout: PhotoLayout,
  caption: z.string(),
  mime: z.enum(PHOTO_MIMES),
  bytes: z.number().int(),
  /** `/api/photos/<id>/image`, relative to the API base. */
  image: z.string(),
});
export type PhotoItem = z.infer<typeof PhotoItem>;

/** `GET /api/photos`: mine, newest first; `next` is the cursor for the page after (null: no more). */
export const PhotoList = z.object({
  photos: z.array(PhotoItem),
  next: z.string().nullable(),
  total: z.number().int(),
  max: z.number().int(),
});
export type PhotoList = z.infer<typeof PhotoList>;

/** `409` when the gallery is full: the oldest photo, so the browser can ask before replacing it. */
export const PhotoGalleryFull = z.object({
  error: z.literal("gallery_full"),
  oldest: PhotoItem,
});
export type PhotoGalleryFull = z.infer<typeof PhotoGalleryFull>;

/** The first bytes of a PNG, and of a WebP (`RIFF`, four size bytes, `WEBP`). */
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * What the bytes really are: `image/png` or `image/webp` by their magic, else null. The claimed
 * content type is never trusted (an SVG or HTML named `.png` has neither magic).
 */
export function sniffPhotoMime(bytes: Uint8Array): PhotoMime | null {
  if (bytes.length >= 12 && PNG_MAGIC.every((b, i) => bytes[i] === b)) return "image/png";
  const tag = (at: number, text: string) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  if (bytes.length >= 12 && tag(0, "RIFF") && tag(8, "WEBP")) return "image/webp";
  return null;
}

export type PhotoBytesVerdict = { ok: true; mime: PhotoMime } | { ok: false; reason: "empty" | "too_big" | "bad_type" };

/** Size, claimed type and magic bytes, in that order. `claimed` is the browser's word and must match. */
export function judgePhotoBytes(bytes: Uint8Array, claimed: string | null): PhotoBytesVerdict {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > PHOTO_MAX_BYTES) return { ok: false, reason: "too_big" };
  const mime = sniffPhotoMime(bytes);
  if (!mime || (claimed !== null && claimed !== mime)) return { ok: false, reason: "bad_type" };
  return { ok: true, mime };
}

/** Whether `sub` may read a photo: its owner, or somebody listed in it. */
export const canReadPhoto = (photo: { ownerSub: string; participants: readonly { sub: string }[] }, sub: string) =>
  photo.ownerSub === sub || photo.participants.some((p) => p.sub === sub);

/** Achievement events recorded by `POST /api/photos` (see docs/photobooth.md). */
export const PHOTO_EVENTS = {
  /** A first photo saved. */
  first: "photo.first",
  /** A saved photo with four or more people. */
  group4: "photo.group4",
  /** A saved photo with eight people. */
  group8: "photo.group8",
  /** Every pose of `PHOTO_POSES` (but `stand`) used in saved photos. */
  allPoses: "photo.all-poses",
} as const;
