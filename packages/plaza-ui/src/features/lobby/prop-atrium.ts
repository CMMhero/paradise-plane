import { celShade } from "./cel";
import type { Area } from "./finish-kit";
import { hash, rgba, shade, type Paint, type PathPen } from "./room-art-kit";

/**
 * What makes the real office's entrance hall recognisable: polished white marble with brown veins and black marble
 * strips, the tall oak slats, the wall of warm wood with its long niche of plants, the broken ring lights and the
 * terrazzo figure-eight fountain. Its water is drawn live (`drawFountainWater`), everything else is baked.
 */

const OAK = "#b98350";
const TEAK = "#a55a2e";
const BLACK = "#34313a";
const TERRAZZO = "#e9e4d9";

/**
 * One smoky vein across several slabs: `band` is a wandering ribbon whose width swells and thins, `hair` the thin line
 * that runs along it and off it.
 */
function vein(area: Area, seed: number) {
  const at = (i: number) => hash(seed, i);
  const N = 14;
  const run = 260 + at(1) * 330;
  const slope = (at(2) > 0.3 ? -1 : 1) * (0.16 + at(3) * 0.4);
  const x0 = area.x + at(4) * (area.w - run * 0.6) - run * 0.2;
  const y0 = area.y + at(5) * area.h - (slope * run) / 2;
  const mid = (i: number): [number, number] => {
    const t = i / N;
    return [x0 + run * t, y0 + slope * run * t + Math.sin(t * 5 + at(6) * 6) * 15 + Math.sin(t * 13 + at(7) * 6) * 5];
  };
  const wide = (i: number, k: number) =>
    Math.max(0.4, Math.sin((i / N) * Math.PI) ** 0.7 * (7 + 13 * at(30 + i)) * k * (0.6 + at(8) * 0.8));
  const band = (c: PathPen, k: number) => {
    const side = (i: number, s: number): [number, number] => {
      const [x, y] = mid(i);
      return [x + s * 3, y + s * wide(i + (s > 0 ? 7 : 0), k) * (i % (N + 1) ? 1 : 0.2)];
    };
    c.moveTo(...mid(0));
    for (const s of [-1, 1])
      for (let n = 1; n <= N; n++) {
        const i = s < 0 ? n : N - n;
        const [ax, ay] = side(s < 0 ? n - 0.5 : i + 0.5, s);
        c.quadraticCurveTo(ax, ay, ...side(i, s));
      }
    c.closePath();
  };
  const hair = (c: PathPen) => {
    c.moveTo(...mid(0));
    for (let i = 1; i <= N; i++) {
      const [x, y] = mid(i);
      c.lineTo(x, y + (at(50 + i) - 0.5) * 2);
      if (at(70 + i) > 0.86) {
        c.lineTo(x + 26 + at(i) * 30, y - Math.sign(slope) * (10 + at(90 + i) * 16));
        c.moveTo(x, y);
      }
    }
  };
  return { band, hair };
}

/** White marble in big polished slabs. */
export function marbleFloor(p: Paint, area: Area, base: string) {
  const W = 176;
  const H = 128;
  p.rect(area.x, area.y, area.w, area.h, base);
  for (const [from, to, tone] of [
    [0.52, 0.8, -0.014],
    [0.8, 1, 0.012],
  ] as const)
    p.shape(area, shade(base, tone), (c) => {
      for (let y = area.y, j = 0; y < area.y + area.h; y += H, j++)
        for (let x = area.x, i = 0; x < area.x + area.w; x += W, i++) {
          const pick = hash(i + 3, j + 9);
          if (pick > from && pick <= to)
            c.rect(x, y, Math.min(W, area.x + area.w - x), Math.min(H, area.y + area.h - y));
        }
    });
  // Every other vein is laid in a second pass, so two that cross darken where they meet.
  const veins = Array.from({ length: Math.ceil((area.w * area.h) / 52_000) }, (_, i) => vein(area, i + 3));
  p.clip(
    (c) => c.rect(area.x, area.y, area.w, area.h),
    () => {
      for (const odd of [0, 1])
        for (const [k, alpha] of [
          [1, 0.055],
          [0.45, 0.08],
        ] as const)
          p.shape(area, `rgba(152,108,72,${alpha})`, (c) => veins.forEach((v, i) => i % 2 === odd && v.band(c, k)));
      p.stroke("rgba(122,86,58,0.3)", 0.7, (c) => veins.forEach((v) => v.hair(c)));
    },
  );
  // The polish: the ceiling's lights lie in the floor as long pale streaks.
  p.shape(area, "rgba(255,255,255,0.4)", (c) => {
    for (let i = 0; i < area.w / 240; i++) {
      const x = area.x + 110 + i * 240 + hash(i, 4) * 50;
      const y = area.y + 60 + hash(i, 8) * (area.h - 260);
      c.moveTo(x, y);
      c.lineTo(x + 16, y);
      c.lineTo(x - 22, y + 150);
      c.lineTo(x - 38, y + 150);
      c.closePath();
    }
  });
  p.stroke("rgba(110,108,112,0.28)", 0.8, (c) => {
    for (let x = area.x + W; x < area.x + area.w; x += W) {
      c.moveTo(x, area.y);
      c.lineTo(x, area.y + area.h);
    }
    for (let y = area.y + H; y < area.y + area.h; y += H) {
      c.moveTo(area.x, y);
      c.lineTo(area.x + area.w, y);
    }
  });
}

/** Strips of black marble let into the white, each with a thread of white in it. */
export function blackStrips(p: Paint, strips: readonly (readonly [x: number, y: number, w: number, h: number])[]) {
  const [x0, y0] = [Math.min(...strips.map(([x]) => x)), Math.min(...strips.map(([, y]) => y))];
  const box = {
    x: x0,
    y: y0,
    w: Math.max(...strips.map(([x, , w]) => x + w)) - x0,
    h: Math.max(...strips.map(([, y, , h]) => y + h)) - y0,
  };
  p.shape(box, BLACK, (c) => strips.forEach(([x, y, w, h]) => c.rect(x, y, w, h)));
  p.shape(box, "rgba(255,255,255,0.22)", (c) => strips.forEach(([x, y, w]) => c.rect(x, y, w, 0.9)));
  p.stroke("rgba(236,226,214,0.42)", 0.7, (c) => {
    for (const [x, y, w, h] of strips) {
      const along = w > h;
      const n = Math.max(1, Math.round((along ? w : h) / 90));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.2 + hash(x + i, y) * 0.4) / n;
        const [sx, sy] = along ? [x + w * t, y + h] : [x + w, y + h * t];
        c.moveTo(sx, sy);
        if (along) c.quadraticCurveTo(sx + 10, y + h * 0.4, sx + 26, y);
        else c.quadraticCurveTo(x + w * 0.4, sy + 10, x, sy + 26);
      }
    }
  });
}

/** Tall oak slats standing off a dark back, from the ceiling to the floor. */
export function oakSlats(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade(OAK, 0.52), 1);
  const step = 9;
  const box = { x, y, w, h };
  const slats = Array.from({ length: Math.floor((w - 7) / step) + 1 }, (_, i) => x + 1 + i * step);
  for (const [odd, tone] of [
    [0, 0.02],
    [1, -0.02],
  ] as const)
    p.shape(box, shade(OAK, tone), (c) => slats.forEach((sx, i) => i % 2 === odd && c.rect(sx, y, 6, h)));
  p.shape(box, "rgba(255,255,255,0.22)", (c) => slats.forEach((sx) => c.rect(sx, y, 1, h)));
  p.shape(box, celShade(OAK, 0.22), (c) => slats.forEach((sx) => c.rect(sx + 4.6, y, 1.4, h)));
}

/** The white wall behind the desk with its bands of mirror. */
export function mirrorBands(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, "#f2f2ef", 1);
  const n = 5;
  const step = h / n;
  for (let i = 0; i < n; i++) {
    const by = y + step * i + step * 0.3;
    const bh = step * 0.5;
    p.rect(x, by, w, bh, "#93a3ad");
    p.rect(x, by, w, bh * 0.45, "#c3d0d6");
    p.rect(x, by + bh, w, 0.8, "rgba(60,60,80,0.25)");
  }
  // What the mirrors catch: the daylight from the glass front.
  p.shape({ x, y, w, h }, "rgba(255,255,255,0.4)", (c) => {
    for (let i = 0; i < n; i++) {
      const by = y + step * i + step * 0.3;
      for (let k = 0; k < 3; k++) {
        const bx = x + ((k * 0.31 + hash(i, k) * 0.2) % 1) * (w - 26);
        c.moveTo(bx + 8, by);
        c.lineTo(bx + 24, by);
        c.lineTo(bx + 16, by + step * 0.5);
        c.lineTo(bx, by + step * 0.5);
        c.closePath();
      }
    }
  });
}

/** Warm wood panels from under the marble down to the floor, joints a panel apart. */
export function woodPanels(p: Paint, x: number, y: number, w: number, h: number) {
  const area = { x, y, w, h };
  p.rect(x, y, w, h, TEAK);
  const n = Math.max(1, Math.round(w / 118));
  const step = w / n;
  for (let i = 0; i < n; i++) if (i % 2) p.rect(x + i * step, y, step, h, shade(TEAK, 0.022));
  p.stroke(rgba(celShade(TEAK, 0.3), 0.34), 0.7, (c) => {
    for (let i = 0; i < n * 5; i++) {
      const gx = x + (i + 0.5) * (w / (n * 5)) + (hash(i, 6) - 0.5) * 12;
      c.moveTo(gx, y + 2);
      c.quadraticCurveTo(gx + 4, y + h * 0.5, gx - 1, y + h);
    }
  });
  p.shape(area, "rgba(255,226,186,0.16)", (c) => {
    for (let i = 0; i < n; i += 2) {
      const sx = x + i * step + step * 0.3;
      c.moveTo(sx, y);
      c.lineTo(sx + 22, y);
      c.lineTo(sx + 4, y + h);
      c.lineTo(sx - 18, y + h);
      c.closePath();
    }
  });
  p.stroke(celShade(TEAK, 0.46), 1, (c) => {
    for (let i = 1; i < n; i++) {
      c.moveTo(x + i * step, y);
      c.lineTo(x + i * step, y + h);
    }
  });
  // The steel edge under the marble.
  p.rect(x, y - 1.6, w, 1.6, "#c9ccd0");
}

/** A long white niche let into the wall, a row of small plants in white pots in it. */
export function plantNiche(p: Paint, x: number, y: number, w: number, h: number) {
  p.glow(x + w / 2, y + h / 2, w * 0.62, "#fff3d8", 0.3, 0.5);
  p.box(x - 1, y - 1, w + 2, h + 2.6, celShade(TEAK, 0.5), 1.4);
  p.box(x, y, w, h, "#ffffff", 1.4);
  p.box(x + 1.8, y + 1.8, w - 3.6, h - 3.6, "#d9ddd9", 0.8);
  p.rect(x + 1.8, y + 1.8, w - 3.6, 1.6, "#ffffff");
  const n = Math.max(2, Math.floor((w - 6) / 15));
  const step = (w - 6) / n;
  const base = y + h - 2;
  for (let i = 0; i < n; i++) {
    const cx = x + 3 + step * (i + 0.5);
    const green = ["#3f8f4d", "#57a55a", "#7d4f56", "#4b9a63"][Math.floor(hash(i, x) * 4)]!;
    p.shape({ x: cx - 6, y: base - 12, w: 12, h: 9 }, celShade(green, 0.18), (c) => {
      for (const [dx, dy] of [
        [-5.4, -8.6],
        [-2.2, -11.4],
        [2.4, -11],
        [5.6, -8],
      ] as const) {
        c.moveTo(cx, base - 4);
        c.quadraticCurveTo(cx + dx * 0.2, base + dy, cx + dx, base + dy);
        c.quadraticCurveTo(cx + dx * 0.9, base + dy * 0.6, cx, base - 4);
      }
    });
    p.ellipse(cx, base - 7.6, 3.6, 2.6, green);
    p.box(cx - 2.8, base - 5, 5.6, 4.6, "#ffffff", 1);
    p.rect(cx + 1, base - 4.4, 1.5, 3.8, "#cfd3d6");
  }
}

/** Half of a broken ring seen from below the ceiling: a flat white band from `from` to `to` (radians). */
function ringBand(p: Paint, cx: number, cy: number, rx: number, ry: number, from: number, to: number, t: number) {
  const box = { x: cx - rx - 4, y: cy - ry - 4, w: rx * 2 + 8, h: ry * 2 + t + 8 };
  const N = 28;
  const point = (i: number, r: number, dy: number): [number, number] => {
    const a = from + ((to - from) * i) / N;
    return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r + dy];
  };
  const band = (c: PathPen, outer: number, inner: number, dy: number, ey: number) => {
    c.moveTo(...point(0, outer, dy));
    for (let i = 1; i <= N; i++) c.lineTo(...point(i, outer, dy));
    for (let i = N; i >= 0; i--) c.lineTo(...point(i, inner, ey));
    c.closePath();
  };
  p.shape(box, "#c4c3c6", (c) => band(c, 1, 1, 0, t));
  p.shape(box, "#fbfaf6", (c) => band(c, 1, 0.84, 0, 0));
  p.shape(box, rgba("#ffe7b8", 0.9), (c) => band(c, 0.86, 0.84, 0, t * 0.7));
}

/** The two broken rings that hang over the desk, and the light they lay in the polished floor. */
export function ringLights(p: Paint, cx: number, cy: number, floorY: number) {
  if (!p.rich) return;
  // Their reflection in the marble, first.
  p.stroke("rgba(255,255,255,0.5)", 7, (c) => {
    for (const [r, from, to] of [
      [1, 0.25, 2.6],
      [1, 3.2, 5.9],
      [0.52, 1.2, 4.4],
    ] as const)
      for (let i = 0; i <= 24; i++) {
        const a = from + ((to - from) * i) / 24;
        const at: [number, number] = [cx + Math.cos(a) * 150 * r, floorY + Math.sin(a) * 34 * r];
        if (i) c.lineTo(...at);
        else c.moveTo(...at);
      }
  });
  // The rods, clear of the name between them.
  for (const dx of [-132, -118, 118, 132]) p.rect(cx + dx, cy - 14, 1.2, 15, "#8e959c");
  ringBand(p, cx, cy, 150, 13, Math.PI * 1.06, Math.PI * 1.92, 5);
  ringBand(p, cx, cy + 1, 80, 7, Math.PI * 0.95, Math.PI * 1.7, 4);
  ringBand(p, cx, cy + 1, 80, 7, Math.PI * 0.05, Math.PI * 0.7, 4);
  ringBand(p, cx, cy, 150, 13, Math.PI * 0.12, Math.PI * 0.9, 5);
  p.glow(cx, floorY, 150, "#fff1d0", 0.34, 0.4);
}

// ---------------------------------------------------------------------------------------------
// The fountain
// ---------------------------------------------------------------------------------------------

/** The two closed loops of the eight, one standing on the other: middle above the planter's front foot, radius. */
const LOOPS = [
  { y: -138, r: 27 },
  { y: -76, r: 35 },
] as const;
const STONE_W = 13;
/** The bowls from the top down, all inside the loops: middle, and which way each one's lip points. */
const BOWLS = [
  { x: -8, y: -146, lip: 1 },
  { x: 5, y: -126, lip: 1 },
  { x: 9, y: -92, lip: -1 },
  { x: -5, y: -69, lip: -1 },
] as const;
const BOWL_W = 13;
/** Where the water leaves a bowl. */
const lipOf = (i: number): [number, number] => {
  const bowl = BOWLS[i]!;
  return [bowl.x + bowl.lip * (BOWL_W + 3), bowl.y + 5];
};
/** And where it lands: in the next bowl, or among the planter's leaves. */
const LANDS: readonly (readonly [number, number])[] = [
  [BOWLS[1].x + 5, BOWLS[1].y - 1],
  [BOWLS[2].x + 8, BOWLS[2].y - 1],
  [BOWLS[3].x - 3, BOWLS[3].y - 1],
  [-24, -44],
];

/** Terrazzo: the pale stone with its black and grey chips. */
function speckle(p: Paint, box: Area, inside: (c: PathPen) => void, n: number, seed: number) {
  p.clip(inside, () => {
    for (const [colour, part] of [
      ["rgba(50,46,52,0.75)", 0],
      ["rgba(140,130,124,0.7)", 1],
    ] as const)
      p.shape(box, colour, (c) => {
        for (let i = part; i < n; i += 2) {
          const x = box.x + hash(i, seed) * box.w;
          const y = box.y + hash(seed, i) * box.h;
          c.rect(x, y, 0.9 + hash(i, 5) * 0.8, 0.9);
        }
      });
  });
}

function bowl(p: Paint, cx: number, cy: number, lip: 1 | -1, seed: number) {
  const box = { x: cx - BOWL_W - 5, y: cy - 6, w: BOWL_W * 2 + 10, h: 18 };
  const body = (c: PathPen) => {
    c.moveTo(cx - lip * BOWL_W, cy - 1);
    c.quadraticCurveTo(cx - lip * BOWL_W, cy + 11, cx, cy + 11);
    c.quadraticCurveTo(cx + lip * 12, cy + 10, cx + lip * (BOWL_W + 4), cy + 6);
    c.quadraticCurveTo(cx + lip * 12, cy - 1, cx, cy - 3);
    c.quadraticCurveTo(cx - lip * 12, cy - 5, cx - lip * BOWL_W, cy - 1);
    c.closePath();
  };
  p.shape(box, celShade(TERRAZZO, 0.22), body);
  p.shape(box, TERRAZZO, (c) => {
    c.moveTo(cx - lip * BOWL_W, cy - 1);
    c.quadraticCurveTo(cx - lip * (BOWL_W - 1), cy + 7, cx - lip * 2, cy + 7.6);
    c.quadraticCurveTo(cx + lip * 12, cy + 7, cx + lip * (BOWL_W + 4), cy + 6);
    c.quadraticCurveTo(cx + lip * 12, cy - 1, cx, cy - 3);
    c.quadraticCurveTo(cx - lip * 12, cy - 5, cx - lip * BOWL_W, cy - 1);
    c.closePath();
  });
  speckle(p, box, body, 46, seed);
  // The water in it.
  p.ellipse(cx - lip * 2, cy, BOWL_W - 4, 2.7, "#6fb4cc");
  p.ellipse(cx - lip * 3, cy - 0.6, BOWL_W - 8, 1.5, "#bfe6f1");
}

/** The figure-eight fountain in its round planter; `cx`, `foot`: the middle of the planter's front edge. */
export function fountain(p: Paint, cx: number, foot: number) {
  if (!p.rich) {
    p.box(cx - 60, foot - 42, 120, 42, "#d9d5cc", 16);
    p.box(cx - 32, foot - 171, 64, 130, TERRAZZO, 20);
    return;
  }
  // The dark scalloped mat, then the round planter.
  p.shape({ x: cx - 76, y: foot - 44, w: 152, h: 56 }, "#4a464c", (c) => {
    for (let i = 0; i <= 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      const r = 1 + 0.03 * Math.cos(a * 16);
      const at: [number, number] = [cx + Math.cos(a) * 70 * r, foot - 15 + Math.sin(a) * 21 * r];
      if (i) c.lineTo(...at);
      else c.moveTo(...at);
    }
    c.closePath();
  });
  p.contact(cx, foot - 6, 62, 15, 0.34);
  const rim = foot - 36;
  const wall = { x: cx - 60, y: rim - 2, w: 120, h: 44 };
  const drum = (c: PathPen) => {
    c.moveTo(cx - 60, rim);
    c.lineTo(cx - 58, foot - 12);
    c.quadraticCurveTo(cx - 44, foot + 4, cx, foot + 4);
    c.quadraticCurveTo(cx + 44, foot + 4, cx + 58, foot - 12);
    c.lineTo(cx + 60, rim);
    c.closePath();
  };
  p.shape(wall, TERRAZZO, drum);
  p.shape(wall, celShade(TERRAZZO, 0.2), (c) => {
    c.moveTo(cx + 30, rim);
    c.lineTo(cx + 30, foot + 1);
    c.quadraticCurveTo(cx + 50, foot - 3, cx + 58, foot - 12);
    c.lineTo(cx + 60, rim);
    c.closePath();
  });
  speckle(p, wall, drum, 260, 5);
  p.ellipse(cx, rim, 60, 16, "#f7f5f0");
  p.ellipse(cx, rim, 55, 13, "#4b3d33");
  // The eight: two whole loops of stone. A dark edge and the shaded side of the slab hold it against the pale floor.
  const loops = (c: PathPen, dx: number, dy: number) => {
    for (const { y, r } of LOOPS) {
      c.moveTo(cx + dx + r, foot + y + dy);
      c.arc(cx + dx, foot + y + dy, r, 0, Math.PI * 2);
    }
  };
  p.stroke("#8f867c", STONE_W + 2.6, (c) => loops(c, 1.6, 0.8));
  p.stroke(celShade(TERRAZZO, 0.3), STONE_W + 0.6, (c) => loops(c, 1.6, 0.6));
  p.stroke(TERRAZZO, STONE_W, (c) => loops(c, 0, 0));
  // Chips on the loops, one by one along them.
  const chips = { x: cx - 44, y: foot - 174, w: 88, h: 140 };
  p.shape(chips, "rgba(56,50,56,0.7)", (c) => {
    for (const { y, r } of LOOPS)
      for (let i = 0; i < r * 3; i++) {
        const a = (i / (r * 3)) * Math.PI * 2;
        const at = r - 5.2 + hash(i, r) * 10.4;
        c.rect(cx + Math.cos(a) * at, foot + y + Math.sin(a) * at, 1 + hash(r, i) * 0.7, 1);
      }
  });
  BOWLS.forEach((b, i) => bowl(p, cx + b.x, foot + b.y, b.lip, i + 11));
  // The water as it stands still; the running light over it is live.
  p.stroke("rgba(196,230,241,0.85)", 1.7, (c) => falls(c, cx, foot));
  // Broad leaves crowding round its foot and over the stone's edge: a dark row, then a bright one in front.
  for (const [n, dy, colours] of [
    [19, -4, ["#2f7443", "#28683b"]],
    [25, 1, ["#4a9a50", "#3f8a4a", "#62ae5c"]],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (-0.06 + (i / (n - 1)) * 1.12);
      const lx = cx + Math.cos(a) * (54 + hash(i, n) * 5);
      const ly = foot - 36 + Math.sin(a) * 13 + dy;
      const out = Math.cos(a) * 8 + (hash(i, 9) - 0.5) * 12;
      const up = i % 2 ? -13 - hash(n, i) * 5 : 8;
      p.shape({ x: lx - 16, y: ly - 20, w: 32, h: 32 }, colours[i % colours.length]!, (c) => {
        c.moveTo(lx - out * 0.2, ly);
        c.bezierCurveTo(lx - 7, ly + up * 0.4, lx + out - 5, ly + up * 0.8, lx + out, ly + up);
        c.bezierCurveTo(lx + out + 6, ly + up * 0.6, lx + 7, ly + up * 0.2, lx - out * 0.2, ly);
        c.closePath();
      });
    }
}

function falls(c: PathPen, cx: number, foot: number) {
  BOWLS.forEach((b, i) => {
    const [x, y] = lipOf(i);
    const [tx, ty] = LANDS[i]!;
    c.moveTo(cx + x, foot + y);
    c.quadraticCurveTo(cx + x + b.lip * 4, foot + y + 2, cx + (x + b.lip * 4 + tx) / 2, foot + (y + ty) / 2 + 2);
    c.lineTo(cx + tx, foot + ty);
  });
}

/** The lobby's fountain: its planter's front foot. It stands where a trough of snake plants did. */
export const LOBBY_FOUNTAIN = { x: 620, y: 726 } as const;

/** The moving light on the falling water and a ring where each fall lands: two strokes a frame. */
export function drawFountainWater(ctx: CanvasRenderingContext2D, now: number) {
  const { x, y } = LOBBY_FOUNTAIN;
  const pen = ctx as unknown as PathPen;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 1.3;
  ctx.setLineDash([3, 5]);
  ctx.lineDashOffset = -((now / 26) % 8);
  ctx.beginPath();
  falls(pen, x, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath();
  LANDS.slice(0, 3).forEach(([dx, dy], i) => {
    const k = (now / 900 + i * 0.37) % 1;
    const rx = 1.5 + k * 6;
    ctx.moveTo(x + dx + rx, y + dy + 1);
    ctx.ellipse(x + dx, y + dy + 1, rx, rx * 0.3, 0, 0, Math.PI * 2);
  });
  ctx.stroke();
  ctx.restore();
}
