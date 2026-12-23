import { hash, rgba, shade, sheen, stamp, type Paint } from "./room-art-kit";

/**
 * Still pieces taken from photos and CCTV grabs of the real office (v2.35 second art pass): the
 * lobby's floating stair and security desk, the parking basement's motorbike rows, parked cars,
 * painted bays and hazard stripes, the warehouse's green aisles, crate racks, pipe stacks and
 * wrapped bundles, the roof terrace's crazy paving, red chairs and deck, and the open-plan office's
 * desk runs, slat dividers, blue bins, glass partitions and patterned carpet.
 *
 * All of it is painted into the cached room layer. Items that repeat (motorbikes, cars, terrace
 * chairs) go through `stamp`, so a row of them costs one small sprite and a copy per item.
 */

const STEEL = "#b5bcc1";
const STEEL_DARK = "#5f6870";
const YELLOW = "#e9b824";
const INK = "#22252a";

// ---------------------------------------------------------------------------------------------
// Ground-floor lobby
// ---------------------------------------------------------------------------------------------

/**
 * The floating stair: black treads cantilevered from a white wall on the left, climbing away from
 * the viewer, each with the floor showing under it, and a steel handrail on posts with glass panels
 * down the open side. `x, bottom` is the near corner of the lowest tread.
 */
export function floatingStair(p: Paint, x: number, bottom: number, w: number, steps: number, rise = 26) {
  const top = bottom - steps * rise;
  // The wall the treads come out of, and the landing slab at the top.
  p.box(x - 14, top - 30, 16, bottom - top + 34, { h: ["#d9d4c9", "#f7f5f0"] }, 3);
  p.box(x - 14, top - 34, w + 22, 26, { v: ["#f4f1ea", "#d8d2c6"] }, 4, 3);
  p.rect(x - 12, top - 10, w + 18, 2, "rgba(40,30,20,0.25)");
  // Treads, far first: a shadow on the floor under each, the slab, its lit top edge.
  for (let i = steps - 1; i >= 0; i--) {
    const ty = bottom - (i + 1) * rise;
    p.contact(x + w / 2 + 6, ty + 22 + i * 1.5, w * 0.5, 4, 0.2);
    // The tread's top face, then its thick black front edge.
    p.box(x, ty, w, 9, { v: ["#55595f", "#3a3d42"] }, [3, 3, 0, 0]);
    p.box(x, ty + 8, w, 7, { v: ["#1c1e22", "#0c0d0f"] }, [0, 0, 2.5, 2.5]);
    p.rect(x + 2, ty + 0.6, w - 4, 1.2, "rgba(255,255,255,0.28)");
  }
  if (!p.rich) return;
  // Glass panels and the steel posts and rail along the open side.
  const railX = x + w + 4;
  p.box(railX - 3, top - 20, 6, bottom - top + 8, "rgba(190,225,240,0.28)", 2);
  for (let i = 0; i <= steps; i += 2) {
    const py = bottom - i * rise;
    p.box(railX - 1.5, py - 44, 3, 40, { h: ["#8d959c", "#eef1f3", "#9aa3ab"] }, 1.5);
  }
  p.stroke("#dfe3e6", 3, (c) => {
    c.moveTo(railX, bottom - 44);
    c.lineTo(railX, top - 40);
  });
  p.stroke("rgba(60,70,80,0.45)", 1, (c) => {
    c.moveTo(railX + 1.6, bottom - 43);
    c.lineTo(railX + 1.6, top - 39);
  });
}

/** The security desk by the gates: a dark counter, a grid of CCTV screens, a phone, a log book. */
export function securityDesk(p: Paint, x: number, y: number, w: number) {
  p.contact(x + w / 2, y + 58, w * 0.55, 9, 0.3);
  // The guard's chair behind.
  p.box(x + w / 2 - 12, y - 18, 24, 18, { v: ["#3a3f46", "#22262c"] }, 6);
  p.box(x, y, w, 26, { v: ["#3a3f46", "#23272c"] }, 4, 3);
  p.rect(x + 3, y + 1, w - 6, 1.2, "rgba(255,255,255,0.22)");
  p.box(x - 2, y + 22, w + 4, 34, { v: ["#cfcac0", "#aea89c", "#958f84"] }, [2, 2, 4, 4]);
  p.rect(x + 4, y + 30, w - 8, 3, "#2f6fb5");
  // Four small CCTV screens on a stand, then the phone and an open log book.
  for (let i = 0; i < 4; i++) {
    const sx = x + 8 + (i % 2) * 26;
    const sy = y - 26 + Math.floor(i / 2) * 18;
    p.box(sx, sy, 24, 16, "#15181e", 2);
    p.box(sx + 2, sy + 2, 20, 12, { v: ["#b9c2c8", "#7c878f"] }, 1);
    p.rect(sx + 4, sy + 9, 12, 1.5, "rgba(40,50,60,0.4)");
  }
  p.box(x + w - 44, y + 6, 16, 10, "#e9e4d8", 2);
  p.box(x + w - 42, y + 7, 6, 8, "#c9c1ad", 2);
  p.box(x + w - 24, y + 5, 18, 13, "#f4f1ea", 1);
  p.rect(x + w - 15.5, y + 5, 1, 13, "rgba(60,60,60,0.35)");
  p.glow(x + 34, y - 10, 50, "#cfe6ff", 0.2, 0.7);
}

/** A white trough planter of snake plants: stiff upright leaves with pale edges. */
export function snakePlanter(p: Paint, x: number, y: number, w: number) {
  p.contact(x + w / 2, y + 30, w * 0.55, 6, 0.3);
  if (p.rich)
    for (let i = 0, lx = x + 6; lx < x + w - 4; lx += 7, i++) {
      const h = 26 + hash(i, x) * 22;
      const lean = (hash(x, i) - 0.5) * 6;
      const colour = i % 3 === 0 ? "#3d7a43" : i % 3 === 1 ? "#4f8f4a" : "#2f6b3c";
      p.shape({ x: lx - 3, y: y - h, w: 7, h }, { h: ["#c9c76a", colour, colour, "#c9c76a"] }, (c) => {
        c.moveTo(lx - 3, y + 4);
        c.quadraticCurveTo(lx - 3 + lean / 2, y - h / 2, lx + lean, y - h);
        c.quadraticCurveTo(lx + 3 + lean / 2, y - h / 2, lx + 3.5, y + 4);
        c.closePath();
      });
    }
  p.box(x, y, w, 26, { v: ["#f6f4ef", "#dcd7cc", "#c6c0b3"] }, 4, 3);
  p.rect(x + 3, y + 1, w - 6, 1.4, "rgba(255,255,255,0.7)");
}

/** Navy speckled carpet, like the strip by the shoe rack at the office door. */
export function navyCarpet(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, { v: ["#2c3b5c", "#24314d"] }, 4);
  if (!p.rich) return;
  p.stroke("rgba(90,130,200,0.45)", 1.2, (c) => {
    for (let i = 0; i < (w * h) / 160; i++) {
      const sx = x + 2 + hash(i, 21) * (w - 6);
      const sy = y + 2 + hash(i, 22) * (h - 4);
      c.moveTo(sx, sy);
      c.lineTo(sx + 3, sy);
    }
  });
  p.grain(x, y, w, h, 0.25);
}

// ---------------------------------------------------------------------------------------------
// Parking basement
// ---------------------------------------------------------------------------------------------

/** A floor area painted blue with a yellow border line, like the reserved car bays. */
export function blueBay(p: Paint, x: number, y: number, w: number, h: number, dividers: readonly number[] = []) {
  p.rect(x, y, w, h, { v: ["#4a80b8", "#41729f"] });
  if (p.rich) {
    p.grain(x, y, w, h, 0.22);
    // Worn paint and tyre tracks where cars roll in.
    for (let i = 0; i < Math.floor(w / 60); i++)
      p.ellipse(x + 20 + hash(i, 51) * (w - 40), y + h * (0.3 + hash(i, 52) * 0.5), 26, 6, "rgba(30,40,50,0.12)");
  }
  for (const [bx, by, bw, bh] of [
    [x, y, w, 4],
    [x, y + h - 4, w, 4],
    [x, y, 4, h],
    [x + w - 4, y, 4, h],
  ] as const)
    p.rect(bx, by, bw, bh, YELLOW);
  for (const dx of dividers) p.rect(dx - 2, y, 4, h, YELLOW);
}

/** Yellow and black hazard stripes over a box: kerbs, column bases, the dock edge. */
export function hazard(p: Paint, x: number, y: number, w: number, h: number) {
  p.rect(x, y, w, h, YELLOW);
  if (!p.rich) return;
  p.clip(
    (c) => c.rect(x, y, w, h),
    () =>
      p.stroke(INK, Math.min(w, h, 14) * 0.5, (c) => {
        for (let d = -h; d < w + h; d += 14) {
          c.moveTo(x + d, y + h);
          c.lineTo(x + d + h, y);
        }
      }),
  );
}

/** A white painted arrow on the road, pointing `dir` (1 right, -1 left), with an optional left turn. */
export function roadArrow(p: Paint, x: number, y: number, dir: 1 | -1, turn = false) {
  const fill = "rgba(244,241,234,0.62)";
  const X = (v: number) => x + v * dir;
  p.shape({ x: Math.min(X(0), X(90)), y: y - 16, w: 90, h: 32 }, fill, (c) => {
    c.moveTo(X(0), y - 5);
    c.lineTo(X(60), y - 5);
    c.lineTo(X(60), y - 16);
    c.lineTo(X(90), y);
    c.lineTo(X(60), y + 16);
    c.lineTo(X(60), y + 5);
    c.lineTo(X(0), y + 5);
    c.closePath();
  });
  if (!turn) return;
  // A branch bending up off the shaft, like the turn arrows at the basement ramp.
  p.shape({ x: Math.min(X(6), X(46)), y: y - 60, w: 40, h: 56 }, fill, (c) => {
    c.moveTo(X(10), y - 5);
    c.lineTo(X(10), y - 40);
    c.lineTo(X(2), y - 40);
    c.lineTo(X(20), y - 60);
    c.lineTo(X(38), y - 40);
    c.lineTo(X(30), y - 40);
    c.lineTo(X(30), y - 5);
    c.closePath();
  });
}

/** The grey sliding gate, pushed open along the wall: a slatted leaf on a floor rail and wheels. */
export function slidingGate(p: Paint, x: number, y: number, w: number, h: number) {
  if (h > w) {
    // Along a side wall: seen from above, the leaf is a long strip with its slats across it.
    p.rect(x + w, y, 3, h, "#3a3f46");
    p.box(x, y, w, h, { h: ["#6b737a", "#9ba3aa", "#7f878e"] }, 2, 3);
    if (p.rich) for (let sy = y + 6; sy < y + h - 2; sy += 8) p.rect(x + 2, sy, w - 4, 2.4, "rgba(40,48,56,0.35)");
    for (const wy of [y + 10, y + h - 10]) p.ellipse(x + w, wy, 3, 3.5, "#2b2e33");
    return;
  }
  p.rect(x, y + h + 2, w, 3, "#3a3f46");
  p.box(x, y, w, h, { v: ["#9ba3aa", "#7f878e", "#6b737a"] }, 2, 3);
  if (p.rich) for (let sx = x + 6; sx < x + w - 2; sx += 8) p.rect(sx, y + 4, 2.4, h - 8, "rgba(40,48,56,0.35)");
  p.rect(x, y + 2, w, 3, "#b9c0c6");
  p.rect(x, y + h - 6, w, 3, "#b9c0c6");
  for (const wx of [x + 10, x + w - 10]) p.ellipse(wx, y + h + 2, 3.5, 3.5, "#2b2e33");
}

const SCOOTERS = ["#f4f6f8", "#1f2328", "#c8432f", "#2f6fb5", "#8d959c", "#2b2e33"] as const;
const HELMETS = ["#f4f6f8", "#1f2328", "#c8432f", "#e9b824", "#3c64b1"] as const;

/** One scooter, side-on, facing right, in a 52 by 40 box with its wheels on the box's floor. */
function scooter(p: Paint, ox: number, oy: number, body: string, helmet: string | null) {
  const g = oy + 38;
  p.contact(ox + 26, g, 24, 3.5, 0.32);
  for (const wx of [ox + 9, ox + 42]) {
    p.ellipse(wx, g - 7, 7, 7, "#1b1c1f");
    p.ellipse(wx, g - 7, 3.2, 3.2, { v: ["#d6dade", "#7d868e"] });
  }
  // Rear cowl and seat, the step-through floor, the front apron and the steering column.
  p.shape({ x: ox + 2, y: oy + 14, w: 30, h: 18 }, { v: [shade(body, 0.12), body, shade(body, -0.18)] }, (c) => {
    c.moveTo(ox + 2, g - 12);
    c.quadraticCurveTo(ox + 2, oy + 16, ox + 14, oy + 15);
    c.lineTo(ox + 30, oy + 17);
    c.lineTo(ox + 32, g - 10);
    c.closePath();
  });
  p.box(ox + 6, oy + 11, 24, 6, { v: ["#3a3d42", "#16181b"] }, 3);
  p.box(ox + 22, g - 12, 16, 4, "#2b2e33", 1.5);
  p.shape({ x: ox + 34, y: oy + 6, w: 14, h: 26 }, { h: [shade(body, -0.16), body, shade(body, 0.1)] }, (c) => {
    c.moveTo(ox + 34, g - 8);
    c.lineTo(ox + 38, oy + 8);
    c.quadraticCurveTo(ox + 44, oy + 6, ox + 48, oy + 12);
    c.lineTo(ox + 46, g - 10);
    c.closePath();
  });
  p.box(ox + 36, oy + 2, 4, 8, "#2b2e33", 1.5);
  p.box(ox + 30, oy + 1, 16, 3, "#2b2e33", 1.5);
  p.ellipse(ox + 47, oy + 13, 2.2, 2.6, "#fff6d8");
  // The number plate at the back.
  p.box(ox, g - 20, 6, 4, "#f4f1ea", 1);
  if (!helmet) return;
  p.ellipse(ox + 18, oy + 7, 8, 7, { v: [shade(helmet, 0.16), helmet, shade(helmet, -0.2)] });
  p.box(ox + 19, oy + 5, 7, 4, "#2b3a4a", 2);
}

/**
 * A row of parked scooters nose to the wall, side-on and overlapping like the basement rows. Six
 * paint jobs and five helmets give the row its mix; each pairing is one cached sprite.
 */
export function motorbikeRow(p: Paint, x: number, y: number, count: number, step = 46, seed = 0) {
  const zoom = 1.6;
  // Right to left, so each scooter's front shows over the tail of the one beside it.
  for (let i = count - 1; i >= 0; i--) {
    const body = SCOOTERS[Math.floor(hash(i + seed, 3) * SCOOTERS.length)]!;
    const h = hash(seed, i + 9);
    const helmet = h < 0.75 ? HELMETS[Math.floor(h * 6.6) % HELMETS.length]! : null;
    const bx = x + i * step;
    const by = y - 40 * zoom + (i % 2) * 6;
    stamp(
      p,
      `scooter-${body}-${helmet ?? "none"}`,
      bx,
      by,
      52,
      40,
      (q, ox, oy) => scooter(q, ox, oy, body, helmet),
      zoom,
    );
  }
}

/** A parked car, side-on, facing right, in a 150 by 58 box: an SUV body, glass, wheels. */
function car(p: Paint, ox: number, oy: number, colour: string) {
  const g = oy + 56;
  p.contact(ox + 75, g, 72, 5, 0.34);
  p.shape({ x: ox + 2, y: oy + 2, w: 146, h: 48 }, { v: [shade(colour, 0.12), colour, shade(colour, -0.2)] }, (c) => {
    c.moveTo(ox + 4, g - 10);
    c.lineTo(ox + 2, oy + 26);
    c.quadraticCurveTo(ox + 4, oy + 20, ox + 14, oy + 18);
    c.lineTo(ox + 32, oy + 4);
    c.quadraticCurveTo(ox + 36, oy + 2, ox + 44, oy + 2);
    c.lineTo(ox + 100, oy + 2);
    c.quadraticCurveTo(ox + 108, oy + 2, ox + 114, oy + 8);
    c.lineTo(ox + 126, oy + 20);
    c.quadraticCurveTo(ox + 146, oy + 22, ox + 148, oy + 32);
    c.lineTo(ox + 146, g - 10);
    c.closePath();
  });
  // Glass in two panes, a door seam, the handle, lamps.
  for (const [a, b] of [
    [ox + 36, ox + 70],
    [ox + 74, ox + 108],
  ] as const)
    p.shape({ x: a, y: oy + 6, w: b - a, h: 14 }, { v: ["#cfe6f2", "#6f97ad"] }, (c) => {
      c.moveTo(a + (a < ox + 50 ? 4 : 0), oy + 6);
      c.lineTo(b - (b > ox + 100 ? 6 : 0), oy + 6);
      c.lineTo(b + (b > ox + 100 ? 6 : 0), oy + 20);
      c.lineTo(a - (a < ox + 50 ? 10 : 0), oy + 20);
      c.closePath();
    });
  p.rect(ox + 72, oy + 22, 1.2, 20, "rgba(0,0,0,0.25)");
  p.box(ox + 82, oy + 26, 8, 2.4, "rgba(0,0,0,0.3)", 1);
  p.box(ox + 140, oy + 26, 7, 5, "#fff6d8", 2);
  p.box(ox + 2, oy + 26, 5, 5, "#c0392b", 2);
  p.rect(ox + 6, g - 16, 138, 2, "rgba(255,255,255,0.18)");
  for (const wx of [ox + 32, ox + 118]) {
    p.ellipse(wx, g - 10, 12, 4, "rgba(0,0,0,0.3)");
    p.ellipse(wx, g - 9, 10, 10, "#1b1c1f");
    p.ellipse(wx, g - 9, 5.5, 5.5, { v: ["#e6eaee", "#8d959c"] });
  }
}

/** Parked cars in a row, `gap` apart, in the given paint jobs (each colour is one cached sprite). */
export function parkedCars(p: Paint, x: number, y: number, colours: readonly string[], gap = 220, zoom = 1.3) {
  colours.forEach((colour, i) =>
    stamp(p, `car-${colour}`, x + i * gap, y - 58 * zoom, 150, 58, (q, ox, oy) => car(q, ox, oy, colour), zoom),
  );
}

// ---------------------------------------------------------------------------------------------
// Warehouse
// ---------------------------------------------------------------------------------------------

/** A teal-green epoxy aisle with a yellow line down each edge, as between the crate racks. */
export function epoxyAisle(p: Paint, x: number, y: number, w: number, h: number) {
  const across = w >= h;
  p.rect(x, y, w, h, across ? { v: ["#3f9686", "#378676"] } : { h: ["#3f9686", "#378676"] });
  if (p.rich) {
    p.grain(x, y, w, h, 0.12);
    // A soft sheen down the middle of the floor paint.
    if (across) p.rect(x, y + h * 0.3, w, h * 0.18, "rgba(255,255,255,0.06)");
    else p.rect(x + w * 0.3, y, w * 0.18, h, "rgba(255,255,255,0.06)");
  }
  if (across) {
    p.rect(x, y, w, 4, YELLOW);
    p.rect(x, y + h - 4, w, 4, YELLOW);
  } else {
    p.rect(x, y, 4, h, YELLOW);
    p.rect(x + w - 4, y, 4, h, YELLOW);
  }
}

/** A wooden crate seen from above: planks, a darker rim and the stencil mark. */
function crateTop(p: Paint, x: number, y: number, w: number, h: number, i: number) {
  const wood = ["#c99a68", "#b8875a", "#d2a678", "#a8784c"][i % 4]!;
  p.box(x, y, w, h, { v: [shade(wood, 0.08), wood, shade(wood, -0.14)] }, 2);
  if (!p.rich) return;
  p.stroke("rgba(90,55,25,0.35)", 0.9, (c) => {
    for (let py = y + h / 4; py < y + h - 2; py += h / 4) {
      c.moveTo(x + 2, py);
      c.lineTo(x + w - 2, py);
    }
  });
  p.stroke("rgba(90,55,25,0.5)", 1.4, (c) => c.rect(x + 1.5, y + 1.5, w - 3, h - 3));
  if (i % 3 === 0) p.rect(x + w * 0.3, y + h * 0.4, w * 0.4, 2, "rgba(30,30,30,0.35)");
}

/**
 * A tall rack of wooden crates running down the wall, seen from above: blue uprights, orange
 * beams between bays and two crates per bay, some wrapped in plastic.
 */
export function crateRack(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h, 6);
  p.box(x, y, w, h, { h: ["#4a5058", "#5a6168"] }, 2);
  const bay = 64;
  let i = 0;
  for (let by = y + 4; by + 20 < y + h; by += bay, i++) {
    const bh = Math.min(bay - 8, y + h - by - 4);
    crateTop(p, x + 4, by + 2, w / 2 - 6, bh - 2, i * 2);
    crateTop(p, x + w / 2 + 2, by + 2, w / 2 - 6, bh - 2, i * 2 + 1);
    if (hash(i, x) > 0.6) p.box(x + 4, by + 2, w / 2 - 6, bh - 2, "rgba(220,235,245,0.32)", 2);
    p.rect(x, by + bay - 6, w, 4, "#e07a2f");
  }
  for (const ux of [x, x + w - 5]) p.rect(ux, y, 5, h, { h: ["#2f5fa3", "#4f7fc3"] });
}

/** A stack of steel pipes on timber bearers, coloured plastic caps on their ends. */
export function pipeStack(p: Paint, x: number, y: number, length: number, rows = 3, caps = ["#2f6fb5", "#c8432f"]) {
  p.contact(x + length / 2, y + 10, length * 0.55, 8, 0.32);
  for (const bx of [x + 24, x + length - 40]) p.box(bx, y - 4, 16, 12, { v: ["#9a7a52", "#7a5a36"] }, 2);
  const d = 15;
  for (let r = 0; r < rows; r++) {
    const n = rows + 1 - r;
    // Layer r lies on the one below: pipes side by side going back, the far ones first.
    for (let i = n - 1; i >= 0; i--) {
      const px = x + r * 5;
      const len = length - r * 10;
      const yy = y - 6 - i * d * 0.7 - r * (d * 0.7 + 4) + r * d * 0.35;
      p.box(px, yy - d / 2, len, d - 1, { v: ["#eef1f3", "#a9b1b8", "#6b737a"] }, d / 2);
      for (const ex of [px + 2.5, px + len - 2.5])
        p.ellipse(ex, yy - 0.5, 4.5, d / 2 - 1, caps[(i + r) % caps.length]!);
      p.ellipse(px + 1.6, yy - 2, 1.8, 1.8, "rgba(255,255,255,0.4)");
    }
  }
}

/** A pallet of stock shrink-wrapped in blue plastic, with pale streaks where the film catches the light. */
export function wrappedBundle(p: Paint, x: number, y: number, w = 44, h = 36) {
  p.box(x - 3, y + h - 6, w + 6, 9, { v: ["#b08a5a", "#8a6a42"] }, 1.5, 3);
  p.box(x, y, w, h - 4, { v: ["#4f8fd5", "#2f6fb5", "#24589a"] }, 5);
  if (!p.rich) return;
  p.stroke("rgba(255,255,255,0.35)", 1.2, (c) => {
    c.moveTo(x + 4, y + 6);
    c.quadraticCurveTo(x + w / 2, y + 2, x + w - 6, y + 10);
    c.moveTo(x + 6, y + h - 14);
    c.quadraticCurveTo(x + w / 2, y + h - 20, x + w - 4, y + h - 12);
  });
  sheen(p, x, y, w, h - 4, 0.18);
}

// ---------------------------------------------------------------------------------------------
// Roof terrace
// ---------------------------------------------------------------------------------------------

/**
 * Crazy paving: irregular slate stones in dark mortar. Corners come from one jittered grid, so the
 * stones fit together without gaps or overlaps whatever the area.
 */
export function crazyPaving(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, "#4e5357", 6);
  const step = 34;
  const cols = Math.ceil(w / step);
  const rows = Math.ceil(h / step);
  const corner = (i: number, j: number) => {
    const edgeX = i === 0 || i === cols;
    const edgeY = j === 0 || j === rows;
    return {
      x: x + Math.min(w, i * step) + (edgeX ? 0 : (hash(i, j + 40) - 0.5) * step * 0.6),
      y: y + Math.min(h, j * step) + (edgeY ? 0 : (hash(i + 40, j) - 0.5) * step * 0.6),
    };
  };
  const STONES = ["#8f9497", "#a2a6a6", "#7c8286", "#999184", "#868c8f", "#b0aea6"];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = corner(i, j);
      const b = corner(i + 1, j);
      const c2 = corner(i + 1, j + 1);
      const d = corner(i, j + 1);
      // Each stone sits a little inside its corners, so the mortar shows between.
      const cx = (a.x + b.x + c2.x + d.x) / 4;
      const cy = (a.y + b.y + c2.y + d.y) / 4;
      const k = 0.86;
      const at = (q: { x: number; y: number }) => [cx + (q.x - cx) * k, cy + (q.y - cy) * k] as const;
      const colour = STONES[Math.floor(hash(i + 7, j + 3) * STONES.length)]!;
      const split = hash(i, j + 11) > 0.55;
      const pen = (c: Parameters<Parameters<Paint["shape"]>[2]>[0], pts: (readonly [number, number])[]) => {
        c.moveTo(pts[0]![0], pts[0]![1]);
        for (const pt of pts.slice(1)) c.lineTo(pt[0], pt[1]);
        c.closePath();
      };
      const box = { x: Math.min(a.x, d.x), y: Math.min(a.y, b.y), w: step * 1.4, h: step * 1.4 };
      if (split) {
        // Two triangular stones instead of one, for the broken look.
        p.shape(box, { v: [shade(colour, 0.06), colour] }, (c) => pen(c, [at(a), at(b), at(d)]));
        p.shape(box, { v: [shade(colour, -0.04), shade(colour, -0.1)] }, (c) => pen(c, [at(b), at(c2), at(d)]));
      } else
        p.shape(box, { v: [shade(colour, 0.06), colour, shade(colour, -0.08)] }, (c) =>
          pen(c, [at(a), at(b), at(c2), at(d)]),
        );
    }
  if (p.rich) p.grain(x, y, w, h, 0.16);
}

/** A red cushioned metal patio chair seen from above, back away from `facing`. */
function terraceChair(p: Paint, ox: number, oy: number, facing: "up" | "down" | "left" | "right") {
  const cx = ox + 13;
  const cy = oy + 13;
  p.contact(cx, cy + 10, 13, 4, 0.3);
  p.box(ox + 2, oy + 2, 22, 22, "#2b2e33", 4);
  p.box(ox + 4, oy + 4, 18, 18, { v: ["#ef4a3c", "#d0302a", "#a8231f"] }, 4);
  p.ellipse(cx - 3, cy - 4, 5, 2, "rgba(255,255,255,0.3)");
  const back = {
    up: [ox + 2, oy + 20, 22, 8],
    down: [ox + 2, oy - 2, 22, 8],
    left: [ox + 20, oy + 2, 8, 22],
    right: [ox - 2, oy + 2, 8, 22],
  }[facing];
  p.box(back[0]!, back[1]!, back[2]!, back[3]!, { v: ["#e0392f", "#9e201c"] }, 3);
}

/** A round glass patio table with a little potted plant, four red chairs round it. */
export function terraceSet(p: Paint, x: number, y: number) {
  for (const [dx, dy, facing] of [
    [-13, -46, "down"],
    [-13, 20, "up"],
    [-48, -13, "right"],
    [22, -13, "left"],
  ] as const)
    stamp(p, `terrace-chair-${facing}`, x + dx, y + dy, 26, 26, (q, ox, oy) => terraceChair(q, ox, oy, facing));
  p.contact(x, y + 8, 26, 6, 0.28);
  p.ellipse(x, y, 22, 18, "rgba(40,48,52,0.85)");
  p.ellipse(x, y - 1, 20, 16, { v: ["rgba(170,205,215,0.75)", "rgba(110,150,160,0.7)"] });
  p.ellipse(x - 6, y - 7, 8, 3, "rgba(255,255,255,0.35)");
  p.box(x - 4, y - 4, 8, 7, "#f4f1ea", 1.5);
  p.ellipse(x - 1, y - 7, 4, 3, "#4fa66b");
  p.ellipse(x + 2, y - 9, 3, 2.5, "#3f8f5a");
}

/** A walkway of reddish timber deck boards laid across its length, with edge boards. */
export function deckWalk(p: Paint, x: number, y: number, w: number, h: number) {
  const along = h > w;
  p.box(x, y, w, h, "#7a3f22", 3, 2);
  const n = Math.floor((along ? h : w) / 9);
  for (let i = 0; i < n; i++) {
    const tone = ["#c06a3e", "#b55f36", "#c97446", "#ad5a33"][Math.floor(hash(i, x) * 4)]!;
    if (along) p.box(x + 3, y + 1 + i * 9, w - 6, 7.6, { h: [shade(tone, 0.06), tone, shade(tone, -0.08)] }, 1.2);
    else p.box(x + 1 + i * 9, y + 3, 7.6, h - 6, { v: [shade(tone, 0.06), tone, shade(tone, -0.08)] }, 1.2);
  }
  if (p.rich) p.grain(x, y, w, h, 0.12);
}

/** The orange fire-hose cabinet on a white column, as on the terrace walkway. */
export function hoseCabinet(p: Paint, x: number, y: number) {
  p.contact(x + 20, y + 98, 22, 6, 0.3);
  p.box(x, y, 40, 98, { h: ["#d9d6cf", "#ffffff", "#e6e3dc"] }, 6, 3);
  p.box(x + 6, y + 18, 28, 40, { v: ["#f2643a", "#e0502a", "#b83e20"] }, 3, 2);
  p.box(x + 9, y + 21, 22, 22, "rgba(255,255,255,0.18)", 2);
  p.ellipse(x + 20, y + 32, 7, 7, "#8e2418");
  p.ellipse(x + 20, y + 32, 3, 3, "#f2643a");
  p.box(x + 10, y + 48, 20, 6, "#f4f1ea", 1);
}

// ---------------------------------------------------------------------------------------------
// Open-plan office
// ---------------------------------------------------------------------------------------------

/**
 * A run of light-wood bench desk through a row of desks (each desk still paints its own top over
 * it), its ends rounded off, a frosted glass modesty screen along the front: the chairs sit behind
 * the run, facing the room (v2.43).
 */
export function deskRun(p: Paint, x0: number, x1: number, y: number) {
  const top = y - 60;
  p.shadow(x0, top, x1 - x0, 36, 4);
  p.shape({ x: x0, y: top, w: x1 - x0, h: 38 }, { v: ["#efe2c6", "#dcc69e", "#c9b087"] }, (c) => {
    c.moveTo(x0 + 18, top);
    c.lineTo(x1 - 18, top);
    c.quadraticCurveTo(x1, top, x1, top + 18);
    c.quadraticCurveTo(x1, top + 34, x1 - 18, top + 36);
    c.quadraticCurveTo((x0 + x1) / 2, top + 42, x0 + 18, top + 36);
    c.quadraticCurveTo(x0, top + 34, x0, top + 18);
    c.quadraticCurveTo(x0, top, x0 + 18, top);
    c.closePath();
  });
  // The frosted screen hung along the front edge and its steel bottom rail.
  const screen = top + 38;
  p.box(x0 + 14, screen, x1 - x0 - 28, 10, "rgba(215,232,238,0.55)", 2);
  p.rect(x0 + 14, screen + 9.4, x1 - x0 - 28, 1.6, STEEL);
  if (p.rich) for (let sx = x0 + 60; sx < x1 - 30; sx += 96) p.rect(sx, screen, 1.4, 10, "rgba(120,140,150,0.5)");
}

/** A small round blue office bin. */
export function blueBin(p: Paint, x: number, y: number) {
  p.contact(x, y + 12, 9, 3, 0.3);
  p.box(x - 7, y - 4, 14, 16, { h: ["#1f78a8", "#3aa0d0", "#1a6a96"] }, [2, 2, 5, 5]);
  p.ellipse(x, y - 4, 7, 2.6, "#155a80");
}

/**
 * A screen of light-wood slats across the floor (`x0` to `x1`, feet on `y`), as in the office photos:
 * a row of tall light-wood posts with gaps between, a potted plant every few slats at their feet.
 */
export function slatScreen(p: Paint, x0: number, x1: number, y: number, h = 80) {
  p.contact((x0 + x1) / 2, y, (x1 - x0) / 2, 6, 0.26);
  p.rect(x0, y - 3, x1 - x0, 4, "#8a6a48");
  for (let x = x0, i = 0; x + 10 <= x1; x += 22, i++) {
    p.box(x, y - h, 11, h, { h: ["#c4955f", "#e6c595", "#b88552"] }, 2);
    p.rect(x + 2, y - h, 7, 1.6, "rgba(255,255,255,0.4)");
    p.rect(x, y - 6, 11, 6, "rgba(60,40,20,0.18)");
  }
}

/** Glass partition along a wall: panes between steel posts, with the office's red dot decals. */
export function glassWall(p: Paint, x0: number, x1: number, y: number, h = 50) {
  p.box(x0, y - h, x1 - x0, h, "rgba(200,228,238,0.32)", 2);
  p.rect(x0, y - h, x1 - x0, 2, STEEL);
  p.rect(x0, y - 3, x1 - x0, 3, STEEL_DARK);
  for (let px = x0; px <= x1; px += 120) p.rect(px - 1.5, y - h, 3, h, STEEL);
  if (!p.rich) return;
  for (let dx = x0 + 14; dx < x1 - 6; dx += 22) p.ellipse(dx, y - h * 0.48, 3.4, 3.4, rgba("#d9343a", 0.75));
  sheen(p, x0, y - h, x1 - x0, h, 0.12);
}

/** The red and grey patterned carpet by the stairs: grey pile with dark smudges and red dashes. */
export function patternCarpet(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, { v: ["#8f9196", "#84868b"] }, 3);
  if (!p.rich) return;
  p.stroke("rgba(50,52,58,0.45)", 4, (c) => {
    for (let i = 0; i < (w * h) / 170; i++) {
      const sx = x + 4 + hash(i, 31) * (w - 18);
      const sy = y + 4 + hash(i, 32) * (h - 8);
      c.moveTo(sx, sy);
      c.lineTo(sx + 5 + hash(i, 33) * 10, sy + (hash(i, 37) - 0.5) * 3);
    }
  });
  p.stroke("rgba(210,58,58,0.9)", 1.6, (c) => {
    for (let i = 0; i < (w * h) / 480; i++) {
      const sx = x + 3 + hash(i, 34) * (w - 14);
      const sy = y + 3 + hash(i, 35) * (h - 8);
      c.moveTo(sx, sy);
      c.lineTo(sx + 5 + hash(i, 36) * 6, sy);
      if (i % 3 === 0) {
        c.moveTo(sx + 4, sy - 3);
        c.lineTo(sx + 4, sy + 3);
      }
    }
  });
  p.grain(x, y, w, h, 0.22);
}
