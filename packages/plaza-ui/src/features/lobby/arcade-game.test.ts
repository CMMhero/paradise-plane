import { describe, expect, test } from "vite-plus/test";
import { GAME_W, jump, newGame, scoreOf, standing, step } from "./arcade-game";

const rng = () => 0.5;

describe("Pipa Dash", () => {
  test("space jumps once from the floor and lands again", () => {
    const game = newGame(rng);
    expect(standing(game)).toBe(true);
    expect(jump(game)).toBe(true);
    step(game, 0.05, rng);
    expect(game.lift).toBeGreaterThan(0);
    expect(jump(game)).toBe(false);
    for (let i = 0; i < 40; i++) step(game, 0.03, rng);
    expect(standing(game)).toBe(true);
  });

  test("the score grows with distance and the game speeds up", () => {
    const game = newGame(rng);
    const speed = game.speed;
    for (let i = 0; i < 20; i++) step(game, 0.05, rng);
    expect(scoreOf(game)).toBeGreaterThan(0);
    expect(game.speed).toBeGreaterThan(speed);
  });

  test("running into a valve ends the game; jumping it does not", () => {
    const hit = newGame(rng);
    hit.untilSpawn = 99;
    hit.obstacles.push({ x: 70, w: 20, h: 30 });
    step(hit, 0.016, rng);
    expect(hit.over).toBe(true);

    const clear = newGame(rng);
    clear.untilSpawn = 99;
    clear.obstacles.push({ x: 150, w: 20, h: 30 });
    for (let i = 0; i < 90 && !clear.over; i++) {
      // Jump when the valve is a bit ahead.
      const o = clear.obstacles[0];
      if (o && o.x - 78 < 70 && o.x > 78) jump(clear);
      step(clear, 0.016, rng);
    }
    expect(clear.over).toBe(false);
  });

  test("valves spawn off the right edge and are dropped once passed", () => {
    const game = newGame(rng);
    game.untilSpawn = 0;
    step(game, 0.016, rng);
    expect(game.obstacles[0]!.x).toBeGreaterThan(GAME_W - 20);
    game.obstacles = [{ x: -40, w: 16, h: 20 }];
    game.untilSpawn = 99;
    step(game, 0.016, rng);
    expect(game.obstacles).toHaveLength(0);
  });

  test("a stalled frame cannot teleport past a valve", () => {
    const game = newGame(rng);
    game.untilSpawn = 99;
    game.obstacles.push({ x: 200, w: 20, h: 30 });
    step(game, 5, rng);
    expect(game.obstacles[0]!.x).toBeGreaterThan(200 - 30);
  });
});
