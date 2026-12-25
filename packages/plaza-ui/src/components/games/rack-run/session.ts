import {
  backOut,
  bayStop,
  binCode,
  buildWarehouse,
  clearOf,
  dockPose,
  findBin,
  inboundPads,
  LIFT_S,
  legSeconds,
  newMotion,
  padStop,
  planLeg,
  SET_S,
  spawnPose,
  spawnStop,
  type Bay,
  type Leg,
  type LoadSize,
  type Motion,
  type Point,
  type Pose,
  type RackRunGoods,
  type RackRunLoad,
  type RackRunMove,
  type RackRunStock,
  type RackRunToday,
  type Rect,
  type Stop,
  type Warehouse,
} from "@plaza/contracts";
import { CARRY, newTruck, STEP_S, stepForks, stepLean, stepLeg, stepSteer, type Truck } from "./drive";

/**
 * A shift in this browser: what the player asked for, and the truck doing it, one job after the other.
 * The server judges a job when it is given (`send`), so a job in the queue is always right; the truck
 * then acts it out and reports each load that stands in its place. Nothing here draws.
 */

export type Answer = "ok" | "wrong" | "failed";
export type SessionEvent = { type: "lift" | "set" | "right" | "wrong" | "select" | "queue"; at: Point };

export type Job = {
  load: string;
  /** The bin an ordered pallet comes out of, null for a delivery. */
  from: string | null;
  bin: string;
  /** Not answered by the server yet. */
  asking: boolean;
};

export type BinGoods = RackRunGoods & { id?: string; lot?: string; weight?: number | null };

type Phase =
  | { name: "idle" }
  /** Waiting in front of the last stop, or on the way there. */
  | {
      name: "drive";
      leg: Leg;
      motion: Motion;
      to: "pick" | "place" | "wait";
      /** Reduced motion: seconds left. */ still: number;
    }
  | { name: "lift" | "set"; t: number };

export type Session = {
  readonly warehouse: Warehouse;
  readonly truck: Truck;
  /** The pose one step ago, to draw between steps. */
  readonly last: Pose;
  /** 1, less while the truck fades from one stop to the next under reduced motion. */
  readonly shown: number;
  readonly today: RackRunToday;
  /** The job the truck is on. */
  readonly doing: Job | null;
  readonly queue: readonly Job[];
  /** What is on the forks. */
  readonly carrying: RackRunLoad | null;
  /** The bay the forks are in, with the level they are at, to draw them inside the rack. */
  readonly inside: { bay: Bay; level: number } | null;
  /** 0 to 1 while a load is lifted off its place. */
  readonly lifting: number;
  /** Goods in each bin as the player sees them now. */
  readonly bins: ReadonlyMap<string, BinGoods>;
  /** Deliveries still on their pads. */
  readonly waiting: readonly { load: RackRunLoad; at: Point; h: number }[];
  /** The truck still has something to do. */
  readonly busy: boolean;
  /** Counts every change React should hear about. */
  readonly version: number;
  sync: (today: RackRunToday) => void;
  /** Plays on to `now` (`performance.now()`), also over a time without frames: a hidden tab, a closed window. */
  tick: (now: number) => number;
  frame: (dt: number) => number;
  /** Gives the truck a job. A string says in one line why it cannot be done; null means it was sent. */
  give: (load: string, from: string | null, bin: string) => string | null;
  undo: (load: string) => void;
  /** Why this bin cannot take the load once the queue is done, or null when it is free. */
  blocked: (bin: string) => string | null;
  /** Goods that will be in each bin once every job is done. */
  planned: () => ReadonlyMap<string, BinGoods>;
  onChange: (listen: () => void) => () => void;
};

type Options = {
  today: RackRunToday;
  send: (move: RackRunMove, since: () => number) => Promise<Answer>;
  emit: (event: SessionEvent) => void;
  /** Reduced motion: the truck fades from stop to stop. */
  still?: () => boolean;
};

const sizeOf = (load: Pick<RackRunLoad, "kind">): LoadSize => (load.kind === "pipe" ? "long" : "pallet");
/** Share of the driving time a trip takes under reduced motion. The server allows no less than 0.6. */
const STILL = 0.68;
const FADE_S = 0.16;
/** A tab in the background catches up this much at most, in seconds. */
const CATCH_UP_S = 240;

/** "Weld neck flange" inside a sentence; "ERW pipe" and "90° LR elbow" stay as they are. */
export const inSentence = (name: string) => name.replace(/^[A-Z](?=[a-z])/, (first) => first.toLowerCase());
export const goodsLine = (goods: RackRunGoods) => `${goods.size} ${inSentence(goods.name)} ${goods.rating}`;

export const sameGoods = (a: RackRunGoods, b: RackRunGoods) =>
  a.name === b.name && a.size === b.size && a.rating === b.rating && a.grade === b.grade;
/** The open order a pallet in stock belongs to. */
export const orderFor = (goods: RackRunGoods, today: RackRunToday) =>
  today.loads.find((load) => load.dir === "out" && !load.placed && sameGoods(load, goods)) ?? null;

const key = (today: RackRunToday) => `plaza-rack-run-${today.date}`;
/** Where the truck last stood, and what it had picked up, so a reload goes on from there. The rest is on the server. */
type Saved = { stop: string | null; carrying: string | null };

function readSaved(today: RackRunToday): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(key(today)) ?? "null") as Partial<Saved> | null;
    return {
      stop: typeof saved?.stop === "string" ? saved.stop : null,
      carrying: typeof saved?.carrying === "string" ? saved.carrying : null,
    };
  } catch {
    return { stop: null, carrying: null };
  }
}
function save(today: RackRunToday, value: Saved) {
  try {
    localStorage.setItem(key(today), JSON.stringify(value));
  } catch {
    // Blocked storage: a reload starts from the dock.
  }
}

export function createSession({ today: first, send, emit, still = () => false }: Options): Session {
  let today = first;
  const warehouse = buildWarehouse(today.floor);
  const deliveries = today.loads.filter((load) => load.pad !== null).sort((a, b) => a.pad! - b.pad!);
  const pads = inboundPads(
    today.floor,
    deliveries.map((load) => load.kind === "pipe"),
  );
  const stops = new Map<string, Stop>([
    ["spawn", spawnStop(today.floor)],
    ...warehouse.bays.map((bay) => [bay.code, bayStop(bay, warehouse)] as const),
    ...deliveries.map((load, i) => [load.id, padStop(load.id, pads[i]!)] as const),
  ]);
  const loadOf = (id: string) => today.loads.find((load) => load.id === id)!;
  const stopOfBin = (bin: string) => stops.get(findBin(warehouse.bays, bin)!.bay.code)!;

  let bins = new Map<string, BinGoods>(today.stock.map((pallet: RackRunStock) => [pallet.bin, pallet]));
  for (const load of today.loads) if (load.placed) bins.set(load.placed, load);
  let waiting = deliveries.flatMap((load, i) => (load.placed ? [] : [{ load, at: pads[i]!.at, h: pads[i]!.h }]));

  let queue: Job[] = today.jobs.map((job) => ({ ...job, asking: false }));
  let doing: Job | null = null;
  let carrying: RackRunLoad | null = null;
  /** Placed on this screen; the server may hear it a moment later. */
  const placed = new Set(today.loads.flatMap((load) => (load.placed ? [load.id] : [])));

  const takeOff = (load: RackRunLoad, from: string | null) => {
    if (from) {
      bins = new Map(bins);
      bins.delete(from);
    }
    waiting = waiting.filter((pad) => pad.load.id !== load.id);
    carrying = load;
  };

  const saved = readSaved(today);
  let stop = stops.get(saved.stop ?? "") ?? stops.get("spawn")!;
  // On the forks: from a shift begun when the player drove, or picked up just before a reload.
  const held = today.carrying ?? (saved.carrying && saved.carrying === queue[0]?.load ? saved.carrying : null);
  if (held) takeOff(loadOf(held), queue[0]?.load === held ? queue[0]!.from : null);
  if (today.carrying) stop = stops.get("spawn")!;
  /** How far the truck stands behind `stop`. */
  let backed = stop.key === "spawn" ? 0 : clearOf(stop, held ? sizeOf(loadOf(held)) : "none") + 2;
  const truck = newTruck(stop.key === "spawn" ? spawnPose(today.floor) : dockPose(stop, backed));
  if (held) truck.mast = truck.mastTo = CARRY;
  const last: Pose = { x: truck.x, y: truck.y, h: truck.h };

  let phase: Phase = { name: "idle" };
  let inside: { bay: Bay; level: number } | null = null;
  let left = 0;
  let shown = 1;
  /** Seconds between the moment being played and now: above zero only while catching up. */
  let behind = 0;
  let version = 0;
  const listeners = new Set<() => void>();
  const changed = () => {
    version++;
    for (const listen of listeners) listen();
  };

  /** Moves go out one at a time, in the order the player made them. */
  let line: Promise<unknown> = Promise.resolve();
  function tell(move: RackRunMove): Promise<Answer> {
    const made = performance.now() - behind * 1000;
    const answer = line.then(() => send(move, () => performance.now() - made));
    line = answer.catch(() => undefined);
    return answer;
  }

  const solids = (): Rect[] => [
    ...warehouse.solids,
    ...waiting.flatMap((pad) => stops.get(pad.load.id)!.own ?? []),
    ...warehouse.bays.flatMap((bay) =>
      bay.levels === 1 && bins.has(bay.code) ? (stops.get(bay.code)!.own ?? []) : [],
    ),
  ];

  function drive(target: Stop, to: "pick" | "place") {
    const size: LoadSize = carrying ? sizeOf(carrying) : "none";
    const leg = planLeg(today.floor, stop, target, size, solids(), backed);
    // Never null on a real floor. If it were, the truck shows up at the next stop instead of standing still.
    if (!leg) {
      Object.assign(truck, dockPose(target));
      arrive(to, target);
      return;
    }
    // Backing out of the last stop goes straight on into the new way; standing clear of it already, too.
    const rolling = phase.name === "drive" && phase.to === "wait" ? phase.motion : null;
    const motion = leg.runs[0]!.gear < 0 ? newMotion(backed, rolling?.v ?? 0) : newMotion();
    if (leg.runs.length > 1 && motion.s >= leg.runs[0]!.length - 0.5) {
      motion.run = 1;
      motion.s = 0;
    }
    phase = { name: "drive", leg, motion, to, still: still() ? legSeconds(leg) * STILL : 0 };
    destination = target;
    fading = still() ? FADE_S * 2 : 0;
  }
  let destination: Stop = stop;
  let fading = 0;

  function next() {
    const job = queue[0];
    if (!job || job.asking || (carrying && carrying.id !== job.load)) return false;
    queue = queue.slice(1);
    doing = job;
    if (carrying) drive(stopOfBin(job.bin), "place");
    else drive(job.from ? stopOfBin(job.from) : stops.get(job.load)!, "pick");
    changed();
    return true;
  }

  function wait() {
    const leg = backOut(stop, "none");
    phase = { name: "drive", leg, motion: newMotion(), to: "wait", still: still() ? 0.01 : 0 };
    destination = stop;
  }

  const levelOf = (bin: string | null) => (bin ? (findBin(warehouse.bays, bin)?.level ?? 1) : 1);
  const bayOf = (bin: string | null) => (bin ? findBin(warehouse.bays, bin)!.bay : null);
  const enter = (bin: string | null) => {
    const bay = bayOf(bin);
    inside = bay && bay.levels > 1 ? { bay, level: levelOf(bin) } : null;
  };

  function arrive(to: "pick" | "place" | "wait", at: Stop) {
    stop = at;
    backed = 0;
    if (to === "wait") {
      backed = clearOf(stop, "none") + 2;
      phase = { name: "idle" };
      inside = null;
      return;
    }
    enter(to === "pick" ? doing!.from : doing!.bin);
    phase = { name: to === "pick" ? "lift" : "set", t: 0 };
    if (to === "pick") emit({ type: "lift", at: at.at });
  }

  function stepPhase(dt: number) {
    if (phase.name === "idle") {
      truck.v = 0;
      truck.braking = false;
      stepSteer(truck, 0, dt * 0.4);
      stepLean(truck, 0, 0, dt);
      if (doing === null) next();
      return;
    }
    if (phase.name === "drive") return stepDrive(phase, dt);
    stepLean(truck, 0, 0, dt);
    truck.v = 0;
    const was = phase.t;
    phase.t += dt;
    if (phase.name === "lift") {
      // The forks take the weight, then lean back with it.
      const base = levelOf(doing!.from) - 1;
      if (was === 0) {
        truck.mastTo = base + CARRY;
        truck.leanV -= 14;
      }
      if (phase.t < LIFT_S * 0.45) return;
      truck.tiltTo = 1;
      if (phase.t < LIFT_S) return;
      takeOff({ ...loadOf(doing!.load) }, doing!.from);
      save(today, { stop: stop.key, carrying: doing!.load });
      drive(stopOfBin(doing!.bin), "place");
      changed();
      return;
    }
    // Level the forks, lower the load, and let it take its own weight.
    truck.tiltTo = 0;
    if (phase.t < SET_S * 0.25) return;
    const base = levelOf(doing!.bin) - 1;
    truck.mastTo = base;
    if (was < SET_S * 0.7 && phase.t >= SET_S * 0.7) {
      truck.leanV += 26;
      emit({ type: "set", at: stop.at });
    }
    if (phase.t < SET_S) return;
    const { load, bin } = doing!;
    bins = new Map(bins).set(bin, loadOf(load));
    placed.add(load);
    carrying = null;
    emit({ type: "right", at: stop.at });
    save(today, { stop: stop.key, carrying: null });
    void tell({ type: "done", load, ago: 0 });
    doing = null;
    if (!next()) wait();
    changed();
  }

  function stepDrive(now: Extract<Phase, { name: "drive" }>, dt: number) {
    const { leg, motion, to } = now;
    // A new job while it is still backing out: it rolls on into the new way.
    if (to === "wait" && doing === null && next()) return;
    if (now.still > 0) {
      // Reduced motion: fade out here, fade in there, then only the forks move.
      now.still -= dt;
      const before = fading;
      fading = Math.max(0, fading - dt);
      if (before > FADE_S && fading <= FADE_S) {
        inside = null;
        Object.assign(truck, dockPose(destination, to === "wait" ? clearOf(destination, "none") + 2 : 0), { v: 0 });
        Object.assign(last, { x: truck.x, y: truck.y, h: truck.h });
        if (to !== "wait") {
          enter(to === "pick" ? doing!.from : doing!.bin);
          truck.mast = truck.mastTo = levelOf(to === "pick" ? doing!.from : doing!.bin) - 1 + (carrying ? CARRY : 0);
        }
      }
      shown = fading > FADE_S ? (fading - FADE_S) / FADE_S : 1 - fading / FADE_S;
      if (now.still <= 0) arrive(to, destination);
      return;
    }
    const run = leg.runs[motion.run]!;
    const left = run.length - motion.s;
    const leaving = motion.run === 0 && run.gear < 0;
    if (leaving) backed = motion.s;
    // Out of the rack: the forks go back down on the way.
    const out = !leaving || motion.s > clearOf(stop, carrying ? sizeOf(carrying) : "none");
    if (out && inside && motion.run < leg.runs.length - 1) inside = null;
    if (out && to === "wait") inside = null;
    const rest = carrying ? CARRY : 0;
    const goal = to === "wait" ? 0 : levelOf(to === "pick" ? doing!.from : doing!.bin) - 1;
    // Up in time to be level with the bin at the rack, and not much before: nobody drives far with the mast up.
    const near = motion.run === leg.runs.length - 1 && to !== "wait" && left < leg.clear + 70 + goal * 85;
    if (out) truck.mastTo = near ? goal + rest : rest;
    if (out && to !== "place" && !carrying) truck.tiltTo = 0;
    const hold = to !== "wait" && Math.abs(truck.mast - (goal + rest)) > 0.05;
    if (near && left < leg.clear && !inside) enter(to === "pick" ? doing!.from : doing!.bin);
    if (stepLeg(truck, leg, motion, dt, hold)) arrive(to, destination);
  }

  function frame(dt: number): number {
    left += Math.min(dt, CATCH_UP_S);
    while (left >= STEP_S) {
      left -= STEP_S;
      behind = left > 0.25 ? left : 0;
      last.x = truck.x;
      last.y = truck.y;
      last.h = truck.h;
      stepForks(truck, STEP_S);
      stepPhase(STEP_S);
    }
    behind = 0;
    return left / STEP_S;
  }

  let seen: number | null = null;
  function tick(now: number): number {
    const dt = seen === null ? 0 : Math.max(0, now - seen) / 1000;
    seen = now;
    return frame(dt);
  }

  const jobs = () => (doing ? [doing, ...queue] : queue);
  function planned() {
    const after = new Map(bins);
    for (const job of jobs()) {
      if (job.from) after.delete(job.from);
      after.set(job.bin, loadOf(job.load));
    }
    return after;
  }
  function blocked(bin: string): string | null {
    const there = planned().get(bin);
    if (!there) return null;
    const order = orderFor(there, today);
    const leaves = order && !placed.has(order.id) && !there.id;
    return leaves ? `${bin} is full. Ship order ${order.id} first, then it is free.` : `${bin} is full.`;
  }

  function give(id: string, from: string | null, bin: string): string | null {
    if (today.status !== "new" && today.status !== "playing") return "The shift is over.";
    const load = today.loads.find((entry) => entry.id === id);
    if (!load || placed.has(id)) return `${id} is already in its place.`;
    if (jobs().some((job) => job.load === id)) return `${id} is already planned.`;
    if (carrying && !doing && queue.length === 0 && carrying.id !== id)
      return `${carrying.id} is on the forks. Place it first.`;
    const full = blocked(bin);
    if (full) return full;
    const tried = load.dir === "out" && from ? from : bin;
    if (today.mistakes.some((past) => past.load === id && past.bin === tried)) return `You already tried ${tried}.`;
    const job: Job = { load: id, from, bin, asking: true };
    queue = [...queue, job];
    changed();
    void tell({ type: "send", load: id, from, bin }).then((answer) => {
      job.asking = false;
      if (answer !== "ok") queue = queue.filter((entry) => entry !== job);
      emit({ type: answer === "ok" ? "queue" : "wrong", at: stopOfBin(bin).at });
      changed();
    });
    return null;
  }

  function undo(id: string) {
    const gone = queue.find((job) => job.load === id && !job.asking);
    if (!gone) return;
    queue = queue.filter((job) => job !== gone && (!gone.from || job.bin !== gone.from));
    changed();
    void tell({ type: "undo", load: id });
  }

  return {
    warehouse,
    truck,
    last,
    get shown() {
      return shown;
    },
    get today() {
      return today;
    },
    get doing() {
      return doing;
    },
    get queue() {
      return queue;
    },
    get carrying() {
      return carrying;
    },
    get inside() {
      return inside;
    },
    get lifting() {
      return phase.name === "lift" ? Math.min(1, phase.t / LIFT_S) : 0;
    },
    get bins() {
      return bins;
    },
    get waiting() {
      return waiting;
    },
    get busy() {
      return doing !== null || queue.length > 0;
    },
    get version() {
      return version;
    },
    sync(next) {
      if (next === today) return;
      today = next;
      // Nothing more to do once the last mistake is made; the load on the forks still lands.
      if (today.status === "lost") queue = [];
      changed();
    },
    tick,
    frame,
    give,
    undo,
    blocked,
    planned,
    onChange(listen) {
      listeners.add(listen);
      return () => listeners.delete(listen);
    },
  };
}

/** Every bin of a bay, from the floor up. */
export const binsOf = (bay: Bay) => Array.from({ length: bay.levels }, (_, i) => binCode(bay, i + 1));
