import { AVATAR_RADIUS, INTERACT_RANGE, LOBBY_ROOMS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  approachPoint,
  HIT_RADIUS,
  isTap,
  MIN_HIT_PX,
  personHit,
  placeCard,
  TAG_HALF_PX,
  TAG_HEIGHT_PX,
  tapTarget,
} from "./person-pick";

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
    const back = people.slice(0, 1);
    expect(personHit(back, { x: 200 - HIT_RADIUS + 1, y: 200 - AVATAR_RADIUS }, null)).toBe("back");
    expect(personHit(back, { x: 200 - HIT_RADIUS - 12, y: 200 - AVATAR_RADIUS }, null)).toBeNull();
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

  test("a name tag is drawn over the bodies, so it wins over the body behind it", () => {
    // On the back one's body, but also on the front one's tag, which is painted on top.
    expect(personHit(people, { x: 200 - HIT_RADIUS + 1, y: 200 - AVATAR_RADIUS }, null)).toBe("front");
  });

  test("their name tag counts as them, at any zoom", () => {
    const lone = [{ sub: "a", pos: { x: 100, y: 300 } }];
    const tagMiddle = 300 - AVATAR_RADIUS * 2.17 - TAG_HEIGHT_PX / 2;
    // Off to the side of the body circle but on the tag.
    const side = 100 + TAG_HALF_PX - 2;
    expect(Math.hypot(side - 100, tagMiddle - (300 - AVATAR_RADIUS))).toBeGreaterThan(HIT_RADIUS);
    expect(personHit(lone, { x: side, y: tagMiddle }, null)).toBe("a");
    expect(personHit(lone, { x: 100 + TAG_HALF_PX + 4, y: tagMiddle }, null)).toBeNull();
    // Zoomed in 2x the tag is half as many room units wide.
    expect(personHit(lone, { x: 100 + TAG_HALF_PX / 2 + 4, y: 300 - AVATAR_RADIUS * 2.17 - 4 }, null, 2)).toBeNull();
  });

  test("a press that moved is a drag, not a tap", () => {
    expect(isTap({ x: 0, y: 0 }, { x: 6, y: 6 })).toBe(true);
    expect(isTap({ x: 0, y: 0 }, { x: 20, y: 0 })).toBe(false);
  });
});

describe("tapping the room", () => {
  const room = LOBBY_ROOMS.find((candidate) => candidate.seats.length > 0)!;
  const seat = room.seats[0]!;

  test("a person beats the seat they stand on: their card opens and you walk nowhere", () => {
    const people = [
      { sub: "me", pos: { x: seat.x + 300, y: seat.y } },
      { sub: "them", pos: { x: seat.x, y: seat.y } },
    ];
    expect(tapTarget(room, people, { x: seat.x, y: seat.y - AVATAR_RADIUS }, "me", 1, new Set())).toEqual({
      kind: "person",
      sub: "them",
    });
    // Their name tag too.
    const tag = { x: seat.x, y: seat.y - AVATAR_RADIUS * 2.17 - TAG_HEIGHT_PX / 2 };
    expect(tapTarget(room, people, tag, "me", 1, new Set()).kind).toBe("person");
  });

  test("with nobody there, a free seat is walked to and a spot is a walk", () => {
    expect(tapTarget(room, [], { x: seat.x, y: seat.y }, null, 1, new Set())).toEqual({
      kind: "seat",
      seat: seat.id,
      at: { x: seat.x, y: seat.y },
    });
    const taken = tapTarget(room, [], { x: seat.x, y: seat.y }, null, 1, new Set([seat.id]));
    expect(taken).toEqual({ kind: "walk", at: { x: seat.x, y: seat.y } });
  });

  test("tapping yourself is a walk, not a card", () => {
    const people = [{ sub: "me", pos: { x: 500, y: 500 } }];
    expect(tapTarget(room, people, { x: 500, y: 500 - AVATAR_RADIUS }, "me", 1, new Set()).kind).not.toBe("person");
  });
});

describe("walking up for a wave", () => {
  test("in reach: no walking", () => {
    expect(approachPoint({ x: 0, y: 0 }, { x: INTERACT_RANGE * 0.5, y: 0 })).toBeNull();
  });

  test("out of reach: stops on the line to them, inside reach", () => {
    const stop = approachPoint({ x: 0, y: 0 }, { x: 600, y: 0 })!;
    expect(stop.y).toBe(0);
    expect(600 - stop.x).toBeCloseTo(INTERACT_RANGE * 0.5);
    expect(approachPoint(stop, { x: 600, y: 0 })).toBeNull();
  });
});

describe("person card placement", () => {
  const card = { width: 240, height: 180 };
  const phone = { width: 390, height: 780 };

  test("centered above the head when it fits", () => {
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

test("for hands to meet: right beside them, on the side you come from", () => {
  const them = { x: 500, y: 200 };
  expect(approachPoint({ x: 300, y: 260 }, them, 28)).toEqual({ x: 468, y: 200 });
  expect(approachPoint({ x: 600, y: 260 }, them, 28)).toEqual({ x: 532, y: 200 });
  expect(approachPoint({ x: 460, y: 205 }, them, 28)).toBeNull();
});
