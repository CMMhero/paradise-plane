import { GOLF_PAR_TOTAL, GOLF_PARS, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import { RotateCcw } from "lucide-react";
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Progress } from "../../components/ui/progress";
import { Switch } from "../../components/ui/switch";
import { cn } from "../../lib/utils";
import {
  aimFromDrag,
  chargePower,
  NO_BESTS,
  rotateAim,
  roundSummary,
  scoreLabel,
  toPar,
  type GolfBests,
} from "./minigolf";
import { drawGolfBoard } from "./minigolf-draw";
import {
  golfView,
  playAgain,
  quitRound,
  restartHole,
  setAim,
  setGolfSound,
  setGolfWalker,
  setPower,
  shoot,
  startRound,
  subscribeGolf,
  type GolfView,
  type GolfWalker,
} from "./minigolf-game";
import { PanelHeader } from "./panel-header";
import { over, readPlay, say } from "./world-play";
import type { ObjectHandler } from "./world-objects";

/**
 * Mini golf's controls over the room while a round runs: a slingshot drag anywhere on the stage
 * aims (pull back from the ball; the ball goes the other way, harder the longer the pull), or on a
 * keyboard the arrows or A and D turn the aim and holding Space (or a press without dragging)
 * charges the power. A card at the top shows the hole, par, strokes and the total, with Restart
 * hole and the always-visible close button; the scorecard shows when the round ends.
 *
 * The overlay is `data-lobby-app`, so the room's walking keys stand still while it has focus.
 */

/** A press held at least this long without dragging is a charged putt. */
const CHARGE_MIN_MS = 150;
/** Movement past this many CSS px turns a press into a drag. */
const DRAG_START_PX = 8;

export function golfHandlers(): Record<string, ObjectHandler> {
  return {
    "prop:minigolf": { verb: () => "Play mini golf", run: () => startRound() },
    "prop:golfcard": {
      verb: () => "Read the scorecard",
      run: ({ object }) => say(bestsLine(readPlay<GolfBests>("golfBests", NO_BESTS)), over(object), 3_600),
      draw: (ctx: CanvasRenderingContext2D, object: RoomObject) => drawGolfBoard(ctx, object),
    },
  };
}

/** "⛳ Best round 7 · holes 2 / 3 / 2", or an invitation when nothing is played yet. */
export function bestsLine(bests: GolfBests): string {
  if (bests.round === null && bests.holes.every((n) => n === null)) return "⛳ No rounds yet. Grab a putter!";
  const holes = bests.holes.map((n) => n ?? "–").join(" / ");
  return `⛳ Best round ${bests.round ?? "–"} · holes ${holes}`;
}

const TONE: Record<string, string> = {
  ace: "bg-warning-primary text-black",
  good: "bg-success-primary text-white",
  par: "bg-accent-primary text-white",
  bad: "bg-surface-1 text-primary",
  out: "bg-danger-primary text-white",
};

export function MinigolfOverlay({
  room,
  controls,
  closeTitle,
  compact,
}: {
  room: LobbyRoomId;
  /** The canvas's controls: the round walks you to your ball by setting `target`. */
  controls: { readonly current: GolfWalker };
  closeTitle: string;
  compact: boolean;
}) {
  const view = useSyncExternalStore(subscribeGolf, golfView, golfView);
  const rootRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; at: number; drag: boolean; id: number } | null>(null);
  const keys = useRef({ turn: 0 as -1 | 0 | 1, chargeAt: null as number | null });
  const active = view !== null;

  useEffect(() => {
    if (!active) return;
    setGolfWalker(controls.current);
    rootRef.current?.focus({ preventScroll: true });
    return () => setGolfWalker(null);
  }, [active, controls]);

  // A new room ends the round.
  useEffect(() => {
    if (room !== "garden") quitRound();
  }, [room]);
  useEffect(() => () => quitRound(), []);

  // Held keys and a held press: turn the aim and charge the power every frame.
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const dt = ts - last;
      last = ts;
      const current = golfView();
      if (!current || current.step !== "aim") return;
      if (keys.current.turn !== 0) setAim(rotateAim(current.aim, keys.current.turn, dt));
      const chargeAt = keys.current.chargeAt ?? (press.current && !press.current.drag ? press.current.at : null);
      if (chargeAt !== null && performance.now() - chargeAt >= CHARGE_MIN_MS)
        setPower(chargePower(performance.now() - chargeAt - CHARGE_MIN_MS));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  if (!view) return null;

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || view.step !== "aim") return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The moves over the overlay still arrive.
    }
    press.current = { x: event.clientX, y: event.clientY, at: performance.now(), drag: false, id: event.pointerId };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    if (!p.drag && Math.hypot(dx, dy) > DRAG_START_PX) p.drag = true;
    if (!p.drag) return;
    const aim = aimFromDrag(dx, dy);
    if (aim) {
      setAim(aim.angle);
      setPower(aim.power);
    }
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    press.current = null;
    if (!p || p.id !== event.pointerId) return;
    if (p.drag) {
      const aim = aimFromDrag(event.clientX - p.x, event.clientY - p.y);
      if (aim) shoot(aim.power);
      else setPower(0);
    } else if (performance.now() - p.at >= CHARGE_MIN_MS) shoot(golfView()?.power ?? 0);
    else setPower(0);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") keys.current.turn = -1;
    else if (key === "arrowright" || key === "d") keys.current.turn = 1;
    else if (key === " " && !event.repeat) keys.current.chargeAt = performance.now();
    else if (key === "r" && !event.repeat) restartHole();
    else return;
    event.preventDefault();
  };
  const onKeyUp = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a" || key === "arrowright" || key === "d") keys.current.turn = 0;
    else if (key === " ") {
      const chargeAt = keys.current.chargeAt;
      keys.current.chargeAt = null;
      if (chargeAt !== null) shoot(golfView()?.power ?? 0);
    } else return;
    event.preventDefault();
  };

  return (
    <div
      ref={rootRef}
      data-lobby-app
      tabIndex={0}
      role="application"
      aria-label="Mini golf. Drag back from anywhere to aim and set power, then let go to putt. Or turn with the arrow keys and hold Space to charge. R restarts the hole."
      className="absolute inset-0 z-20 touch-none outline-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        press.current = null;
        setPower(0);
      }}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
    >
      <GolfCard view={view} closeTitle={closeTitle} compact={compact} />
      {view.popup && view.step === "result" && (
        <GolfPopup text={view.popup.text} tone={view.popup.tone} best={view.best.hole} />
      )}
      {view.step === "done" && <Scorecard view={view} compact={compact} />}
    </div>
  );
}

function GolfCard({ view, closeTitle, compact }: { view: GolfView; closeTitle: string; compact: boolean }) {
  const par = GOLF_PARS[view.hole] ?? 0;
  const total = view.strokes.reduce((sum, n) => sum + n, 0);
  return (
    <div
      className="absolute top-[max(0.5rem,env(safe-area-inset-top))] left-1/2 w-[min(22rem,calc(100%-1rem))] -translate-x-1/2 overflow-hidden rounded-2xl bg-surface-1 shadow-overlay-200"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <PanelHeader
        heading={
          <span>
            ⛳ Hole {view.hole + 1} <span className="text-secondary">· Par {par}</span>
          </span>
        }
        onClose={() => quitRound()}
        closeTitle={closeTitle}
        compact={compact}
      />
      <div className={cn("flex flex-col gap-2", compact ? "px-3 py-1.5" : "px-4 py-3")}>
        <div className="flex items-center justify-between gap-3 text-14">
          <span>
            Strokes <strong className="tabular-nums">{view.strokes[view.hole]}</strong>
          </span>
          <span className="text-secondary">
            Round <strong className="text-primary tabular-nums">{total}</strong>
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => restartHole()}
            disabled={view.step === "swing" || view.step === "roll" || view.step === "done"}
          >
            <RotateCcw aria-hidden /> Restart hole
          </Button>
        </div>
        {!compact && (
          <Progress
            value={view.power * 100}
            aria-label="Putt power"
            indicatorClassName={
              view.power > 0.8 ? "bg-danger-primary" : view.power > 0.5 ? "bg-warning-primary" : "bg-success-primary"
            }
          />
        )}
        <p className="text-12 text-secondary" aria-live="polite">
          {view.step === "walk"
            ? "Walking to your ball…"
            : view.step === "aim"
              ? "Drag back to aim, let go to putt. Keys: ← → and hold Space."
              : view.step === "roll" || view.step === "swing"
                ? "Rolling…"
                : view.step === "sink"
                  ? "In the hole!"
                  : ""}
        </p>
        {!compact && (
          <div className="flex items-center gap-2">
            <Switch id="golf-sound" checked={view.sound} onCheckedChange={(on) => setGolfSound(on)} />
            <Label htmlFor="golf-sound" className="text-12">
              Ding when the ball drops
            </Label>
          </div>
        )}
      </div>
    </div>
  );
}

function GolfPopup({ text, tone, best }: { text: string; tone: string; best: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[38%] flex justify-center" role="status">
      <div className={cn("rounded-full px-5 py-2 text-20 font-bold shadow-overlay-200", TONE[tone] ?? TONE.bad)}>
        {text}
        {best && tone !== "out" ? " · new best" : ""}
      </div>
    </div>
  );
}

function Scorecard({ view, compact }: { view: GolfView; compact: boolean }) {
  const summary = roundSummary(view.strokes);
  return (
    <div
      className="absolute inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] flex justify-center px-2"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div
        className={cn("w-full max-w-sm rounded-2xl bg-surface-1 shadow-overlay-200", compact ? "p-2" : "p-4")}
        role="dialog"
        aria-label="Scorecard"
      >
        <h3 className="text-16 font-semibold">
          Round over: {summary.total} ({summary.toPar}){view.best.round ? " · new best!" : ""}
        </h3>
        <table className="mt-2 w-full text-14 tabular-nums">
          <thead className="text-secondary">
            <tr>
              <th className="text-left font-medium">Hole</th>
              {GOLF_PARS.map((_, i) => (
                <th key={i} className="font-medium">
                  {i + 1}
                </th>
              ))}
              <th className="font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="text-secondary">Par</td>
              {GOLF_PARS.map((par, i) => (
                <td key={i} className="text-center">
                  {par}
                </td>
              ))}
              <td className="text-center">{GOLF_PAR_TOTAL}</td>
            </tr>
            <tr>
              <td className="text-secondary">You</td>
              {view.strokes.map((n, i) => (
                <td key={i} className="text-center font-semibold">
                  {n}
                  <span className="sr-only"> ({scoreLabel(n, GOLF_PARS[i] ?? 0).label})</span>
                </td>
              ))}
              <td className="text-center font-semibold">{summary.total}</td>
            </tr>
            <tr>
              <td className="text-secondary">Best</td>
              {view.bests.holes.map((n, i) => (
                <td key={i} className="text-center text-secondary">
                  {n ?? "–"}
                </td>
              ))}
              <td className="text-center text-secondary">{view.bests.round ?? "–"}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-1 text-12 text-secondary">
          {summary.aces > 0 ? `${summary.aces} hole${summary.aces > 1 ? "s" : ""} in one! ` : ""}
          {summary.under ? `Under par (${toPar(summary.total, GOLF_PAR_TOTAL)}). ` : ""}
          Rounds count towards badges, up to three a day.
        </p>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => quitRound()}>
            Done
          </Button>
          <Button onClick={() => playAgain()}>Play again</Button>
        </div>
      </div>
    </div>
  );
}
