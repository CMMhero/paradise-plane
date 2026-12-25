import { ACCESS_BINDS, accessObjects, CASHIER_SPOT, LOBBY_ROOMS, type LobbyRoomId } from "@plaza/contracts";
import { describe, expect, test, vi } from "vite-plus/test";
import { shopBought } from "../../lib/shop-events";
import { appForPath } from "./apps/lobby-apps";
import { cashierHands, cashierPose, isThanking, THANKS_MS } from "./cashier-draw";
import { accessHandlers } from "./world-access";
import { objectHandler, objectVerb } from "./world-objects";

const placed = LOBBY_ROOMS.flatMap((room) => accessObjects(room.id).map((object) => ({ room, object })));

describe("ways into Plaza's pages", () => {
  test("every one is in its room, says what it does and opens a lobby panel", () => {
    expect(new Set(placed.map(({ object }) => object.bind))).toEqual(new Set(ACCESS_BINDS));
    for (const { room, object } of placed) {
      expect(room.objects, object.id).toContain(object);
      expect(objectVerb(object), object.id).toMatch(/^(Open|See|Set|Go)/);
      const opened: string[] = [];
      objectHandler(object)!.run!({
        object,
        room,
        openPath: (path) => opened.push(path),
        openTool: (tool) => opened.push(tool),
        toast: () => undefined,
      });
      expect(opened, object.id).toHaveLength(1);
      if (object.bind === "gokiosk") expect(opened).toEqual(["goto"]);
      else expect(appForPath(opened[0]!), opened[0]).not.toBeNull();
    }
    expect(Object.keys(accessHandlers())).toHaveLength(ACCESS_BINDS.length);
  });

  test("every floor has a Go to screen or directory by its lift", () => {
    const binds = (id: LobbyRoomId) => LOBBY_ROOMS.find((room) => room.id === id)!.objects.map((object) => object.bind);
    expect(binds("hallway")).toContain("directory");
    for (const id of ["office", "lounge", "rest"] as const) expect(binds(id)).toContain("gokiosk");
  });
});

describe("the cashier", () => {
  test("works on her own, looks up at someone coming and greets them once in a while", () => {
    const alone = new Set(Array.from({ length: 19 }, (_, s) => cashierPose(s * 1_000, [], false).doing));
    expect(alone).toEqual(new Set(["wipe", "look", "till", "wait"]));
    expect(cashierPose(0, [{ x: CASHIER_SPOT.x + 214, y: CASHIER_SPOT.frontY }], false).facing).toBe("right");
    const near = [{ x: CASHIER_SPOT.x, y: CASHIER_SPOT.frontY }];
    expect(cashierPose(0, near, false, 1_000).doing).toBe("greet");
    expect(cashierPose(0, near, false, 5_000)).toMatchObject({ doing: "wait", wave: 0, facing: "down" });
  });

  test("stands still with reduced motion, and the same clock gives the same round", () => {
    expect(cashierPose(3_000, [{ x: CASHIER_SPOT.x, y: CASHIER_SPOT.frontY }], true, 1_000)).toMatchObject({
      doing: "wait",
      wave: 0,
    });
    expect(cashierPose(12_345, [], false)).toEqual(cashierPose(12_345, [], false));
    expect(cashierHands("greet", 0)).toBeNull();
    expect({ ...cashierHands("wipe", 500) }).toEqual({ ...cashierHands("wipe", 500) });
  });

  test("thanks the buyer, in this browser, for a few seconds", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    expect(isThanking()).toBe(false);
    shopBought();
    expect(isThanking()).toBe(true);
    vi.advanceTimersByTime(THANKS_MS);
    expect(isThanking()).toBe(false);
    vi.useRealTimers();
  });

  test("waits with her thanks while a window covers the room", () => {
    vi.useFakeTimers({ now: 2_000_000 });
    let open = true;
    vi.stubGlobal("document", { querySelector: () => (open ? {} : null) });
    shopBought();
    for (let i = 0; i < 20; i += 1) {
      expect(isThanking()).toBe(true);
      vi.advanceTimersByTime(1_000);
    }
    open = false;
    expect(isThanking()).toBe(true);
    vi.advanceTimersByTime(THANKS_MS);
    expect(isThanking()).toBe(false);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
