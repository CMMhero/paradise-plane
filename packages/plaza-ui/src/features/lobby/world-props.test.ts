import { LOBBY_ROOMS, LOBBY_SECRETS, objectKind, roomById, type RoomObject } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { boardFeed } from "./boards/board-feed";
import { THING_ART } from "./room-art-props";
import { clockSaying, colonOn, handAngles, ledText, wishTime } from "./world-clocks";
import { activityMotion, burst, goldenCup, konamiKey, pickUpPlane, resetFx, stepPlay, throwPlane } from "./world-fx";
import { objectAction, objectHandler, objectVerb } from "./world-objects";
import { plantState, rcCarAt, TIPS, vaneAngle } from "./world-props";
import { readPlay, resetPlay, setPlayFrame, setPlaySender, type PlayFrame } from "./world-play";

const NEW_KINDS = new Set(["clock", "prop", "doodle", "exercise", "play", "toggle", "camera", "tv"]);
const things = LOBBY_ROOMS.flatMap((room) =>
  room.objects.filter((object) => NEW_KINDS.has(object.kind)).map((object) => ({ room, object })),
);

const frameIn = (roomId: Parameters<typeof roomById>[0], extra: Partial<PlayFrame> = {}): PlayFrame => ({
  room: roomById(roomId),
  you: "me",
  self: null,
  moving: false,
  facing: "right",
  people: [],
  objects: undefined,
  now: 0,
  reducedMotion: true,
  font: "sans-serif",
  scale: 1,
  ...extra,
});

afterEach(() => {
  resetPlay();
  resetFx();
});

describe("the playful objects", () => {
  test("there are clocks, switches, gym kit, games, gadgets and cameras across the building", () => {
    const binds = new Set(things.map(({ object }) => object.bind));
    for (const bind of [
      "analog",
      "digital",
      "lights",
      "blinds",
      "fan",
      "tv",
      "treadmill",
      "punchbag",
      "yoga",
      "pullup",
    ])
      expect(binds, bind).toContain(bind);
    for (const bind of ["arcade", "jukebox", "photobooth", "dartboard", "rubik", "rccar", "piano", "laptop", "planes"])
      expect(binds, bind).toContain(bind);
    for (const bind of ["planter", "pondfeed", "duck", "feeder", "gnome", "vane", "fishtank", "cctv", "cctv-wall"])
      expect(binds, bind).toContain(bind);
    // Wall clocks wherever there was one, plus an LED clock in the hallway and the office.
    for (const id of ["hallway", "office", "training", "pantry", "cafe", "lounge"] as const)
      expect(
        roomById(id).objects.some((object) => object.kind === "clock" && object.bind === "analog"),
        id,
      ).toBe(true);
    for (const id of ["hallway", "office"] as const)
      expect(
        roomById(id).objects.some((object) => object.bind === "digital"),
        id,
      ).toBe(true);
  });

  test("every one has still art, a verb of its own and does something", () => {
    for (const { room, object } of things) {
      const where = `${room.id}/${object.id}`;
      expect(THING_ART, where).toContain(object.bind ?? object.kind);
      expect(objectHandler(object), where).not.toBeNull();
      const verb = objectVerb(object);
      expect(verb.length, where).toBeGreaterThan(3);
      const action = objectAction(object);
      if (objectKind(object.kind).mode === "server") expect(action, where).toBe("use");
      else expect(["run", "panel"], where).toContain(action);
    }
  });

  test("switch verbs follow the shared state", () => {
    const rest = LOBBY_ROOMS.find((room) => room.objects.some((object) => object.bind === "fan"))!;
    const fan = rest.objects.find((object) => object.bind === "fan")!;
    setPlayFrame(frameIn(rest.id));
    expect(objectVerb(fan)).toBe("Turn the fan on");
    setPlayFrame(frameIn(rest.id, { objects: new Map([[fan.id, { by: "x", until: Date.now() + 60_000 }]]) }));
    expect(objectVerb(fan)).toBe("Turn the fan off");
  });

  test("the TVs open the Watch panel; the remote flips your own pretend channels", () => {
    const lounge = roomById("lounge");
    const tv = lounge.objects.find((object) => object.id === "tv")!;
    expect(objectAction(tv)).toBe("panel");
    expect(objectVerb(tv)).toBe("Watch together");
    expect(objectAction(roomById("training").objects.find((object) => object.id === "tv-training")!)).toBe("panel");
    const remote = lounge.objects.find((object) => object.bind === "remote")!;
    setPlayFrame(frameIn("lounge"));
    const run = () =>
      objectHandler(remote)!.run!({
        object: remote,
        room: lounge,
        openPath: () => {},
        openTool: () => {},
        toast: () => {},
      });
    run();
    expect(readPlay("tvOn", false)).toBe(true);
    expect(readPlay("tvChannel", -1)).toBe(0);
    for (let i = 0; i < 4; i++) run();
    expect(readPlay("tvChannel", -1)).toBe(4);
    run();
    expect(readPlay("tvOn", true)).toBe(false);
  });

  test("each secret that belongs to an object points at one in its room", () => {
    for (const secret of LOBBY_SECRETS) {
      if (!("object" in secret)) continue;
      for (const id of secret.rooms ?? [])
        expect(
          roomById(id).objects.some((o) => o.id === secret.object),
          `${secret.id} in ${id}`,
        ).toBe(true);
    }
    expect(LOBBY_SECRETS.length).toBeGreaterThanOrEqual(12);
  });
});

describe("clocks", () => {
  test("hands point by local time; the second hand sweeps unless ticking", () => {
    const at = new Date(2026, 11, 20, 3, 0, 15, 500);
    const smooth = handAngles(at);
    expect(smooth.hour).toBeCloseTo((3 / 12) * Math.PI * 2 + ((15.5 / 3600) * Math.PI * 2) / 12, 5);
    expect(smooth.second).toBeCloseTo((15.5 / 60) * Math.PI * 2, 5);
    expect(handAngles(at, true).second).toBeCloseTo((15 / 60) * Math.PI * 2, 5);
  });

  test("the LED panel reads HH:MM:SS with a blinking colon, and a tap tells the date and zone", () => {
    const at = new Date(2026, 11, 20, 9, 5, 7, 250);
    expect(ledText(at)).toBe("09:05:07");
    expect(colonOn(at)).toBe(true);
    expect(colonOn(new Date(2026, 11, 20, 9, 5, 7, 750))).toBe(false);
    expect(clockSaying(at)).toMatch(/09:05 · .+ \(UTC[+-]\d/);
    expect(wishTime(new Date(2026, 0, 1, 11, 11))).toBe(true);
    expect(wishTime(new Date(2026, 0, 1, 11, 12))).toBe(false);
  });
});

describe("growing, driving and the wind", () => {
  test("the planter grows a stage per day watered and wilts after two dry days", () => {
    expect(plantState({ days: [] }, "2026-12-20")).toEqual({ stage: 0, wilted: true });
    const week = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"];
    expect(plantState({ days: week }, "2026-12-20")).toEqual({ stage: 5, wilted: false });
    expect(plantState({ days: week }, "2026-12-22")).toEqual({ stage: 5, wilted: true });
    expect(plantState({ days: week }, "2026-12-28").stage).toBeLessThan(5);
  });

  test("the RC car keeps to its loop on the mat", () => {
    const mat = roomById("lounge").objects.find((object) => object.bind === "rccar")!;
    for (let k = 0; k < 2; k += 0.07) {
      const car = rcCarAt(mat, k);
      expect(car.x).toBeGreaterThanOrEqual(mat.x);
      expect(car.x).toBeLessThanOrEqual(mat.x + mat.w);
      expect(car.y).toBeGreaterThanOrEqual(mat.y);
      expect(car.y).toBeLessThanOrEqual(mat.y + mat.h);
    }
  });

  test("the vane turns once in ten minutes", () => {
    expect(vaneAngle(0)).toBeCloseTo(0, 5);
    expect(vaneAngle(300_000) % (Math.PI * 2)).toBeGreaterThan(2.5);
    expect(TIPS.length).toBeGreaterThan(5);
  });
});

describe("secrets and play in the room", () => {
  test("about one coffee in twenty is golden, the same answer every time", () => {
    let golden = 0;
    for (let i = 0; i < 2000; i++)
      if (goldenCup("me", new Date(1_800_000_000_000 + i * 31_000).toISOString())) golden += 1;
    expect(golden).toBeGreaterThan(60);
    expect(golden).toBeLessThan(140);
    const until = new Date(1_800_000_000_000).toISOString();
    expect(goldenCup("me", until)).toBe(goldenCup("me", until));
  });

  test("the Konami code completes only in order", () => {
    const keys = [
      "ArrowUp",
      "ArrowUp",
      "ArrowDown",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "ArrowLeft",
      "ArrowRight",
      "b",
    ];
    for (const key of keys) expect(konamiKey(key)).toBe(false);
    expect(konamiKey("A")).toBe(true);
    expect(konamiKey("a")).toBe(false);
  });

  test("a piggy bank fills at ten coins and tells the server once", () => {
    const sent: unknown[] = [];
    setPlaySender((data) => sent.push(data));
    const cafe = roomById("cafe");
    const piggy = cafe.objects.find((object) => object.bind === "piggy")!;
    setPlayFrame(frameIn("cafe", { self: piggy.stand }));
    const run = objectHandler(piggy)!.run!;
    for (let i = 0; i < 20; i++)
      run({ object: piggy, room: cafe, openPath: () => {}, openTool: () => {}, toast: () => {} });
    expect(sent).toEqual([{ kind: "secret", id: "piggy-full" }]);
  });

  test("standing quietly before the hallway painting reveals its message", () => {
    const sent: unknown[] = [];
    setPlaySender((data) => sent.push(data));
    const hallway = roomById("hallway");
    const painting = hallway.objects.find((object) => object.bind === "painting")!;
    setPlayFrame(frameIn("hallway", { self: painting.stand }));
    stepPlay({ room: hallway, self: painting.stand, moving: false, status: null, pets: [], now: 1_000 });
    stepPlay({ room: hallway, self: painting.stand, moving: false, status: null, pets: [], now: 3_000 });
    expect(sent).toEqual([]);
    stepPlay({ room: hallway, self: painting.stand, moving: false, status: null, pets: [], now: 6_000 });
    expect(sent).toEqual([{ kind: "secret", id: "hidden-message" }]);
  });

  test("paper planes land inside the room and can be picked up there", () => {
    const training = roomById("training");
    const from = { x: 600, y: 500 };
    const { distance, to } = throwPlane(training, from, "right", "me:1", 0);
    expect(distance).toBeGreaterThan(100);
    expect(to.x).toBeGreaterThan(from.x);
    expect(to.x).toBeLessThanOrEqual(training.walk.maxX);
    // Still in the air: nothing to pick up yet, even where it will land.
    expect(pickUpPlane(training, to, 1_000)).toBe(false);
    expect(pickUpPlane(training, from, 10_000)).toBe(false);
    expect(pickUpPlane(training, to, 10_000)).toBe(true);
    burst(from, 0);
  });

  test("someone on the treadmill jogs; nobody else moves", () => {
    const rest = roomById("rest");
    const treadmill: RoomObject = rest.objects.find((object) => object.bind === "treadmill")!;
    const status = { kind: "workout" as const, until: new Date(10_000).toISOString() };
    const motion = [0, 40, 80, 120].map((now) => activityMotion(rest, { status }, treadmill.stand, now)?.lift ?? 0);
    expect(Math.max(...motion)).toBeGreaterThan(0);
    expect(activityMotion(rest, { status: null }, treadmill.stand, 40)).toBeNull();
    expect(activityMotion(rest, { status }, treadmill.stand, 20_000)).toBeNull();
  });
});

describe("the inbox in the rooms", () => {
  const find = (room: Parameters<typeof roomById>[0], bind: string) =>
    roomById(room).objects.find((object) => object.bind === bind)!;
  const context = (object: RoomObject, opened: string[], toasts: string[] = []) => ({
    object,
    room: roomById("hallway"),
    openPath: () => undefined,
    openTool: (tool: string) => void opened.push(tool),
    toast: (text: string) => void toasts.push(text),
  });
  /** A canvas context that records the text it draws. */
  const recorder = () => {
    const texts: string[] = [];
    const ctx = new Proxy(
      { fillText: (text: string) => texts.push(text), measureText: () => ({ width: 1 }) } as Record<string, unknown>,
      {
        get: (target, key: string) => (key in target ? target[key] : () => undefined),
        set: (target, key: string, value) => ((target[key] = value), true),
      },
    ) as unknown as CanvasRenderingContext2D;
    return { ctx, texts };
  };

  afterEach(() => boardFeed.setSources(null, {}));

  test("the hallway has a mailbox and every office desk row can have a tray", () => {
    expect(find("hallway", "mailbox").kind).toBe("prop");
    expect(find("office", "inbox").kind).toBe("prop");
    expect(THING_ART).toContain("inbox");
  });

  test("with a host inbox, the mailbox and the tray open the Inbox panel", () => {
    boardFeed.setSources("me|u", { inbox: async () => ({ unread: 2, mentions: 0 }) });
    for (const object of [find("hallway", "mailbox"), find("office", "inbox")]) {
      const opened: string[] = [];
      objectHandler(object)!.run!(context(object, opened));
      expect(opened, object.bind).toEqual(["inbox"]);
    }
  });

  test("without a host inbox the mailbox keeps its daily line and the tray says there is nothing", () => {
    const opened: string[] = [];
    const mailbox = find("hallway", "mailbox");
    expect(() => objectHandler(mailbox)!.run!(context(mailbox, opened))).not.toThrow();
    const tray = find("office", "inbox");
    expect(() => objectHandler(tray)!.run!(context(tray, opened))).not.toThrow();
    expect(opened).toEqual([]);
  });

  test("the unread count is drawn on the mailbox and the tray, and nothing when there is none", async () => {
    const mailbox = find("hallway", "mailbox");
    const tray = find("office", "inbox");
    boardFeed.setSources("me|u", { inbox: async () => ({ unread: 120, mentions: 1 }) });
    boardFeed.read("inbox");
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const object of [mailbox, tray]) {
      const { ctx, texts } = recorder();
      objectHandler(object)!.draw!(ctx, object, 0);
      expect(texts, object.bind).toEqual(["99+"]);
    }
    boardFeed.setSources("other|u", { inbox: async () => ({ unread: 0, mentions: 0 }) });
    boardFeed.read("inbox");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const { ctx, texts } = recorder();
    objectHandler(tray)!.draw!(ctx, tray, 0);
    expect(texts).toEqual([]);
  });
});
