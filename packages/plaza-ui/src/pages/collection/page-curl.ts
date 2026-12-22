/**
 * The geometry of a page turned from its corner. The free corner of the page is lifted and carried over the
 * spine; the paper folds along the perpendicular bisector of where the corner was and where it is now (the
 * crease). The part of the page on the corner's side of the crease (the flap) is reflected across it, so the
 * reader sees the back of the paper there; the rest stays flat.
 *
 * Coordinates are px in the turning page's own box, origin top-left, `w` x `h`. The math runs in a normalised
 * frame where the spine is x = 0, the free edge x = w and the corner starts at (w, h); a left page (spine on its
 * right) and a top-corner turn are mirror images of it. Every call writes into a preallocated `CurlFrame`, so a
 * frame of animation allocates nothing but the CSS strings.
 */

/** Which page turns: the right page of a spread (forward), the left one (back), or a narrow hub's one page. */
export type CurlSide = "right" | "left" | "single";

/** A convex polygon of up to 5 points (a rectangle cut by one line), as x0, y0, x1, y1, ... */
export type Polygon = { points: Float64Array; count: number };

export type CurlFrame = {
  /** The flat part of the turning page, in its box. */
  front: Polygon;
  /** The part folded over (where it was before folding), in the page box: the revealed page under it. */
  flap: Polygon;
  /** The flap on the back face, in the back face's own box (the back page laid out readable, `w` x `h`). */
  back: Polygon;
  /** CSS `matrix(a, b, c, d, e, f)` that carries the back face (origin top-left) onto the folded flap. */
  matrix: Float64Array;
  /** A point on the crease and its unit normal toward the flat part, in the page box. */
  creaseX: number;
  creaseY: number;
  normalX: number;
  normalY: number;
  /** The crease in the back face's box: a point, and the unit direction into the flap. */
  backX: number;
  backY: number;
  backNormalX: number;
  backNormalY: number;
  /** The normalised corner after the paper's constraints: x = w at rest, -w turned over. */
  cornerX: number;
  cornerY: number;
};

const polygon = (): Polygon => ({ points: new Float64Array(10), count: 0 });

export function createCurlFrame(): CurlFrame {
  return {
    front: polygon(),
    flap: polygon(),
    back: polygon(),
    matrix: new Float64Array([1, 0, 0, 1, 0, 0]),
    creaseX: 0,
    creaseY: 0,
    normalX: 1,
    normalY: 0,
    backX: 0,
    backY: 0,
    backNormalX: -1,
    backNormalY: 0,
    cornerX: 0,
    cornerY: 0,
  };
}

/** Progress (0 resting, 1 over) of a page whose corner is at normalised x `cornerX`. */
export const progressOfCorner = (cornerX: number, w: number) =>
  w <= 0 ? 0 : Math.min(1, Math.max(0, (w - cornerX) / (2 * w)));

/** The normalised corner x at progress `p`: carried straight across, so a finger on the corner stays on it. */
export const cornerXAt = (p: number, w: number) => w * (1 - 2 * p);

/** The normalised corner y at progress `p` for an automatic turn: lifted by `lift` x h at the middle of the turn. */
export const cornerYAt = (p: number, h: number, lift: number) =>
  h - lift * h * Math.sin(Math.PI * Math.min(1, Math.max(0, p)));

// The rectangle's corners, walked once around, reused by every cut.
const box = new Float64Array(8);

/** Keeps the part of the `w` x `h` box where `(P - point) . normal >= 0` (or `< 0` when `flip`) in `out`. */
function cutBox(out: Polygon, w: number, h: number, px: number, py: number, nx: number, ny: number, flip: boolean) {
  box[0] = 0;
  box[1] = 0;
  box[2] = w;
  box[3] = 0;
  box[4] = w;
  box[5] = h;
  box[6] = 0;
  box[7] = h;
  const sign = flip ? -1 : 1;
  let count = 0;
  for (let i = 0; i < 4; i++) {
    const ax = box[i * 2]!;
    const ay = box[i * 2 + 1]!;
    const j = (i + 1) % 4;
    const bx = box[j * 2]!;
    const by = box[j * 2 + 1]!;
    const da = sign * ((ax - px) * nx + (ay - py) * ny);
    const db = sign * ((bx - px) * nx + (by - py) * ny);
    if (da >= 0) {
      out.points[count * 2] = ax;
      out.points[count * 2 + 1] = ay;
      count++;
    }
    if (da >= 0 !== db >= 0 && count < 5) {
      const s = da / (da - db);
      out.points[count * 2] = ax + (bx - ax) * s;
      out.points[count * 2 + 1] = ay + (by - ay) * s;
      count++;
    }
  }
  out.count = count;
}

/**
 * Folds the page with its free corner at normalised (`cornerX`, `cornerY`). The corner is held where real paper
 * lets it go: no further from the spine's foot than the page is wide, never below the page's edge, never more than
 * one page past the spine.
 */
export function solveCurl(
  frame: CurlFrame,
  cornerX: number,
  cornerY: number,
  w: number,
  h: number,
  side: CurlSide,
  top: boolean,
): CurlFrame {
  const width = Math.max(1, w);
  const height = Math.max(1, h);
  let cx = Math.min(width, Math.max(-width, Number.isFinite(cornerX) ? cornerX : width));
  let cy = Math.min(height, Math.max(0, Number.isFinite(cornerY) ? cornerY : height));
  // The bottom edge does not stretch: the corner stays within `w` of the spine's foot (0, h).
  const reach = Math.hypot(cx, cy - height);
  if (reach > width) {
    cx = (cx / reach) * width;
    cy = height + ((cy - height) / reach) * width;
  }
  frame.cornerX = cx;
  frame.cornerY = cy;

  const dx = cx - width;
  const dy = cy - height;
  const length = Math.hypot(dx, dy);
  const mirrorX = side === "left";
  if (length < 0.01) {
    // At rest: nothing folded.
    cutBox(frame.front, width, height, 0, 0, 0, 0, false);
    frame.flap.count = 0;
    frame.back.count = 0;
    frame.matrix.set([1, 0, 0, 1, 0, 0]);
    frame.creaseX = mirrorX ? 0 : width;
    frame.creaseY = height;
    frame.normalX = mirrorX ? 1 : -1;
    frame.normalY = 0;
    frame.backX = width - frame.creaseX;
    frame.backY = height;
    frame.backNormalX = -frame.normalX;
    frame.backNormalY = 0;
    return frame;
  }
  // The crease in the normalised frame: through the midpoint, normal pointing from the old corner to the new
  // (toward the spine: the flat part).
  let mx = (width + cx) / 2;
  let my = (height + cy) / 2;
  let nx = dx / length;
  let ny = dy / length;
  // Back into the page's box.
  if (mirrorX) {
    mx = width - mx;
    nx = -nx;
  }
  if (top) {
    my = height - my;
    ny = -ny;
  }
  frame.creaseX = mx;
  frame.creaseY = my;
  frame.normalX = nx;
  frame.normalY = ny;

  cutBox(frame.front, width, height, mx, my, nx, ny, false);
  cutBox(frame.flap, width, height, mx, my, nx, ny, true);
  // The back face lies readable where the page lands, the page mirrored across its spine: a point (x, y) of the
  // paper is (w - x, y) on the back face, for either side. So the flap on the back face is the flap mirrored.
  const back = frame.back;
  back.count = frame.flap.count;
  for (let i = 0; i < back.count; i++) {
    back.points[i * 2] = width - frame.flap.points[i * 2]!;
    back.points[i * 2 + 1] = frame.flap.points[i * 2 + 1]!;
  }
  // Back face -> screen: mirror (u, v) -> (w - u, v), then reflect across the crease.
  const k = mx * nx + my * ny;
  const xx = 1 - 2 * nx * nx;
  const xy = -2 * nx * ny;
  const yy = 1 - 2 * ny * ny;
  const m = frame.matrix;
  m[0] = -xx;
  m[1] = -xy;
  m[2] = xy;
  m[3] = yy;
  m[4] = width * xx + 2 * k * nx;
  m[5] = width * xy + 2 * k * ny;
  frame.backX = width - mx;
  frame.backY = my;
  frame.backNormalX = nx;
  frame.backNormalY = -ny;
  return frame;
}

/** `polygon(...)` for `clip-path`; an empty one hides the element. */
export function polygonCss(shape: Polygon): string {
  if (shape.count < 3) return "polygon(0px 0px, 0px 0px, 0px 0px)";
  let css = "polygon(";
  for (let i = 0; i < shape.count; i++) {
    if (i) css += ", ";
    css += `${shape.points[i * 2]!.toFixed(2)}px ${shape.points[i * 2 + 1]!.toFixed(2)}px`;
  }
  return `${css})`;
}

export const matrixCss = (m: Float64Array) =>
  `matrix(${m[0]!.toFixed(5)}, ${m[1]!.toFixed(5)}, ${m[2]!.toFixed(5)}, ${m[3]!.toFixed(5)}, ${m[4]!.toFixed(2)}, ${m[5]!.toFixed(2)})`;

/**
 * The transform that lays a band (a tall strip, origin top-left, its own height centred on the crease) along the
 * crease, its width running off in the direction (`nx`, `ny`).
 */
export const bandCss = (x: number, y: number, nx: number, ny: number) =>
  `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${Math.atan2(ny, nx).toFixed(4)}rad) translateY(-50%)`;

/** Area of a polygon (shoelace), for tests and for skipping a sliver too thin to see. */
export function polygonArea(shape: Polygon): number {
  let area = 0;
  for (let i = 0; i < shape.count; i++) {
    const j = (i + 1) % shape.count;
    area += shape.points[i * 2]! * shape.points[j * 2 + 1]! - shape.points[j * 2]! * shape.points[i * 2 + 1]!;
  }
  return Math.abs(area) / 2;
}

/** Applies a 2D CSS matrix to a point. */
export function applyMatrix(m: Float64Array, x: number, y: number): [number, number] {
  return [m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!];
}
