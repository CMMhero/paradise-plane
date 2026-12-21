import {
  AQUARIUM_FEEDS_PER_HOUR,
  AQUARIUM_HOUR_MS,
  AQUARIUM_KEEP,
  feedsWithin,
  objectById,
  type LobbyRoomDef,
  type LobbyTankState,
  type RoomObject,
  type UseRefusal,
} from "@plaza/contracts";

/**
 * The aquariums' feed times in this browser, by room and tank (see lobby-aquarium.ts in contracts).
 * lobby-state.ts fills it from the snapshot (`setTanks`) and from `use` events (`aquariumUsed`);
 * aquarium.ts reads it to drop flakes, calm or cloud the tank. It imports nothing from the canvas
 * side, so the state module can use it without pulling the drawing in.
 */

/** A feed on this browser's clock (`at`), with the server's time as its `key` (the flakes' seed). */
export type Feed = { at: number; key: number };

const feedsByTank = new Map<string, Feed[]>();
export const tankKey = (room: string, object: string) => `${room}:${object}`;

export function feedsOf(room: string, object: string): Feed[] {
  const key = tankKey(room, object);
  let feeds = feedsByTank.get(key);
  if (!feeds) feedsByTank.set(key, (feeds = []));
  return feeds;
}

/** Adds a feed in time order, keeping the newest `AQUARIUM_KEEP` (the server keeps as many). */
function pushFeed(feeds: Feed[], feed: Feed) {
  let i = feeds.length;
  while (i > 0 && feeds[i - 1]!.at > feed.at) i--;
  feeds.splice(i, 0, feed);
  if (feeds.length > AQUARIUM_KEEP) feeds.splice(0, feeds.length - AQUARIUM_KEEP);
}

/** The snapshot's tanks for `room`, moved onto this browser's clock with the server time `t` it was sent at. */
export function setTanks(
  room: string,
  tanks: readonly LobbyTankState[] | undefined,
  t: number | undefined,
  now: number,
): void {
  for (const [key, feeds] of feedsByTank) if (key.startsWith(`${room}:`)) feeds.length = 0;
  for (const tank of tanks ?? []) {
    const feeds = feedsOf(room, tank.object);
    for (const fed of tank.fed) {
      const at = Date.parse(fed);
      if (!Number.isFinite(at)) continue;
      pushFeed(feeds, { at: t === undefined ? at : now - Math.max(0, t - at), key: at });
    }
  }
}

type YourFeed = (object: RoomObject, now: number) => void;
let yourFeed: YourFeed = () => {};
/** aquarium.ts says what your own feed shows (a label with the day's count). */
export const onYourFeed = (listener: YourFeed) => {
  yourFeed = listener;
};

/** A `use` event: if it fed an aquarium, its flakes drop now on this screen; your own feed gets a label. */
export function aquariumUsed(
  room: LobbyRoomDef,
  event: { object: string; sub: string; at: string },
  now: number,
  you: string | null,
): void {
  const object = objectById(room, event.object);
  if (!object || object.kind !== "aquarium") return;
  const key = Date.parse(event.at);
  pushFeed(feedsOf(room.id, object.id), { at: now, key: Number.isFinite(key) ? key : now });
  if (event.sub === you) yourFeed(object, now);
}

/** A feed of a tank that lives in this browser only (the cafe's older tank). */
export function feedLocalTank(room: string, object: string, now: number): void {
  pushFeed(feedsOf(room, object), { at: now, key: now });
}

/** Feeds of a tank in the last hour. */
export const feedsThisHour = (room: string, object: string, now: number): number =>
  feedsWithin(
    feedsOf(room, object).map((feed) => feed.at),
    now,
    AQUARIUM_HOUR_MS,
  );

/** The words for a refused feed, or null to use the general ones. */
export function aquariumRefusal(
  room: LobbyRoomDef,
  objectId: string,
  reason: UseRefusal,
  now = Date.now(),
): string | null {
  const object = objectById(room, objectId);
  if (!object || object.kind !== "aquarium") return null;
  if (reason === "cooldown") return "You just fed them. Let the flakes sink first.";
  if (reason !== "full") return null;
  // The hour's cap frees up when the oldest feed in it turns an hour old.
  let oldest = Infinity;
  for (const feed of feedsOf(room.id, object.id))
    if (now - feed.at < AQUARIUM_HOUR_MS) oldest = Math.min(oldest, feed.at);
  const minutes = Number.isFinite(oldest) ? Math.max(1, Math.ceil((oldest + AQUARIUM_HOUR_MS - now) / 60_000)) : 0;
  const when = minutes > 0 ? ` Try again in about ${minutes} min.` : "";
  return `The fish have had ${AQUARIUM_FEEDS_PER_HOUR} feeds this hour and are full.${when}`;
}

/** For tests. */
export const resetFeeds = () => feedsByTank.clear();
