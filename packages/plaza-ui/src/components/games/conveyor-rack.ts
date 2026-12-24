/**
 * Which pipe lies in which lane of the conveyor, front first. Placed pipes leave, the rest keep their
 * lane and close up, and the next pipes in line go to the lane with the most room.
 */
export function fillRack(
  racked: readonly (readonly string[])[],
  waiting: readonly string[],
  lanes: number,
  perLane: number,
): string[][] {
  const left = new Set(waiting);
  const next = Array.from({ length: lanes }, (_, lane) => (racked[lane] ?? []).filter((id) => left.has(id)));
  const inRack = new Set(next.flat());
  for (const id of waiting) {
    if (inRack.has(id)) continue;
    const shortest = next.reduce((best, lane) => (lane.length < best.length ? lane : best));
    if (shortest.length >= perLane) break;
    shortest.push(id);
  }
  return next;
}
