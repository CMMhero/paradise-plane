/**
 * How the look editor lays itself out in the room it has (the side panel, the phone sheet, a phone
 * on its side, the full screen studio): `stack` pins the preview on top, `side` puts it on the left,
 * `wide` also stands the categories beside the parts.
 */
export type StudioLayout = "stack" | "side" | "wide";

export function studioLayout(width: number, height: number): StudioLayout {
  if (width >= 960 && height >= 480) return "wide";
  if (width >= 700 || (width >= 420 && width > height * 1.1)) return "side";
  return "stack";
}

/**
 * The pinned preview's height in `stack`, of the box between the header and the save bar (so 35 to 40%
 * of a phone's screen): open at the top of the list, and as far as scrolling shrinks it.
 */
export function previewHeights(height: number): { open: number; shut: number } {
  if (height < 440) return { open: Math.round(Math.max(104, height * 0.4)), shut: 96 };
  const open = Math.round(Math.min(400, height * 0.45));
  return { open, shut: Math.max(124, Math.round(open * 0.6)) };
}
