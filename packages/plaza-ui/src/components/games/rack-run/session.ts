import {
  binCode,
  buildWarehouse,
  dockPose,
  FLOOR_H,
  FLOOR_W,
  floorRect,
  inboundPads,
  loadBox,
  overlap,
  RACK_RUN_MAX_KNOCKS,
  spawnPose,
  TRUCK_BODY,
  type Bay,
  type Point,
  type Pose,
  type RackRunGoods,
  type RackRunLesson,
  type RackRunLoad,
  type RackRunMove,
  type RackRunStock,
  type RackRunToday,
  type Rect,
  type Warehouse,
} from "@plaza/contracts";
import { KNOCK_SPEED, newTruck, STEP_S, stepMast, stepTruck, wrap, type Controls, type Truck } from "./drive";

/**
 * A shift in this browser: the truck, what is on the forks, and the forks going in and out of a bin.
 * The server judges every pick-up and set-down; this only acts out its answer. Nothing here draws.
 */

export type Answer = "ok" | "wrong" | "failed";
export type SessionEvent =
  | { type: "knock"; hard: number; at: Point }
  | { type: "lift" | "set" | "right" | "wrong" | "level"; at: Point };

/** What the forks are lined up with: a delivery on its pad, or a bay. */
export type Target = {
  key: string;
  stop: { at: Point; h: number };
  load: RackRunLoad | null;
  bay: Bay | null;
  /** Close and straight enough to go in. */
  ready: boolean;
};

type Glide = { from: Pose; to: Pose; t: number; dur: number };
type Op = {
  kind: "pick" | "take" | "place";
  target: Target;
  /** The bin for a rack, null for a pad. */
  bin: string | null;
  load: string;
  long: boolean;
  phase: "mast" | "in" | "work" | "out";
  glide: Glide;
  work: number;
  answer: Answer | null;
  /** The day after this move, shown once the forks are done. */
  next: RackRunToday | null;
};

/** What the panels show. Compared by value, so React only hears about real changes. */
export type Hud = {
  carrying: string | null;
  /** The delivery ahead of the forks, to read its tag. */
  look: string | null;
  bay: Bay | null;
  level: number;
  ready: boolean;
  busy: boolean;
  /** What Space does now, or null when there is nothing in reach. */
  action: string | null;
  knocks: number;
};

export type Session = {
  readonly warehouse: Warehouse;
  readonly truck: Truck;
  /** The pose one step ago, to draw between steps. */
  readonly last: Pose;
  readonly today: RackRunToday;
  readonly op: Op | null;
  readonly target: Target | null;
  readonly carrying: RackRunLoad | null;
  /** Goods in each bin now: the stock and what was put away. */
  readonly bins: ReadonlyMap<string, RackRunGoods & { lot?: string; weight?: number | null }>;
  /** Deliveries still on their pads. */
  readonly waiting: readonly { load: RackRunLoad; at: Point; h: number }[];
  readonly hud: Hud;
  sync: (today: RackRunToday) => void;
  frame: (dt: number, controls: Controls) => number;
  act: () => void;
  level: (level: number) => void;
  onHud: (listen: () => void) => () => void;
};

type Options = {
  today: RackRunToday;
  send: (move: RackRunMove) => Promise<{ answer: Answer; today: RackRunToday | null }>;
  /** Tells the player why Space did nothing. */
  say: (text: string) => void;
  emit: (event: SessionEvent) => void;
};

const isLong = (load: Pick<RackRunLoad, "kind">) => load.kind === "pipe";
/** How far to back out of a bin: with a load in front of the face, or only the forks. */
const CLEAR_LOADED = 58;
const CLEAR_EMPTY = 46;
const WORK_S = 0.42;

const ease = (t: number) => t * t * (3 - 2 * t);

/** "Weld neck flange" inside a sentence; "ERW pipe" and "90° LR elbow" stay as they are. */
export const inSentence = (name: string) => name.replace(/^[A-Z](?=[a-z])/, (first) => first.toLowerCase());
export const goodsLine = (goods: RackRunGoods) => `${goods.size} ${inSentence(goods.name)} ${goods.rating}`;

const key = (today: RackRunToday) => `plaza-rack-run-${today.date}`;
type Saved = { x: number; y: number; h: number; mast: number; knocks: number };

function readSaved(today: RackRunToday): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key(today)) ?? "null") as Partial<Saved> | null;
    if (!saved) return null;
    const { x, y, h, mast, knocks } = saved;
    const fine = [x, y, h, mast, knocks].every((value) => typeof value === "number" && Number.isFinite(value));
    if (!fine || x! < 0 || y! < 0 || x! > FLOOR_W || y! > FLOOR_H) return null;
    return {
      x: x!,
      y: y!,
      h: wrap(h!),
      mast: Math.max(0, Math.min(2, Math.round(mast!))),
      knocks: Math.max(0, Math.min(RACK_RUN_MAX_KNOCKS, Math.round(knocks!))),
    };
  } catch {
    return null;
  }
}

/** Where the truck is survives a reload in this browser; what it carries and has placed is on the server. */
function save(today: RackRunToday, value: Saved) {
  try {
    localStorage.setItem(key(today), JSON.stringify(value));
  } catch {
    // Blocked storage: a reload starts from the dock.
  }
}

export function createSession({ today: first, send, say, emit }: Options): Session {
  let today = first;
  const warehouse = buildWarehouse(today.floor);
  const deliveries = today.loads.filter((load) => load.pad !== null).sort((a, b) => a.pad! - b.pad!);
  const pads = inboundPads(today.floor, deliveries.map(isLong));

  let carrying: RackRunLoad | null = null;
  let bins = new Map<string, RackRunGoods & { lot?: string; weight?: number | null }>();
  let waiting: { load: RackRunLoad; at: Point; h: number }[] = [];
  let solids: Rect[] = [];

  function sync(next: RackRunToday) {
    today = next;
    carrying = next.loads.find((load) => load.id === next.carrying) ?? null;
    bins = new Map(next.stock.map((pallet: RackRunStock) => [pallet.bin, pallet]));
    for (const load of next.loads) if (load.placed) bins.set(load.placed, load);
    waiting = deliveries.flatMap((delivery, i) => {
      const load = next.loads.find((entry) => entry.id === delivery.id)!;
      return load.placed || load.id === next.carrying ? [] : [{ load, at: pads[i]!.at, h: pads[i]!.h }];
    });
    solids = [
      ...warehouse.solids,
      ...waiting.map((pad) => floorRect(pad, isLong(pad.load))),
      ...warehouse.bays.flatMap((bay) => {
        const goods = bay.levels === 1 ? bins.get(bay.code) : undefined;
        return goods ? [floorRect(bay, goods.kind === "pipe")] : [];
      }),
    ];
  }
  sync(today);

  const saved = readSaved(today);
  let knocks = Math.max(today.knocks, saved?.knocks ?? 0);
  const blocked = (pose: Pose) =>
    solids.some(
      (rect) => overlap(pose, TRUCK_BODY, rect) || (carrying && overlap(pose, loadBox(isLong(carrying)), rect)),
    );
  function startPose(): Pose {
    if (saved)
      for (let back = 0; back <= 80; back += 8) {
        const pose = { x: saved.x - Math.cos(saved.h) * back, y: saved.y - Math.sin(saved.h) * back, h: saved.h };
        if (!blocked(pose)) return pose;
      }
    return spawnPose(today.floor);
  }
  const truck = newTruck(startPose());
  if (saved) truck.mast = truck.mastTo = saved.mast;
  const last: Pose = { x: truck.x, y: truck.y, h: truck.h };

  let op: Op | null = null;
  /** The day as the page last had it: news that came while the forks were busy waits here. */
  let latest = today;
  let target: Target | null = null;
  let left = 0;
  let sinceKnock = 9;
  let sinceSave = 0;
  const listeners = new Set<() => void>();
  let hud: Hud = {
    carrying: null,
    look: null,
    bay: null,
    level: 1,
    ready: false,
    busy: false,
    action: null,
    knocks,
  };

  /** The closest stop the forks point at. `ready` needs it near and straight, the panel only ahead. */
  function findTarget(): Target | null {
    let best: Target | null = null;
    let bestCost = Infinity;
    const consider = (stop: { at: Point; h: number }, wide: boolean, make: (ready: boolean) => Target) => {
      const dock = dockPose(stop);
      const cos = Math.cos(stop.h);
      const sin = Math.sin(stop.h);
      const ahead = (dock.x - truck.x) * cos + (dock.y - truck.y) * sin;
      const side = Math.abs(-(dock.x - truck.x) * sin + (dock.y - truck.y) * cos);
      const turn = Math.abs(wrap(truck.h - stop.h));
      if (ahead < -10 || ahead > 230 || side > (wide ? 74 : 42) || turn > 0.95) return;
      const cost = ahead + side * 2 + turn * 60;
      if (cost >= bestCost) return;
      bestCost = cost;
      best = make(ahead <= 118 && side <= (wide ? 40 : 27) && turn <= 0.62);
    };
    if (!carrying)
      for (const pad of waiting)
        consider(pad, isLong(pad.load), (ready) => ({ key: pad.load.id, stop: pad, load: pad.load, bay: null, ready }));
    for (const bay of warehouse.bays)
      consider(bay, bay.zone === "cantilever", (ready) => ({ key: bay.code, stop: bay, load: null, bay, ready }));
    return best;
  }

  const levelOf = (bay: Bay) => (bay.levels === 1 ? 1 : Math.round(truck.mastTo) + 1);

  function actionFor(at: Target): string | null {
    if (!at.ready) return null;
    if (at.load) return "Pick up";
    const bin = binCode(at.bay!, levelOf(at.bay!));
    if (carrying) return bins.has(bin) ? null : `Put in ${bin}`;
    return bins.has(bin) && at.bay!.levels > 1 ? `Take from ${bin}` : null;
  }

  function refreshHud() {
    const next: Hud = {
      carrying: carrying?.id ?? null,
      look: op ? null : (target?.load?.id ?? null),
      bay: op ? op.target.bay : (target?.bay ?? null),
      level: Math.round(truck.mastTo) + 1,
      ready: !op && (target?.ready ?? false),
      busy: op !== null,
      action: op || !target ? null : actionFor(target),
      knocks,
    };
    if ((Object.keys(next) as (keyof Hud)[]).every((field) => next[field] === hud[field])) return;
    hud = next;
    for (const listen of listeners) listen();
  }

  function act() {
    if (op || (today.status !== "new" && today.status !== "playing")) return;
    if (!target?.ready) return say(carrying ? "Drive up to a bay, forks first" : "Drive the forks up to a load");
    const { bay, load } = target;
    if (load) return begin("pick", load, null);
    const bin = binCode(bay!, levelOf(bay!));
    const there = bins.get(bin);
    if (carrying) {
      if (there) return say(`${bin} is full`);
      if (today.mistakes.some((past) => past.load === carrying!.id && past.bin === bin))
        return say(`Already tried ${bin}`);
      return begin("place", carrying, bin);
    }
    if (!there) return say(`${bin} is empty`);
    const order = today.loads.find(
      (entry) =>
        entry.dir === "out" &&
        !entry.placed &&
        entry.name === there.name &&
        entry.size === there.size &&
        entry.rating === there.rating &&
        entry.grade === there.grade,
    );
    if (!order || bay!.levels === 1) return say("That one is not on an order");
    if (today.mistakes.some((past) => past.load === order.id && past.bin === bin)) return say("There is an older lot");
    begin("take", { ...order, kind: there.kind }, bin);
  }

  function begin(kind: Op["kind"], load: RackRunLoad, bin: string | null) {
    const at = target!;
    if (!at.bay || at.bay.levels === 1) truck.mastTo = 0;
    const from = { x: truck.x, y: truck.y, h: truck.h };
    const to = dockPose(at.stop);
    truck.v = 0;
    const mine: Op = {
      kind,
      target: at,
      bin,
      load: load.id,
      long: isLong(load),
      phase: "mast",
      glide: { from, to, t: 0, dur: 0.35 + Math.hypot(to.x - from.x, to.y - from.y) / 105 },
      work: 0,
      answer: null,
      next: null,
    };
    op = mine;
    const move: RackRunMove =
      kind === "pick"
        ? { type: "pick", load: load.id }
        : kind === "take"
          ? { type: "take", bin: bin! }
          : { type: "place", load: load.id, bin: bin!, knocks };
    void send(move).then(({ answer, today: next }) => {
      mine.answer = answer;
      mine.next = next;
    });
  }

  function stepOp(dt: number) {
    if (!op) return;
    const { glide } = op;
    if (op.phase === "mast") {
      if (Math.abs(truck.mast - truck.mastTo) < 0.02) op.phase = "in";
      return;
    }
    if (op.phase === "in" || op.phase === "out") {
      const was = { x: truck.x, y: truck.y };
      glide.t = Math.min(glide.dur, glide.t + dt);
      const k = ease(glide.t / glide.dur);
      truck.x = glide.from.x + (glide.to.x - glide.from.x) * k;
      truck.y = glide.from.y + (glide.to.y - glide.from.y) * k;
      truck.h = wrap(glide.from.h + wrap(glide.to.h - glide.from.h) * k);
      const way = op.phase === "in" ? 1 : -1;
      truck.v = (way * Math.hypot(truck.x - was.x, truck.y - was.y)) / dt;
      truck.rolled += truck.v * dt;
      truck.steer *= 1 - Math.min(1, dt * 8);
      if (glide.t < glide.dur) return;
      truck.v = 0;
      if (op.phase === "out") {
        op = null;
        return;
      }
      op.phase = "work";
      emit({ type: op.kind === "place" ? "set" : "lift", at: op.target.stop.at });
      return;
    }
    // The forks lower or lift, and wait there for the server when it is slow.
    op.work = Math.min(1, op.work + dt / WORK_S);
    if (op.work < 1 || !op.answer) return;
    const { answer, kind, target: at } = op;
    sync(op.next ?? latest);
    if (answer === "ok") emit({ type: kind === "place" ? "right" : "lift", at: at.stop.at });
    if (answer === "wrong") emit({ type: "wrong", at: at.stop.at });
    if (kind === "pick") {
      op = null;
      return;
    }
    const to = dockPose(at.stop, (carrying ? CLEAR_LOADED : CLEAR_EMPTY) + (carrying && isLong(carrying) ? -4 : 0));
    op.phase = "out";
    op.glide = { from: { x: truck.x, y: truck.y, h: truck.h }, to, t: 0, dur: 0.85 };
  }

  function frame(dt: number, controls: Controls): number {
    left += Math.min(dt, 0.1);
    while (left >= STEP_S) {
      left -= STEP_S;
      last.x = truck.x;
      last.y = truck.y;
      last.h = truck.h;
      stepMast(truck, STEP_S);
      if (op) stepOp(STEP_S);
      else {
        const hit = stepTruck(
          truck,
          controls,
          solids,
          !carrying ? "none" : isLong(carrying) ? "long" : "pallet",
          STEP_S,
        );
        sinceKnock += STEP_S;
        if (hit > KNOCK_SPEED && sinceKnock > 0.7) {
          sinceKnock = 0;
          // Practice laps before the first pick-up are free.
          if (today.status === "playing") knocks = Math.min(RACK_RUN_MAX_KNOCKS, knocks + 1);
          emit({ type: "knock", hard: Math.min(1, hit / 140), at: { x: truck.x, y: truck.y } });
        }
      }
    }
    if (!op) target = findTarget();
    sinceSave += dt;
    if (sinceSave > 0.25) {
      sinceSave = 0;
      // Mid-move the last free spot stays saved: a reload then never starts inside a rack.
      if (!op) save(today, { x: truck.x, y: truck.y, h: truck.h, mast: truck.mastTo, knocks });
    }
    refreshHud();
    return left / STEP_S;
  }

  return {
    warehouse,
    truck,
    last,
    get today() {
      return today;
    },
    get op() {
      return op;
    },
    get target() {
      return target;
    },
    get carrying() {
      return carrying;
    },
    get bins() {
      return bins;
    },
    get waiting() {
      return waiting;
    },
    get hud() {
      return hud;
    },
    sync(next) {
      latest = next;
      if (!op) sync(next);
    },
    frame,
    act,
    level(level) {
      if (op || level < 1 || level > 3 || level - 1 === truck.mastTo) return;
      truck.mastTo = level - 1;
      emit({ type: "level", at: truck });
    },
    onHud(listen) {
      listeners.add(listen);
      return () => listeners.delete(listen);
    },
  };
}

/** Why the last move was wrong, if it was. */
export const lastWhy = (today: RackRunToday): RackRunLesson | null => today.mistakes.at(-1)?.why ?? null;
