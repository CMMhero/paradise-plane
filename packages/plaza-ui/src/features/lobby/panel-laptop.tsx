import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { cn } from "../../lib/utils";
import {
  CALC_KEYS,
  calcKeyOf,
  newCalc,
  newSnake,
  pressCalc,
  sentenceForDay,
  SNAKE_SIZE,
  stepSnake,
  turnSnake,
  typingResult,
  type SnakeDir,
  type SnakeState,
  type TypingResult,
} from "./laptop-apps";
import { isApp, lastApp, type AppId } from "./laptop-draw";
import { foundFeat, localDay, readPlay, writePlay } from "./world-play";

/** Accuracy (percent) that counts as a pass for the typing feat, and the Snake score for its feat. */
const TYPING_PASS_ACCURACY = 90;
const SNAKE_FEAT_SCORE = 10;

/**
 * The library laptops: a typing test, Snake and a calculator in tabs. The panel root carries
 * `data-lobby-app`, so while the person types or plays the room's keys (walking, emotes) stand
 * down (see lobby-page.tsx). Bests live per account in this browser (`writePlay`).
 */

// ---------------------------------------------------------------------------------------------
// Typing test
// ---------------------------------------------------------------------------------------------

function TypingApp() {
  const [target] = useState(() => sentenceForDay(localDay(Date.now())));
  const [typed, setTyped] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<TypingResult | null>(null);
  const [best, setBest] = useState(() => readPlay("laptop.type.best", 0));

  const onChange = (value: string) => {
    if (result) return;
    const now = Date.now();
    const start = startedAt ?? now;
    if (startedAt === null) setStartedAt(now);
    const next = value.slice(0, target.length);
    setTyped(next);
    if (next.length >= target.length) {
      const done = typingResult(target, next, now - start);
      setResult(done);
      if (done.accuracy >= TYPING_PASS_ACCURACY) foundFeat("typing-test");
      if (done.wpm > best) {
        setBest(done.wpm);
        writePlay("laptop.type.best", done.wpm);
      }
    }
  };
  const reset = () => {
    setTyped("");
    setStartedAt(null);
    setResult(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-lg bg-layer-2 p-3 font-mono text-14 leading-relaxed" aria-label="Sentence to type">
        {target.split("").map((ch, i) => (
          <span
            key={i}
            className={cn(
              i < typed.length
                ? typed[i] === ch
                  ? "text-success-primary"
                  : "bg-danger-primary/20 text-danger-primary"
                : "text-secondary",
              i === typed.length && "underline",
            )}
          >
            {ch}
          </span>
        ))}
      </p>
      <Input
        aria-label="Type here"
        value={typed}
        disabled={result !== null}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="Start typing to begin"
        onChange={(event) => onChange(event.target.value)}
      />
      {result ? (
        <p className="text-14" role="status">
          {result.wpm} WPM · {result.accuracy}% accurate{result.wpm >= best && result.wpm > 0 ? " · new best!" : ""}
        </p>
      ) : null}
      <div className="flex items-center justify-between text-12 text-secondary">
        <span>Best: {best} WPM</span>
        <Button size="sm" variant="outline" onClick={reset}>
          Again
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Snake
// ---------------------------------------------------------------------------------------------

const KEY_DIR: Record<string, SnakeDir> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  W: "up",
  s: "down",
  S: "down",
  a: "left",
  A: "left",
  d: "right",
  D: "right",
};
const CELL = 16;
const TICK_MS = 130;

function drawSnake(canvas: HTMLCanvasElement | null, state: SnakeState) {
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;
  ctx.fillStyle = "#101820";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(state.food.x * CELL + 2, state.food.y * CELL + 2, CELL - 4, CELL - 4);
  state.snake.forEach((cell, i) => {
    ctx.fillStyle = state.dead ? "#6b7280" : i === 0 ? "#86efac" : "#22c55e";
    ctx.fillRect(cell.x * CELL + 1, cell.y * CELL + 1, CELL - 2, CELL - 2);
  });
}

function SnakeApp() {
  const [game, setGame] = useState<SnakeState>(() => newSnake(Date.now() >>> 0));
  const [running, setRunning] = useState(false);
  const [best, setBest] = useState(() => readPlay("laptop.snake.best", 0));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wanted = useRef<SnakeDir>("right");
  const gameRef = useRef(game);
  const bestRef = useRef(best);

  useEffect(() => drawSnake(canvasRef.current, game), [game]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const next = stepSnake(gameRef.current, wanted.current);
      gameRef.current = next;
      setGame(next);
      if (next.score >= SNAKE_FEAT_SCORE) foundFeat("snake-charmer");
      if (!next.dead) return;
      setRunning(false);
      if (next.score > bestRef.current) {
        bestRef.current = next.score;
        setBest(next.score);
        writePlay("laptop.snake.best", next.score);
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [running]);

  const turn = (dir: SnakeDir) => {
    wanted.current = turnSnake(game.dir, dir);
    setRunning(true);
  };
  const restart = () => {
    wanted.current = "right";
    const fresh = newSnake(Date.now() >>> 0);
    gameRef.current = fresh;
    setGame(fresh);
    setRunning(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const dir = KEY_DIR[event.key];
    if (!dir) return;
    event.preventDefault();
    turn(dir);
  };

  return (
    <div
      className="flex flex-col items-center gap-3 outline-none"
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Snake"
    >
      <canvas
        ref={canvasRef}
        width={SNAKE_SIZE * CELL}
        height={SNAKE_SIZE * CELL}
        className="w-full max-w-[16rem] rounded-lg border border-subtle"
        role="img"
        aria-label={`Snake board, score ${game.score}`}
      />
      <div className="flex w-full max-w-[16rem] items-center justify-between text-14">
        <span>Score {game.score}</span>
        <span className="text-secondary">Best {best}</span>
        <Button size="sm" variant="outline" onClick={restart}>
          {game.dead ? "Play again" : "Restart"}
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-1" aria-label="Direction buttons">
        <span />
        <Button variant="secondary" size="icon" aria-label="Up" onClick={() => turn("up")}>
          ↑
        </Button>
        <span />
        <Button variant="secondary" size="icon" aria-label="Left" onClick={() => turn("left")}>
          ←
        </Button>
        <Button variant="secondary" size="icon" aria-label="Down" onClick={() => turn("down")}>
          ↓
        </Button>
        <Button variant="secondary" size="icon" aria-label="Right" onClick={() => turn("right")}>
          →
        </Button>
      </div>
      {!running && !game.dead ? <p className="text-12 text-secondary">Press an arrow key or WASD to start.</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Calculator
// ---------------------------------------------------------------------------------------------

function CalcApp() {
  const [calc, setCalc] = useState(newCalc);
  const press = useCallback((key: string) => setCalc((state) => pressCalc(state, key)), []);
  const onKeyDown = (event: KeyboardEvent) => {
    const key = calcKeyOf(event.key);
    if (!key) return;
    event.preventDefault();
    press(key);
  };
  return (
    <div className="mx-auto flex w-full max-w-[16rem] flex-col gap-2 outline-none" tabIndex={0} onKeyDown={onKeyDown}>
      <output
        aria-label="Display"
        className="block truncate rounded-lg bg-layer-2 px-3 py-2 text-right font-mono text-20"
      >
        {calc.display}
      </output>
      <div className="grid grid-cols-4 gap-1">
        {CALC_KEYS.map((key) => (
          <Button
            key={key}
            variant={/[0-9.]/.test(key) ? "secondary" : key === "=" ? "default" : "outline"}
            className={cn("h-10", key === "0" && "col-span-2", key === "=" && "col-span-1")}
            onClick={() => press(key)}
          >
            {key}
          </Button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------------------------

export function LaptopPanel() {
  const [app, setApp] = useState<AppId>(lastApp);
  const choose = (value: string) => {
    if (!isApp(value)) return;
    setApp(value);
    writePlay("laptop.app", value);
  };
  return (
    <div data-lobby-app className="flex flex-col gap-3 p-4">
      <Tabs value={app} onValueChange={choose}>
        <TabsList>
          <TabsTrigger value="type">Typing</TabsTrigger>
          <TabsTrigger value="snake">Snake</TabsTrigger>
          <TabsTrigger value="calc">Calculator</TabsTrigger>
        </TabsList>
        <TabsContent value="type">
          <TypingApp />
        </TabsContent>
        <TabsContent value="snake">
          <SnakeApp />
        </TabsContent>
        <TabsContent value="calc">
          <CalcApp />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The lid in the room
// ---------------------------------------------------------------------------------------------
