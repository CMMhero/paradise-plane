import { expect, test } from "vite-plus/test";
import { COVER_HEAD_MS, COVER_LATE_MS, coverStep, roomTransition } from "./room-cover";

const at = (ms: number, opacity: number) => ({ ms, opacity });

test("a new room is painted once the fade is running and drawn once it is up", () => {
  expect(coverStep(at(0, 0), true)).toBe("wait");
  expect(coverStep(at(COVER_HEAD_MS, 0.3), true)).toBe("prepare");
  expect(coverStep(at(190, 0.98), true)).toBe("prepare");
  expect(coverStep(at(200, 1), true)).toBe("draw");
});

test("a fade that starts late is waited for: the room never shows through a half clear cover", () => {
  expect(coverStep(at(COVER_HEAD_MS, 0), true)).toBe("wait");
  expect(coverStep(at(300, 0), true)).toBe("wait");
  expect(coverStep(at(300, 0.5), true)).toBe("prepare");
  // One that never runs holds nothing up.
  expect(coverStep(at(COVER_LATE_MS, 0), true)).toBe("draw");
});

test("with nothing over the room, or no fade at all (reduced motion), it draws at once", () => {
  expect(coverStep(null, true)).toBe("draw");
  expect(coverStep(at(0, 0), false)).toBe("draw");
});

test("on foot into the room next door the camera slides; every other way fades", () => {
  const change = { from: "cafe", to: "garden", reducedMotion: false };
  expect(roomTransition({ ...change, way: "door" })).toBe("slide");
  expect(roomTransition({ ...change, way: "moved" })).toBe("slide");
  expect(roomTransition({ ...change, way: "door", reducedMotion: true })).toBe("cut");
  for (const way of ["lift", "pick"] as const) expect(roomTransition({ ...change, way })).toBe("fade");
  // The fire stairs run up behind the wall, and nobody walks from the cafe into the office.
  expect(roomTransition({ way: "door", from: "office", to: "stairwell", reducedMotion: false })).toBe("fade");
  expect(roomTransition({ way: "moved", from: "cafe", to: "office", reducedMotion: false })).toBe("fade");
});
