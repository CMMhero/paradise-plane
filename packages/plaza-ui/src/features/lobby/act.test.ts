import "./world-objects";
import {
  DEFAULT_AVATAR,
  LOBBY_ROOMS,
  LobbyEmote,
  roomById,
  type LobbyFacing,
  type LobbyPerson,
} from "@plaza/contracts";
import { registerRestroomActs } from "./act-restroom";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { actById, actIds, drawAct, resetActs, shownAct, startAct, stepAct, stopAct, type ActFrame } from "./act";
import { Body } from "./act-body";
import { eggActs } from "./act-eggs";
import "./act-emotes";
import { foodRule, snackLeft } from "./act-food";
import { idleRule, resetMovers, stepMove, stoodFor, type MoveFrame } from "./act-move";
import { actOf } from "./act-things";
import { drinkInHand, drawDrink, poseDrink } from "./drink-hand";
import { animInput } from "./figure-anim";
import { restPose, type FigurePose } from "./figure-draw";
import { anchor, anchorKeys, BINS, binNear } from "./prop-anchors";

const T0 = Date.parse("2026-12-24T03:00:00Z");
const pantry = roomById("pantry");
const person = (more: Partial<LobbyPerson> = {}): LobbyPerson =>
  ({
    sub: "ana",
    name: "Ana",
    avatar: DEFAULT_AVATAR,
    status: null,
    seat: null,
    idle: false,
    focus: null,
    ...more,
  }) as LobbyPerson;
const ctx = new Proxy({} as Record<string, unknown>, {
  get: (target, key) => (key in target ? target[key as string] : () => {}),
}) as unknown as CanvasRenderingContext2D;

function frame(now: number, more: Partial<ActFrame> = {}, who: Partial<ActFrame["who"]> = {}): ActFrame {
  return {
    who: { person: person(), room: pantry, now, walking: false, seated: false, ...who },
    x: 480, y: 300, facing: "down", busy: false, full: false, holding: false, reduced: false, lite: false,
    dt: 0.016, pose: restPose(), base: null, ...more,
  }; // prettier-ignore
}
afterEach(() => {
  resetActs();
  resetMovers();
});
/** The hands as the figure would draw them: rest and the act's place, by weight. */
const hand = (p: FigurePose) =>
  [11 + ((p.rx ?? 0) - 11) * (p.reach * (p.rk ?? 1)), 5 + ((p.ry ?? 0) - 5) * (p.reach * (p.rk ?? 1))] as const;

registerRestroomActs();

describe("the body", () => {
  test("moves without a jump through every act, every way they face, standing and seated, also when cut short", () => {
    for (const id of actIds())
      for (const facing of ["down", "up", "left", "right"] as LobbyFacing[])
        for (const seated of facing === "down" ? [false, true] : [false]) {
          resetActs();
          const act = actById(id)!;
          startAct("ana", id, T0, { room: pantry, object: pantry.objects[0]!, seed: "7" });
          const cut = act.ms * 0.55;
          let last: readonly [number, number] | null = null;
          for (let t = 0; t < act.ms + 700; t += 16) {
            if (t > cut && t - 16 <= cut) stopAct("ana");
            // Where whoever uses it stands: a hand never goes across the room.
            const f = frame(T0 + t, { facing, ...pantry.objects[0]!.stand }, { seated });
            const out = stepAct(f);
            const at = hand(f.pose);
            for (const v of [...at, f.pose.crouch, f.pose.tilt ?? 0, out?.body.lift ?? 0])
              expect(Number.isFinite(v), id).toBe(true);
            if (last) expect(Math.hypot(at[0] - last[0], at[1] - last[1]), `${id} ${facing} at ${t}`).toBeLessThan(11);
            last = at;
          }
        }
    // Every act there is, frame by frame: slow on a busy machine.
  }, 60_000);

  test("the same motion at 30 and 120 frames a second", () => {
    const end = (dt: number) => {
      const b = new Body();
      for (let t = 0; t < 400; t += dt) {
        b.begin({
          x: 0,
          y: 0,
          facing: "down",
          seated: false,
          walking: false,
          now: t,
          reduced: false,
          lite: false,
          pose: null,
        });
        b.hand(8, -8);
        b.step(dt / 1000);
      }
      return b.x[4]!;
    };
    expect(end(1000 / 30)).toBeCloseTo(end(1000 / 120), 0);
  });

  test("comes to rest by itself and then costs nothing", () => {
    startAct("ana", "touch:switch", T0, { object: pantry.objects[0]! });
    let out = null;
    for (let t = 0; t < 2_500; t += 16) out = stepAct(frame(T0 + t));
    expect(out).toBeNull();
  });

  test("the left hand works while the right one holds something", () => {
    startAct("ana", "touch:switch", T0, { object: pantry.objects[0]! });
    const f = frame(T0);
    for (let t = 0; t < 320; t += 16) stepAct({ ...f, who: { ...f.who, now: T0 + t }, full: true });
    expect(f.pose.lk).toBeGreaterThan(0.5);
    expect(f.pose.rk).toBeLessThan(0.05);
  });

  test("reduced motion holds one still moment", () => {
    startAct("ana", "eat:snack", T0, { room: pantry });
    const a = frame(T0 + 100, { reduced: true });
    const b = frame(T0 + 9_000, { reduced: true });
    stepAct(a);
    stepAct(b);
    expect([b.pose.rx, b.pose.ry]).toEqual([a.pose.rx, a.pose.ry]);
  });
});

describe("what people act", () => {
  test("every emote and every find has a performance", () => {
    for (const id of LobbyEmote.options) expect(actById(`emote:${id}`), id).not.toBeNull();
    expect(eggActs().length).toBeGreaterThan(40);
    expect(actById("found:joy")).not.toBeNull();
  });

  test("everything used in the browser has an act of its own, whose points are on it or beside it", () => {
    const bare: string[] = [];
    for (const room of LOBBY_ROOMS)
      for (const o of room.objects) {
        const id = actOf(o);
        if (!id) bare.push(`${o.kind}:${o.bind ?? ""}`);
        else expect(actById(id), id).not.toBeNull();
        for (const name of ["hand", "look", "take"] as const) {
          const p = anchor(o, name);
          expect(p.x > o.x - 60 && p.x < o.x + o.w + 40, `${o.id} ${name}`).toBe(true);
        }
      }
    // Server machines, the gym, the games and what has a station have bodies of their own.
    const own =
      /^(coffee|water|microwave|vending|filter|espresso|fingerprint|facescan|exercise|play|evcharger|carwash|carlift)\b|^prop:(arcade|piano|filecabinet|locker|wudhu)$/;
    expect(bare.filter((key) => !own.test(key))).toEqual([]);
    expect(anchorKeys().length).toBeGreaterThan(50);
  });

  test("walking off ends an act at a thing; eating goes on", () => {
    startAct("ana", "touch:mirror", T0);
    stepAct(frame(T0 + 500, {}, { walking: true }));
    expect(shownAct("ana", T0 + 500)).toBeNull();
    startAct("ana", "eat:can", T0 + 600);
    stepAct(frame(T0 + 1_200, {}, { walking: true }));
    expect(shownAct("ana", T0 + 1_200)).toBe("eat:can");
  });

  test("an act this build does not know changes nothing", () => {
    expect(startAct("ana", "found:the-moon", T0)).toBe(false);
    expect(stepAct(frame(T0))).toBeNull();
  });

  test("hands full of a machine, someone or a toy: no act", () => {
    startAct("ana", "found:joy", T0);
    expect(stepAct(frame(T0 + 100, { busy: true }))).toBeNull();
  });
});

describe("food and drink", () => {
  test("a snack goes in five bites, never grows, and is gone at the end", () => {
    let left = 1;
    const bites = new Set<string>();
    for (let t = 0; t < 18_000; t += 16) {
      const now = snackLeft(t);
      expect(now).toBeLessThanOrEqual(left + 1e-9);
      left = now;
      bites.add(now.toFixed(1));
    }
    expect(left).toBe(0);
    expect(bites.has("0.6")).toBe(true);
  });

  test("the status alone says which bite it is, so a late joiner sees the same one", () => {
    const until = new Date(T0 + 10_000).toISOString();
    const status = { kind: "snack" as const, until };
    const who = { person: person({ status }), room: pantry, now: T0, walking: false, seated: false };
    expect(foodRule(who)).toEqual(foodRule({ ...who, now: T0 + 3_000 }));
    expect(foodRule(who)?.id).toBe("eat:snack");
    expect(foodRule({ ...who, room: roomById("hallway") })?.id).toBe("eat:can");
    expect(foodRule({ ...who, now: T0 + 10_001 })).toBeNull();
    // Lunch comes when the microwave is done, not while it hums.
    const lunch = { ...who, person: person({ status: { kind: "heating" as const, until } }) };
    expect(foodRule(lunch)).toBeNull();
    expect(foodRule({ ...lunch, now: T0 + 10_500 })?.id).toBe("eat:lunch");
  });

  test("a cup from the older machines is drunk too, and put away at the end", () => {
    const status = { kind: "coffee" as const, until: new Date(T0 + 20_000).toISOString() };
    expect(drinkInHand("ana", status, T0 + 1_000)).toBeNull();
    expect(drinkInHand("ana", status, T0 + 6_000)).toBe("americano");
    const input = animInput(0, 0, T0, 16, false);
    const hold = poseDrink("ana", status, "down", 0, T0 + 19_900, false, input)!;
    expect(hold.away).toBe(1);
    expect(() => drawDrink(ctx, hold)).not.toThrow();
  });

  test("the bin nearest is used, a far one is not", () => {
    const bin = BINS.pantry![0]!;
    expect(binNear("pantry", { x: bin.x - 60, y: bin.y + 70 })).toEqual(bin);
    expect(binNear("pantry", { x: 100, y: 500 })).toBeNull();
    expect(binNear("lounge", bin)).toBeNull();
  });

  test("everything held draws without fail", () => {
    for (const id of actIds()) {
      startAct("ana", id, T0, { room: pantry, object: pantry.objects[0]!, seed: "3" });
      for (let t = 0; t < actById(id)!.ms; t += 90) {
        const out = stepAct(frame(T0 + t));
        if (out) expect(() => drawAct(ctx, out), id).not.toThrow();
      }
    }
  });
});

describe("moving", () => {
  const move = (x: number, now: number, walking: boolean, more: Partial<MoveFrame> = {}): MoveFrame => ({
    sub: "ana", x, y: 300, walking, seated: false, carrying: false, avatar: DEFAULT_AVATAR,
    room: pantry, now, dt: 0.016, reduced: false, ...more,
  }); // prettier-ignore
  const walkingPose = (now: number) => ({ ...restPose(), stride: 1, phase: now / 90 });

  test("leans into a start, past upright at a stop, and settles", () => {
    let x = 0;
    let now = T0;
    let lean = 0;
    for (let i = 0; i < 40; i++, now += 16) lean = stepMove(move((x += 234 * 0.016), now, true), walkingPose(now)).lean;
    expect(lean).toBeGreaterThan(0.05);
    let back = 0;
    for (let i = 0; i < 120; i++, now += 16) {
      lean = stepMove(move(x, now, false), restPose()).lean;
      back = Math.min(back, lean);
    }
    expect(back).toBeLessThan(-0.005);
    expect(Math.abs(lean)).toBeLessThan(0.004);
    expect(stoodFor("ana", now)).toBeGreaterThan(1_500);
  });

  test("against a wall the feet mark time instead of running on", () => {
    let now = T0;
    const pose = walkingPose(now);
    for (let i = 0; i < 60; i++, now += 16) {
      pose.stride = 1;
      stepMove(move(100, now, true), pose);
    }
    expect(pose.stride).toBeLessThan(0.2);
  });

  test("small idle acts come after a while, not all at once, and never at the keyboard timer", () => {
    const starts = ["a", "b", "c", "d", "e", "f"].map((sub) => {
      for (let i = 0; i < 2; i++) stepMove(move(100, T0 + i * 16, false, { sub }), restPose());
      for (let now = T0 + 6_000; now < T0 + 90_000; now += 100) {
        const found = idleRule({ person: person({ sub }), room: pantry, now, walking: false, seated: false });
        if (found && now >= found.at && now - found.at < 200) return found.at;
      }
      return 0;
    });
    expect(new Set(starts).size).toBeGreaterThan(4);
    const focus = person({ focus: { status: "fokus", ends_at: null } });
    expect(idleRule({ person: focus, room: pantry, now: T0 + 60_000, walking: false, seated: true })).toBeNull();
  });
});
