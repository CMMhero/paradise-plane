import { LOBBY_PETS, LOBBY_ROOMS, MASCOT_IDS, MASCOTS, roomById } from "@plaza/contracts";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { heightOf } from "./light";
import { drawMascotsUntil, lineMs, loadMascots, mascotAct, mascotsIn, resetMascots, talkOf, talkTo } from "./mascots";
import { objectAction, objectVerb } from "./world-objects";

const NOW = 1_800_000_000_000;
const PIPO = MASCOTS.pipo;
beforeEach(resetMascots);

/** A canvas that takes every call and counts the fills. */
function fake() {
  const calls = { fills: 0 };
  const ctx = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
    get: (t, key: string) =>
      key in t ? t[key] : key === "getTransform" ? undefined : () => void (key === "fill" && calls.fills++),
    set: (t, key: string, value) => {
      t[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("what a mascot does", () => {
  it("is the same on two screens at the same moment, whoever comes first in the list", () => {
    const people = [
      { x: PIPO.x + 60, y: PIPO.y + 40 },
      { x: PIPO.x - 90, y: PIPO.y + 50 },
    ];
    for (const id of MASCOT_IDS)
      for (let t = 0; t < 70_000; t += 730) {
        const m = { ...PIPO, id };
        expect(mascotAct(m, NOW + t, [], false)).toEqual(mascotAct(m, NOW + t, [], false));
        expect(mascotAct(PIPO, NOW + t, people, false)).toEqual(mascotAct(PIPO, NOW + t, [...people].reverse(), false));
      }
  });
  it("turns to whoever comes near and waves to them now and then, and not to someone across the room", () => {
    const right = mascotAct(PIPO, NOW, [{ x: PIPO.x + 70, y: PIPO.y + 40 }], false);
    const left = mascotAct(PIPO, NOW, [{ x: PIPO.x - 70, y: PIPO.y + 40 }], false);
    expect(right.yaw).toBeGreaterThan(0.3);
    expect(left.yaw).toBeLessThan(-0.3);
    const waves = (x: number) => {
      let most = 0;
      for (let t = 0; t < 10_000; t += 50)
        most = Math.max(most, mascotAct(PIPO, NOW + t, [{ x, y: PIPO.y + 40 }], false).wave);
      return most;
    };
    expect(waves(PIPO.x + 50)).toBeGreaterThan(0.95);
    expect(waves(PIPO.x + 600)).toBe(0);
  });
  it("keeps busy by itself, with its face always in view, and stands still with reduced motion", () => {
    const faces = new Set<string>();
    const props = new Set<string | null>();
    for (let t = 0; t < 32_000; t += 100) {
      const act = mascotAct({ ...PIPO, id: "flo" }, NOW + t, [], false);
      faces.add(act.face);
      props.add(act.prop);
      expect(Math.abs(act.yaw)).toBeLessThan(1.2);
      expect(act.hold).toBeGreaterThanOrEqual(0);
      expect(act.hold).toBeLessThanOrEqual(1);
    }
    expect(faces.size).toBeGreaterThanOrEqual(6);
    expect(props.size).toBeGreaterThanOrEqual(3);
    expect(mascotAct(PIPO, NOW, [], true)).toEqual(mascotAct(PIPO, NOW + 9_999, [{ x: PIPO.x, y: PIPO.y + 30 }], true));
  });
});

describe("talking to Pipo", () => {
  it("is offered with E, and runs in the browser alone", () => {
    const object = roomById(PIPO.room).objects.find((o) => o.id === "pipo")!;
    expect(objectVerb(object)).toBe("Talk to Pipo");
    expect(objectAction(object)).toBe("run");
    expect(heightOf(object)).toBe(0);
  });
  it("goes through all his lines before any comes again, one at a time, long enough to read", () => {
    const said = PIPO.lines.map((_, i) => talkTo("pipo", NOW + i * 10_000));
    expect(new Set(said).size).toBe(PIPO.lines.length);
    expect(talkTo("pipo", NOW + 200_000)).toBe(said[0]);
    expect(talkOf("pipo", NOW + 200_100)?.text).toBe(said[0]);
    expect(talkOf("flavo", NOW + 200_100)).toBeNull();
    expect(talkOf("pipo", NOW + 200_000 + lineMs(said[0]!) + 1)).toBeNull();
    for (const line of PIPO.lines) expect(lineMs(line)).toBeGreaterThan((line.length / 20) * 1_000);
  });
});

describe("drawing him", () => {
  it("puts him in the lobby alone, among the people by where he stands", async () => {
    await loadMascots();
    const room = roomById(PIPO.room);
    expect(mascotsIn(room).map((one) => one.id)).toEqual(["pipo"]);
    const scene = { room, now: NOW, reducedMotion: false, people: [] };
    const { ctx, calls } = fake();
    expect(drawMascotsUntil(ctx, scene, 0, PIPO.y - 1)).toBe(0);
    expect(calls.fills).toBe(0);
    expect(drawMascotsUntil(ctx, scene, 0, PIPO.y + 1)).toBe(1);
    expect(calls.fills).toBeGreaterThan(20);
    for (const { id } of LOBBY_ROOMS) if (id !== PIPO.room) expect(mascotsIn(roomById(id)), id).toEqual([]);
    expect(LOBBY_PETS.filter((p) => (MASCOT_IDS as readonly string[]).includes(p))).toHaveLength(3);
  });
});
