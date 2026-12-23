import type { LobbyPerson } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { TRAIN_RANGE, trainOffer } from "./train-offer";

const placed = (sub: string, x: number, following: string | null = null, t = 0) => ({
  entry: {
    person: { sub, name: sub.toUpperCase(), following: following ? { sub: following, t } : null } as LobbyPerson,
  },
  pos: { x, y: 0 },
});

describe("trainOffer", () => {
  const line = [placed("a", 0), placed("b", -40, "a", 1), placed("c", -80, "a", 2)];

  test("offers the place behind the last one, following whoever leads", () => {
    expect(trainOffer([...line, placed("me", -120)], "me", { x: -120, y: 0 })).toEqual({
      leader: "a",
      name: "A",
      size: 3,
      place: { x: -120, y: 0 },
    });
  });

  test("nothing for people who walk alone, a train you are in, or one too far off", () => {
    expect(trainOffer([placed("a", 0), placed("me", 10)], "me", { x: 10, y: 0 })).toBeNull();
    expect(trainOffer([...line, placed("me", -120, "a", 3)], "me", { x: -120, y: 0 })).toBeNull();
    expect(trainOffer([...line, placed("x", 500, "me", 1), placed("me", 500)], "me", { x: 500, y: 0 })).toBeNull();
    const far = -80 - TRAIN_RANGE - 5;
    expect(trainOffer([...line, placed("me", far)], "me", { x: far, y: 0 })).toBeNull();
  });
});
