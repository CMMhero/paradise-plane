/** The motion of a part being carried to a bin. Pure, so it can be tested; `use-drag-to-bin.tsx` draws it. */

export type Point = { x: number; y: number };
export type Box = { left: number; top: number; right: number; bottom: number };

/** `held` follows the pointer, `settling` sits over a bin while the server checks, `in` drops, `home` springs back. */
export type FlightMode = "held" | "settling" | "in" | "home";
export type Flight = {
  mode: FlightMode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tilt: number;
  vTilt: number;
  scale: number;
  vScale: number;
  /** Seconds in the current mode. */
  age: number;
};

export const newFlight = (at: Point): Flight => ({
  mode: "held",
  ...at,
  vx: 0,
  vy: 0,
  tilt: 0,
  vTilt: 0,
  scale: 1,
  vScale: 0,
  age: 0,
});

/** Stiffness and damping ratio per mode. Held is firm with a hint of lag, which reads as weight; home overshoots once. */
const PULL: Record<FlightMode, readonly [omega: number, zeta: number]> = {
  held: [46, 1],
  settling: [22, 0.8],
  in: [26, 0.9],
  home: [17, 0.72],
};
const SCALE: Record<FlightMode, number> = { held: 1.12, settling: 0.82, in: 0.5, home: 1 };
const MAX_TILT = 13;
const STEP = 1 / 240;

const spring = (value: number, velocity: number, target: number, omega: number, zeta: number, dt: number) => {
  const next = velocity + (omega * omega * (target - value) - 2 * zeta * omega * velocity) * dt;
  return [value + next * dt, next] as const;
};

/** Moves a flight on by `dt` seconds towards `target`, in fixed small steps so 30 and 120 fps feel the same. */
export function stepFlight(flight: Flight, target: Point, dt: number): void {
  const [omega, zeta] = PULL[flight.mode];
  const time = Math.min(dt, 0.05);
  flight.age += time;
  const steps = Math.max(1, Math.round(time / STEP));
  const h = time / steps;
  for (let i = 0; i < steps; i++) {
    [flight.x, flight.vx] = spring(flight.x, flight.vx, target.x, omega, zeta, h);
    [flight.y, flight.vy] = spring(flight.y, flight.vy, target.y, omega, zeta, h);
    // It hangs from the finger: moving right swings the bottom left. Loose spring, so it rocks to a stop.
    const lean =
      flight.mode === "held" || flight.mode === "home" ? Math.max(-MAX_TILT, Math.min(MAX_TILT, flight.vx * 0.014)) : 0;
    [flight.tilt, flight.vTilt] = spring(flight.tilt, flight.vTilt, lean, 15, 0.42, h);
    [flight.scale, flight.vScale] = spring(flight.scale, flight.vScale, SCALE[flight.mode], 20, 0.7, h);
  }
}

/** A flight home is done once it is close and slow; a drop after a short fall. */
export const landed = (flight: Flight, target: Point): boolean =>
  flight.mode === "in"
    ? flight.age > 0.16
    : flight.mode === "home" &&
      ((Math.hypot(flight.x - target.x, flight.y - target.y) < 1.5 && Math.hypot(flight.vx, flight.vy) < 40) ||
        flight.age > 0.9);

const inside = (p: Point, box: Box, slack: number) =>
  p.x >= box.left - slack && p.x <= box.right + slack && p.y >= box.top - slack && p.y <= box.bottom + slack;
const middle = (box: Box): Point => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });

/** The bin under the pointer, else under the part itself (it floats above a finger), else null. */
export function binUnder(bins: Iterable<readonly [string, Box]>, pointer: Point, part: Point): string | null {
  const all = [...bins];
  for (const [point, slack] of [
    [pointer, 0],
    [part, 0],
    [pointer, 10],
  ] as const) {
    let best: string | null = null;
    let nearest = Infinity;
    for (const [key, box] of all) {
      if (!inside(point, box, slack)) continue;
      const mid = middle(box);
      const distance = Math.hypot(point.x - mid.x, point.y - mid.y);
      if (distance < nearest) [best, nearest] = [key, distance];
    }
    if (best) return best;
  }
  return null;
}

const EDGE = 64;
/** Pixels a second to scroll: only near an edge, and only towards a bin that is out of sight there. */
export function scrollSpeed(y: number, view: { top: number; bottom: number }, bins: readonly Box[]): number {
  if (y > view.bottom - EDGE && bins.some((box) => box.bottom > view.bottom)) {
    return Math.min(1, (y - view.bottom + EDGE) / EDGE) * 700;
  }
  if (y < view.top + EDGE && bins.some((box) => box.top < view.top)) {
    return -Math.min(1, (view.top + EDGE - y) / EDGE) * 700;
  }
  return 0;
}
