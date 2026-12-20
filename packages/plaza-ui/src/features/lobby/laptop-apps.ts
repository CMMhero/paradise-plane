/** The laptop's three mini-apps as pure logic: the typing test, Snake and the calculator. The panel only draws them. */

// ---------------------------------------------------------------------------------------------
// Typing test
// ---------------------------------------------------------------------------------------------

export const TYPING_SENTENCES: readonly string[] = [
  "The quick brown fox jumps over the lazy dog.",
  "Good coffee makes a slow morning feel short.",
  "Small steps every day beat big plans never started.",
  "Ship it, watch it, then make it a little better.",
  "A tidy desk is a calm mind, or so they say.",
  "Meetings that could be notes should be notes.",
  "Write the test first and the bug has nowhere to hide.",
];

/** Everyone gets the same sentence on the same local day (`day` is YYYY-MM-DD). */
export function sentenceForDay(day: string): string {
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
  return TYPING_SENTENCES[h % TYPING_SENTENCES.length]!;
}

export type TypingResult = { wpm: number; accuracy: number; correct: number };

/** Words per minute (five characters a word, correct ones only) and the share of keystrokes that were right. */
export function typingResult(target: string, typed: string, ms: number): TypingResult {
  let correct = 0;
  const length = Math.min(typed.length, target.length);
  for (let i = 0; i < length; i++) if (typed[i] === target[i]) correct++;
  const minutes = Math.max(ms, 1_000) / 60_000;
  return {
    wpm: Math.round(correct / 5 / minutes),
    accuracy: typed.length === 0 ? 100 : Math.round((correct / typed.length) * 100),
    correct,
  };
}

// ---------------------------------------------------------------------------------------------
// Snake
// ---------------------------------------------------------------------------------------------

export const SNAKE_SIZE = 14;
export type Cell = { x: number; y: number };
export type SnakeDir = "up" | "down" | "left" | "right";
export type SnakeState = {
  snake: Cell[];
  dir: SnakeDir;
  food: Cell;
  score: number;
  dead: boolean;
  seed: number;
};

const STEP: Record<SnakeDir, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const OPPOSITE: Record<SnakeDir, SnakeDir> = { up: "down", down: "up", left: "right", right: "left" };

/** A small deterministic generator: the next seed. */
const nextSeed = (seed: number): number => (Math.imul(seed, 1664525) + 1013904223) >>> 0;

function placeFood(snake: readonly Cell[], seed: number, size: number): { food: Cell; seed: number } {
  let s = seed;
  for (let tries = 0; tries < size * size * 2; tries++) {
    s = nextSeed(s);
    const x = (s >>> 8) % size;
    s = nextSeed(s);
    const y = (s >>> 8) % size;
    if (!snake.some((cell) => cell.x === x && cell.y === y)) return { food: { x, y }, seed: s };
  }
  return { food: { x: 0, y: 0 }, seed: s };
}

export function newSnake(seed = 1, size = SNAKE_SIZE): SnakeState {
  const mid = Math.floor(size / 2);
  const snake = [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
  ];
  return { snake, dir: "right", ...placeFood(snake, seed, size), score: 0, dead: false };
}

/** The direction to use after a key: a turn straight back into yourself is ignored. */
export const turnSnake = (current: SnakeDir, wanted: SnakeDir): SnakeDir =>
  OPPOSITE[current] === wanted ? current : wanted;

/** One tick: move, eat (grow, score, new food) or die on a wall or yourself. */
export function stepSnake(state: SnakeState, wanted: SnakeDir = state.dir, size = SNAKE_SIZE): SnakeState {
  if (state.dead) return state;
  const dir = turnSnake(state.dir, wanted);
  const head = state.snake[0]!;
  const next = { x: head.x + STEP[dir].x, y: head.y + STEP[dir].y };
  const eats = next.x === state.food.x && next.y === state.food.y;
  // The tail moves away this tick unless the snake grows.
  const body = eats ? state.snake : state.snake.slice(0, -1);
  if (
    next.x < 0 ||
    next.y < 0 ||
    next.x >= size ||
    next.y >= size ||
    body.some((cell) => cell.x === next.x && cell.y === next.y)
  )
    return { ...state, dir, dead: true };
  const snake = [next, ...body];
  if (!eats) return { ...state, snake, dir };
  return { ...state, snake, dir, score: state.score + 1, ...placeFood(snake, state.seed, size) };
}

// ---------------------------------------------------------------------------------------------
// Calculator (no eval: a step-by-step state machine, like a pocket calculator)
// ---------------------------------------------------------------------------------------------

export type CalcOp = "+" | "-" | "×" | "÷";
export type CalcState = {
  /** What the screen shows. */
  display: string;
  /** The number waiting for the operator's right-hand side. */
  acc: number | null;
  op: CalcOp | null;
  /** The next digit starts a new number. */
  fresh: boolean;
};

export const newCalc = (): CalcState => ({ display: "0", acc: null, op: null, fresh: true });

export const CALC_KEYS = [
  "C",
  "⌫",
  "±",
  "÷",
  "7",
  "8",
  "9",
  "×",
  "4",
  "5",
  "6",
  "-",
  "1",
  "2",
  "3",
  "+",
  "0",
  ".",
  "=",
] as const;

const ERROR = "Error";

function apply(a: number, op: CalcOp, b: number): number {
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "×") return a * b;
  return b === 0 ? Number.NaN : a / b;
}

const show = (n: number): string => (Number.isFinite(n) ? String(Number.parseFloat(n.toPrecision(12))) : ERROR);

/** Presses one key (`0`-`9`, `.`, an operator, `=`, `C`, `⌫`, `±`). */
export function pressCalc(state: CalcState, key: string): CalcState {
  if (state.display === ERROR && key !== "C") return state;
  if (/^[0-9]$/.test(key)) {
    const display = state.fresh || state.display === "0" ? key : state.display + key;
    return { ...state, display: display.length > 14 ? state.display : display, fresh: false };
  }
  switch (key) {
    case ".":
      if (state.fresh) return { ...state, display: "0.", fresh: false };
      return state.display.includes(".") ? state : { ...state, display: `${state.display}.` };
    case "C":
      return newCalc();
    case "⌫": {
      if (state.fresh) return state;
      const display = state.display.length > 1 ? state.display.slice(0, -1) : "0";
      return { ...state, display: display === "-" ? "0" : display };
    }
    case "±":
      return state.display === "0"
        ? state
        : { ...state, display: state.display.startsWith("-") ? state.display.slice(1) : `-${state.display}` };
    case "+":
    case "-":
    case "×":
    case "÷": {
      const value = Number(state.display);
      // Pressing a second operator in a row only swaps it.
      if (state.fresh && state.acc !== null) return { ...state, op: key };
      const result = state.acc !== null && state.op ? apply(state.acc, state.op, value) : value;
      if (!Number.isFinite(result)) return { display: ERROR, acc: null, op: null, fresh: true };
      return { display: show(result), acc: result, op: key, fresh: true };
    }
    case "=": {
      if (state.acc === null || !state.op) return { ...state, fresh: true };
      const result = apply(state.acc, state.op, Number(state.display));
      return { display: show(result), acc: null, op: null, fresh: true };
    }
    default:
      return state;
  }
}

/** A computer key's calculator key, or null. */
export function calcKeyOf(key: string): string | null {
  if (/^[0-9.]$/.test(key)) return key;
  if (key === "+" || key === "-") return key;
  if (key === "*" || key === "x") return "×";
  if (key === "/") return "÷";
  if (key === "Enter" || key === "=") return "=";
  if (key === "Backspace") return "⌫";
  if (key === "Escape" || key === "c" || key === "C") return "C";
  return null;
}
