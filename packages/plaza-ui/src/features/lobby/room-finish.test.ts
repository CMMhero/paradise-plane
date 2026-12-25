import { LOBBY_ROOMS } from "@plaza/contracts";
import { describe, expect, it } from "vite-plus/test";
import { OUTDOOR } from "./room-art-world";
import { recordingPaint, type PaintCall } from "./room-art-kit";
import { paintFinish } from "./room-finish";

const palette = { floorA: "#c0b0a0", floorB: "#b0a090", wall: "#8090a0", wallTrim: "#506070", window: "#d0e0f0" };

describe("room finishes", () => {
  for (const room of LOBBY_ROOMS) {
    const calls: PaintCall[] = [];
    const laid = paintFinish(recordingPaint(calls), room, palette);
    if (["garage", "warehouse"].includes(room.id) || OUTDOOR.has(room.id)) {
      it(`${room.id} keeps its own ground`, () => expect(laid).toBe(false));
      continue;
    }
    it(`${room.id} has a floor and walls of its own`, () => {
      expect(laid).toBe(true);
      const covers = (y0: number, y1: number) =>
        calls.some((c) => c.x <= 0 && c.x + c.w >= room.size.width && c.y <= y0 && c.y + c.h >= y1);
      const bottom = room.walk.minY - 26;
      expect(covers(0, bottom)).toBe(true);
      expect(covers(bottom, room.size.height)).toBe(true);
    });
    it(`${room.id} batches what repeats`, () => {
      // A piece per tile would be hundreds; the layer is repainted after every zoom.
      const most = room.id === "lounge" || room.id === "rest" ? 1200 : 70;
      expect(calls.length).toBeLessThan(most);
    });
  }
});
