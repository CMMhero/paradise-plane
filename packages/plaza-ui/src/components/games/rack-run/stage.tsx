import {
  FLOOR_H,
  FLOOR_W,
  hintFor,
  placeFor,
  RACK_RUN_HINT_STEPS,
  RACK_RUN_LESSONS,
  type Bay,
  type RackRunToday,
} from "@plaza/contracts";
import { Undo2, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { itemsMuted, setItemsMuted } from "../../../features/lobby/item-sound";
import { isTyping } from "../../../features/lobby/shortcuts";
import { cn } from "../../../lib/utils";
import { MistakeDots } from "../group-up";
import { Button } from "../../ui/button";
import { bayLabel, boxOf, FloorSpots, padLabel, type Picked, type Spot } from "./floor-spots";
import { clock } from "./format";
import { LevelPicker, LoadCard, type CardState } from "./panels";
import { createScene, standsUp, WALL, type Scene } from "./scene";
import { binsOf, orderFor, sameGoods, type Session, type SessionEvent } from "./session";
import { createTruckSound, type TruckSound } from "./sound";
import "./rack-run.css";

const REDUCED = "(prefers-reduced-motion: reduce)";
/** A player who has a load in hand and does nothing for this long gets the next hint, one step at a time. */
const HINT_MS = 9000;
const NOTICE_MS = 4500;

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
  /** `full` fills a touch screen. */
  mode: "inline" | "full";
  /** False while a dialog is open: the keys belong to it. */
  active: boolean;
  /** What went wrong with a move, from the page. */
  problem: string | null;
  onExit?: () => void;
};

/** The levels panel, beside its bay and always inside the floor. In pixels, because it has a fixed size. */
const PANEL = { w: 240, h: 246 };
function panelStyle(bay: Bay, turned: boolean, size: { w: number; h: number }): React.CSSProperties {
  const box = boxOf(bay.rect, turned);
  const pick = (value: string, whole: number) => (Number.parseFloat(value) / 100) * whole;
  const [x, y] = [pick(box.left, size.w), pick(box.top, size.h)];
  const [w, h] = [pick(box.width, size.w), pick(box.height, size.h)];
  const out = { x: -Math.round(Math.cos(bay.h)), y: -Math.round(Math.sin(bay.h)) };
  const way = turned ? { x: -out.y, y: out.x } : out;
  const left = way.x > 0 ? x + w + 8 : way.x < 0 ? x - PANEL.w - 8 : x + w / 2 - PANEL.w / 2;
  const top = way.y > 0 ? y + h + 8 : way.y < 0 ? y - PANEL.h - 8 : y + h / 2 - PANEL.h / 2;
  return {
    left: Math.max(4, Math.min(size.w - PANEL.w - 4, left)),
    top: Math.max(4, Math.min(size.h - PANEL.h - 4, top)),
  };
}

/**
 * The shift on screen: the floor with everything on it that can be picked, the loads, and one line that
 * says what to do. Owns the frame loop, the keys and the sound; the truck lives in `session`, so closing
 * and opening this loses nothing.
 */
export function Stage({ session, today, bus, mode, active, problem, onExit }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sound = useRef<TruckSound | null>(null);
  const [muted, setMuted] = useState(itemsMuted);
  const [size, setSize] = useState({ w: 0, h: 0, turned: false });
  const [picked, setPicked] = useState<Picked | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  /** How much each load's hint has told so far. */
  const [hints, setHints] = useState<Readonly<Record<string, number>>>({});
  useSyncExternalStore(
    session.onChange,
    () => session.version,
    () => session.version,
  );
  const over = today.status === "won" || today.status === "lost";
  const elapsed = useElapsed(today.started_at, today.started_at !== null && !over);
  const seconds = over ? (today.seconds ?? 0) : elapsed;

  useEffect(() => {
    const motion = window.matchMedia(REDUCED);
    const scene: Scene = createScene(canvas.current!, session, () => motion.matches);
    const truckSound = createTruckSound();
    sound.current = truckSound;
    bus.listen = (event) => {
      scene.event(event, performance.now());
      truckSound.play(event);
    };
    const fit = () => {
      const { width, height } = room.current!.getBoundingClientRect();
      if (width < 2 || height < 2) return;
      const turned = standsUp(width, height);
      const [fullW, fullH] = [FLOOR_W + WALL * 2, FLOOR_H + WALL * 2];
      const [unitsW, unitsH] = turned ? [fullH, fullW] : [fullW, fullH];
      const k = Math.min(width / unitsW, height / unitsH);
      const [w, h] = [Math.floor(unitsW * k), Math.floor(unitsH * k)];
      setSize((old) => (old.w === w && old.h === h && old.turned === turned ? old : { w, h, turned }));
      scene.resize(w, h);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(room.current!);
    fit();

    let frame = 0;
    let last = performance.now();
    let posted = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      const { truck } = session;
      const mast = truck.mast;
      const between = session.tick(now);
      if (now - posted > 90) {
        posted = now;
        // Where the truck is, for scripted play and support.
        canvas.current!.dataset.truck = `${truck.x.toFixed(1)},${truck.y.toFixed(1)},${truck.h.toFixed(3)}`;
      }
      scene.draw(now, dt, between);
      truckSound.run(now, Math.min(1, Math.abs(truck.v) / 260), Math.abs(truck.mast - mast) > 1e-4, truck.v < -4);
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
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [said]);

  // A wrong place: say which rule it broke, and let the next hint tell more.
  const wrongs = useRef(today.mistakes.length);
  useEffect(() => {
    if (today.mistakes.length > wrongs.current) {
      const { load, bin, why } = today.mistakes.at(-1)!;
      setSaid({
        text: why === "fifo" ? RACK_RUN_LESSONS.fifo.hint : `Not ${bin}. ${RACK_RUN_LESSONS[why].hint}`,
        bad: true,
      });
      setHints((old) => ({ ...old, [load]: Math.min(RACK_RUN_HINT_STEPS, (old[load] ?? 0) + 1) }));
    }
    wrongs.current = today.mistakes.length;
  }, [today.mistakes]);
  useEffect(() => {
    if (problem) setSaid({ text: problem, bad: true });
  }, [problem]);

  const jobs = session.doing ? [session.doing, ...session.queue] : session.queue;
  const jobOf = (id: string) => jobs.find((job) => job.load === id);
  const pickedLoad = picked ? (today.loads.find((load) => load.id === picked.load) ?? null) : null;
  const placing = pickedLoad?.dir === "in" ? pickedLoad : null;
  const step = pickedLoad ? (hints[pickedLoad.id] ?? 0) : 0;

  // The picked load's card comes into view in its row.
  const cards = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const [row, card] = [cards.current, cards.current?.querySelector<HTMLElement>('[data-state="picked"]')];
    if (row && card)
      row.scrollTo({
        left: card.offsetLeft - row.offsetLeft - (row.clientWidth - card.offsetWidth) / 2,
        top: card.offsetTop - row.offsetTop - (row.clientHeight - card.offsetHeight) / 2,
        behavior: window.matchMedia(REDUCED).matches ? "auto" : "smooth",
      });
  }, [picked?.load]);

  // Still thinking: another hint after a while. Opening a bay or picking another load starts the wait again.
  useEffect(() => {
    if (!placing || !active || step >= RACK_RUN_HINT_STEPS) return;
    const id = placing.id;
    const timer = setTimeout(() => setHints((old) => ({ ...old, [id]: (old[id] ?? 0) + 1 })), HINT_MS);
    return () => clearTimeout(timer);
  }, [placing?.id, step, active, open]);

  const { bays } = session.warehouse;
  const place = placing && step > 0 ? placeFor(placing, today) : null;
  /** The bay with the ordered goods, or what the hint has come to: the rack, then the bay. */
  const isHinted = (bay: Bay) => {
    if (pickedLoad?.dir === "out" && !picked?.from)
      return binsOf(bay).some((bin) => {
        const goods = session.bins.get(bin);
        return bay.levels > 1 && goods !== undefined && sameGoods(goods, pickedLoad);
      });
    return place !== null && (step >= 2 && place.bay ? bay.code === place.bay : bay.rack === place.rack);
  };
  const hinted = new Set(bays.filter(isHinted).map((bay) => bay.code));

  const planned = session.planned();
  const lit = new Set<string>();
  if (picked?.from) for (const bay of bays) if (bay.zone === "out" && !planned.has(bay.code)) lit.add(bay.code);
  if (placing)
    for (const bay of bays) {
      const fits = placing.kind === "pipe" ? bay.zone === "cantilever" : bay.zone === "rack";
      if ((fits || bay.zone === "quality") && binsOf(bay).some((bin) => !planned.has(bin))) lit.add(bay.code);
    }

  const say = (text: string) => setSaid({ text, bad: false });
  const clear = () => {
    setPicked(null);
    setOpen(null);
  };
  const pick = (next: Picked) => {
    setSaid(null);
    setOpen(null);
    setPicked(next);
    bus.listen?.({ type: "select", at: { x: 0, y: 0 } });
  };

  function pickLoad(id: string) {
    const load = today.loads.find((entry) => entry.id === id)!;
    if (over || load.placed) return;
    if (jobOf(id)) return say(`${id} is already planned.`);
    if (picked?.load === id) return clear();
    pick({ load: id, from: null });
  }

  function give(bin: string) {
    if (!picked) return;
    const refused = session.give(picked.load, picked.from, bin);
    if (refused) return say(refused);
    setSaid(null);
    clear();
  }

  function press(spot: Spot) {
    if (over) return;
    if (spot.load) return pickLoad(spot.load);
    const bay = spot.bay!;
    if (bay.levels > 1) {
      if (picked?.from) {
        // The lot is in hand: only an OUT lane makes sense, but looking at another bay is fine.
        if (binsOf(bay).includes(picked.from)) return setOpen(open === bay.code ? null : bay.code);
        return say("An ordered pallet goes to an OUT lane.");
      }
      if (placing && (placing.kind === "pipe") !== (bay.zone === "cantilever"))
        return say(placing.kind === "pipe" ? "Pipe is too long for this rack." : "Rack E only holds pipe.");
      return setOpen(open === bay.code ? null : bay.code);
    }
    setOpen(null);
    if (!picked) return say("Pick a pallet first.");
    if (pickedLoad?.dir === "out" && !picked.from && session.carrying?.id !== picked.load)
      return say(`First pick the lot for ${picked.load} in its rack.`);
    give(bay.code);
  }

  function level(bin: string) {
    if (placing) return give(bin);
    const goods = planned.get(bin);
    if (!goods) return say(`${bin} is empty.`);
    const order = goods.id ? null : orderFor(goods, today);
    if (!order) return say("That pallet is not on an order.");
    if (jobOf(order.id)) return say(`${order.id} is already planned.`);
    if (today.mistakes.some((past) => past.load === order.id && past.bin === bin))
      return say("The other lot is older.");
    pick({ load: order.id, from: bin });
  }

  useEffect(() => {
    if (!active) return;
    // The button that started the shift is gone: take the focus, so the lobby behind does not walk on these keys.
    root.current?.focus({ preventScroll: true });
    const down = (event: KeyboardEvent) => {
      if (event.metaKey || event.altKey || isTyping(event.target)) return;
      if (event.key === "Escape" && (open || picked)) clear();
      else if (event.key === "Backspace" || event.key === "Delete" || (event.ctrlKey && event.key === "z")) {
        const lastJob = session.queue.at(-1);
        if (lastJob) session.undo(lastJob.load);
      } else if (event.key.startsWith("Arrow") && document.activeElement === root.current)
        root.current?.querySelector<HTMLElement>('.rr-spot[tabindex="0"]')?.focus({ preventScroll: true });
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [active, session, open, picked]);

  const openBay = open ? (bays.find((bay) => bay.code === open) ?? null) : null;
  const done = today.loads.filter((load) => isPlaced(session, load.id)).length;
  const waiting = today.loads.filter((load) => !isPlaced(session, load.id) && !jobOf(load.id));
  const target = place && step >= RACK_RUN_HINT_STEPS && place.bay ? `${place.bay}-${place.level}` : null;
  const full = target ? session.blocked(target) : null;
  const guide = over
    ? ""
    : placing
      ? step > 0
        ? (full ?? hintFor(placing, today, step) ?? "")
        : openBay
          ? "Pick the level by weight."
          : `Now pick where ${placing.id} goes.`
      : picked?.from
        ? "Now pick an OUT lane."
        : pickedLoad
          ? session.carrying?.id === pickedLoad.id
            ? "Now pick an OUT lane."
            : openBay
              ? "Pick the lot that ships first."
              : `Open the lit bay to find the goods for ${pickedLoad.id}.`
          : waiting.length === 0
            ? "All planned. The truck does the rest."
            : jobs.length > 0
              ? "Plan the next one while the truck works."
              : "Pick a pallet, then pick where it goes.";

  const stateOf = (id: string): CardState => {
    if (session.doing?.load === id) return "now";
    if (jobOf(id)) return "next";
    if (isPlaced(session, id)) return "done";
    return picked?.load === id ? "picked" : "open";
  };
  const labelOf = (spot: Spot) => {
    if (spot.load) return padLabel(today.loads.find((load) => load.id === spot.load) as Parameters<typeof padLabel>[0]);
    const bay = spot.bay!;
    const pipe = bay.zone === "cantilever";
    const size = (pipe ? today.signs.slots : today.signs.bays)[bay.index] ?? null;
    return bayLabel(bay, size, pipe ? "Pipe" : (today.signs.racks["ABCD".indexOf(bay.rack)] ?? null), session);
  };

  const firstPad = session.waiting[0];
  const coachAt =
    today.status !== "new" || jobs.length > 0 || openBay
      ? null
      : placing
        ? { text: "Tap where it goes", x: FLOOR_W / 2, y: 159 }
        : !picked && firstPad
          ? { text: "Tap a pallet", x: firstPad.at.x + (today.floor.flip ? -96 : 96), y: firstPad.at.y }
          : null;

  return (
    <div
      ref={root}
      className="rr"
      data-mode={mode}
      data-testid="rack-run"
      tabIndex={-1}
      role="group"
      aria-label="Rack Run, the warehouse floor"
      onPointerDown={() => sound.current?.wake()}
      onKeyDown={() => sound.current?.wake()}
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
            left={today.allowed - today.mistakes.length}
            max={today.allowed}
            label={mode === "full" ? "" : "Mistakes left"}
          />
          <span className="ml-auto flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="pointer-coarse:size-10"
              aria-label="Take back the last planned move"
              disabled={session.queue.length === 0}
              onClick={() => session.undo(session.queue.at(-1)!.load)}
            >
              <Undo2 aria-hidden />
            </Button>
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

        <ul ref={cards} className="rr-cards" aria-label="Loads">
          {today.loads.map((load) => {
            const state = stateOf(load.id);
            const job = jobOf(load.id);
            return (
              <LoadCard
                key={load.id}
                load={load}
                state={state}
                turn={jobs.indexOf(job!) + 1}
                bin={job?.bin ?? load.placed}
                onPick={() => pickLoad(load.id)}
                onUndo={() => session.undo(load.id)}
              />
            );
          })}
        </ul>

        <p
          role="status"
          className={cn(
            "rr-note flex items-center rounded-md px-3 text-13 leading-tight font-medium",
            said?.bad ? "bg-danger-subtle text-danger-primary" : "bg-layer-2 text-primary",
          )}
          data-testid="rack-run-note"
        >
          {said?.text ?? guide}
        </p>

        <div className="rr-floor" ref={room}>
          <div className="rr-plan" style={{ width: size.w, height: size.h }}>
            <canvas ref={canvas} data-testid="rack-run-floor" aria-hidden />
            {!over && (
              <FloorSpots
                session={session}
                turned={size.turned}
                picked={picked}
                lit={lit}
                hinted={hinted}
                jobs={jobs}
                open={open}
                labelOf={labelOf}
                onPress={press}
                onUndo={session.undo}
              />
            )}
            {coachAt && (
              <span
                className="rr-coach"
                aria-hidden
                style={(({ left, top }) => ({ left, top }))(boxOf({ ...coachAt, w: 0, h: 0 }, size.turned))}
              >
                {coachAt.text}
              </span>
            )}
            {openBay && !over && (
              <LevelPicker
                bay={openBay}
                session={session}
                today={today}
                placing={placing}
                hint={place?.bay === openBay.code && step >= RACK_RUN_HINT_STEPS ? place.level : null}
                style={panelStyle(openBay, size.turned, size)}
                onLevel={level}
                onClose={() => {
                  setOpen(null);
                  root.current
                    ?.querySelector<HTMLElement>(`[data-spot="${openBay.code}"]`)
                    ?.focus({ preventScroll: true });
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Whether the truck has set this load down, also when the server has not heard yet. */
const isPlaced = (session: Session, id: string) => [...session.bins.values()].some((goods) => goods.id === id);
