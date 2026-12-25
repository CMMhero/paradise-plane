import { useEffect, useRef, useState } from "react";
import { GameIcon } from "../../components/games/game-icon";
import { HowToPlay } from "../../components/games/how-to";
import { Button } from "../../components/ui/button";
import { GAME_H, GAME_W, GROUND, jump, newGame, PLAYER, scoreOf, step, type Game } from "./arcade-game";
import { arcade } from "./arcade-bridge";
import { useLobbyOpeners } from "./lobby-openers";
import { usePanelStation } from "./panel-stations";
import { isTyping } from "./shortcuts";
import type { ObjectPanelProps } from "./world-objects";
import { readPlay, writePlay } from "./world-play";

type Phase = "ready" | "playing" | "over";

function paint(ctx: CanvasRenderingContext2D, game: Game, now: number) {
  ctx.fillStyle = "#0c0c22";
  ctx.fillRect(0, 0, GAME_W, GAME_H);
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 24; i++) ctx.fillRect(((i * 97 - game.dist * 0.15) % GAME_W) | 0, (i * 37) % 110, 1, 1);
  ctx.fillStyle = "#3a3a66";
  ctx.fillRect(0, GROUND, GAME_W, 2);
  ctx.fillStyle = "#1b1b3a";
  ctx.fillRect(0, GROUND + 2, GAME_W, GAME_H - GROUND - 2);
  // Valves.
  for (const o of game.obstacles) {
    ctx.fillStyle = "#e5533d";
    ctx.fillRect(o.x, GROUND - o.h, o.w, o.h);
    ctx.fillStyle = "#f2d06b";
    ctx.fillRect(o.x - 3, GROUND - o.h - 5, o.w + 6, 5);
  }
  // The pipe: a body and two flanges, legs stepping while it runs.
  const y = GROUND - PLAYER.h - game.lift;
  ctx.fillStyle = "#3fb68b";
  ctx.fillRect(PLAYER.x, y, PLAYER.w, PLAYER.h - 6);
  ctx.fillStyle = "#9be3c3";
  ctx.fillRect(PLAYER.x - 2, y, 4, PLAYER.h - 6);
  ctx.fillRect(PLAYER.x + PLAYER.w - 2, y + 4, 4, 8);
  ctx.fillStyle = "#0c0c22";
  ctx.fillRect(PLAYER.x + 13, y + 6, 3, 3);
  const stride = game.lift > 0 ? 0 : Math.floor(now / 90) % 2;
  ctx.fillStyle = "#3fb68b";
  ctx.fillRect(PLAYER.x + 3 + stride * 6, y + PLAYER.h - 6, 5, 6);
  ctx.fillRect(PLAYER.x + 14 - stride * 6, y + PLAYER.h - 6, 5, 6);
}

/**
 * Pipa Dash, the lounge arcade game. Space, the up arrow, W or a tap on the screen jumps; it starts and
 * restarts the same way. The keys are read on the window while the panel is open, so there is no need to
 * click it first, and Space never scrolls the page. Best score is kept per account.
 */
export function ArcadePanel({ object }: ObjectPanelProps) {
  usePanelStation(object);
  const { openPath } = useLobbyOpeners();
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game>(newGame(Math.random));
  const phase = useRef<Phase>("ready");
  const overAt = useRef(0);
  const [view, setView] = useState<{ phase: Phase; score: number; best: number; fresh: boolean }>({
    phase: "ready",
    score: 0,
    best: readPlay<number>("arcade.best", 0),
    fresh: false,
  });
  const best = useRef(view.best);
  /** The run waits while the guide is read. */
  const reading = useRef(false);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let raf = 0;
    let last = performance.now();
    let shown = -1;

    const start = () => {
      game.current = newGame(Math.random);
      phase.current = "playing";
      arcade.play(object);
      setView((now) => ({ ...now, phase: "playing", score: 0, fresh: false }));
    };
    const press = () => {
      if (phase.current === "ready") return start();
      if (phase.current === "over") return performance.now() - overAt.current > 450 ? start() : undefined;
      jump(game.current);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // A field (the chat, Space's search) keeps its Space and W.
      if (isTyping(event.target)) return;
      if (event.key === " " || event.key === "ArrowUp" || event.key.toLowerCase() === "w") {
        event.preventDefault();
        if (!event.repeat) press();
      }
    };
    window.addEventListener("keydown", onKey);
    const onPointer = (event: PointerEvent) => {
      event.preventDefault();
      press();
    };
    el.addEventListener("pointerdown", onPointer);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = (now - last) / 1000;
      last = now;
      if (phase.current === "playing" && !reading.current) {
        step(game.current, dt, Math.random);
        const score = scoreOf(game.current);
        if (score !== shown) {
          shown = score;
          setView((v) => ({ ...v, score }));
        }
        if (game.current.over) {
          phase.current = "over";
          overAt.current = performance.now();
          const fresh = score > best.current;
          if (fresh) {
            best.current = score;
            writePlay("arcade.best", score);
          }
          arcade.finish(object, score);
          setView({ phase: "over", score, best: best.current, fresh });
        }
      }
      paint(ctx, game.current, now);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      el.removeEventListener("pointerdown", onPointer);
    };
  }, [object]);

  const tap = () => {
    // The on-screen button: the same as the key, through a synthetic key event the window handler reads.
    window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
  };

  return (
    <div data-lobby-app className="flex flex-col gap-3 p-4" aria-label="Arcade game, Pipa Dash">
      <div className="flex items-center justify-between text-13">
        <span className="font-semibold tabular-nums" data-testid="arcade-score">
          Score {view.score}
        </span>
        <span className="flex items-center gap-3">
          <span className="text-secondary tabular-nums">Best {view.best}</span>
          <HowToPlay
            game="pipa-dash"
            played={view.best > 0 ? 1 : 0}
            onOpenChange={(open) => (reading.current = open)}
          />
        </span>
      </div>
      <div className="relative overflow-hidden rounded-lg bg-black">
        <canvas
          ref={canvas}
          width={GAME_W}
          height={GAME_H}
          className="block h-auto w-full touch-none select-none [image-rendering:pixelated]"
          aria-label="Game screen"
        />
        {view.phase !== "playing" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/55 text-center text-white">
            <div className="flex flex-col items-center gap-1">
              <GameIcon game="pipa-dash" className="mb-1 size-14" />
              <b className="text-18">{view.phase === "over" ? "Game over" : "Pipa Dash"}</b>
              {view.phase === "over" && (
                <span className="text-14">
                  {view.score} points{view.fresh ? ", a new best!" : ""}
                </span>
              )}
              <span className="text-13 opacity-80">
                {view.phase === "over" ? "Press Space to try again" : "Press Space or tap to start"}
              </span>
            </div>
          </div>
        )}
      </div>
      <Button className="min-h-11" onClick={tap} data-testid="arcade-jump">
        {view.phase === "playing" ? "Jump (Space)" : view.phase === "over" ? "Play again (Space)" : "Start (Space)"}
      </Button>
      <p className="text-12 text-secondary">Space, up arrow or W jumps. Tap the screen on a phone. Clear the valves.</p>
      <Button variant="outline" className="min-h-10 self-start" onClick={() => openPath("/games")}>
        More games
      </Button>
    </div>
  );
}
