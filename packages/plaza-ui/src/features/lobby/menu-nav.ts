/**
 * Arrow keys in the lobby's menus (lobby-menu.tsx), for lists and grids alike: they go by where the
 * rows lie on screen, not by their order. Pure, so it is tested without a browser.
 */

type Box = { left: number; top: number; width: number; height: number };

const midX = (box: Box) => box.left + box.width / 2;
const midY = (box: Box) => box.top + box.height / 2;

/**
 * The row `key` goes to from row `at` (-1: from the search box above them), or null when the key is
 * not a move. Up and Down take the nearest row on the next line and wrap round; Left and Right stay
 * on the line and do nothing at its ends.
 */
export function nextRow(boxes: readonly Box[], at: number, key: string): number | null {
  const count = boxes.length;
  if (count === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key !== "ArrowUp" && key !== "ArrowDown" && key !== "ArrowLeft" && key !== "ArrowRight") return null;
  const down = key === "ArrowDown" || key === "ArrowRight";
  const from = boxes[at];
  if (!from) return down ? 0 : count - 1;

  if (key === "ArrowLeft" || key === "ArrowRight") {
    const side = at + (down ? 1 : -1);
    const box = boxes[side];
    return box && Math.abs(midY(box) - midY(from)) < from.height / 2 && midX(box) !== midX(from) ? side : at;
  }

  // The next line is the nearest one in that direction; on it, the row closest to straight above or below.
  const sign = down ? 1 : -1;
  const ahead = boxes
    .map((box, index) => ({ index, dy: (midY(box) - midY(from)) * sign, dx: Math.abs(midX(box) - midX(from)) }))
    .filter((one) => one.dy > from.height / 2);
  if (ahead.length === 0) return down ? 0 : count - 1;
  const line = Math.min(...ahead.map((one) => one.dy));
  return ahead.filter((one) => one.dy < line + from.height / 2).sort((a, b) => a.dx - b.dx)[0]!.index;
}
