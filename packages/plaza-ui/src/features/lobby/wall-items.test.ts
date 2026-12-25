import { LOBBY_ROOMS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { recordingPaint, type PaintCall } from "./room-art-kit";
import { paintObject } from "./room-art-world";
import { describeItem, wallClashes, wallItems, type WallItem } from "./wall-audit.test-util";
import { objectReach, placeOnWall, slotNear, spanFree } from "./wall-slots";

/**
 * Nothing on a top wall covers anything else: picture frames, clocks, windows, screens, boards,
 * shelves, posters, switches, AC cassettes, extinguishers, door frames and the season decor, in
 * every room (a new room, such as the musholla, is checked as soon as it is in LOBBY_ROOMS). The
 * boxes are what the painters really paint (wall-audit.test-util.ts), not the data's guesses.
 *
 * A clash that is meant (an appliance on the counter in front of the splashback) goes in ALLOWED
 * with its reason, and must still be painted in the right order: the second id over the first.
 */
const ALLOWED: readonly { room: string; under: string; over: string; why: string }[] = [
  { room: "library", under: "decor@360,30", over: "object:book", why: "the book lies on the wall shelf" },
  { room: "pantry", under: "decor@40,50", over: "object:coffee", why: "the coffee machine stands on the counter" },
  { room: "pantry", under: "decor@248,50", over: "object:microwave", why: "the microwave stands on the counter" },
  {
    room: "pantry",
    under: "decor@248,50",
    over: "object:filter",
    why: "the filter stands in the gap, against the counter's end",
  },
  { room: "pantry", under: "decor@504,50", over: "object:espresso", why: "the espresso machine stands on the counter" },
  { room: "pantry", under: "decor@40,50", over: "object:vanity", why: "the vanity mirror hangs on the tiles" },
  // A meeting room's glass front, and the door of glass in it (the frame is drawn by the room).
  ...(
    [
      ["meeting", "door:lounge", "decor@22,8", "decor@32,8"],
      ["meeting-valve", "door:office", "decor@22,8", "decor@30,8"],
      ["meeting-pipe", "door:lounge", "decor@602,8", "decor@690,8"],
    ] as const
  ).flatMap(([room, door, front, leaf]) => [
    { room, under: door, over: front, why: "the front is drawn round the door" },
    { room, under: door, over: leaf, why: "the door's own leaves" },
    { room, under: front, over: leaf, why: "the door in the glass front" },
  ]),
  ...["restroom-men", "restroom-women"].flatMap((room) =>
    ["sink-1", "sink-2", "sink-3", "bathduck"].map((id) => ({
      room,
      under: "decor@70,84",
      over: `object:${id}`,
      why: "it is set in, or sits on, the counter",
    })),
  ),
];

const clashText = (room: string, a: WallItem, b: WallItem, why: string) =>
  `${room}: ${why} ${describeItem(a)} <> ${describeItem(b)}`;

describe("wall items", { timeout: 120_000 }, () => {
  const audit = LOBBY_ROOMS.map((room) => ({ room, items: wallItems(room) }));

  test("every room has things on its wall to check", () => {
    for (const { room, items } of audit)
      if (room.id !== "garden") expect(items.filter((i) => i.source !== "season").length, room.id).toBeGreaterThan(2);
  });

  test("no two wall things cover each other, and what stands in front is painted in front", () => {
    const found: string[] = [];
    for (const { room, items } of audit)
      for (const clash of wallClashes(items)) {
        const allowed = ALLOWED.find(
          (a) =>
            a.room === room.id &&
            [clash.a.id, clash.b.id].includes(a.under) &&
            [clash.a.id, clash.b.id].includes(a.over),
        );
        if (!allowed) {
          found.push(clashText(room.id, clash.a, clash.b, clash.why));
          continue;
        }
        const under = clash.a.id === allowed.under ? clash.a : clash.b;
        const over = under === clash.a ? clash.b : clash.a;
        if (over.rank <= under.rank) found.push(clashText(room.id, under, over, "painted under"));
      }
    expect(found).toEqual([]);
  });

  test("every allowed clash still happens (a stale entry hides nothing)", () => {
    for (const allowed of ALLOWED) {
      const items = audit.find(({ room }) => room.id === allowed.room)?.items ?? [];
      const ids = new Set(items.map((item) => item.id));
      expect(
        ids.has(allowed.under) && ids.has(allowed.over),
        `${allowed.room}: ${allowed.under} / ${allowed.over}`,
      ).toBe(true);
    }
  });

  test("wall things stay inside the wall, between the side walls", () => {
    const outside: string[] = [];
    for (const { room, items } of audit)
      for (const item of items)
        if (item.mounted && (item.x < 0 || item.x + item.w > room.size.width || item.y < 0))
          outside.push(`${room.id}: ${describeItem(item)}`);
    expect(outside).toEqual([]);
  });
});

describe("wall slots", () => {
  test("a lift's reach is what its art covers", () => {
    for (const room of LOBBY_ROOMS)
      for (const object of room.objects.filter((o) => o.kind === "lift")) {
        const calls: PaintCall[] = [];
        paintObject(recordingPaint(calls), object);
        const art = calls.filter((c) => c.op !== "glow" && c.op !== "contact");
        const reach = objectReach(object);
        expect(Math.min(...art.map((c) => c.x)), room.id).toBe(reach.x);
        expect(Math.max(...art.map((c) => c.x + c.w)), room.id).toBe(reach.x + reach.w);
      }
  });

  test("spanFree keeps the gap", () => {
    expect(spanFree(0, 10, [[20, 30]], 8)).toBe(true);
    expect(spanFree(0, 10, [[20, 30]], 12)).toBe(false);
    expect(spanFree(31, 40, [[20, 30]])).toBe(true);
  });

  test("slotNear takes the preferred spot when free, else the nearest free edge", () => {
    expect(slotNear(50, 20, [0, 200], [])).toBe(40);
    // 30..70 is taken: a 20 slot wanting the middle goes to the nearer side, 8 clear.
    expect(slotNear(52, 20, [0, 200], [[30, 70]])).toBe(78);
    expect(slotNear(46, 20, [0, 200], [[30, 70]])).toBe(2);
    expect(slotNear(50, 20, [0, 60], [[0, 60]])).toBeNull();
  });

  test("placeOnWall keeps placed things clear of each other", () => {
    const xs = placeOnWall(
      [0, 300],
      [[100, 160]],
      [
        { prefer: 130, width: 40 },
        { prefer: 140, width: 40 },
      ],
    );
    expect(xs).toEqual([52, 168]);
  });
});
