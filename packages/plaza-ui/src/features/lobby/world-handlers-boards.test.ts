import { LOBBY_ROOMS, type RoomObject } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { boardFeed } from "./boards/board-feed";
import { boardHandlers } from "./world-handlers-boards";
import { objectAction, objectHandler, objectVerb } from "./world-objects";

/** A canvas context that records text and accepts every other call. */
function fakeContext() {
  const texts: string[] = [];
  const ctx = new Proxy(
    {
      measureText: (text: string) => ({ width: text.length }),
      fillText: (text: string) => texts.push(text),
    } as Record<string, unknown>,
    {
      get: (target, key: string) => (key in target ? target[key] : () => undefined),
      set: (target, key: string, value) => {
        target[key] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

const objects = LOBBY_ROOMS.flatMap((room) => room.objects.map((object) => ({ room, object })));
const bound = (bind: string) => objects.find(({ object }) => object.bind === bind)!.object;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => boardFeed.setSources(null, {}));

describe("widget boards in the rooms", () => {
  test("every board handler names an object that exists in a room", () => {
    for (const key of Object.keys(boardHandlers())) {
      const [kind, bind] = key.split(":");
      expect(
        objects.some(({ object }) => object.kind === kind && object.bind === bind),
        key,
      ).toBe(true);
    }
  });

  test("the bound screens open a panel with their own verb", () => {
    for (const bind of [
      "office-wall-1",
      "office-wall-2",
      "office-wall-3",
      "office-board",
      "hall-notices",
      "whats-new",
      "training-screen",
      "training-whiteboard",
      "garden-links",
      "work-console",
    ]) {
      const object = bound(bind);
      expect(objectHandler(object)?.Panel, bind).toBeTruthy();
      expect(objectAction(object), bind).toBe("panel");
      expect(objectVerb(object), bind).not.toBe("Look at the screen");
    }
    // The library's bookshelf opens the wiki library in the wide work panel.
    const shelf = bound("wiki");
    expect(shelf.kind).toBe("bookshelf");
    expect(objectAction(shelf)).toBe("run");
    expect(objectVerb(shelf)).toBe("Browse the wiki");
    const opened: string[] = [];
    objectHandler(shelf)!.run!({
      object: shelf,
      room: objects.find(({ object }) => object === shelf)!.room,
      openPath: () => undefined,
      openTool: (tool) => opened.push(tool),
      toast: () => undefined,
    });
    expect(opened).toEqual(["wiki"]);
    // Left to the warehouse feature.
    expect(objectHandler(bound("warehouse-board"))?.Panel).not.toBe(objectHandler(bound("office-board"))?.Panel);
  });

  test("painters draw a placeholder while off and the data once it arrives", async () => {
    const draw = (object: RoomObject) => {
      const { ctx, texts } = fakeContext();
      objectHandler(object)!.draw!(ctx, object, Date.parse("2026-12-20T03:00:00Z"));
      return texts;
    };
    expect(draw(bound("office-board"))).toContain("Work items are not connected");
    expect(draw(bound("garden-links"))).toContain("Quick links are not connected");

    boardFeed.setSources("ana", {
      myWork: async () => [
        {
          id: "1",
          ref: "WH-7",
          name: "Recount",
          projectName: null,
          stateName: null,
          stateGroup: "started",
          priority: null,
          targetDate: "2026-12-19",
          href: "/acme/browse/WH-7/",
        },
      ],
      quickLinks: async () => [{ id: "l", title: "Rota", url: "https://www.rota.test/x" }],
      stickies: async () => [],
    });
    // The first draw starts the fetch and shows a skeleton.
    expect(draw(bound("office-board"))).toEqual([]);
    draw(bound("garden-links"));
    draw(bound("training-whiteboard"));
    await flush();
    const work = draw(bound("office-board"));
    expect(work).toContain("My work · 1");
    expect(work).toContain("1 due");
    expect(work).toContain("WH-7");
    expect(draw(bound("garden-links"))).toContain("🔗 Rota");
    expect(draw(bound("training-whiteboard"))).toContain("No stickies yet. Tap to add one");
    // The clock always shows the office time.
    expect(draw(bound("office-wall-1"))).toContain("10:00");
  });
});
