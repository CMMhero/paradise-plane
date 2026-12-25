import { roomById } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { facesAway } from "./desk-side";
import { anchor } from "./prop-anchors";

const away = (room: Parameters<typeof roomById>[0]) =>
  roomById(room)
    .objects.filter(facesAway)
    .map((o) => o.id)
    .sort();

test("everything on a desk whose sitter faces us is turned to them, and nothing else is", () => {
  expect(away("office")).toEqual([
    "calendar",
    "candy",
    "fan",
    "inbox",
    "lavalamp",
    "miniplant",
    "newton",
    "paper-1",
    "paper-2",
    "paper-3",
    "paper-4",
    "phone",
    "radio",
    "snowglobe",
    "spinner",
    "stickies-1",
    "stickies-2",
    "stickies-3",
  ]);
  expect(away("library")).toEqual(["laptop-1", "laptop-2", "laptop-3", "paper-2", "paper-3", "stickies"]);
  expect(away("hallway")).toEqual(expect.arrayContaining(["phone", "stickies"]));
  // Desks you stand or sit at with your back to us, and tables, stay as they are.
  for (const room of ["server", "training", "archive", "warehouse", "meeting", "cafe", "rest"] as const)
    expect(away(room), room).toEqual([]);
});

test("a hand goes to the same spot of a thing turned round", () => {
  const phone = roomById("office").objects.find((o) => o.id === "phone")!;
  const [turned, copy] = [anchor(phone, "hand"), anchor({ ...phone }, "hand")];
  expect(turned.x - phone.x).toBeCloseTo(phone.x + phone.w - copy.x);
  expect(turned.y).toBe(copy.y);
});
