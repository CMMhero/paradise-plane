import type { RackRunToday } from "@plaza/contracts";
import { Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { itemsMuted, setItemsMuted } from "../../../features/lobby/item-sound";
import { isTyping } from "../../../features/lobby/shortcuts";
import { cn } from "../../../lib/utils";
import { MistakeDots } from "../group-up";
import { Button } from "../../ui/button";
import { stickControls, topSpeed, type Controls } from "./drive";
import { clock } from "./format";
import { LiftPanel, LoadTag, Stick } from "./panels";
import { createScene, type Scene } from "./scene";
import type { Session, SessionEvent } from "./session";
import { createTruckSound, type TruckSound } from "./sound";
import "./rack-run.css";

const DRIVE_KEYS: Record<string, "up" | "down" | "left" | "right"> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};
const REDUCED = "(prefers-reduced-motion: reduce)";

/** Seconds since `startedAt`, ticking while the shift runs. */
function useElapsed(startedAt: string | null, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);
  return startedAt ? Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000)) : 0;
}

export type EventBus = { listen: ((event: SessionEvent) => void) | null };

type Props = {
  session: Session;
  today: RackRunToday;
  bus: EventBus;
  /** `full` fills a touch screen and adds the stick. */
  mode: "inline" | "full";
  /** False while a dialog is open: the keys belong to it. */
  active: boolean;
  notice: { text: string; bad: boolean } | null;
  onExit?: () => void;
};

/**
 * The shift on screen: the floor, the load's tag, the lift and the controls. Owns the frame loop, the
 * keys and the sound; the truck itself lives in `session`, so closing and opening this loses nothing.
 */
export function Stage({ session, today, bus, mode, active, notice, onExit }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const floor = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const keys = useRef({ up: false, down: false, left: false, right: false });
  const stick = useRef({ angle: 0, push: 0 });
  const sound = useRef<TruckSound | null>(null);
  const [muted, setMuted] = useState(itemsMuted);
  const hud = useSyncExternalStore(
    session.onHud,
    () => session.hud,
    () => session.hud,
  );
  const over = today.status === "won" || today.status === "lost";
  const elapsed = useElapsed(today.started_at, today.started_at !== null && !over);
  const seconds = over ? (today.seconds ?? 0) : elapsed;

  useEffect(() => {
    const motion = window.matchMedia(REDUCED);
    const scene: Scene = createScene(canvas.current!, map.current!, session, () => motion.matches);
    const truckSound = createTruckSound();
    sound.current = truckSound;
    bus.listen = (event) => {
      scene.event(event, performance.now());
      truckSound.play(event);
    };
    const fit = () => {
      const { width, height } = floor.current!.getBoundingClientRect();
      scene.resize(width, height);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(floor.current!);
    fit();

    const controls: Controls = { throttle: 0, steer: 0 };
    let reversing = false;
    let frame = 0;
    let last = performance.now();
    let posted = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { up, down, left, right } = keys.current;
      if (stick.current.push > 0) {
        const wish = stickControls(session.truck.h, stick.current.angle, stick.current.push, reversing);
        controls.throttle = wish.throttle;
        controls.steer = wish.steer;
        reversing = wish.reversing;
      } else {
        controls.throttle = Number(up) - Number(down);
        controls.steer = Number(right) - Number(left);
        reversing = false;
      }
      const { truck } = session;
      const mast = truck.mast;
      const between = session.frame(dt, controls);
      const braking = !session.op && truck.v * controls.throttle < 0;
      scene.draw(now, dt, between, { braking });
      truckSound.run(now, Math.abs(truck.v) / topSpeed(truck, false), truck.mast !== mast, truck.v < -6);
      if (now - posted > 90) {
        posted = now;
        // Where the truck is, for scripted play and support.
        canvas.current!.dataset.truck = `${truck.x.toFixed(1)},${truck.y.toFixed(1)},${truck.h.toFixed(3)}`;
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      bus.listen = null;
      truckSound.stop();
    };
  }, [session, bus]);

  useEffect(() => {
    const held = keys.current;
    const drop = () => {
      held.up = held.down = held.left = held.right = false;
      stick.current.push = 0;
    };
    if (!active) return drop();
    // The button that started the shift is gone: take the focus, so the lobby behind does not walk on these keys.
    root.current?.focus({ preventScroll: true });
    const down = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const drive = DRIVE_KEYS[event.code];
      if (drive) held[drive] = true;
      else if (event.code === "Space") {
        // A button reached with Tab keeps its own Space.
        if (event.target instanceof HTMLElement && event.target.closest("button, a")) return;
        if (!event.repeat) session.act();
      } else if (event.code === "KeyE" || event.code === "PageUp") session.level(session.hud.level + 1);
      else if (event.code === "KeyQ" || event.code === "PageDown") session.level(session.hud.level - 1);
      else if (/^(Digit|Numpad)[123]$/.test(event.code)) session.level(Number(event.code.slice(-1)));
      else return;
      event.preventDefault();
      sound.current?.wake();
    };
    const up = (event: KeyboardEvent) => {
      const drive = DRIVE_KEYS[event.code];
      if (drive) held[drive] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", drop);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", drop);
      drop();
    };
  }, [active, session]);

  /** A click leaves the focus on the shift, so Space keeps working the forks and not the last button. */
  const refocus = (event: React.PointerEvent) => {
    sound.current?.wake();
    if (event.pointerType === "mouse") requestAnimationFrame(() => root.current?.focus({ preventScroll: true }));
  };

  const load =
    today.loads.find((entry) => entry.id === hud.carrying) ?? today.loads.find((entry) => entry.id === hud.look);
  const done = today.loads.filter((entry) => entry.placed).length;
  const orders = today.loads.filter((entry) => entry.dir === "out" && !entry.placed);
  const waiting = today.loads.filter((entry) => entry.dir === "in" && !entry.placed);

  return (
    <div
      ref={root}
      className="rr"
      data-mode={mode}
      data-testid="rack-run"
      tabIndex={-1}
      role="group"
      aria-label="Rack Run, the warehouse floor"
      onPointerUp={refocus}
    >
      <div className="rr-grid">
        <div className="rr-top flex flex-wrap items-center gap-x-4 gap-y-1 text-13">
          <span className="font-semibold tabular-nums" aria-label={`${done} of ${today.loads.length} loads done`}>
            {done}/{today.loads.length} loads
          </span>
          <span className="text-secondary tabular-nums" aria-label={`Time ${clock(seconds)}, par ${clock(today.par)}`}>
            {clock(seconds)} <span className="text-12">par {clock(today.par)}</span>
          </span>
          <MistakeDots
            left={today.max_mistakes - today.mistakes.length}
            max={today.max_mistakes}
            label={mode === "full" ? "" : "Mistakes left"}
          />
          <span className="text-secondary tabular-nums">
            {hud.knocks} {hud.knocks === 1 ? "knock" : "knocks"}
          </span>
          <span className="ml-auto flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="pointer-coarse:size-10"
              aria-label={muted ? "Turn sound on" : "Turn sound off"}
              onClick={() => {
                setItemsMuted(!muted);
                setMuted(!muted);
              }}
            >
              {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
            </Button>
            {onExit && (
              <Button
                variant="ghost"
                size="icon"
                className="pointer-coarse:size-10"
                aria-label="Close"
                onClick={onExit}
              >
                <X aria-hidden />
              </Button>
            )}
          </span>
        </div>

        <div className="rr-tag">
          {load ? (
            <LoadTag load={load} />
          ) : over ? null : (
            <div className="flex flex-col gap-1.5 text-12">
              {orders.map((order) => (
                <LoadTag key={order.id} load={order} />
              ))}
              {waiting.length > 0 && (
                <p className="rounded-lg bg-layer-1 p-2.5 text-secondary">
                  {waiting.length} {waiting.length === 1 ? "delivery" : "deliveries"} at the dock (
                  {waiting.map((entry) => entry.id).join(", ")}). Drive up to one to read its tag.
                </p>
              )}
            </div>
          )}
        </div>

        <canvas ref={map} className="rr-map" width={212} height={140} aria-hidden />

        <div className="rr-floor" ref={floor}>
          <canvas ref={canvas} data-testid="rack-run-floor" role="img" aria-label="The warehouse from above" />
        </div>

        <p
          role="status"
          className={cn(
            "rr-note flex items-center justify-center rounded-md px-2 text-center text-13 leading-tight font-medium",
            notice && (notice.bad ? "bg-danger-subtle text-danger-primary" : "bg-layer-2 text-primary"),
          )}
        >
          {notice?.text}
        </p>

        <div className="rr-lift">
          <LiftPanel session={session} hud={hud} today={today} />
        </div>
        {mode === "full" && (
          <div className="rr-stick">
            <Stick stick={stick} onWake={() => sound.current?.wake()} />
          </div>
        )}
        <div className="rr-act">
          <Button
            className="h-full min-h-12 w-full max-sm:h-full flex-col gap-0.5 px-1 text-center leading-tight whitespace-normal"
            aria-disabled={!hud.action || undefined}
            variant={hud.action ? "default" : "secondary"}
            onClick={() => session.act()}
            data-testid="rack-run-act"
          >
            {hud.action ?? (hud.busy ? "Working" : hud.carrying ? "Put down" : "Pick up")}
            {mode === "inline" && <span className="text-11 font-regular opacity-80">Space</span>}
          </Button>
        </div>
      </div>
    </div>
  );
}
