import { nearestSize, pack, usedRows } from "./board.ts";
import {
  HOME_GRID,
  HOME_MAX_TILES,
  sizeOf,
  WIDGETS,
  type HomeBoard,
  type HostWidgetKey,
  type LayoutTile,
  type WidgetDef,
} from "./widgets.ts";

/**
 * The host's widgets as tiles, top to bottom in `keys` order from row 0. Two half-width tiles in a
 * row share it; a half-width tile with no partner takes its full-width size, so the rows have no
 * holes. Ids are the widget keys, with a suffix when `taken` already has one.
 */
export function hostTiles(keys: readonly HostWidgetKey[], taken: ReadonlySet<string> = new Set()): LayoutTile[] {
  const cols = HOME_GRID.cols;
  const unique = [...new Set(keys)];
  const ids = new Set(taken);
  const idFor = (key: HostWidgetKey) => {
    let id: string = key;
    for (let n = 2; ids.has(id); n++) id = `${key}-${n}`;
    ids.add(id);
    return id;
  };
  const defaultOf = (key: HostWidgetKey | undefined) => (key ? sizeOf(WIDGETS[key].defaultSize) : null);
  const tile = (key: HostWidgetKey, size: { w: number; h: number }): LayoutTile => ({
    id: idFor(key),
    widget: key,
    x: 0,
    y: 0,
    ...size,
    options: {},
  });
  const sized: LayoutTile[] = [];
  for (let index = 0; index < unique.length; index++) {
    const key = unique[index]!;
    const size = defaultOf(key)!;
    const next = defaultOf(unique[index + 1]);
    if (size.w * 2 === cols && next && next.w === size.w && next.h === size.h) {
      sized.push(tile(key, size), tile(unique[index + 1]!, next));
      index++;
      continue;
    }
    const def: WidgetDef = WIDGETS[key];
    const wide = def.sizes.map(sizeOf).filter((s) => s.w === cols);
    sized.push(tile(key, wide.length > 0 ? nearestSize(wide, { w: cols, h: size.h }) : size));
  }
  return pack(sized, cols);
}

/**
 * The board with the host's switched-on widgets it hasn't seen yet put on top, the way Space's
 * widgets sat above the Plaza board before they shared it, and every saved tile moved down below
 * them. Nothing saved is ever dropped: when the result would pass the row or tile limit, host tiles
 * are left out from the end until it fits. A pure read: the board is only stored when the person
 * saves it, and running it again on its own result changes nothing.
 *
 * `enabled` is the host's switched-on widgets in its own order. The default Home for someone with
 * no saved layout is `withHostTiles(DEFAULT_HOME, enabled)`.
 */
export function withHostTiles(board: HomeBoard, enabled: readonly HostWidgetKey[]): HomeBoard {
  const seen = new Set<string>([...(board.seen_hosts ?? []), ...board.tiles.map((t) => t.widget)]);
  const missing = enabled.filter((key) => !seen.has(key));
  const taken = new Set(board.tiles.map((t) => t.id));
  for (let n = missing.length; n > 0; n--) {
    const top = hostTiles(missing.slice(0, n), taken);
    const below = usedRows(top);
    const tiles = [...top, ...board.tiles.map((t) => ({ ...t, y: t.y + below }))];
    if (tiles.length <= HOME_MAX_TILES && usedRows(tiles) <= HOME_GRID.rows) return { ...board, tiles };
  }
  return board;
}

/**
 * `seen_hosts` for a board the person saves on a host that offers `offered`: what it had seen
 * before plus everything offered now, so a host widget they took off stays off.
 */
export function seenAfterSave(
  board: Pick<HomeBoard, "seen_hosts">,
  offered: readonly HostWidgetKey[],
): HostWidgetKey[] {
  return [...new Set([...(board.seen_hosts ?? []), ...offered])];
}
