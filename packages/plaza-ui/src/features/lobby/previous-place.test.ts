import { describe, expect, test } from "vite-plus/test";
import { createPreviousPlace } from "./previous-place";

const at = (room: "lounge" | "cafe", x: number, y: number) => ({ room, pos: { x, y } });

describe("the place /back returns to", () => {
  test("there is nowhere to go back to before the first jump", () => {
    expect(createPreviousPlace().back(at("lounge", 1, 1))).toBeNull();
  });

  test("goes to where you stood before the jump, and again returns to where you started", () => {
    const place = createPreviousPlace();
    place.remember(at("lounge", 100, 200));
    expect(place.back(at("cafe", 5, 5))).toEqual(at("lounge", 100, 200));
    expect(place.back(at("lounge", 100, 200))).toEqual(at("cafe", 5, 5));
  });

  test("a later jump replaces the remembered place, and a missing position is ignored", () => {
    const place = createPreviousPlace();
    place.remember(at("lounge", 1, 1));
    place.remember(null);
    place.remember(at("cafe", 2, 2));
    expect(place.peek()).toEqual(at("cafe", 2, 2));
  });

  test("keeps a copy, so walking on does not move the remembered spot", () => {
    const place = createPreviousPlace();
    const here = at("lounge", 10, 10);
    place.remember(here);
    here.pos.x = 999;
    expect(place.peek()?.pos.x).toBe(10);
  });
});
