import { describe, expect, test } from "vite-plus/test";
import {
  behind,
  FOLLOW_GAP,
  FOLLOW_LOST_MS,
  FOLLOW_NEAR,
  FOLLOW_RETARGET_MS,
  followAction,
  followNow,
  followStopped,
  followStopText,
  leadsThem,
  startFollow,
  stopFollow,
  type FollowInput,
} from "./follow";

const base: FollowInput = {
  room: "lounge",
  pos: { x: 100, y: 100 },
  now: 10_000,
  target: { room: "lounge", pos: { x: 300, y: 100 } },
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

  test("close behind them you stand still", () => {
    const close = {
      ...base,
      target: { room: "lounge" as const, pos: { x: 100 + FOLLOW_NEAR - 1, y: 100 } },
    };
    expect(followAction(close)).toEqual({ kind: "none" });
  });

  test("whoever you follow walks behind you now: you lead, your own follow is over", () => {
    expect(leadsThem(["you", "them"], "you", "them")).toBe(true);
    expect(leadsThem(["you", "one", "them"], "you", "them")).toBe(true);
    expect(leadsThem(["them", "you"], "you", "them")).toBe(false);
    expect(leadsThem(["you", "one"], "you", "them")).toBe(false);
    expect(leadsThem(null, "you", "them")).toBe(false);
    expect(followStopText("leads", "Budi")).toContain("You lead");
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
    const moved = { ...base, target: { room: "cafe" as const, pos: null } };
    expect(followAction(moved)).toEqual({ kind: "journey", room: "cafe" });
    expect(followAction({ ...moved, journeyRoom: "cafe" })).toEqual({ kind: "none" });
    const locked = { ...base, target: { room: "server" as const, pos: null } };
    expect(followAction(locked)).toEqual({ kind: "stop", reason: "admins" });
    expect(followAction({ ...locked, isAdmin: true })).toEqual({ kind: "journey", room: "server" });
  });

  test("stops only when they leave the lobby; being away does not end it", () => {
    expect(followAction({ ...base, target: null })).toEqual({ kind: "stop", reason: "left" });
    expect(followStopText("left", "Ana")).toBe("Ana left the lobby. Stopped following.");
    expect(FOLLOW_LOST_MS).toBeGreaterThanOrEqual(10_000);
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
