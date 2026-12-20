import { expect, test } from "vite-plus/test";
import {
  calcKeyOf,
  newCalc,
  newSnake,
  pressCalc,
  sentenceForDay,
  stepSnake,
  turnSnake,
  TYPING_SENTENCES,
  typingResult,
  type CalcState,
  type SnakeState,
} from "./laptop-apps";

const keys = (sequence: string): CalcState => sequence.split("").reduce(pressCalc, newCalc());

test("the typing sentence is the same all day and always from the list", () => {
  expect(sentenceForDay("2026-12-20")).toBe(sentenceForDay("2026-12-20"));
  for (let d = 1; d <= 28; d++)
    expect(TYPING_SENTENCES).toContain(sentenceForDay(`2026-12-${String(d).padStart(2, "0")}`));
});

test("typing: five correct characters in a minute is 1 WPM, mistakes cost accuracy", () => {
  expect(typingResult("hello world", "hello world", 60_000)).toEqual({ wpm: 2, accuracy: 100, correct: 11 });
  const sloppy = typingResult("abcd", "abxd", 30_000);
  expect(sloppy.correct).toBe(3);
  expect(sloppy.accuracy).toBe(75);
  expect(typingResult("abcdefghij", "abcdefghij", 6_000).wpm).toBe(20);
  // Under a second counts as a second, so a tiny test cannot report a huge speed.
  expect(typingResult("abcde", "abcde", 10).wpm).toBe(60);
  expect(typingResult("abc", "", 1_000).accuracy).toBe(100);
});

test("calculator: arithmetic, chaining, precision and divide by zero", () => {
  expect(keys("2+3=").display).toBe("5");
  expect(keys("12×4-8=").display).toBe("40");
  expect(keys("9÷4=").display).toBe("2.25");
  expect(keys("0.1+0.2=").display).toBe("0.3");
  expect(keys("5-").display).toBe("5");
  expect(keys("5÷0=").display).toBe("Error");
  expect(pressCalc(keys("5÷0="), "7").display).toBe("Error");
  expect(pressCalc(keys("5÷0="), "C").display).toBe("0");
  expect(keys("2+×3=").display).toBe("6");
  expect(keys("7⌫").display).toBe("0");
  expect(pressCalc(keys("8"), "±").display).toBe("-8");
  expect(keys("1.5.2").display).toBe("1.52");
  expect(keys("3+4=").display).toBe("7");
  expect(pressCalc(keys("3+4="), "2").display).toBe("2");
});

test("calculator keys map from the keyboard", () => {
  expect([calcKeyOf("*"), calcKeyOf("/"), calcKeyOf("Enter"), calcKeyOf("Backspace"), calcKeyOf("q")]).toEqual([
    "×",
    "÷",
    "=",
    "⌫",
    null,
  ]);
});

const at = (state: SnakeState, patch: Partial<SnakeState>): SnakeState => ({ ...state, ...patch });

test("snake moves one cell a tick and keeps its length", () => {
  const start = newSnake(7, 10);
  const next = stepSnake(at(start, { food: { x: 0, y: 0 } }), "right", 10);
  expect(next.snake).toHaveLength(3);
  expect(next.snake[0]).toEqual({ x: start.snake[0]!.x + 1, y: start.snake[0]!.y });
  expect(next.dead).toBe(false);
});

test("snake grows, scores and places new food off its body when it eats", () => {
  const start = newSnake(7, 10);
  const head = start.snake[0]!;
  const eaten = stepSnake(at(start, { food: { x: head.x + 1, y: head.y } }), "right", 10);
  expect(eaten.snake).toHaveLength(4);
  expect(eaten.score).toBe(1);
  expect(eaten.snake.some((c) => c.x === eaten.food.x && c.y === eaten.food.y)).toBe(false);
});

test("snake dies on a wall and on itself, and ignores a turn straight back", () => {
  const start = newSnake(7, 10);
  let state = at(start, {
    snake: [
      { x: 9, y: 4 },
      { x: 8, y: 4 },
    ],
    food: { x: 0, y: 0 },
  });
  expect(stepSnake(state, "right", 10).dead).toBe(true);
  expect(turnSnake("right", "left")).toBe("right");
  expect(stepSnake(start, "left", 10).dir).toBe("right");
  // A ring: heading into its own body kills it.
  state = at(start, {
    dir: "right",
    snake: [
      { x: 3, y: 3 },
      { x: 3, y: 4 },
      { x: 4, y: 4 },
      { x: 5, y: 4 },
      { x: 5, y: 3 },
      { x: 4, y: 3 },
      { x: 4, y: 2 },
    ],
    food: { x: 0, y: 0 },
  });
  expect(stepSnake(state, "right", 10).dead).toBe(true);
  // Moving into the cell the tail leaves this tick is fine.
  const chase = at(start, {
    dir: "up",
    snake: [
      { x: 4, y: 3 },
      { x: 4, y: 4 },
      { x: 3, y: 4 },
      { x: 3, y: 3 },
    ],
    food: { x: 0, y: 0 },
  });
  expect(stepSnake(chase, "left", 10).dead).toBe(false);
  expect(stepSnake(at(start, { dead: true }), "up", 10).dead).toBe(true);
});
