import { GOLF_PAR_TOTAL, GOLF_PARS, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import { ChevronDown, ChevronUp, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { TableScroll } from "../../components/ui/table-scroll";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import {
  aimFromDrag,
  chargePower,
  NO_BESTS,
  powerLabel,
  pxToWorld,
  rotateAim,
  roundSummary,
  scoreLabel,
  toPar,
  type GolfBests,
} from "./minigolf";
import { pinchZoom, stepZoom, wheelZoom, type PanStore, type ZoomStore } from "./camera";
import { HowToPlay } from "../../components/games/how-to";
import { drawGolfBoard } from "./minigolf-draw";
import {
  golfStartZoom,
  golfView,
  playAgain,
  quitRound,
  restartHole,
  setAim,
  setGolfAssist,
  setGolfSound,
  setGolfWalker,
  setPower,
  shoot,
  startRound,
  subscribeGolf,
  type GolfView,
  type GolfWalker,
} from "./minigolf-game";
import { meaningOf, type ShortcutId } from "./shortcuts";
import { over, playFrame, readPlay, say } from "./world-play";
import type { ObjectHandler } from "./world-objects";

/**
 * Mini golf's controls over the room while a round runs: a slingshot drag anywhere on the stage
 * aims (pull back from where you pressed; the ball goes the other way, harder the longer the pull,
 * measured in world units so zoom and pixel ratio change nothing; a second finger turns it into a
 * pinch, which zooms and never putts; pulling back to where you started
 * cancels the shot), or on a
 * keyboard the arrows or A and D turn the aim and holding Space or Enter (or a press without
 * dragging) charges the power. A slim translucent pill in the bottom-left corner (a bar along the
 * top on a phone) shows hole, par and strokes with a close button; the round total, restart and
 * hints sit behind its details toggle. The scorecard shows when the round ends.
 *
 * The keys are window listeners (not bound to an element), so a shot never loses them with focus;
 * they stand down for text fields. The surface is `data-lobby-app`, so the room's walking keys
 * stand still while it has focus.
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

/** "Best round 7 · holes 2 / 3 / 2", or an invitation when nothing is played yet. */
export function bestsLine(bests: GolfBests): string {
  if (bests.round === null && bests.holes.every((n) => n === null)) return "No rounds yet. Grab a putter!";
  const holes = bests.holes.map((n) => n ?? "–").join(" / ");
  return `Best round ${bests.round ?? "–"} · holes ${holes}`;
}

const TONE: Record<string, string> = {
  ace: "bg-warning-primary text-black",
  good: "bg-success-primary text-white",
  par: "bg-accent-primary text-white",
  bad: "bg-surface-1 text-primary",
  out: "bg-danger-primary text-white",
};

/** Keys the round owns while it runs; the page must not scroll or walk on them. */
const GOLF_KEYS = new Set(["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", " ", "enter", "r"]);

/** The room's zoom keys, which work during a round too. */
const ZOOM_KEYS: Partial<Record<ShortcutId, (zoom: number) => number>> = {
  zoomIn: (zoom) => stepZoom(zoom, 1),
  zoomOut: (zoom) => stepZoom(zoom, -1),
  zoomReset: () => 1,
};

/** A text field (chat, a note) keeps its own keys: typing never turns the aim or shoots. */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']") !== null;
}

export function MinigolfOverlay({
  room,
  controls,
  zoom,
  pan,
  closeTitle,
  compact,
}: {
  room: LobbyRoomId;
  /** The room's zoom: the wheel and a pinch over the course change it, the round only borrows it. */
  zoom?: ZoomStore;
  pan?: PanStore;
  /** The canvas's controls: the round walks you to your ball by setting `target`. */
  controls: { readonly current: GolfWalker };
  closeTitle: string;
  compact: boolean;
}) {
  const view = useSyncExternalStore(subscribeGolf, golfView, golfView);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Fingers down on the course, by pointer id. Two of them pinch and never aim. */
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const press = useRef<{ x: number; y: number; at: number; drag: boolean; id: number } | null>(null);
  const keys = useRef({ turn: 0 as -1 | 0 | 1, chargeAt: null as number | null });
  const active = view !== null;
  const step = view?.step ?? null;
  const hole = view?.hole ?? -1;

  /** Puts keyboard focus back on the game surface, unless a text field (chat) has it. */
  const refocus = () => {
    const root = rootRef.current;
    if (!root) return;
    const at = document.activeElement;
    if (at === root || isEditable(at)) return;
    root.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!active) return;
    setGolfWalker(controls.current);
    rootRef.current?.focus({ preventScroll: true });
    return () => setGolfWalker(null);
  }, [active, controls]);

  // The round starts at a zoom that shows the hole; the one from before comes back with the last putt.
  useEffect(() => {
    if (!active || !zoom) return;
    pan?.clear();
    const stage = rootRef.current;
    const scale = playFrame()?.scale ?? 0;
    const base = scale > 0 ? scale / zoom.get() : 1;
    return zoom.borrow(
      stage && stage.clientWidth > 0
        ? golfStartZoom({ width: stage.clientWidth, height: stage.clientHeight }, base)
        : zoom.get(),
    );
  }, [active, zoom, pan]);

  // This layer lies over the canvas, so it hands the wheel on. Not passive: the page must not scroll.
  useEffect(() => {
    const root = rootRef.current;
    if (!active || !zoom || !root) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0 || (event.target as Element | null)?.closest("[data-golf-hud], [role='dialog']")) return;
      event.preventDefault();
      zoom.set(wheelZoom(zoom.get(), event.deltaY, event.deltaMode, event.ctrlKey), { instant: event.ctrlKey });
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [active, zoom]);

  // Focus comes back to the surface after every shot and every turn change: a HUD button that was
  // pressed (or disabled while the ball rolled) must not leave the keys with nobody.
  useEffect(() => {
    if (step !== null) refocus();
  }, [step, hole]);

  // A new room ends the round.
  useEffect(() => {
    if (room !== "garden") quitRound();
  }, [room]);
  useEffect(() => () => quitRound(), []);

  // The keys live on the window, not on an element: they cannot be lost with focus. Everything a
  // key or press holds is cleared when the window blurs, the tab hides, or a pointer is cancelled.
  useEffect(() => {
    if (!active) return;
    const letGo = () => {
      keys.current.turn = 0;
      keys.current.chargeAt = null;
      if (press.current) {
        press.current = null;
        setPower(0);
      }
    };
    /** A button or link elsewhere in the page keeps its own Space and Enter, and a dialog all of its keys. */
    const elsewhere = ({ target }: KeyboardEvent) => {
      const root = rootRef.current;
      if (!(target instanceof Element) || !root || root.contains(target)) return false;
      if (target.closest("button, a[href], [role='button']")) return true;
      const dialog = target.closest("[role='dialog']");
      return dialog !== null && !dialog.contains(root);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const meaning = zoom ? meaningOf(event) : null;
      if (zoom && meaning?.kind === "shortcut" && ZOOM_KEYS[meaning.id]) {
        zoom.set(ZOOM_KEYS[meaning.id]!(zoom.get()));
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!GOLF_KEYS.has(key) || isEditable(event.target) || elsewhere(event)) return;
      const current = golfView();
      if (key === "arrowleft" || key === "a") keys.current.turn = -1;
      else if (key === "arrowright" || key === "d") keys.current.turn = 1;
      else if ((key === " " || key === "enter") && !event.repeat) {
        keys.current.chargeAt = current?.step === "aim" ? performance.now() : null;
      } else if (key === "r" && !event.repeat) restartHole();
      event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!GOLF_KEYS.has(key)) return;
      if (key === "arrowleft" || key === "a" || key === "arrowright" || key === "d") keys.current.turn = 0;
      else if (key === " " || key === "enter") {
        const chargeAt = keys.current.chargeAt;
        keys.current.chargeAt = null;
        if (chargeAt !== null) {
          const held = performance.now() - chargeAt;
          if (held >= CHARGE_MIN_MS) setPower(chargePower(held - CHARGE_MIN_MS));
          shoot(golfView()?.power ?? 0);
          setPower(0);
        }
      } else return;
      if (!isEditable(event.target) && !elsewhere(event)) event.preventDefault();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") letGo();
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", letGo);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", letGo);
      document.removeEventListener("visibilitychange", onHide);
      letGo();
    };
  }, [active, zoom]);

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

  const release = (event: ReactPointerEvent<HTMLDivElement>) => {
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
  };
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  /** A finger is up (or gone). A pinch is over only once both are, so the last one never putts. */
  const lift = (pointerId: number): boolean => {
    fingers.current.delete(pointerId);
    const pinched = pinch.current !== null;
    if (fingers.current.size === 0) pinch.current = null;
    return pinched;
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.current.size > 1) {
      // A second finger: this was never a putt.
      if (press.current) {
        press.current = null;
        setPower(0);
      }
      if (zoom) pinch.current = { distance: spread(), zoom: zoom.get() };
    }
    refocus();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The moves over the overlay still arrive.
    }
    if (pinch.current || fingers.current.size > 1 || view.step !== "aim") return;
    press.current = { x: event.clientX, y: event.clientY, at: performance.now(), drag: false, id: event.pointerId };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const finger = fingers.current.get(event.pointerId);
    if (finger) {
      finger.x = event.clientX;
      finger.y = event.clientY;
    }
    if (pinch.current) {
      if (fingers.current.size >= 2)
        zoom?.set(pinchZoom(pinch.current.zoom, pinch.current.distance, spread()), { instant: true });
      return;
    }
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    if (!p.drag && Math.hypot(dx, dy) > DRAG_START_PX) p.drag = true;
    if (!p.drag) return;
    const aim = dragAim(dx, dy);
    if (aim) {
      setAim(aim.angle);
      setPower(aim.power);
    } else setPower(0);
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pinched = lift(event.pointerId);
    const p = press.current;
    if (p && p.id === event.pointerId) press.current = null;
    release(event);
    refocus();
    if (pinched) return;
    if (!p || p.id !== event.pointerId) return;
    if (p.drag) {
      // The release point is what counts: the same angle and power the guide last showed.
      const aim = dragAim(event.clientX - p.x, event.clientY - p.y);
      if (aim) {
        setAim(aim.angle);
        shoot(aim.power);
      } else setPower(0);
    } else if (performance.now() - p.at >= CHARGE_MIN_MS) {
      setPower(chargePower(performance.now() - p.at - CHARGE_MIN_MS));
      shoot(golfView()?.power ?? 0);
    } else setPower(0);
  };
  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    lift(event.pointerId);
    press.current = null;
    release(event);
    setPower(0);
  };

  return (
    <div
      ref={rootRef}
      data-lobby-app
      data-golf-surface
      tabIndex={0}
      role="application"
      aria-label="Mini golf. Drag back from anywhere to aim and set power, then let go to putt. Or turn with the arrow keys and hold Space to charge. R restarts the hole."
      className="absolute inset-0 z-20 touch-none outline-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={(event) => {
        lift(event.pointerId);
        if (!press.current) return;
        press.current = null;
        setPower(0);
      }}
    >
      <GolfCard view={view} closeTitle={closeTitle} compact={compact} refocus={refocus} />
      {view.popup && view.step === "result" && (
        <GolfPopup text={view.popup.text} tone={view.popup.tone} best={view.best.hole} />
      )}
      {view.step === "done" && <Scorecard view={view} compact={compact} />}
    </div>
  );
}

/** A drag in CSS px as an aim: converted to world units first, so the camera zoom does not matter. */
function dragAim(dxPx: number, dyPx: number) {
  const scale = playFrame()?.scale ?? 1;
  return aimFromDrag(pxToWorld(dxPx, scale), pxToWorld(dyPx, scale));
}

/** A HUD button that never takes keyboard focus: the keys stay with the game. */
const noFocus = {
  tabIndex: -1,
  onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault(),
};

/**
 * The round's card: a slim translucent pill in the bottom-left corner (a bar along the top edge on
 * a phone), clear of the course. Hole, par and strokes always show; the round total, restart,
 * hints and sound sit behind the details toggle.
 */
function GolfCard({
  view,
  closeTitle,
  compact,
  refocus,
}: {
  view: GolfView;
  closeTitle: string;
  compact: boolean;
  refocus: () => void;
}) {
  const [open, setOpen] = useState(false);
  const par = GOLF_PARS[view.hole] ?? 0;
  const total = view.strokes.reduce((sum, n) => sum + n, 0);
  const busy = view.step === "swing" || view.step === "roll" || view.step === "done";
  return (
    <div
      data-golf-hud
      className={cn(
        "absolute flex flex-col overflow-hidden rounded-xl bg-surface-1/70 text-13 shadow-overlay-100 backdrop-blur-sm",
        "bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-2 w-max max-w-[min(15rem,calc(100%-1rem))]",
      )}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 py-0.5 pr-0.5 pl-2.5">
        <span className="min-w-0 flex-1 truncate font-semibold">
          Hole {view.hole + 1} <span className="text-secondary">· Par {par}</span> ·{" "}
          <span className="tabular-nums">{view.strokes[view.hole]}</span>
          <span className="sr-only"> strokes</span>
        </span>
        {view.power > 0 && (
          <span
            data-golf-power
            className={cn(
              "shrink-0 rounded-full px-1.5 text-12 font-bold tabular-nums",
              view.power >= 1 ? "bg-danger-primary text-white" : "bg-surface-2 text-primary",
            )}
          >
            {powerLabel(view.power)}
          </span>
        )}
        <Button
          {...noFocus}
          variant="ghost"
          size="icon"
          className="size-7 shrink-0 pointer-coarse:size-11"
          aria-label={open ? "Hide details" : "Show details"}
          aria-expanded={open}
          onClick={() => {
            setOpen((on) => !on);
            refocus();
          }}
        >
          {open ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />}
        </Button>
        <HowToPlay
          game="mini-golf"
          played={view.bests.round === null ? 0 : 1}
          compact
          className="size-7 shrink-0 pointer-coarse:size-11"
          onOpenChange={(on) => !on && refocus()}
        />
        <Hint label={closeTitle}>
          <Button
            {...noFocus}
            variant="ghost"
            size="icon"
            className="size-7 shrink-0 pointer-coarse:size-11"
            aria-label="Close"
            onClick={() => quitRound()}
          >
            <X aria-hidden />
          </Button>
        </Hint>
      </div>
      {view.power > 0 && (
        <div className="h-1 w-full bg-surface-2" aria-hidden>
          <div
            className={cn(
              "h-full",
              view.power >= 1 ? "bg-danger-primary" : view.power > 0.5 ? "bg-warning-primary" : "bg-success-primary",
            )}
            style={{ width: `${Math.round(view.power * 100)}%` }}
          />
        </div>
      )}
      {open && (
        <div data-golf-details className={cn("flex flex-col gap-1.5 px-2.5", compact ? "py-1" : "py-2")}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-secondary">
              Round <strong className="text-primary tabular-nums">{total}</strong>
            </span>
            <Button
              {...noFocus}
              variant="secondary"
              size="sm"
              aria-disabled={busy}
              className={cn(busy && "cursor-not-allowed opacity-50")}
              onClick={() => {
                if (!busy) restartHole();
                refocus();
              }}
            >
              <RotateCcw aria-hidden /> Restart
            </Button>
          </div>
          <p className="text-12 text-secondary" aria-live="polite">
            {view.step === "walk"
              ? "Walking to your ball…"
              : view.step === "aim"
                ? "Drag back to aim, let go to putt (drag back to the start to cancel). Keys: ← → and hold Space."
                : view.step === "sink"
                  ? "In the hole!"
                  : view.step === "done"
                    ? ""
                    : "Rolling…"}
          </p>
          <div className="flex items-center gap-2">
            <Switch
              {...noFocus}
              id="golf-assist"
              checked={view.assist}
              onCheckedChange={(on) => {
                setGolfAssist(on);
                refocus();
              }}
            />
            <Label htmlFor="golf-assist" className="text-12">
              Aim guide (shows the first bounce)
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              {...noFocus}
              id="golf-sound"
              checked={view.sound}
              onCheckedChange={(on) => {
                setGolfSound(on);
                refocus();
              }}
            />
            <Label htmlFor="golf-sound" className="text-12">
              Ding when the ball drops
            </Label>
          </div>
        </div>
      )}
    </div>
  );
}

function GolfPopup({ text, tone, best }: { text: string; tone: string; best: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[16%] flex justify-center" role="status">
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
      // Never taller than the room above the bar: on a phone on its side the card scrolls.
      className="pointer-events-none absolute inset-x-0 top-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] flex items-end justify-center px-2"
    >
      <div
        onPointerDown={(event) => event.stopPropagation()}
        className={cn(
          "pointer-events-auto max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-surface-1 shadow-overlay-200",
          compact ? "p-2" : "p-4",
        )}
        role="dialog"
        aria-label="Scorecard"
      >
        <h3 className="text-16 font-semibold">
          Round over: {summary.total} ({summary.toPar}){view.best.round ? " · new best!" : ""}
        </h3>
        <TableScroll label="Scorecard holes" className="mt-2">
          <table className="w-full text-14 tabular-nums">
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
        </TableScroll>
        <p className="mt-1 text-12 text-secondary">
          {summary.aces > 0 ? `${summary.aces} hole${summary.aces > 1 ? "s" : ""} in one! ` : ""}
          {summary.under ? `Under par (${toPar(summary.total, GOLF_PAR_TOTAL)}). ` : ""}
          Rounds count towards badges, up to three a day.
        </p>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="secondary" className="pointer-coarse:h-11" onClick={() => quitRound()}>
            Done
          </Button>
          <Button className="pointer-coarse:h-11" onClick={() => playAgain()}>
            Play again
          </Button>
        </div>
      </div>
    </div>
  );
}
