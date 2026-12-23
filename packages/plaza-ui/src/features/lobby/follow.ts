import { adminOnlyRoom, type LobbyRoomId } from "@plaza/contracts";

/**
 * `/follow`: walking behind someone, driven by this browser. Each frame the canvas asks
 * `followAction` what to do and walks with the normal, checked walking (`walkTo`, and a map
 * journey through doors when they change rooms), so the server sees nothing new and they get no
 * notification. It stops on any movement input, `/unfollow`, `/follow` with no name, or when they
 * leave the lobby, go away, or go somewhere you may not.
 *
 * Pure apart from one module-level store, like map-journey.ts, so the decision is tested alone.
 */

type Point = { x: number; y: number };

export type Following = { sub: string; name: string };
export type FollowStop = "moved" | "asked" | "left" | "away" | "admins" | "no_way";

/** How far behind them to stand, in room units (a tile is 32). */
export const FOLLOW_GAP = 40;
/** Within this, two tiles, you stand still: no walking at all. */
export const FOLLOW_NEAR = 64;
/** A new goal at most this often, and only once theirs moved this far: no stream of walks. */
export const FOLLOW_RETARGET_MS = 400;
export const FOLLOW_MOVE = 16;

let current: Following | null = null;
let lastStop: { reason: FollowStop; name: string; at: number } | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

export const followNow = (): Following | null => current;
/** Why the last follow ended (for the toast), until another starts. */
export const followStopped = () => lastStop;
export const subscribeFollow = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function startFollow(sub: string, name: string): void {
  current = { sub, name };
  lastStop = null;
  emit();
}

/** Ends the follow, if any; true when one was running. */
export function stopFollow(reason: FollowStop, now = Date.now()): boolean {
  if (!current) return false;
  lastStop = { reason, name: current.name, at: now };
  current = null;
  emit();
  return true;
}

/** Where the one followed is: their room and whether they are away (from the directory), their spot when in your room. */
export type FollowTarget = { room: LobbyRoomId; away: boolean; pos: Point | null } | null;

export type FollowInput = {
  room: LobbyRoomId;
  pos: Point;
  now: number;
  target: FollowTarget;
  isAdmin: boolean;
  /** The last goal walked to in this room, and when. */
  lastGoal: (Point & { at: number }) | null;
  /** The room a map journey is already heading for, if any. */
  journeyRoom: LobbyRoomId | null;
};

export type FollowAction =
  | { kind: "none" }
  | { kind: "walk"; to: Point }
  | { kind: "journey"; room: LobbyRoomId }
  | { kind: "stop"; reason: FollowStop };

/** The spot `gap` behind `them`, on your side of them. */
export function behind(you: Point, them: Point, gap = FOLLOW_GAP): Point {
  const dx = you.x - them.x;
  const dy = you.y - them.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.01) return { x: them.x, y: them.y + gap };
  return { x: them.x + (dx / length) * gap, y: them.y + (dy / length) * gap };
}

type InTrain = { sub: string; following?: { sub: string; t: number } | null };

/**
 * Whom to walk behind so that everyone following the same person lines up as a train: the one just
 * ahead of you. The line is the leader, then each follower (first come first) with their own
 * followers right behind them. Everyone works it out alike from what the room shares; a loop of
 * people following each other, or a leader in another room, leaves you behind the leader.
 */
export function trainAhead(people: readonly InTrain[], leader: string, you: string): string {
  // The head of the train: up from your leader while they follow someone here.
  const by = new Map(people.map((one) => [one.sub, one]));
  let head = leader;
  const up = new Set([you]);
  while (!up.has(head)) {
    up.add(head);
    const next = by.get(head)?.following?.sub;
    if (!next || !by.has(next)) break;
    if (up.has(next)) return leader;
    head = next;
  }
  const line: string[] = [];
  const seen = new Set<string>();
  const join = (sub: string) => {
    if (seen.has(sub)) return;
    seen.add(sub);
    line.push(sub);
    people
      .filter((one) => one.following?.sub === sub)
      .sort((a, b) => a.following!.t - b.following!.t || (a.sub < b.sub ? -1 : 1))
      .forEach((one) => join(one.sub));
  };
  join(head);
  const at = line.indexOf(you);
  return at > 0 ? line[at - 1]! : leader;
}

/** What to do this frame while following. */
export function followAction(input: FollowInput): FollowAction {
  const { target } = input;
  if (!target) return { kind: "stop", reason: "left" };
  if (target.away) return { kind: "stop", reason: "away" };
  if (target.room !== input.room) {
    // Admin-only rooms stay refused for members: the doors would refuse them anyway.
    if (adminOnlyRoom(target.room) && !input.isAdmin) return { kind: "stop", reason: "admins" };
    return input.journeyRoom === target.room ? { kind: "none" } : { kind: "journey", room: target.room };
  }
  if (!target.pos) return { kind: "none" };
  if (Math.hypot(target.pos.x - input.pos.x, target.pos.y - input.pos.y) <= FOLLOW_NEAR) return { kind: "none" };
  const goal = behind(input.pos, target.pos);
  const last = input.lastGoal;
  if (last && input.now - last.at < FOLLOW_RETARGET_MS) return { kind: "none" };
  if (last && Math.hypot(goal.x - last.x, goal.y - last.y) < FOLLOW_MOVE) return { kind: "none" };
  return { kind: "walk", to: goal };
}

/** The toast when a follow ends by itself (none for your own stop). */
export function followStopText(reason: FollowStop, name: string): string | null {
  switch (reason) {
    case "left":
      return `${name} left the lobby. Stopped following.`;
    case "away":
      return `${name} went away. Stopped following.`;
    case "admins":
      return `${name} went into an admin-only room. Stopped following.`;
    case "no_way":
      return `No way to follow ${name} from here.`;
    case "moved":
    case "asked":
      return null;
  }
}
