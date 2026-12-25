import {
  DEFAULT_AVATAR,
  isLocker,
  isMirror,
  isShoeRack,
  LOBBY_ROOMS,
  LOBBY_SHOES,
  lockedPicks,
  lockedParts,
  objectNear,
  roomById,
  type LobbyAvatar,
  type LockedPart,
} from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { PARTS } from "./avatar-parts";
import {
  blockedPick,
  changedFields,
  onCanvas,
  poseMotion,
  rackFootwear,
  reflected,
  reflectedFacing,
  SHOE_BEND_MS,
  slipperStep,
  SLIPPERS,
  tryOnReducer,
  withShoes,
} from "./wardrobe";

const look: LobbyAvatar = { ...DEFAULT_AVATAR, shoes: "sneakers", outfit: "tee" };
const lock = (field: LockedPart["field"], value: string, level = 3): LockedPart => ({
  field,
  value,
  level,
  seasons: [],
  badge: null,
  pack: null,
  price: null,
  requirement: "",
});

test("racks stand at the lobby entrance, the rest area door, the garden gate and the musholla; mirrors in the lobby, rest area, pantry and restrooms", () => {
  const where = (test: (o: Parameters<typeof isShoeRack>[0]) => boolean) =>
    LOBBY_ROOMS.filter((room) => room.objects.some(test))
      .map((room) => room.id)
      .sort();
  expect(where(isShoeRack)).toEqual(["garden", "hallway", "musholla", "rest"]);
  expect(where(isMirror)).toEqual(["hallway", "pantry", "rest", "restroom-men", "restroom-women"]);
  // The gym's locker row opens the same outfit panel as the mirrors.
  expect(where(isLocker)).toEqual(["gym"]);
  // The big rack is by the entrance (the bottom wall, near the spawn); its spot is where E picks it.
  const hall = roomById("hallway");
  const rack = hall.objects.find((o) => o.bind === "shoerack")!;
  expect(rack.y + rack.h).toBeGreaterThan(hall.size.height - 90);
  expect(Math.abs(rack.x - (hall.spawn.x + hall.spawn.w))).toBeLessThan(400);
  for (const room of LOBBY_ROOMS)
    for (const o of room.objects.filter((x) => isShoeRack(x) || isMirror(x) || isLocker(x)))
      expect(objectNear(room, o.stand)?.id, `${room.id}/${o.id}`).toBe(o.id);
});

test("the rack lists every shoe from the parts table, grouped, with locks for what is still shut", () => {
  const items = rackFootwear("sneakers", [lock("shoes", "safetyboots"), lock("shoes", "sneakers")]);
  expect(items.map((i) => i.value).sort()).toEqual(
    LOBBY_SHOES.filter((v) => v !== "none")
      .slice()
      .sort(),
  );
  for (const value of [
    "slippers",
    "flipflops",
    "sandals",
    "loafers",
    "boots",
    "safetyboots",
    "heels",
    "clogs",
    "guest",
  ])
    expect(
      items.some((i) => i.value === value),
      value,
    ).toBe(true);
  expect(items[0]!.value).toBe("guest");
  expect(items.find((i) => i.value === "safetyboots")!.locked?.level).toBe(3);
  // The pair already worn is never shown locked (it stays saveable).
  expect(items.find((i) => i.value === "sneakers")!.locked).toBeNull();
  expect(items.find((i) => i.value === "slippers")!.label).toBe(PARTS.shoes.slippers);
  expect(SLIPPERS).toBe("slippers");
});

test("rack shoes are free except a few, and the server's gate refuses a shut pair but keeps one already worn", () => {
  const shut = lockedParts({ level: 1 })
    .filter((p) => p.field === "shoes")
    .map((p) => p.value);
  for (const free of ["slippers", "guest", "sandals", "flipflops", "sneakers", "loafers", "heels"])
    expect(shut, free).not.toContain(free);
  expect(shut).toContain("safetyboots");
  expect(shut).toContain("clogs");
  // What `PUT /api/lobby/avatar` checks.
  expect(lockedPicks(withShoes(look, "safetyboots"), look, { level: 1 })).toEqual([
    { field: "shoes", value: "safetyboots", level: 3 },
  ]);
  expect(lockedPicks(withShoes(look, "slippers", "#3c64b1"), look, { level: 1 })).toEqual([]);
  const wearing = withShoes(look, "safetyboots");
  expect(lockedPicks({ ...wearing, hat: "none" }, wearing, { level: 1 })).toEqual([]);
});

test("try on previews without saving, then revert or a save that keeps what is still being tried", () => {
  let s = { saved: look, draft: look };
  s = tryOnReducer(s, { kind: "try", field: "hat", value: "beanie" });
  s = tryOnReducer(s, { kind: "try", field: "outfit", value: "hoodie" });
  expect(changedFields(s).sort()).toEqual(["hat", "outfit"]);
  expect(s.saved).toBe(look);
  expect(tryOnReducer(s, { kind: "revert" }).draft).toEqual(look);
  // The server confirms a save of the hat elsewhere: the outfit stays on trial.
  const saved = { ...look, hat: "beanie" as const };
  const next = tryOnReducer(s, { kind: "saved", avatar: saved });
  expect(next.saved).toBe(saved);
  expect(next.draft.outfit).toBe("hoodie");
  expect(changedFields(next)).toEqual(["outfit"]);
  // A look preset replaces the draft wholesale.
  expect(tryOnReducer(s, { kind: "look", look: saved }).draft).toBe(saved);
});

test("a shut pick blocks the save; the same value already saved does not", () => {
  const locked = [lock("hat", "crown", 30)];
  const trying = tryOnReducer({ saved: look, draft: look }, { kind: "try", field: "hat", value: "crown" });
  expect(blockedPick(trying, locked)?.value).toBe("crown");
  const wearing = { ...look, hat: "crown" as const };
  expect(blockedPick({ saved: wearing, draft: { ...wearing, outfit: "hoodie" } }, locked)).toBeNull();
});

test("the shoe bend lasts 600 ms, eases in and out and leans the way you face", () => {
  const at = 1_000;
  const pose = { kind: "shoes" as const, at };
  expect(poseMotion(pose, "right", at)!.turn).toBeCloseTo(0);
  const mid = poseMotion(pose, "right", at + SHOE_BEND_MS / 2)!;
  expect(mid.turn).toBeGreaterThan(0.3);
  expect(mid.lift).toBeLessThan(0);
  expect(poseMotion(pose, "left", at + SHOE_BEND_MS / 2)!.turn).toBeLessThan(-0.3);
  // Smooth: a quarter in is part of the way down.
  const quarter = poseMotion(pose, "right", at + SHOE_BEND_MS * 0.2)!.turn;
  expect(quarter).toBeGreaterThan(0);
  expect(quarter).toBeLessThan(mid.turn);
  expect(poseMotion(pose, "right", at + SHOE_BEND_MS)).toBeNull();
  expect(poseMotion(null, "right", at)).toBeNull();
  expect(poseMotion({ kind: "mirror", at }, "down", at + 300)).not.toBeNull();
});

test("slippers go on in the rest area and garden only when switched on, and come off on the way out", () => {
  expect(slipperStep(false, "rest", "sneakers", null)).toBeNull();
  expect(slipperStep(true, "rest", "sneakers", null)).toEqual({ put: "slippers", remember: "sneakers" });
  expect(slipperStep(true, "garden", "slippers", "sneakers")).toBeNull();
  expect(slipperStep(true, "rest", "sneakers", null, false)).toBeNull();
  expect(slipperStep(true, "hallway", "slippers", "sneakers")).toEqual({ put: "sneakers", remember: null });
  // Changed by hand in the cosy room: left alone, and forgotten.
  expect(slipperStep(true, "office", "boots", "sneakers")).toEqual({ put: "boots", remember: null });
  expect(slipperStep(true, "office", "boots", null)).toBeNull();
});

test("a mirror reflects only people in front of it and in range; off-screen mirrors are skipped", () => {
  const mirror = { x: 100, y: 10, w: 48, h: 84, stand: { x: 124, y: 168 } };
  const people = [
    { id: "near", pos: { x: 124, y: 170 } },
    { id: "far", pos: { x: 124, y: 500 } },
    { id: "behind", pos: { x: 124, y: 50 } },
    { id: "side", pos: { x: 260, y: 200 } },
  ];
  expect(reflected(mirror, people).map((p) => p.id)).toEqual(["near", "side"]);
  expect(reflected(mirror, people, 1).map((p) => p.id)).toEqual(["near"]);
  const canvas = { width: 800, height: 600 };
  expect(onCanvas({ a: 2, d: 2, e: 0, f: 0 }, mirror, canvas)).toBe(true);
  expect(onCanvas({ a: 2, d: 2, e: -1000, f: 0 }, mirror, canvas)).toBe(false);
  expect(onCanvas({ a: 2, d: 2, e: 0, f: 700 }, mirror, canvas)).toBe(false);
  expect(reflectedFacing("up")).toBe("down");
  expect(reflectedFacing("right")).toBe("left");
});
