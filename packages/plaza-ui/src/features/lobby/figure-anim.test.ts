import { DEFAULT_AVATAR, LOBBY_SKINS, type LobbyAvatar, type LobbyFacing, type LobbyRoomDef } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { gestureOf } from "./emotes";
import { animateFigure, animInput, figureAnimCount, forgetFigureAnim, type AnimInput } from "./figure-anim";
import {
  drawFigure,
  HAND_R,
  headY,
  restPose,
  SHOULDER_Y,
  type Figure,
  type FigurePose,
  type GestureKind,
} from "./figure-draw";
import { gymMotion } from "./gym-props";
import { drawReception, RECEPTIONIST_KEY } from "./reception-draw";

/** A 2D context that accepts every call and records each call's arguments, by method. */
function fakeContext() {
  const args = new Map<string, unknown[][]>();
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key !== "string") return undefined;
      return (...given: unknown[]) => {
        args.set(key, [...(args.get(key) ?? []), given]);
        if (key === "measureText") return { width: 10 };
        return key.startsWith("create") ? gradient : undefined;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, args };
}

/** Hands drawn: the figure's round hands (`ball` at HAND_R), plus any loose hand arcs a painter adds on top. */
function hands(args: Map<string, unknown[][]>) {
  const balls = (args.get("ellipse") ?? []).filter((a) => a[2] === HAND_R && a[3] === HAND_R);
  const loose = (args.get("arc") ?? []).filter((a) => a[2] === 3.6 || a[2] === 3.2);
  return { count: balls.length + loose.length, ys: balls.map((a) => a[1] as number) };
}

const avatar: LobbyAvatar = { ...DEFAULT_AVATAR, face: "drawn", skin: LOBBY_SKINS[2], outfit: "shirt" };
const FACINGS: LobbyFacing[] = ["down", "up", "left", "right"];

function figure(extra: Partial<Figure>): Figure {
  return {
    avatar,
    initials: "AB",
    photo: null,
    facing: "down",
    seated: false,
    walking: false,
    now: 5000,
    reducedMotion: false,
    font: "sans-serif",
    photos: { get: () => null },
    ...extra,
  };
}

const frame = (key: string, now: number, fill: (input: AnimInput) => void, dtMs = 16) => {
  const input = animInput(100, 200, now, dtMs, false);
  fill(input);
  return animateFigure(key, input);
};

describe("the receptionist's wave (double-arm bug)", () => {
  const hallway = { id: "hallway" } as LobbyRoomDef;
  const photos = { get: () => null };
  const draw = (now: number, people: { x: number; y: number }[]) => {
    const { ctx, args } = fakeContext();
    drawReception(ctx, hallway, { now, reducedMotion: false, font: "sans-serif", photos, people, dtMs: 16 });
    return args;
  };

  test("waving at a visitor she has exactly two hands, one of them raised", () => {
    forgetFigureAnim(RECEPTIONIST_KEY);
    const visitor = [{ x: 660, y: 320 }];
    let last = draw(10_000, visitor);
    // The wave blends in over a few frames; check every frame on the way, then once it is up.
    for (let now = 10_016; now < 10_600; now += 16) {
      last = draw(now, visitor);
      expect(hands(last).count).toBe(2);
    }
    const { ys } = hands(last);
    expect(Math.min(...ys)).toBeLessThan(SHOULDER_Y - 4);
  });

  test("typing she has two hands, both down on the keyboard", () => {
    forgetFigureAnim(RECEPTIONIST_KEY);
    let last = draw(1_000, []);
    for (let now = 1_016; now < 1_500; now += 16) last = draw(now, []);
    const { count, ys } = hands(last);
    expect(count).toBe(2);
    for (const y of ys) expect(y).toBeGreaterThan(SHOULDER_Y + 5);
  });

  test("from typing to waving and back, never more than two hands", () => {
    forgetFigureAnim(RECEPTIONIST_KEY);
    for (let now = 2_000; now < 4_000; now += 16) {
      const visitor = now > 2_500 && now < 3_300 ? [{ x: 600, y: 320 }] : [];
      expect(hands(draw(now, visitor)).count).toBe(2);
    }
  });
});

describe("gestures: one arm per side for everyone", () => {
  const kinds: GestureKind[] = ["wave", "high-five", "pat", "cheer", "salute", "clap"];
  const pose = (gesture: GestureKind, gestureK: number): FigurePose => ({
    ...restPose(),
    gesture,
    gestureK,
    gestureMs: 700,
  });

  test("every gesture, in every facing, standing and seated, mid-blend and full: at most two hands", () => {
    for (const gesture of kinds)
      for (const facing of FACINGS)
        for (const seated of [false, true])
          for (const k of [0.3, 0.6, 1]) {
            const { ctx, args } = fakeContext();
            drawFigure(ctx, figure({ facing, seated, pose: { ...pose(gesture, k), sit: seated ? 1 : 0 } }));
            const { count } = hands(args);
            // From behind a seated figure's resting arms are hidden by the chair; the gesture's arm shows.
            const resting = seated && facing === "up" ? 0 : 2;
            const both = gesture === "cheer" || gesture === "clap";
            const expected = seated && facing === "up" ? (both ? 2 : 1) : resting;
            expect(count, `${gesture} ${facing} ${seated ? "seated" : "standing"} ${k}`).toBe(expected);
          }
  });

  test("a wave raises a hand above the shoulder; resting, both hands hang below it", () => {
    const resting = fakeContext();
    drawFigure(resting.ctx, figure({ pose: restPose() }));
    for (const y of hands(resting.args).ys) expect(y).toBeGreaterThan(SHOULDER_Y);
    const waving = fakeContext();
    drawFigure(waving.ctx, figure({ pose: pose("wave", 1) }));
    const ys = hands(waving.args).ys;
    expect(ys).toHaveLength(2);
    expect(Math.min(...ys)).toBeLessThan(SHOULDER_Y - 4);
  });

  test("emotes and interactions map to gestures", () => {
    expect(gestureOf({ emote: "wave", glyph: "👋" })).toBe("wave");
    expect(gestureOf({ emote: "laugh", glyph: "😂" })).toBeNull();
    expect(gestureOf({ emote: null, glyph: "🙌" })).toBe("high-five");
    expect(gestureOf({ emote: null, glyph: "🫶" })).toBe("pat");
    expect(gestureOf(null)).toBeNull();
  });
});

describe("the animation layer", () => {
  test("sitting down: the head moves continuously from standing height to seated height", () => {
    const key = `sit-${Math.random()}`;
    let anim = frame(key, 0, () => {});
    const headAt = (p: FigurePose) => {
      // The head's height as drawFigure places it for this blend.
      const k = p.sit * p.sit * (3 - 2 * p.sit);
      return headY(false, 0) + (headY(true, 0) - headY(false, 0)) * k;
    };
    let last = headAt(anim.pose);
    for (let i = 1; i < 60; i++) {
      anim = frame(key, i * 16, (input) => {
        input.seated = true;
        input.seat = "chair-1";
      });
      const now = headAt(anim.pose);
      expect(Math.abs(now - last)).toBeLessThan(1.6);
      last = now;
    }
    expect(anim.pose.sit).toBe(1);
  });

  test("a seat taken some way off glides there instead of jumping; a teleport does not glide", () => {
    const key = `glide-${Math.random()}`;
    frame(key, 0, () => {});
    // The server puts them on a seat 30 units away.
    const input = animInput(130, 200, 16, 16, false);
    input.seated = true;
    input.seat = "sofa";
    let anim = animateFigure(key, input);
    expect(anim.x).toBeCloseTo(100, 0);
    for (let i = 2; i < 40; i++) {
      const prev = anim.x;
      const next = animInput(130, 200, i * 16, 16, false);
      next.seated = true;
      next.seat = "sofa";
      anim = animateFigure(key, next);
      expect(anim.x - prev).toBeGreaterThanOrEqual(-1e-6);
      expect(anim.x - prev).toBeLessThan(8);
    }
    expect(anim.x).toBe(130);
    const far = animInput(900, 200, 1000, 16, false);
    far.seat = null;
    expect(animateFigure(key, far).x).toBe(900);
  });

  test("getting out of bed: the lie amount falls smoothly from 1 to 0 and the bed is remembered until then", () => {
    const key = `bed-${Math.random()}`;
    const rest = { x: 100, y: 200, kind: "bed" as const, index: 0 };
    let anim = frame(key, 0, (input) => {
      input.rest = rest;
      input.seat = "bed-1";
    });
    expect(anim.lie).toBe(1);
    let last = 1;
    let frames = 0;
    for (let i = 1; anim.lie > 0 && i < 200; i++) {
      anim = frame(key, i * 16, (input) => {
        input.walking = true;
        input.x = 100 + i * 2;
      });
      expect(last - anim.lie).toBeLessThan(0.2);
      expect(anim.lie).toBeLessThanOrEqual(last + 1e-9);
      if (anim.lie > 0) expect(anim.rest).toBe(rest);
      last = anim.lie;
      frames += 1;
    }
    expect(anim.lie).toBe(0);
    expect(anim.rest).toBeNull();
    // About a third to two thirds of a second: quick, but seen.
    expect(frames * 16).toBeGreaterThan(250);
    expect(frames * 16).toBeLessThan(900);
  });

  test("stopping eases the stride out; reduced motion snaps everything", () => {
    const key = `walk-${Math.random()}`;
    let anim = frame(key, 0, (input) => (input.walking = true));
    for (let i = 1; i < 30; i++)
      anim = frame(key, i * 16, (input) => {
        input.walking = true;
        input.x = 100 + i * 3.7;
      });
    expect(anim.pose.stride).toBeGreaterThan(0.95);
    const after = frame(key, 30 * 16, () => {});
    expect(after.pose.stride).toBeGreaterThan(0.5);
    const still = animInput(100, 200, 31 * 16, 16, true);
    still.seated = true;
    still.seat = "x";
    const snapped = animateFigure(key, still);
    expect(snapped.pose.stride).toBe(0);
    expect(snapped.pose.sit).toBe(1);
    expect(snapped.x).toBe(100);
  });

  test("a gesture blends in and out; a machine's pose fades in with it", () => {
    const key = `gesture-${Math.random()}`;
    let anim = frame(key, 0, () => {});
    for (let i = 1; i < 20; i++)
      anim = frame(key, i * 16, (input) => {
        input.gesture = "wave";
        input.gestureMs = i * 16;
      });
    expect(anim.pose.gesture).toBe("wave");
    expect(anim.pose.gestureK).toBeGreaterThan(0.95);
    for (let i = 20; i < 60; i++) anim = frame(key, i * 16, () => {});
    expect(anim.pose.gestureK).toBe(0);
    expect(anim.pose.gesture).toBeNull();
    const squat = gymMotion("squat", 500)!;
    let reach = 0;
    for (let i = 60; i < 70; i++) {
      anim = frame(key, i * 16, (input) => {
        input.hands = squat.hands!;
        input.crouch = squat.crouch!;
      });
      expect(anim.pose.reach).toBeGreaterThanOrEqual(reach - 1e-9);
      reach = anim.pose.reach;
    }
    expect(reach).toBeGreaterThan(0.9);
  });

  test("people not drawn for a while are forgotten", () => {
    frame(`gone-${Math.random()}`, 1_000_000, () => {});
    frame(`here-${Math.random()}`, 1_100_000, () => {});
    // Everyone else here was last drawn long before: only the one drawn now is kept.
    expect(figureAnimCount()).toBe(1);
  });
});

describe("gym motion", () => {
  test("reps are smooth: no frame-to-frame jump in lift, turn, crouch or hands", () => {
    for (const bind of [
      "bike",
      "crosstrainer",
      "rower",
      "benchpress",
      "squat",
      "kettlebell",
      "pullup",
      "punchbag",
      "yoga",
    ]) {
      let prev = gymMotion(bind, 0)!;
      for (let now = 16; now < 6000; now += 16) {
        const m = gymMotion(bind, now)!;
        expect(Math.abs(m.lift - prev.lift), bind).toBeLessThan(1);
        expect(Math.abs(m.turn - prev.turn), bind).toBeLessThan(0.05);
        expect(Math.abs((m.crouch ?? 0) - (prev.crouch ?? 0)), bind).toBeLessThan(0.5);
        if (m.hands && prev.hands) {
          expect(Math.abs(m.hands.ry - prev.hands.ry), bind).toBeLessThan(1.5);
          expect(Math.abs(m.hands.rx - prev.hands.rx), bind).toBeLessThan(1.5);
        }
        prev = m;
      }
    }
  });

  test("on the pull-up bar the hands stay put while the body rises", () => {
    for (const now of [0, 400, 900, 1300]) {
      const m = gymMotion("pullup", now)!;
      // World height of the hands: the figure is lifted, the target compensates.
      expect(m.hands!.ry - m.lift).toBeCloseTo(SHOULDER_Y - 9, 6);
    }
  });

  test("the squat starts standing and the bar rides the shoulders down", () => {
    expect(gymMotion("squat", 0)!.crouch).toBeCloseTo(0, 6);
    const deep = gymMotion("squat", 1000)!;
    expect(deep.crouch).toBeGreaterThan(5);
    expect(deep.hands!.ry).toBeCloseTo(SHOULDER_Y - 1 + deep.crouch!, 6);
  });
});

describe("bad frame times", () => {
  test("a NaN, negative or huge dt never poisons the pose", () => {
    const key = `nan-${Math.random()}`;
    let x = 0;
    for (const dtMs of [16, Number.NaN, -40, 16, 600_000, Infinity, 16]) {
      x += 3;
      const input = animInput(x, 10, 1000 + x, dtMs, false);
      input.walking = true;
      const out = animateFigure(key, input, 5);
      expect(Number.isFinite(out.pose.stride) && Number.isFinite(out.pose.phase), String(dtMs)).toBe(true);
      expect(Number.isFinite(out.x) && Number.isFinite(out.pose.gestureMs), String(dtMs)).toBe(true);
    }
    forgetFigureAnim(key);
  });
});
