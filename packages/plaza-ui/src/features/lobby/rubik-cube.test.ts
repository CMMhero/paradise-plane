import { describe, expect, test } from "vite-plus/test";
import {
  applyMove,
  CUBE_CYCLE,
  cycleMoves,
  inverseMove,
  isSolved,
  moveIndex,
  MOVES,
  project,
  restStickers,
  RubikCube,
  sameState,
  scrambleMoves,
  solvedState,
  stateAt,
  TURN_MS,
  TURN_STEPS,
  turnStickers,
} from "./rubik-cube";

const run = (names: string[], state = solvedState()) => {
  for (const name of names) applyMove(state, moveIndex(name));
  return state;
};

describe("rubik cube model", () => {
  test("each of the twelve quarter turns has order 4 and changes the cube", () => {
    for (let m = 0; m < MOVES.length; m++) {
      const state = solvedState();
      applyMove(state, m);
      expect(isSolved(state), MOVES[m]).toBe(false);
      for (let i = 0; i < 3; i++) applyMove(state, m);
      expect(isSolved(state), MOVES[m]).toBe(true);
    }
  });

  test("a move then its inverse is the identity, and the prime is three turns", () => {
    const start = run(["R", "U", "F'", "L", "D", "B'"]);
    for (let m = 0; m < MOVES.length; m++) {
      const state = start.slice();
      applyMove(state, m);
      applyMove(state, inverseMove(m));
      expect(sameState(state, start), MOVES[m]).toBe(true);
      const prime = start.slice();
      applyMove(prime, m ^ 1);
      const thrice = start.slice();
      for (let i = 0; i < 3; i++) applyMove(thrice, m);
      expect(sameState(prime, thrice), MOVES[m]).toBe(true);
    }
  });

  test("the sexy move (R U R' U') six times returns to solved, not before", () => {
    const state = solvedState();
    for (let i = 1; i <= 6; i++) {
      run(["R", "U", "R'", "U'"], state);
      expect(isSolved(state)).toBe(i === 6);
    }
  });

  test("turns move the right stickers: U takes the front top row to the left", () => {
    const state = run(["U"]);
    // Front (green, 2) top row now sits on the left face (index 4 * 9).
    expect([state[36], state[37], state[38]]).toEqual([2, 2, 2]);
    // R takes the front right column up to the top.
    const r = run(["R"]);
    expect([r[2], r[5], r[8]]).toEqual([2, 2, 2]);
    // Every colour still has nine stickers.
    const mixed = run(["R", "U", "F", "D'", "L", "B"]);
    for (let c = 0; c < 6; c++) expect(mixed.filter((v) => v === c).length).toBe(9);
  });

  test("a scramble from a seed is the same everywhere, and its cycle ends solved", () => {
    expect(scrambleMoves("seed-1")).toEqual(scrambleMoves("seed-1"));
    for (let s = 0; s < 200; s++) {
      const seed = `room:${s}`;
      const moves = cycleMoves(seed);
      expect(moves).toHaveLength(CUBE_CYCLE);
      for (let k = 1; k < CUBE_CYCLE; k++) expect(isSolved(stateAt(seed, k)), `${seed} at ${k}`).toBe(false);
      expect(isSolved(stateAt(seed, CUBE_CYCLE))).toBe(true);
      // Scramble then its inverse, played by hand.
      const state = solvedState();
      for (const m of scrambleMoves(seed)) applyMove(state, m);
      for (const m of scrambleMoves(seed).reverse()) applyMove(state, inverseMove(m));
      expect(isSolved(state)).toBe(true);
    }
  });

  test("projection and every cached turn frame give finite points", () => {
    const out = [0, 0];
    project(1.5, 1.5, 1.5, out);
    expect(out.every(Number.isFinite)).toBe(true);
    expect(restStickers().every(Number.isFinite)).toBe(true);
    for (let m = 0; m < MOVES.length; m++)
      for (const step of [0, 1, TURN_STEPS / 2, TURN_STEPS])
        expect(turnStickers(m, step).every(Number.isFinite), `${MOVES[m]} ${step}`).toBe(true);
  });

  test("a view turns for TURN_MS, instantly under reduced motion, and lands on the model's state", () => {
    const cube = new RubikCube();
    cube.setTwist("x", 3, 1_000);
    expect(cube.turning(1_000 + TURN_MS / 2, false)).toBe(true);
    expect(cube.turning(1_000 + TURN_MS / 2, true)).toBe(false);
    expect(cube.turning(1_000 + TURN_MS, false)).toBe(false);
    expect(sameState(cube.state, stateAt("x", 3))).toBe(true);
    cube.setTwist("x", CUBE_CYCLE, 2_000);
    expect(cube.solved()).toBe(true);
  });
});
