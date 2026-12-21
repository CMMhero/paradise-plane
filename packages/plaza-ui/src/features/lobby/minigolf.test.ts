import {
  clampToWalk,
  GOLF_COURSE,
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
  BALL_R,
  captureLimit,
  chargePower,
  clubOffset,
  CUP_R,
  DRAG_FULL_PX,
  energyOf,
  gateClosed,
  GOLF_HOLES,
  inPolygon,
  NO_BESTS,
  normalAngle,
  restingBall,
  rotateAim,
  roundSummary,
  scoreLabel,
  simulate,
  stanceFor,
  STEP_MS,
  stepBall,
  strike,
  STRIKE_MS,
  toPar,
  updateBests,
  windmillAngle,
  type Ball,
  type GolfHole,
} from "./minigolf";
import {
  ghostsAt,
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
      // Away from the bumpers (rows at 116 and 186), nothing adds speed.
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
    expect(onSand.vx).toBeLessThan(onTurf.vx - 5);
  });

  test("a rail reflects the ball with restitution: the normal flips and shrinks, the tangent stays", () => {
    // Straight up into hole 1's top rail at y 96, moving right too.
    let ball = moving(1700, 96 + BALL_R + 1, 80, -300);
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
    expect(ball.y).toBeGreaterThanOrEqual(96 + BALL_R - 1e-6);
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

  test("a well-paced straight putt on hole 1 is a hole in one; too soft stops short, too hard hops it", () => {
    const power = acePower();
    expect(power).not.toBeNull();
    expect(simulate(straight, strike(restingBall(straight.tee), 0, power! - 0.15)).end).toBe("stop");
    const hard = simulate(straight, strike(restingBall(straight.tee), 0, 1));
    // Full power hops the cup and only comes back to it off the back rail.
    expect(hard.events).toContain("wall");
  });

  test("the windmill's blades shut the tunnel part of the time and the ball bounces back", () => {
    let closed = 0;
    for (let t = 0; t < 10_000; t += 10) if (gateClosed(t, false)) closed++;
    expect(closed / 1000).toBeGreaterThan(0.3);
    expect(closed / 1000).toBeLessThan(0.5);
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

  test("every hole is playable: a putt from the tee can drop or finish near the cup", () => {
    for (const hole of GOLF_HOLES) {
      let best = Infinity;
      for (let a = -Math.PI; a < Math.PI && best > 0; a += 0.02)
        for (let power = 0.2; power <= 1 && best > 0; power += 0.05) {
          const end = simulate(hole, strike(restingBall(hole.tee), a, power), { still: true });
          if (end.end === "sink") best = 0;
          else if (end.end === "stop")
            best = Math.min(best, Math.hypot(end.ball.x - hole.cup.x, end.ball.y - hole.cup.y));
        }
      // Par 2 drops or nearly; the par 3 dog-leg leaves a short second putt.
      expect(best, hole.name).toBeLessThan(hole.par === 2 ? 40 : 100);
    }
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
    const back = aimFromDrag(-DRAG_FULL_PX / 2, 0)!;
    expect(back.angle).toBeCloseTo(0);
    expect(back.power).toBeCloseTo(0.5);
    const down = aimFromDrag(0, -DRAG_FULL_PX * 3)!;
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
