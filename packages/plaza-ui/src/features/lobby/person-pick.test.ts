import { AVATAR_RADIUS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { HIT_RADIUS, isTap, MIN_HIT_PX, personHit, placeCard } from "./person-pick";

describe("person hit test", () => {
  const people = [
    { sub: "back", pos: { x: 200, y: 200 } },
    { sub: "front", pos: { x: 210, y: 215 } },
    { sub: "me", pos: { x: 400, y: 200 } },
  ];

  test("overlapping characters: the one drawn in front (lower on screen) wins", () => {
    expect(personHit(people, { x: 205, y: 200 - AVATAR_RADIUS }, null)).toBe("front");
  });

  test("the radius matches the drawn body, and a miss is null", () => {
    expect(personHit(people, { x: 200 - HIT_RADIUS + 1, y: 200 - AVATAR_RADIUS }, null)).toBe("back");
    expect(personHit(people, { x: 200 - HIT_RADIUS - 12, y: 200 - AVATAR_RADIUS }, null)).toBeNull();
    expect(personHit(people, { x: 700, y: 700 }, null)).toBeNull();
  });

  test("you are never picked", () => {
    expect(personHit(people, { x: 400, y: 200 - AVATAR_RADIUS }, "me")).toBeNull();
    expect(personHit(people, { x: 400, y: 200 - AVATAR_RADIUS }, null)).toBe("me");
  });

  test("zoomed far out a fingertip still gets a target of MIN_HIT_PX", () => {
    const scale = 0.4;
    const reach = MIN_HIT_PX / scale;
    expect(reach).toBeGreaterThan(HIT_RADIUS);
    const lone = [{ sub: "a", pos: { x: 0, y: 0 } }];
    expect(personHit(lone, { x: reach - 1, y: -AVATAR_RADIUS }, null, scale)).toBe("a");
    expect(personHit(lone, { x: reach - 1, y: -AVATAR_RADIUS }, null, 1)).toBeNull();
  });

  test("a press that moved is a drag, not a tap", () => {
    expect(isTap({ x: 0, y: 0 }, { x: 6, y: 6 })).toBe(true);
    expect(isTap({ x: 0, y: 0 }, { x: 20, y: 0 })).toBe(false);
  });
});

describe("person card placement", () => {
  const card = { width: 240, height: 180 };
  const phone = { width: 390, height: 780 };

  test("centred above the head when it fits", () => {
    expect(placeCard({ x: 200, y: 400 }, card, phone)).toEqual({ left: 80, top: 400 - 12 - 180, above: true });
  });

  test("near the top it goes under the feet instead", () => {
    const at = placeCard({ x: 200, y: 60 }, card, phone, { below: 70 });
    expect(at.above).toBe(false);
    expect(at.top).toBe(130);
  });

  test("clamped inside the stage at the edges, and off the action bar", () => {
    expect(placeCard({ x: 5, y: 400 }, card, phone).left).toBe(8);
    expect(placeCard({ x: 385, y: 400 }, card, phone).left).toBe(390 - 240 - 8);
    const low = placeCard({ x: 200, y: 760 }, card, phone, { bottomInset: 68 });
    expect(low.top + card.height).toBeLessThanOrEqual(780 - 68 - 8);
    // A stage smaller than the card still keeps its corner on screen.
    expect(placeCard({ x: 50, y: 50 }, card, { width: 200, height: 150 })).toMatchObject({ left: 8, top: 8 });
  });
});
