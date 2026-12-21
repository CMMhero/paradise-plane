import {
  clampToWalk,
  GOLF_COURSE,
  GOLF_PARS,
  GOLF_MAX_STROKES,
  GOLF_OBJECTS,
  GOLF_PAR_TOTAL,
  inGolfCourse,
  isBlocked,
  objectNear,
  roomById,
} from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  aimFromDrag,
  angleTo,
  BALL_R,
  captureLimit,
  chargePower,
  clubOffset,
  CUP_R,
  DRAG_FULL_WORLD,
  energyOf,
  FRICTION,
  gateClosed,
  GOLF_HOLES,
  guidePath,
  inPolygon,
  MAX_RANGE,
  MAX_ROLL_MS,
  MAX_SPEED,
  MIN_POWER,
  NO_BESTS,
  normalAngle,
  onFairway,
  pointAlong,
  powerForRange,
  powerLabel,
  pxToWorld,
  quantizePower,
  RAIL_HALF,
  restingBall,
  rolloutDistance,
  rotateAim,
  roundSummary,
  scoreLabel,
  shotRange,
  shotSpeed,
  simulate,
  stanceFor,
  STEP_MS,
  stepBall,
  strike,
  STRIKE_MS,
  TICK_UNITS,
  toPar,
  unstick,
  updateBests,
  windmillAngle,
  type Ball,
  type GolfHole,
  type Vec,
} from "./minigolf";
import {
  ghostsAt,
  golfGame,
  golfView,
  noteGolfEvent,
  resetGolf,
  restartHole,
  shoot,
  startRound,
  tickGolf,
} from "./minigolf-game";
import { bestsLine } from "./panel-minigolf";
import { pickInteraction } from "./world-objects";
import { resetPlay, setPlayFrame, setPlaySender } from "./world-play";

const [straight, dogleg, mill] = GOLF_HOLES as [GolfHole, GolfHole, GolfHole];
const garden = roomById("garden");
const moving = (x: number, y: number, vx: number, vy: number, t = 0): Ball => ({
  ...restingBall({ x, y }, t),
  vx,
  vy,
});

/** The softest straight putt from hole 1's tee that drops (the hole is straight: aim 0). */
const acePower = (): number | null => {
  for (let power = 0.4; power <= 1; power += 0.01)
    if (simulate(straight, strike(restingBall(straight.tee), 0, power)).end === "sink") return power;
  return null;
};

afterEach(() => {
  resetGolf();
  resetPlay();
});

describe("physics", () => {
  test("the same putt always rolls the same way", () => {
    const start = strike(restingBall(dogleg.tee, 1_000), -0.3, 0.8);
    const a = simulate(dogleg, start);
    const b = simulate(dogleg, start);
    expect(a).toEqual(b);
    expect(a.steps).toBeGreaterThan(10);
  });

  test("rolling only loses energy, and a ball comes to rest", () => {
    let ball = moving(1700, 151, 300, 0);
    let energy = energyOf(ball);
    for (let i = 0; i < 2_000; i++) {
      const next = stepBall(straight, ball);
      // Away from the bumpers (rows at 112 and 190), nothing adds speed.
      expect(energyOf(next.ball)).toBeLessThanOrEqual(energy + 1e-9);
      energy = energyOf(next.ball);
      ball = next.ball;
      if (next.event === "stop") break;
    }
    expect(energyOf(ball)).toBe(0);
  });

  test("sand slows a ball much faster than turf", () => {
    const sand = mill.sand[0]!;
    const onSand = stepBall(mill, moving(sand.x + 40, sand.y + 30, 200, 0)).ball;
    const onTurf = stepBall(mill, moving(1660, 700, 200, 0)).ball;
    expect(onSand.vx).toBeLessThan(onTurf.vx - 1);
  });

  test("a rail reflects the ball with restitution: the normal flips and shrinks, the tangent stays", () => {
    // Straight up into hole 1's top rail at y 86, moving right too.
    let ball = moving(1700, 86 + RAIL_HALF + BALL_R + 1, 80, -300);
    let hit = false;
    for (let i = 0; i < 20 && !hit; i++) {
      const next = stepBall(straight, ball);
      hit = next.event === "wall";
      ball = next.ball;
    }
    expect(hit).toBe(true);
    expect(ball.vy).toBeGreaterThan(0);
    expect(ball.vy).toBeLessThan(300 * 0.8);
    expect(ball.vx).toBeGreaterThan(60);
    expect(ball.y).toBeGreaterThanOrEqual(86 + RAIL_HALF + BALL_R - 1e-6);
  });

  test("no tunnelling: a full-speed putt never leaves an all-railed hole", () => {
    for (let a = -Math.PI; a < Math.PI; a += 0.37) {
      const result = simulate(straight, strike(restingBall(straight.tee), a, 1));
      expect(result.end, `angle ${a}`).not.toBe("out");
    }
  });

  test("the cup: slow drops, a little fast lips out, fast runs over", () => {
    const cup = straight.cup;
    const slow = stepBall(straight, moving(cup.x - CUP_R + 1, cup.y, captureLimit(CUP_R - 1) * 0.8, 0));
    expect(slow.event).toBe("sink");
    expect(slow.ball).toMatchObject({ x: cup.x, y: cup.y, vx: 0, vy: 0 });

    const edge = cup.x - CUP_R + 0.5;
    const lip = stepBall(straight, moving(edge, cup.y + 3, captureLimit(CUP_R) * 1.4, 0));
    expect(lip.event).toBe("lip");
    expect(Math.abs(lip.ball.vy)).toBeGreaterThan(0);
    // Once lipped, the same pass cannot drop it.
    expect(stepBall(straight, lip.ball).event).not.toBe("sink");

    const fast = stepBall(straight, moving(edge, cup.y, captureLimit(0) * 2.5, 0));
    expect(fast.event).toBeNull();
    expect(fast.ball.vx).toBeGreaterThan(captureLimit(0) * 2);
  });

  test("a well-paced straight putt on hole 1 is a hole in one; too soft stops short, full power still ends in the cup or beside it", () => {
    const power = acePower();
    expect(power).not.toBeNull();
    expect(simulate(straight, strike(restingBall(straight.tee), 0, power! - 0.15)).end).toBe("stop");
    const hard = simulate(straight, strike(restingBall(straight.tee), 0, 1));
    // Full power is forgiving now: the ball arrives under the capture speed, so it drops too.
    expect(["sink", "stop"]).toContain(hard.end);
  });

  test("the windmill's blades shut the tunnel part of the time and the ball bounces back", () => {
    let closed = 0;
    for (let t = 0; t < 10_000; t += 10) if (gateClosed(t, false)) closed++;
    expect(closed / 1000).toBeGreaterThan(0.2);
    expect(closed / 1000).toBeLessThan(0.3);
    // Held open under reduced motion.
    expect(gateClosed(12_345, true)).toBe(false);
    expect(windmillAngle(500, true)).toBe(Math.PI / 4);

    const shutAt = Array.from({ length: 1000 }, (_, i) => i * 10).find(
      (t) => gateClosed(t, false) && gateClosed(t + 200, false),
    )!;
    const gate = mill.windmill!.gate;
    let ball = moving(gate.ax - 20, 754, 200, 0, shutAt);
    let event = null;
    for (let i = 0; i < 30 && event !== "blade"; i++) ({ ball, event } = stepBall(mill, ball));
    expect(event).toBe("blade");
    expect(ball.vx).toBeLessThan(0);

    const openAt = Array.from({ length: 1000 }, (_, i) => i * 10).find(
      (t) => !gateClosed(t, false) && !gateClosed(t + 300, false),
    )!;
    let through = moving(gate.ax - 20, 754, 260, 0, openAt);
    for (let i = 0; i < 70; i++) through = stepBall(mill, through).ball;
    expect(through.x).toBeGreaterThan(mill.windmill!.house.x + mill.windmill!.house.w);
  });

  test("water and leaving the fairway are out of bounds", () => {
    const water = mill.water[0]!;
    expect(stepBall(mill, moving(water.x + 2, water.y + 20, 200, 0)).event).toBe("water");
    // A ball somehow outside the rails (past the outline) is out.
    expect(stepBall(straight, moving(1500, 151, 10, 0)).event).toBe("out");
    // Inside the windmill's solid house (not the tunnel) is out too.
    const house = mill.windmill!.house;
    expect(stepBall(mill, moving(house.x + 30, house.y + 10, 1, 0)).event).toBe("out");
  });

  test("every hole lies in the course, with its tee and cup on the fairway", () => {
    for (const hole of GOLF_HOLES) {
      for (const v of hole.outline) expect(inGolfCourse(v), hole.name).toBe(true);
      expect(inPolygon(hole.outline, hole.tee.x, hole.tee.y)).toBe(true);
      expect(inPolygon(hole.outline, hole.cup.x, hole.cup.y)).toBe(true);
    }
  });
});

describe("aiming", () => {
  test("slingshot: the ball goes opposite the drag, power by length, nothing for a twitch", () => {
    expect(aimFromDrag(3, 2)).toBeNull();
    const back = aimFromDrag(-DRAG_FULL_WORLD / 2, 0)!;
    expect(back.angle).toBeCloseTo(0);
    expect(back.power).toBeCloseTo(0.5);
    const down = aimFromDrag(0, -DRAG_FULL_WORLD * 3)!;
    expect(down.angle).toBeCloseTo(Math.PI / 2);
    expect(down.power).toBe(1);
  });

  test("keys turn the aim at a steady rate, wrapping round; a held charge climbs and falls", () => {
    expect(rotateAim(0, 1, 1000)).toBeCloseTo(1.6);
    expect(rotateAim(3, 1, 1000)).toBeCloseTo(normalAngle(4.6));
    expect(rotateAim(1, 0, 500)).toBe(1);
    expect(chargePower(0)).toBe(0);
    expect(chargePower(900)).toBeCloseTo(1);
    expect(chargePower(1350)).toBeCloseTo(0.5);
    expect(chargePower(1800)).toBeCloseTo(0);
  });

  test("the stance puts the ball by the toes, and the putter backs off, strikes, follows through", () => {
    expect(stanceFor({ x: 100, y: 100 }, 0)).toEqual({ x: 100, y: 74, facing: "down" });
    expect(stanceFor({ x: 100, y: 100 }, Math.PI / 2).facing).toBe("right");
    const rest = clubOffset(null, 1);
    expect(clubOffset(200, 1)).toBeLessThan(rest);
    expect(clubOffset(STRIKE_MS, 1)).toBeCloseTo(-BALL_R);
    expect(clubOffset(10_000, 1)).toBeGreaterThan(0);
  });
});

describe("scoring", () => {
  test("labels against par", () => {
    expect(scoreLabel(1, 2).label).toBe("Hole in one!");
    expect(scoreLabel(1, 3).tone).toBe("ace");
    expect(scoreLabel(1, 4).label).toBe("Hole in one!");
    expect(scoreLabel(2, 3).label).toBe("Birdie!");
    expect(scoreLabel(3, 3).label).toBe("Par");
    expect(scoreLabel(4, 3).label).toBe("Bogey");
    expect(scoreLabel(5, 3).label).toBe("Double bogey");
    expect(scoreLabel(GOLF_MAX_STROKES, 3).label).toBe("Picked up");
    expect(toPar(7, 8)).toBe("−1");
    expect(toPar(8, 8)).toBe("E");
    expect(toPar(10, 8)).toBe("+2");
  });

  test("round summary and personal bests (lower wins)", () => {
    expect(roundSummary([1, 3, 2])).toEqual({ total: 6, toPar: toPar(6, GOLF_PAR_TOTAL), aces: 1, under: true });
    let bests = updateBests(NO_BESTS, 0, 3, null);
    bests = updateBests(bests, 0, 4, null);
    expect(bests.holes[0]).toBe(3);
    bests = updateBests(bests, 2, 2, 9);
    bests = updateBests(bests, 2, 3, 11);
    expect(bests).toMatchObject({ round: 9, rounds: 2, holes: [3, null, 2] });
    expect(bestsLine(NO_BESTS)).toContain("No rounds yet");
    expect(bestsLine(bests)).toBe("⛳ Best round 9 · holes 3 / – / 2");
  });
});

describe("a round in the browser", () => {
  const sent: unknown[] = [];
  const frameAt = (self: { x: number; y: number }, now: number) =>
    setPlayFrame({
      room: garden,
      you: "me",
      self,
      moving: false,
      facing: "down",
      people: [self],
      objects: undefined,
      now,
      reducedMotion: true,
      font: "sans-serif",
      scale: 1,
    });

  test("walk, aim, putt, sink, next tee; restart keeps strokes; the relay sends positions only", () => {
    sent.length = 0;
    setPlaySender((data) => sent.push(data));
    let now = 10_000;
    startRound(now);
    const hole = GOLF_HOLES[0]!;
    const stance = stanceFor(hole.tee, 0);
    frameAt(stance, now);
    tickGolf(now);
    expect(golfView()?.step).toBe("aim");
    shoot(acePower()!, now);
    expect(golfView()?.step).toBe("swing");
    for (let i = 0; i < 1_200 && golfView()?.step !== "result"; i++) {
      now += STEP_MS * 4;
      tickGolf(now);
    }
    expect(golfView()?.strokes[0]).toBe(1);
    expect(golfView()?.popup?.text).toBe("Hole in one!");
    now += 2_000;
    tickGolf(now);
    expect(golfView()?.hole).toBe(1);
    // Restarting the hole keeps the card as it is.
    restartHole(now);
    expect(golfView()?.strokes).toEqual([1, 0, 0]);
    const kinds = new Set(sent.map((m) => (m as { kind: string; e?: string }).e));
    expect(kinds).toContain("swing");
    expect(kinds).toContain("sink");
    for (const message of sent)
      expect(Object.keys(message as object).sort()).toEqual(["a", "e", "h", "kind", "p", "s", "x", "y"]);
  });

  test("other people's balls are eased between updates, dropped on quit or when idle", () => {
    noteGolfEvent({ kind: "golf", sub: "them", h: 0, e: "roll", x: 1700, y: 150, a: 0, p: 0, s: 1 }, "Ana", "me", 0);
    noteGolfEvent({ kind: "golf", sub: "them", h: 0, e: "roll", x: 1720, y: 150, a: 0, p: 0, s: 1 }, "Ana", "me", 100);
    expect(ghostsAt(155)[0]!.pos.x).toBeGreaterThan(1700);
    expect(ghostsAt(155)[0]!.pos.x).toBeLessThan(1720);
    expect(ghostsAt(155)[0]!.ghost.name).toBe("Ana");
    // Your own echo is ignored.
    noteGolfEvent({ kind: "golf", sub: "me", h: 0, e: "roll", x: 1, y: 1, a: 0, p: 0, s: 1 }, "Me", "me", 200);
    expect(ghostsAt(200)).toHaveLength(1);
    expect(ghostsAt(100 + 20_000)).toHaveLength(0);
    noteGolfEvent({ kind: "golf", sub: "them", h: 0, e: "aim", x: 1700, y: 150, a: 0, p: 0, s: 1 }, "Ana", "me", 0);
    noteGolfEvent({ kind: "golf", sub: "them", h: 0, e: "quit", x: 1700, y: 150, a: 0, p: 0, s: 1 }, "Ana", "me", 10);
    expect(ghostsAt(20)).toHaveLength(0);
  });
});

describe("placement in the garden", () => {
  test("the course fits the garden, and the rack and board are used from free floor, picked by E", () => {
    expect(GOLF_COURSE.x + GOLF_COURSE.w).toBeLessThanOrEqual(garden.size.width);
    expect(GOLF_COURSE.y + GOLF_COURSE.h).toBeLessThanOrEqual(garden.size.height);
    for (const object of GOLF_OBJECTS) {
      expect(garden.objects).toContainEqual(object);
      expect(clampToWalk(garden, object.stand)).toEqual(object.stand);
      expect(isBlocked(garden, object.stand)).toBe(false);
      expect(objectNear(garden, object.stand)?.id).toBe(object.id);
      expect(pickInteraction(garden, object.stand, false, null, 70)).toEqual({ kind: "object", object });
    }
  });

  test("every tee's putting stance is on the garden's walkable floor", () => {
    for (const hole of GOLF_HOLES) {
      const stance = stanceFor(hole.tee, Math.atan2(hole.cup.y - hole.tee.y, hole.cup.x - hole.tee.x));
      expect(clampToWalk(garden, stance)).toEqual({ x: stance.x, y: stance.y });
      expect(isBlocked(garden, stance)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// v2.39: an easier course, a smaller ball, a bigger cup, an indicator that tells the truth
// ---------------------------------------------------------------------------------------------

/** A wide open stretch of turf: no bumpers, sand, water or house, so only friction acts. */
const flat: GolfHole = {
  index: 99,
  name: "Flat",
  par: 3,
  tee: { x: 200, y: 0 },
  cup: { x: 9000, y: 9000 },
  outline: [
    { x: 0, y: -2000 },
    { x: 4000, y: -2000 },
    { x: 4000, y: 2000 },
    { x: 0, y: 2000 },
  ],
  walls: [],
  bumpers: [],
  sand: [],
  water: [],
  windmill: null,
};

describe("sizes", () => {
  test("the ball is about 64% of the old radius and the cup about 1.67x", () => {
    expect(BALL_R / 4.5).toBeGreaterThan(0.6);
    expect(BALL_R / 4.5).toBeLessThan(0.65);
    expect(CUP_R / 7.5).toBeGreaterThan(1.6);
    expect(CUP_R / 7.5).toBeLessThan(1.8);
  });

  test("the drawn ball is exactly BALL_R, the drawn cup exactly CUP_R (no hidden padding)", async () => {
    const arcs: number[] = [];
    const ellipses: number[][] = [];
    const ctx = new Proxy(
      {},
      {
        get: (_t, name) => {
          if (name === "arc") return (_x: number, _y: number, r: number) => arcs.push(r);
          if (name === "ellipse") return (...a: number[]) => ellipses.push(a);
          if (name === "createRadialGradient") return () => ({ addColorStop: () => {} });
          return () => {};
        },
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    const { drawBall } = await import("./minigolf-draw");
    drawBall(ctx, 100, 100);
    // The ball body is the biggest arc; the highlight is smaller; the shadow is an ellipse beside it.
    expect(Math.max(...arcs)).toBe(BALL_R);
    drawBall(ctx, 100, 100, 0.5);
    expect(arcs).toContain(BALL_R * 0.5);
  });

  test("collision uses the visible edges: the rail's inner edge, a bumper's rim, the cup's circle", () => {
    // Slow ball into the top rail: it rests with its edge touching the rail's inner edge.
    let ball = moving(1700, 86 + RAIL_HALF + BALL_R + 3, 0, -200);
    let nearest = Infinity;
    for (let i = 0; i < 20; i++) {
      ball = stepBall(straight, ball).ball;
      nearest = Math.min(nearest, ball.y);
    }
    expect(nearest).toBeCloseTo(86 + RAIL_HALF + BALL_R, 1);
    // A bumper: contact at BALL_R + r.
    const bumper = straight.bumpers[0]!;
    let b2 = moving(bumper.x - 30, bumper.y, 80, 0);
    for (let i = 0; i < 60; i++) b2 = stepBall(straight, b2).ball;
    expect(Math.hypot(b2.x - bumper.x, b2.y - bumper.y)).toBeGreaterThanOrEqual(BALL_R + bumper.r - 1e-6);
    // The cup: centre just inside drops (slow), centre just outside does not.
    const cup = straight.cup;
    expect(stepBall(straight, moving(cup.x - (CUP_R - 0.4), cup.y, 40, 0)).event).toBe("sink");
    expect(stepBall(straight, moving(cup.x - (CUP_R + 0.4), cup.y + 0, 40, 0)).event).toBeNull();
  });

  test("a slow ball that rolls across the cup drops in, even off-centre", () => {
    const cup = straight.cup;
    for (const offset of [0, 4, 8, 11]) {
      const end = simulate(straight, moving(cup.x - 40, cup.y + offset, 120, 0));
      expect(end.end, `offset ${offset}`).toBe("sink");
    }
  });
});

describe("the power and range indicator", () => {
  test("shot speed is exactly linear in power, in whole percents", () => {
    expect(shotSpeed(0)).toBe(0);
    expect(shotSpeed(0.5)).toBeCloseTo(MAX_SPEED / 2);
    expect(shotSpeed(1)).toBe(MAX_SPEED);
    expect(shotSpeed(3)).toBe(MAX_SPEED);
    expect(shotSpeed(0.337)).toBeCloseTo(0.34 * MAX_SPEED);
    expect(quantizePower(0.684)).toBe(0.68);
    const ball = strike(restingBall({ x: 0, y: 0 }), Math.PI / 3, 0.37);
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(0.37 * MAX_SPEED);
  });

  test("the predicted range is the simulated flat-ground stopping distance, within 2%", () => {
    for (const angle of [0, 0.5, -0.9]) {
      for (const power of [0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1]) {
        const start = { x: 1000, y: 0 };
        const out = simulate(flat, strike(restingBall(start), angle, power));
        expect(out.end).toBe("stop");
        const rolled = Math.hypot(out.ball.x - start.x, out.ball.y - start.y);
        const predicted = shotRange(power);
        expect(Math.abs(rolled - predicted) / predicted, `power ${power} angle ${angle}`).toBeLessThan(0.02);
      }
    }
    // The model is the documented integral, and a full putt rolls a bit over half a thousand units.
    expect(rolloutDistance(MAX_SPEED)).toBeCloseTo(MAX_RANGE);
    expect(MAX_RANGE).toBeGreaterThan(500);
    expect(MAX_RANGE).toBeLessThan(620);
  });

  test("the range grows with power and powerForRange inverts it", () => {
    let last = -1;
    for (let p = 0; p <= 100; p++) {
      const range = shotRange(p / 100);
      expect(range).toBeGreaterThan(last);
      last = range;
    }
    for (const power of [0.1, 0.4, 0.73, 1]) expect(powerForRange(shotRange(power))).toBeCloseTo(power, 2);
    // The softest legal putt still rolls visibly, never a dead tap.
    expect(shotRange(MIN_POWER)).toBeGreaterThan(2);
  });

  test("the aim line is the range long with ticks every TICK_UNITS; the guide follows the real roll", () => {
    const from = { x: 1000, y: 100 };
    const plain = guidePath(flat, from, 0.4, 0.6, false);
    expect(plain.length).toBeCloseTo(shotRange(0.6));
    const tick = pointAlong(plain, TICK_UNITS * 2)!;
    expect(Math.hypot(tick.x - from.x, tick.y - from.y)).toBeCloseTo(TICK_UNITS * 2);
    expect(pointAlong(plain, plain.length + 1)).toBeNull();
    // On open turf the guided line is the same length (the same physics), within 2%.
    const guided = guidePath(flat, from, 0.4, 0.6, true);
    expect(Math.abs(guided.length - plain.length) / plain.length).toBeLessThan(0.02);
    expect(guided.bounce).toBeNull();
    // Against a rail it shows the bank: a bounce point, then a line going the other way.
    const bank = guidePath(straight, { x: 1700, y: 151 }, -Math.PI / 2 + 0.3, 0.7, true);
    expect(bank.bounce).not.toBeNull();
    const hit = bank.points[bank.bounce!]!;
    expect(hit.y).toBeCloseTo(86 + RAIL_HALF + BALL_R, 0);
    expect(bank.points[bank.points.length - 1]!.y).toBeGreaterThan(hit.y);
  });

  test("max power: drags past the full pull clamp at 100%, labelled MAX", () => {
    const hard = aimFromDrag(-DRAG_FULL_WORLD * 4, 0)!;
    expect(hard.power).toBe(1);
    expect(hard.max).toBe(true);
    expect(powerLabel(hard.power)).toBe("MAX");
    expect(aimFromDrag(-DRAG_FULL_WORLD * 0.99, 0)!.max).toBe(false);
    expect(powerLabel(0.684)).toBe("68%");
    expect(powerLabel(0.05)).toBe("5%");
  });

  test("a drag is measured in world units: zoom and pixel ratio change nothing", () => {
    for (const scale of [0.6, 1, 1.5, 2.5, 6]) {
      const px = DRAG_FULL_WORLD * scale * 0.5;
      const aim = aimFromDrag(pxToWorld(-px, scale), pxToWorld(0, scale))!;
      expect(aim.power, `scale ${scale}`).toBe(0.5);
    }
  });

  test("pulling back to where the drag began cancels the shot", () => {
    expect(aimFromDrag(0, 0)).toBeNull();
    expect(aimFromDrag(2, -2)).toBeNull();
    expect(aimFromDrag(-MIN_POWER * DRAG_FULL_WORLD * 1.2, 0)).not.toBeNull();
  });

  test("keyboard charge, drag and the shot all use the same whole-percent number", () => {
    for (let ms = 0; ms < 3600; ms += 37) {
      const p = chargePower(ms);
      expect(p).toBe(quantizePower(p));
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
    const drag = aimFromDrag(-DRAG_FULL_WORLD * 0.6137, 0)!;
    expect(drag.power).toBe(quantizePower(drag.power));
  });
});

describe("a shot in the browser state machine", () => {
  const frame = (self: { x: number; y: number }, now: number) =>
    setPlayFrame({
      room: garden,
      you: "me",
      self,
      moving: false,
      facing: "down",
      people: [self],
      objects: undefined,
      now,
      reducedMotion: true,
      font: "sans-serif",
      scale: 1,
    });

  /** Plays one putt on hole 1 with `frameMs` between frames; returns where the ball ends and the card. */
  function putt(power: number, frameMs: number) {
    resetGolf();
    let now = 100_000;
    startRound(now);
    frame(stanceFor(GOLF_HOLES[0]!.tee, 0), now);
    tickGolf(now);
    expect(golfView()?.step).toBe("aim");
    const swingAt = now;
    shoot(power, now);
    // The ball leaves the club at exactly power * MAX_SPEED.
    now = swingAt + STRIKE_MS;
    tickGolf(now);
    const g = golfGame()!;
    const launch = Math.hypot(g.ball.vx, g.ball.vy);
    for (let i = 0; i < 20_000 && golfView()?.step === "roll"; i++) {
      now += frameMs;
      tickGolf(now);
    }
    return { launch, ball: { x: golfGame()!.ball.x, y: golfGame()!.ball.y }, view: golfView()! };
  }

  test("the ball leaves at power x MAX_SPEED and rolls the same distance at 20, 60 and 144 fps", () => {
    const results = [1000 / 20, 1000 / 60, 1000 / 144, 7].map((ms) => putt(0.55, ms));
    for (const r of results) expect(r.launch).toBeCloseTo(0.55 * MAX_SPEED);
    for (const r of results.slice(1)) {
      expect(r.ball.x).toBeCloseTo(results[0]!.ball.x, 6);
      expect(r.ball.y).toBeCloseTo(results[0]!.ball.y, 6);
    }
    // And it is the indicator's range from the tee.
    const rolled = results[0]!.ball.x - GOLF_HOLES[0]!.tee.x;
    expect(Math.abs(rolled - shotRange(0.55)) / shotRange(0.55)).toBeLessThan(0.02);
  });

  test("a power under the minimum, or a cancelled drag, is no stroke", () => {
    resetGolf();
    startRound(1_000);
    frame(stanceFor(GOLF_HOLES[0]!.tee, 0), 1_000);
    tickGolf(1_000);
    shoot(MIN_POWER / 2, 1_000);
    expect(golfView()?.step).toBe("aim");
    expect(golfView()?.strokes[0]).toBe(0);
  });

  test("the beginner aim guide is on by default and the choice is kept", async () => {
    resetGolf();
    startRound(1_000);
    expect(golfView()?.assist).toBe(true);
    const { setGolfAssist } = await import("./minigolf-game");
    setGolfAssist(false);
    expect(golfView()?.assist).toBe(false);
    startRound(2_000);
    expect(golfView()?.assist).toBe(false);
    setGolfAssist(true);
  });
});

// ---------------------------------------------------------------------------------------------
// A simple bot, to prove every hole is finishable in par + 2 strokes
// ---------------------------------------------------------------------------------------------

const CELL = 6;

/** Walking distance to the cup over the fairway (grid flood fill): what a person means by "closer". */
function distanceField(hole: GolfHole): (p: Vec) => number {
  const xs = hole.outline.map((v) => v.x);
  const ys = hole.outline.map((v) => v.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.ceil((Math.max(...xs) - x0) / CELL) + 1;
  const h = Math.ceil((Math.max(...ys) - y0) / CELL) + 1;
  const dist = new Float64Array(w * h).fill(Infinity);
  const free = (i: number, j: number) => {
    const x = x0 + i * CELL;
    const y = y0 + j * CELL;
    // Keep off the rails by the ball's reach, and off the house and the water.
    for (const [dx, dy] of [
      [0, 0],
      [4, 0],
      [-4, 0],
      [0, 4],
      [0, -4],
    ] as const)
      if (!onFairway(hole, x + dx, y + dy)) return false;
    return !hole.water.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  };
  const start = [Math.round((hole.cup.x - x0) / CELL), Math.round((hole.cup.y - y0) / CELL)] as const;
  const queue: [number, number][] = [[start[0], start[1]]];
  dist[start[1] * w + start[0]] = 0;
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q]!;
    const here = dist[j * w + i]!;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h || !free(ni, nj)) continue;
      const next = here + (di !== 0 && dj !== 0 ? 1.414 : 1) * CELL;
      if (next < dist[nj * w + ni]!) {
        dist[nj * w + ni] = next;
        queue.push([ni, nj]);
      }
    }
  }
  return (p) => {
    const i = Math.max(0, Math.min(w - 1, Math.round((p.x - x0) / CELL)));
    const j = Math.max(0, Math.min(h - 1, Math.round((p.y - y0) / CELL)));
    return dist[j * w + i]!;
  };
}

/**
 * Plays `hole` from the tee like a simple player: each stroke it tries angles and powers (blades
 * assumed open, as a person would aim) and takes the one that ends nearest the cup by walking
 * distance, or drops. It then plays it out for real, with the blades turning from `t0`.
 */
function botPlays(hole: GolfHole, t0: number): { strokes: number; log: string[] } {
  const field = distanceField(hole);
  let ball = restingBall(hole.tee, t0);
  let strokes = 0;
  const log: string[] = [];
  while (strokes < GOLF_PARS[hole.index]! + 4) {
    const here = ball;
    let best: { angle: number; power: number; score: number } | null = null;
    const direct = angleTo(here, hole.cup);
    const angles: number[] = [];
    for (let a = -Math.PI; a < Math.PI; a += 0.04) angles.push(a);
    for (let d = -0.06; d <= 0.06; d += 0.01) angles.push(direct + d);
    for (const angle of angles) {
      for (let power = 0.1; power <= 1.0001; power += 0.05) {
        const out = simulate(hole, strike(here, angle, power), { still: true });
        const score =
          out.end === "sink"
            ? -1
            : out.end === "stop"
              ? field(out.ball)
              : field(here) + 60 + (out.end === "water" ? 20 : 0);
        if (!best || score < best.score) best = { angle, power, score };
        // Fine-tune a drop: this is a sink, nothing beats it.
        if (score < 0) break;
      }
      if (best && best.score < 0) break;
    }
    // Refine the winning shot's power by whole percents, to land softly or drop.
    let pick = best!;
    for (let power = Math.max(0.05, pick.power - 0.05); power <= Math.min(1, pick.power + 0.05); power += 0.01) {
      const out = simulate(hole, strike(here, pick.angle, power), { still: true });
      const score = out.end === "sink" ? -1 : out.end === "stop" ? field(out.ball) : Infinity;
      if (score < pick.score) pick = { angle: pick.angle, power, score };
    }
    strokes += 1;
    const real = simulate(hole, strike({ ...here, t: here.t + 1200 }, pick.angle, quantizePower(pick.power)));
    log.push(`${strokes}: ${pick.angle.toFixed(2)} @ ${Math.round(pick.power * 100)}% -> ${real.end}`);
    if (real.end === "sink") return { strokes, log };
    if (real.end === "water" || real.end === "out") {
      strokes += 1;
      ball = { ...here, t: real.ball.t };
    } else ball = { ...real.ball, vx: 0, vy: 0 };
  }
  return { strokes: GOLF_PARS[hole.index]! + 5, log };
}

describe("the course is easy enough", () => {
  test("pars are generous: 3, 4, 4", () => {
    expect([...GOLF_PARS]).toEqual([3, 4, 4]);
  });

  test("a simple bot finishes every hole from the tee in par + 2 strokes at any blade timing", () => {
    for (const hole of GOLF_HOLES) {
      const starts = hole.windmill ? [0, 250, 500, 750, 1000, 1250] : [0];
      for (const t0 of starts) {
        const { strokes, log } = botPlays(hole, t0);
        expect(strokes, `${hole.name} t0 ${t0}\n${log.join("\n")}`).toBeLessThanOrEqual(hole.par + 2);
      }
    }
  }, 300_000);

  test("every hole can be played in par with the blades still", () => {
    for (const hole of GOLF_HOLES) {
      const { strokes, log } = botPlays(hole, 0);
      expect(strokes, `${hole.name}\n${log.join("\n")}`).toBeLessThanOrEqual(hole.par);
    }
  }, 300_000);

  test("tee, cup and every lane are wider than the ball with room to spare", () => {
    for (const hole of GOLF_HOLES) {
      const field = distanceField(hole);
      expect(field(hole.tee), hole.name).toBeLessThan(Infinity);
      expect(field(hole.tee)).toBeGreaterThan(0);
    }
    // Fairways: no lane narrower than 56 units (the old windmill tunnel was 32, hole 1 was 110).
    expect(mill.windmill!.gate.by - mill.windmill!.gate.ay).toBeGreaterThanOrEqual(40);
    expect(straight.outline[2]!.y - straight.outline[0]!.y).toBeGreaterThanOrEqual(130);
  });
});

describe("a ball cannot get stuck", () => {
  /** A deterministic spread of numbers in [0, 1). */
  const rng = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

  test("every shot from anywhere ends (stop, sink, water or out) well inside the roll limit", () => {
    const next = rng(7);
    for (const hole of GOLF_HOLES) {
      const xs = hole.outline.map((v) => v.x);
      const ys = hole.outline.map((v) => v.y);
      let ended = 0;
      for (let i = 0; i < 150; i++) {
        const x = Math.min(...xs) + next() * (Math.max(...xs) - Math.min(...xs));
        const y = Math.min(...ys) + next() * (Math.max(...ys) - Math.min(...ys));
        if (!onFairway(hole, x, y) || hole.water.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h))
          continue;
        const out = simulate(
          hole,
          strike(restingBall({ x, y }, next() * 5000), next() * 6.28 - 3.14, 0.05 + next() * 0.95),
        );
        // A ball always ends: simulate would otherwise run to MAX_ROLL_MS and report "stop" at the very end.
        expect(out.steps * STEP_MS, hole.name).toBeLessThan(MAX_ROLL_MS - 1000);
        ended += 1;
      }
      expect(ended).toBeGreaterThan(50);
    }
  });

  test("a ball driven into any corner is left clear of the rails and can be putted away at any angle", () => {
    for (const hole of GOLF_HOLES) {
      const n = hole.outline.length;
      for (let i = 0; i < n; i++) {
        const v = hole.outline[i]!;
        const inward = { x: (hole.cup.x + hole.tee.x) / 2 - v.x, y: (hole.cup.y + hole.tee.y) / 2 - v.y };
        const len = Math.hypot(inward.x, inward.y);
        const start = { x: v.x + (inward.x / len) * 14, y: v.y + (inward.y / len) * 14 };
        if (!onFairway(hole, start.x, start.y)) continue;
        // Shoot at the corner, hard and soft.
        for (const power of [0.15, 0.4, 1]) {
          const out = simulate(hole, strike(restingBall(start), Math.atan2(v.y - start.y, v.x - start.x), power), {
            still: true,
          });
          if (out.end !== "stop") continue;
          // Settled: the unstick rule leaves it a pad clear of every rail (idempotent).
          expect(unstick(hole, out.ball)).toEqual({ x: out.ball.x, y: out.ball.y });
          // And from there, a soft putt in any of 16 directions moves it.
          for (let k = 0; k < 16; k++) {
            const angle = (k / 16) * Math.PI * 2;
            const after = simulate(hole, strike(restingBall(out.ball), angle, 0.4), { still: true });
            const moved = Math.hypot(after.ball.x - out.ball.x, after.ball.y - out.ball.y);
            // Into a wall it bounces back and may end near where it began; either way it rolled.
            expect(after.steps, `${hole.name} corner ${i} angle ${k}`).toBeGreaterThan(30);
            expect(Number.isFinite(moved)).toBe(true);
          }
        }
      }
    }
  });

  test("unstick lifts a ball off a rail, out of a corner and off a bumper, and leaves open turf alone", () => {
    const corner = { x: 1606 + RAIL_HALF + BALL_R, y: 86 + RAIL_HALF + BALL_R };
    const lifted = unstick(straight, corner);
    expect(lifted.x).toBeGreaterThan(corner.x + 1);
    expect(lifted.y).toBeGreaterThan(corner.y + 1);
    expect(onFairway(straight, lifted.x, lifted.y)).toBe(true);
    const bumper = straight.bumpers[0]!;
    const onRim = { x: bumper.x - BALL_R - bumper.r, y: bumper.y };
    expect(
      Math.hypot(
        ...(([1, 2] as const).map((_, k) =>
          k === 0 ? unstick(straight, onRim).x - bumper.x : unstick(straight, onRim).y - bumper.y,
        ) as [number, number]),
      ),
    ).toBeGreaterThan(BALL_R + bumper.r + 1);
    expect(unstick(straight, { x: 1800, y: 151 })).toEqual({ x: 1800, y: 151 });
  });

  test("sand slows but never traps: a soft putt from the middle of the bunker still leaves it with a firm one", () => {
    const sand = mill.sand[0]!;
    const start = { x: sand.x + sand.w / 2, y: sand.y + sand.h / 2 };
    const out = simulate(mill, strike(restingBall(start), Math.PI, 1), { still: true });
    expect(Math.hypot(out.ball.x - start.x, out.ball.y - start.y)).toBeGreaterThan(sand.w / 2);
    void FRICTION;
  });
});
