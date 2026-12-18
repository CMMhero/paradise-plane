/**
 * Sambung Pipa's grid rules, shared so the browser shows the same water the server scores.
 *
 * A tile is a bitmask of its openings: N=1, E=2, S=4, W=8. Cells are numbered row by row.
 * The tank sits left of `tankRow` and pours into column 0 through its west side; the valve sits
 * right of `valveRow` and takes water from the last column through its east side.
 */
export const Side = { N: 1, E: 2, S: 4, W: 8 } as const;
const { N, E, S, W } = Side;

export type PipeGrid = {
  size: number;
  tankRow: number;
  valveRow: number;
  tiles: readonly number[];
};

/** A quarter turn clockwise, `turns` times. N becomes E, E becomes S, and so on. */
export function rotate(mask: number, turns = 1): number {
  let out = mask;
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) out = ((out << 1) | (out >> 3)) & 15;
  return out;
}

/** Each tap turns that tile a quarter turn clockwise. */
export function applyTaps(tiles: readonly number[], taps: readonly number[]): number[] {
  const out = [...tiles];
  for (const cell of taps) out[cell] = rotate(out[cell]!);
  return out;
}

const STEPS = [
  { side: N, opposite: S, dr: -1, dc: 0 },
  { side: E, opposite: W, dr: 0, dc: 1 },
  { side: S, opposite: N, dr: 1, dc: 0 },
  { side: W, opposite: E, dr: 0, dc: -1 },
] as const;

/** Which tiles hold water, and whether it reaches the valve. Two tiles join only when both open toward each other. */
export function flow({ size, tankRow, valveRow, tiles }: PipeGrid): { filled: boolean[]; connected: boolean } {
  const filled = tiles.map(() => false);
  const start = tankRow * size;
  if (!(tiles[start]! & W)) return { filled, connected: false };
  filled[start] = true;
  const queue = [start];
  while (queue.length > 0) {
    const cell = queue.pop()!;
    const row = Math.floor(cell / size);
    const col = cell % size;
    for (const { side, opposite, dr, dc } of STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const next = r * size + c;
      if (filled[next] || !(tiles[cell]! & side) || !(tiles[next]! & opposite)) continue;
      filled[next] = true;
      queue.push(next);
    }
  }
  const end = valveRow * size + size - 1;
  return { filled, connected: filled[end]! && (tiles[end]! & E) !== 0 };
}
