import {
  facingOfStep,
  MAX_INPUTS_PER_MESSAGE,
  MAX_STEP_MS,
  MAX_STEPS_PER_INPUT,
  quantiseDirection,
  replay,
  stepMotion,
  type LobbyFacing,
  type LobbyInput,
  type LobbyRoomDef,
  type MotionStep,
  type Point,
} from "@plaza/contracts";

/**
 * Your own character, predicted. Every frame walks what you press with the server's own
 * `stepMotion` and shows it at once. What you pressed is also gathered into numbered inputs and
 * sent; the server walks them in real time and reports its position with the last input it
 * finished (`acknowledge`). The prediction is then rebuilt from the server's position plus the
 * inputs it has not confirmed yet, so it only moves if the server walked something differently.
 * Any such difference becomes a visual offset that fades out instead of a jump.
 *
 * A person's tabs share one walker and one numbering on the server: a tab that hears of inputs it
 * never sent numbers its own after them, or they would be taken for old ones and dropped.
 */

/** A correction larger than this (a seat, a door, a long stall gone wrong) is shown at once. */
export const SNAP_ERROR = 160;
/** A correction halves every this many milliseconds. */
const CORRECTION_HALF_LIFE_MS = 90;
/** Each message repeats this many inputs already sent and not confirmed, in case one was lost. */
const RESEND = 2;
/** Inputs sent and not confirmed this long go again even if nothing new was pressed: the last one may be lost. */
const RETRY_MS = 1_200;
/** Inputs kept unconfirmed at most (ten seconds at the send rate); older ones are given up. */
const MAX_PENDING = 100;

export type Intent = { dx: number; dy: number } | { tx: number; ty: number } | null;

type Pending = { seq: number; steps: MotionStep[]; sentAt: number | null };

export type Predictor = {
  room: LobbyRoomDef;
  /** The server's last reported position; `skip` ms of the first pending input are already in it. */
  base: Point;
  skip: number;
  pending: Pending[];
  /** The newest report applied, as (ack, partial): an older one arriving late is ignored. */
  acked: number;
  ackedPartial: number;
  /** Steps of the input being gathered, not yet numbered. */
  open: MotionStep[];
  seq: number;
  /** When unconfirmed inputs last went out. */
  lastSentAt: number;
  /** Where you are, predicted. */
  pos: Point;
  /** The fading visual correction: drawn at `pos + offset`. */
  offset: Point;
  facing: LobbyFacing;
  /** Fractions of a millisecond not yet walked, so steps are whole milliseconds on both sides. */
  carry: number;
  /** The last frame walked. */
  moving: boolean;
};

export function createPredictor(room: LobbyRoomDef, pos: Point, facing: LobbyFacing, seq = 0): Predictor {
  return {
    room,
    base: { ...pos },
    skip: 0,
    pending: [],
    acked: seq,
    ackedPartial: 0,
    open: [],
    seq,
    lastSentAt: 0,
    pos: { ...pos },
    offset: { x: 0, y: 0 },
    facing,
    carry: 0,
    moving: false,
  };
}

const sameWay = (a: MotionStep, b: MotionStep) =>
  "tx" in a ? "tx" in b && a.tx === b.tx && a.ty === b.ty : "dx" in b && a.dx === b.dx && a.dy === b.dy;

function record(p: Predictor, step: MotionStep) {
  const last = p.open.at(-1);
  if (last && sameWay(last, step) && last.ms + step.ms <= MAX_STEP_MS) {
    p.open[p.open.length - 1] = { ...last, ms: last.ms + step.ms };
    return;
  }
  if (p.open.length >= MAX_STEPS_PER_INPUT) seal(p);
  p.open.push(step);
}

/** One frame: walk `intent` for `dtMs` and remember it for the server. */
export function predict(p: Predictor, intent: Intent, dtMs: number): void {
  const total = dtMs + p.carry;
  let ms = Math.floor(total);
  p.carry = intent ? total - ms : 0;
  p.moving = false;
  if (!intent || ms <= 0) return;
  while (ms > 0) {
    const part = Math.min(ms, MAX_STEP_MS);
    ms -= part;
    const step: MotionStep =
      "tx" in intent
        ? { ms: part, tx: intent.tx, ty: intent.ty }
        : { ms: part, dx: quantiseDirection(intent.dx), dy: quantiseDirection(intent.dy) };
    const next = stepMotion(p.room, p.pos, step);
    // A step that goes nowhere (into a wall, or already there) goes nowhere on the server too.
    if (next.x === p.pos.x && next.y === p.pos.y) continue;
    p.facing = facingOfStep(p.pos, next) ?? p.facing;
    p.pos = next;
    p.moving = true;
    record(p, step);
  }
}

/** Closes the input being gathered, numbering it. */
export function seal(p: Predictor): void {
  if (p.open.length === 0) return;
  p.seq += 1;
  p.pending.push({ seq: p.seq, steps: p.open, sentAt: null });
  p.open = [];
  if (p.pending.length > MAX_PENDING) p.pending.splice(0, p.pending.length - MAX_PENDING);
}

/** What to send now: every input not sent yet, plus the last few sent and unconfirmed. Marks them sent. */
export function outbox(p: Predictor, now: number): LobbyInput[] {
  const fresh = p.pending.filter((input) => input.sentAt === null);
  if (fresh.length === 0) {
    if (p.pending.length === 0 || now - p.lastSentAt < RETRY_MS) return [];
    p.lastSentAt = now;
    return p.pending.slice(0, MAX_INPUTS_PER_MESSAGE).map(({ seq, steps }) => ({ seq, steps }));
  }
  p.lastSentAt = now;
  const firstFresh = p.pending.indexOf(fresh[0]!);
  const again = p.pending.slice(Math.max(0, firstFresh - RESEND), firstFresh);
  const out = [...again, ...fresh].slice(0, MAX_INPUTS_PER_MESSAGE);
  for (const input of out) input.sentAt ??= now;
  return out.map(({ seq, steps }) => ({ seq, steps }));
}

/** Sending failed (the socket was closed): send these again later. */
export function unsend(p: Predictor, inputs: readonly LobbyInput[]): void {
  const seqs = new Set(inputs.map((input) => input.seq));
  for (const input of p.pending) if (seqs.has(input.seq)) input.sentAt = null;
}

/**
 * The server stands you at `server` having walked every input up to `ack` and `partialMs` of the
 * next. Rebuilds the prediction from there and turns any jump into a fading offset.
 */
export function acknowledge(p: Predictor, server: Point, ack: number, partialMs = 0): void {
  if (ack < p.acked || (ack === p.acked && partialMs < p.ackedPartial)) return;
  p.acked = ack;
  p.ackedPartial = partialMs;
  p.pending = p.pending.filter((input) => input.seq > ack);
  p.seq = Math.max(p.seq, ack);
  p.base = { x: server.x, y: server.y };
  p.skip = p.pending[0]?.seq === ack + 1 ? partialMs : 0;
  const next = replay(p.room, p.base, [...p.pending, { steps: p.open }], p.skip);
  const offset = { x: p.offset.x + p.pos.x - next.x, y: p.offset.y + p.pos.y - next.y };
  p.offset = Math.hypot(offset.x, offset.y) > SNAP_ERROR ? { x: 0, y: 0 } : offset;
  p.pos = next;
}

/** A fresh subscription: the server put you at `server`, having walked up to `ack`. Everything later is sent again. */
export function rejoin(p: Predictor, server: Point, ack: number): void {
  p.seq = Math.max(p.seq, ack);
  // A new server walker: its numbering starts from `ack`, whatever came before.
  p.acked = ack;
  p.ackedPartial = 0;
  for (const input of p.pending) input.sentAt = null;
  acknowledge(p, server, ack, 0);
}

/** Where to draw you this frame; fades the correction by `dtMs`. */
export function shownAt(p: Predictor, dtMs: number): Point {
  const k = 0.5 ** (Math.max(0, dtMs) / CORRECTION_HALF_LIFE_MS);
  p.offset = Math.hypot(p.offset.x, p.offset.y) * k < 0.05 ? { x: 0, y: 0 } : { x: p.offset.x * k, y: p.offset.y * k };
  return { x: p.pos.x + p.offset.x, y: p.pos.y + p.offset.y };
}

/** How long the oldest sent input has waited for the server, or 0. */
export function waitingMs(p: Predictor, now: number): number {
  const oldest = p.pending.find((input) => input.sentAt !== null);
  return oldest?.sentAt != null ? now - oldest.sentAt : 0;
}
