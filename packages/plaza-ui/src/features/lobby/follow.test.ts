import { describe, expect, test } from "vite-plus/test";
import {
  behind,
  FOLLOW_GAP,
  FOLLOW_NEAR,
  FOLLOW_RETARGET_MS,
  followAction,
  followNow,
  followStopped,
  followStopText,
  startFollow,
  stopFollow,
  type FollowInput,
  trainAhead,
} from "./follow";

const base: FollowInput = {
  room: "lounge",
  pos: { x: 100, y: 100 },
  now: 10_000,
  target: { room: "lounge", away: false, pos: { x: 300, y: 100 } },
  isAdmin: false,
  lastGoal: null,
  journeyRoom: null,
};

describe("/follow: what to do each frame", () => {
  test("walks to a spot behind them, on your side, keeping the gap", () => {
    const action = followAction(base);
    expect(action).toEqual({ kind: "walk", to: { x: 300 - FOLLOW_GAP, y: 100 } });
    expect(behind({ x: 0, y: 0 }, { x: 0, y: 0 })).toEqual({ x: 0, y: FOLLOW_GAP });
  });

  test("within two tiles you stand still", () => {
    const close = {
      ...base,
      target: { room: "lounge" as const, away: false, pos: { x: 100 + FOLLOW_NEAR - 1, y: 100 } },
    };
    expect(followAction(close)).toEqual({ kind: "none" });
  });

  test("rate limited: no new goal too soon, or while theirs barely moved", () => {
    const goal = { x: 300 - FOLLOW_GAP, y: 100 };
    expect(followAction({ ...base, lastGoal: { ...goal, at: base.now - 50 } })).toEqual({ kind: "none" });
    expect(followAction({ ...base, lastGoal: { x: goal.x - 4, y: 100, at: base.now - FOLLOW_RETARGET_MS } })).toEqual({
      kind: "none",
    });
    expect(
      followAction({ ...base, lastGoal: { x: goal.x - 80, y: 100, at: base.now - FOLLOW_RETARGET_MS } }).kind,
    ).toBe("walk");
  });

  test("they change rooms: a journey there, once; admin-only rooms stop a member, not an admin", () => {
    const moved = { ...base, target: { room: "cafe" as const, away: false, pos: null } };
    expect(followAction(moved)).toEqual({ kind: "journey", room: "cafe" });
    expect(followAction({ ...moved, journeyRoom: "cafe" })).toEqual({ kind: "none" });
    const locked = { ...base, target: { room: "server" as const, away: false, pos: null } };
    expect(followAction(locked)).toEqual({ kind: "stop", reason: "admins" });
    expect(followAction({ ...locked, isAdmin: true })).toEqual({ kind: "journey", room: "server" });
  });

  test("stops when they leave the lobby or go away", () => {
    expect(followAction({ ...base, target: null })).toEqual({ kind: "stop", reason: "left" });
    expect(followAction({ ...base, target: { ...base.target!, away: true } })).toEqual({
      kind: "stop",
      reason: "away",
    });
    expect(followStopText("away", "Ana")).toBe("Ana went away. Stopped following.");
    // Your own stop (moving, /unfollow) needs no toast.
    expect(followStopText("moved", "Ana")).toBeNull();
  });

  test("the store: start, stop once with a reason, nothing to stop after", () => {
    startFollow("ana", "Ana");
    expect(followNow()).toEqual({ sub: "ana", name: "Ana" });
    expect(stopFollow("moved", 5)).toBe(true);
    expect(followNow()).toBeNull();
    expect(followStopped()).toEqual({ reason: "moved", name: "Ana", at: 5 });
    expect(stopFollow("asked")).toBe(false);
  });
});

describe("the train", () => {
  const p = (sub: string, to?: string, t = 0) => ({ sub, following: to ? { sub: to, t } : null });

  test("people behind the same person line up, first come first", () => {
    const people = [p("lead"), p("b", "lead", 2), p("a", "lead", 1), p("c", "lead", 3)];
    expect(["a", "b", "c"].map((you) => trainAhead(people, "lead", you))).toEqual(["lead", "a", "b"]);
  });

  test("someone following a follower rides right behind them, before the next in line", () => {
    const people = [p("lead"), p("a", "lead", 1), p("b", "lead", 2), p("x", "a", 9)];
    expect(trainAhead(people, "a", "x")).toBe("a");
    expect(trainAhead(people, "lead", "b")).toBe("x");
  });

  test("a loop, or a leader who is not here, falls back to the leader", () => {
    expect(trainAhead([p("a", "b", 1), p("b", "a", 2)], "b", "a")).toBe("b");
    expect(trainAhead([p("a", "gone", 1)], "gone", "a")).toBe("gone");
  });
});
