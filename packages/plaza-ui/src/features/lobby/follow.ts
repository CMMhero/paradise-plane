import { adminOnlyRoom, TRAIN_GAP, type LobbyRoomId } from "@plaza/contracts";

/**
 * `/follow`: walking behind someone. This browser only gets you to them: each frame the canvas asks
 * `followAction` what to do and walks with the normal, checked walking (`walkTo`, and a map
 * journey through doors when they change rooms). Within reach of the path they walked, the server
 * takes over and walks you along it in line (lobby-train.ts), out through doors too. It stops on any movement input, `/unfollow`, `/follow` with no name, or when they
 * leave the lobby or go somewhere you may not. Someone who is only away (AFK) is still followed.
 *
 * Pure apart from one module-level store, like map-journey.ts, so the decision is tested alone.
 */

type Point = { x: number; y: number };

export type Following = { sub: string; name: string };
export type FollowStop = "moved" | "asked" | "left" | "admins" | "no_way" | "leads";

/** How far behind them to stand, in room units: a place in the line. */
export const FOLLOW_GAP = TRAIN_GAP;
/** Within this you stand still: no walking at all. */
export const FOLLOW_NEAR = TRAIN_GAP + 6;
/** A new goal at most this often, and only once theirs moved this far: no stream of walks. */
export const FOLLOW_RETARGET_MS = 200;
export const FOLLOW_MOVE = 16;
/** Gone from the lobby this long counts as left: a dropped connection that comes back does not end a follow. */
export const FOLLOW_LOST_MS = 15_000;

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

/** Where the one followed is: their room (from the directory), their spot when in your room. Null: not in the lobby. */
export type FollowTarget = { room: LobbyRoomId; pos: Point | null } | null;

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

/**
 * You head the line (leader first) that whoever you follow is in: they came to walk behind you since.
 * Your own follow ends then, or every room you go to would send you back to them.
 */
export const leadsThem = (line: readonly string[] | null, you: string, them: string): boolean =>
  line !== null && line[0] === you && line.includes(them);

/** What to do this frame while following. */
export function followAction(input: FollowInput): FollowAction {
  const { target } = input;
  if (!target) return { kind: "stop", reason: "left" };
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
    case "admins":
      return `${name} went into an admin-only room. Stopped following.`;
    case "no_way":
      return `No way to follow ${name} from here.`;
    case "leads":
      return `${name} walks behind you now. You lead.`;
    case "moved":
    case "asked":
      return null;
  }
}
