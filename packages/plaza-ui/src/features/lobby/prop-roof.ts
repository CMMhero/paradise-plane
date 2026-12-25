import { celShade } from "./cel";
import { hash, shade, type Box, type Paint, type PathPen } from "./room-art-kit";

/**
 * The real roof: the putting green's painted wall of a golf landscape, its high black net and floodlights, the white
 * parapet with strips of climbing green, and the building's palms.
 */

/** The wall painted as a golf course: sky with evening clouds, rows of trees, a pond, long shadows on the fairway. */
export function golfMural(p: Paint, box: Box) {
  const { x, y, w, h } = box;
  p.box(x - 2, y, w + 4, h + 3, "#5b6157", 1.4);
  p.clip(
    (c) => c.rect(x, y, w, h),
    () => {
      p.rect(x, y, w, h, "#5f9fd0");
      p.rect(x, y + h * 0.24, w, h * 0.3, "#8fbfe0");
      p.shape(box, "rgba(240,226,214,0.75)", (c) => {
        for (let i = 0; i < 9; i++) {
          const cx = x + 20 + i * (w / 8.4);
          const cy = y + 7 + hash(i, 3) * h * 0.2;
          for (const [dx, r] of [
            [-14, 5],
            [-4, 8],
            [8, 6],
            [19, 4],
          ] as const) {
            c.moveTo(cx + dx + r * 1.8, cy);
            c.ellipse(cx + dx, cy, r * 1.8, r * 0.62, 0, 0, Math.PI * 2);
          }
        }
      });
      // Far trees, then the near stands either side of the open fairway.
      const stand = (from: number, to: number, base: number, high: number, colour: string, seed: number) => {
        p.stroke("#3d3a2b", 1.6, (c) => {
          for (let tx = from + 5; tx < to; tx += 11) {
            c.moveTo(tx, base + 1);
            c.lineTo(tx, base - high * 0.5);
          }
        });
        for (const [dy, tone] of [
          [0, -0.05],
          [-2.4, 0.03],
        ] as const)
          p.shape(box, shade(colour, tone), (c) => {
            for (let tx = from, i = 0; tx < to; tx += 8, i++) {
              const r = 7 + hash(i, seed) * 5;
              const cy = base - high * (0.55 + hash(seed, i) * 0.42) + dy;
              c.moveTo(tx + r, cy);
              c.ellipse(tx, cy, r, r * 1.15, 0, 0, Math.PI * 2);
            }
          });
      };
      stand(x, x + w, y + h * 0.56, 12, "#5d8a68", 5);
      p.shape(box, "#6fa653", (c) => {
        c.moveTo(x, y + h * 0.6);
        c.quadraticCurveTo(x + w * 0.24, y + h * 0.5, x + w * 0.46, y + h * 0.58);
        c.quadraticCurveTo(x + w * 0.75, y + h * 0.66, x + w, y + h * 0.54);
        c.lineTo(x + w, y + h);
        c.lineTo(x, y + h);
        c.closePath();
      });
      stand(x - 4, x + w * 0.2, y + h * 0.66, 34, "#2f6b45", 11);
      stand(x + w * 0.4, x + w * 0.66, y + h * 0.68, 33, "#34734a", 17);
      stand(x + w * 0.8, x + w + 6, y + h * 0.66, 29, "#2f6b45", 23);
      p.shape(box, "rgba(38,82,48,0.4)", (c) => {
        for (let i = 0; i < 12; i++) {
          const sx = x + (i / 12) * w;
          c.moveTo(sx, y + h * 0.7);
          c.lineTo(sx + 26, y + h * 0.7);
          c.lineTo(sx + 58, y + h * 0.78);
          c.lineTo(sx + 24, y + h * 0.78);
          c.closePath();
        }
      });
      p.shape(box, "#83b85f", (c) => {
        c.moveTo(x, y + h * 0.84);
        c.quadraticCurveTo(x + w * 0.4, y + h * 0.72, x + w, y + h * 0.86);
        c.lineTo(x + w, y + h);
        c.lineTo(x, y + h);
        c.closePath();
      });
      const px = x + w * 0.27;
      p.ellipse(px, y + h * 0.83, 42, 6, "#24445a");
      p.ellipse(px + 10, y + h * 0.82, 18, 3, "#6fb1dc");
    },
  );
}

/** The high black net round the green: posts, rails, and the mesh between them, along `box`. */
export function netFence(p: Paint, box: Box, step: number) {
  const { x, y, w, h } = box;
  const tall = h > w;
  const iron = "#26292c";
  p.rect(x, y, w, h, "rgba(30,34,36,0.2)");
  p.stroke("rgba(28,32,34,0.34)", 0.6, (c) => {
    for (let d = -h; d < w; d += 6) {
      const [x0, y0] = d < 0 ? [x, y - d] : [x + d, y];
      const run = Math.min(x + w - x0, y + h - y0);
      c.moveTo(x0, y0);
      c.lineTo(x0 + run, y0 + run);
      const y1 = y + h - (y0 - y);
      c.moveTo(x0, y1);
      c.lineTo(x0 + run, y1 - run);
    }
  });
  p.stroke(iron, 2.4, (c) => {
    if (tall) {
      for (const rx of [x + 1.4, x + w - 1.4]) {
        c.moveTo(rx, y);
        c.lineTo(rx, y + h);
      }
      for (let py = y; py <= y + h; py += step) {
        c.moveTo(x, py);
        c.lineTo(x + w, py);
      }
    } else {
      for (const ry of [y + 1.4, y + h - 1.4]) {
        c.moveTo(x, ry);
        c.lineTo(x + w, ry);
      }
      for (let px = x; px <= x + w; px += step) {
        c.moveTo(px, y);
        c.lineTo(px, y + h);
      }
    }
  });
}

/** A floodlight on the net's post, turned to the green, its light on the grass after dark. */
export function floodlight(p: Paint, x: number, y: number, to: -1 | 1) {
  p.stroke("#26292c", 2.2, (c) => {
    c.moveTo(x, y);
    c.lineTo(x + to * 8, y + 2);
  });
  p.box(x + to * 13 - 7, y - 3, 14, 10, "#33373b", 1.6);
  p.box(x + to * 13 - 5, y - 1.4, 10, 6.6, "#fff4cf", 1);
  p.glow(x + to * 70, y + 90, 150, "#fff0c4", 0.3, 0.8);
}

/** The green in the shade of its net: a slanting grid, very faint. */
export function netShadow(p: Paint, { x, y, w, h }: Box) {
  p.clip(
    (c) => c.rect(x, y, w, h),
    () =>
      p.stroke("rgba(24,58,24,0.10)", 3, (c) => {
        for (let i = -4; i < 9; i++) {
          c.moveTo(x + i * 96, y);
          c.lineTo(x + i * 96 + h * 0.5, y + h);
        }
        for (let i = 0; i < 9; i++) {
          c.moveTo(x, y + 40 + i * 118);
          c.lineTo(x + w, y - 30 + i * 118);
        }
      }),
  );
}

/** A bed of white pebbles, waisted like the real one by the green. */
export function pebbleBed(p: Paint, { x, y, w, h }: Box) {
  const bed = (c: PathPen, d: number) => {
    c.moveTo(x + d, y + h * 0.2);
    c.bezierCurveTo(x + d, y + d, x + w * 0.3, y + d, x + w * 0.5, y + h * 0.13 + d);
    c.bezierCurveTo(x + w * 0.7, y + d, x + w - d, y + d, x + w - d, y + h * 0.24);
    c.bezierCurveTo(x + w - d, y + h * 0.5, x + w * 0.92, y + h * 0.5, x + w - d, y + h * 0.78);
    c.bezierCurveTo(x + w - d, y + h - d, x + w * 0.7, y + h - d, x + w * 0.5, y + h * 0.88 - d);
    c.bezierCurveTo(x + w * 0.3, y + h - d, x + d, y + h - d, x + d, y + h * 0.78);
    c.bezierCurveTo(x + d, y + h * 0.6, x + w * 0.08, y + h * 0.42, x + d, y + h * 0.2);
    c.closePath();
  };
  const box = { x, y, w, h };
  p.shape(box, "#4b7a3b", (c) => bed(c, -3));
  p.shape(box, "#d5d4cd", (c) => bed(c, 0));
  p.clip(
    (c) => bed(c, 1),
    () => {
      for (const [colour, seed] of [
        ["#f3f2ed", 3],
        ["#b9b8b2", 7],
        ["#e6e4dc", 13],
      ] as const)
        p.shape(box, colour, (c) => {
          for (let i = 0; i < (w * h) / 130; i++) {
            const px = x + hash(i, seed) * w;
            const py = y + hash(seed, i) * h;
            const r = 1.8 + hash(i, seed + 1) * 1.6;
            c.moveTo(px + r, py);
            c.ellipse(px, py, r, r * 0.74, 0, 0, Math.PI * 2);
          }
        });
    },
  );
}

/** The white parapet along the roof's edge with strips of climbing green down its face. */
export function plantWall(p: Paint, { x, y, w, h }: Box) {
  p.box(x, y, w, h, celShade("#eceeec", 0.2), 0);
  p.rect(x, y, w, h - 3, "#eceeec");
  p.rect(x, y, w, 5, "#ffffff");
  p.rect(x, y + h - 3, w, 3, "#a9aeb0");
  p.stroke("rgba(120,128,134,0.34)", 0.8, (c) => {
    for (let jx = x + 60; jx < x + w; jx += 120) {
      c.moveTo(jx, y + 5);
      c.lineTo(jx, y + h - 3);
    }
  });
  for (let sx = x + 14, k = 0; sx < x + w - 30; sx += 52, k++)
    climbers(p, { x: sx, y, w: 20 + hash(k, 2) * 12, h: h - 4 + hash(k, 5) * 10 }, k);
}

const CLIMBER_TONES = [
  ["#2f6f3d", 3, 5.4],
  ["#3f8a47", 9, 4.6],
  ["#62a94f", 15, 3.2],
] as const;
function climberLayer(
  p: Paint,
  { x, y, w, h }: Box,
  seed: number,
  [colour, tone, size]: (typeof CLIMBER_TONES)[number],
) {
  const leaves = Math.round((w * h) / 48);
  p.shape({ x: x - 6, y: y - 6, w: w + 12, h: h + 12 }, colour, (c) => {
    for (let i = 0; i < leaves; i++) {
      const lx = x + hash(seed + tone, i) * w;
      const ly = y + 2 + hash(i, seed + tone) * h;
      const r = size * (0.7 + hash(i + 9, seed) * 0.6);
      c.moveTo(lx + r, ly);
      c.ellipse(lx, ly, r, r * 0.8, 0, 0, Math.PI * 2);
    }
  });
}

/** One strip of climbing green: dark leaves behind, light ones in front that sway (prop-sway.ts). */
export function climbers(p: Paint, box: Box, seed: number) {
  if (!p.rich) return p.rect(box.x, box.y, box.w, box.h, "#3f8a47");
  climberLayer(p, box, seed, CLIMBER_TONES[0]);
  climberLayer(p, box, seed, CLIMBER_TONES[1]);
  // A whole bed of it stands still but for the sprigs that stick out (`bedSprigs`).
  if (box.h > 60) return climberLayer(p, box, seed, CLIMBER_TONES[2]);
  // A few cuts of the front leaves serve every strip.
  p.mark?.(`climber:${Math.round(box.w / 6) * 6},${Math.round(box.h / 8) * 8},${seed % 3}`, box.x, box.y);
}
/** Loose sprigs along a bed of climbers, for the wind, from `y0` to `y1`. */
export function bedSprigs(p: Paint, x: number, w: number, y0: number, y1: number) {
  for (let y = y0 + 14, i = 0; y < y1; y += 26 + hash(i, x) * 14, i++)
    p.mark?.(`sprig:${i % 4}`, x + 4 + hash(x, i) * (w - 8), y);
}
export const climberLeaves = (p: Paint, box: Box, seed: number) => climberLayer(p, box, seed, CLIMBER_TONES[2]);

/** A tall palm: a ringed trunk with a slight lean and a crown of long feathered fronds. Stands where a tree's trunk would. */
export function palm(p: Paint, trunkX: number, trunkY: number) {
  const cx = trunkX + 12;
  const base = trunkY + 17;
  const top = trunkY - 62;
  const lean = (hash(trunkX, trunkY) - 0.5) * 16;
  if (!p.rich) {
    p(cx - 4, top, 8, base - top, "#8c7a62");
    p(cx - 40, top - 20, 80, 34, "#3f8f5a");
    return;
  }
  if (p.crown) p.crown(cx, base - 3, 50, 34, 30);
  else p.contact(cx + 2, base, 40, 12, 0.28);
  p.contact(cx, base, 13, 4.6, 0.32);
  const bark = "#a89a86";
  const box = { x: cx - 14, y: top, w: 28, h: base - top + 4 };
  const trunk = (c: PathPen, from: number, to: number) => {
    c.moveTo(cx + from * 7, base + 2);
    c.quadraticCurveTo(cx + from * 4 + lean * 0.2, trunkY - 20, cx + lean + from * 4, top);
    c.lineTo(cx + lean + to * 4, top);
    c.quadraticCurveTo(cx + to * 4 + lean * 0.2, trunkY - 20, cx + to * 7, base + 2);
    c.closePath();
  };
  p.shape(box, celShade(bark, 0.26), (c) => trunk(c, -1, 1));
  p.shape(box, bark, (c) => trunk(c, -1, 0.3));
  p.stroke("rgba(70,56,48,0.4)", 0.9, (c) => {
    for (let i = 1; i < 11; i++) {
      const t = i / 11;
      const ty = base + (top - base) * t;
      const tx = cx + lean * t * t;
      c.moveTo(tx - 5.5 + t * 1.8, ty);
      c.quadraticCurveTo(tx, ty + 2, tx + 5.5 - t * 1.8, ty);
    }
  });
  const hx = cx + lean;
  palmFronds(p, hx, top, "back");
  p.mark?.("palm", hx, top);
}

/** The palm's crown round its heart: the fronds at the back, or the near ones, which sway (prop-sway.ts). */
export function palmFronds(p: Paint, hx: number, top: number, layer: "back" | "front") {
  const crown = { x: hx - 64, y: top - 46, w: 128, h: 92 };
  // Fronds from the back round to the front: a drooping rib with leaflets off both sides.
  const fronds = [
    [-2.5, 44],
    [-0.64, 44],
    [-1.57, 40],
    [-2.05, 48],
    [-1.1, 48],
    [-2.95, 52],
    [-0.2, 52],
    [2.72, 44],
    [0.42, 44],
    [2.1, 32],
    [1.05, 32],
  ] as const;
  fronds.forEach(([a, long], k) => {
    if (k < 5 !== (layer === "back")) return;
    const green = ["#2f7443", "#2f7443", "#357f49", "#3a874d", "#3a874d", "#43944f", "#43944f", "#53a757"][
      Math.min(7, k)
    ]!;
    const ex = hx + Math.cos(a) * long;
    const ey = top + Math.sin(a) * long * 0.62 + 15;
    const mx = hx + Math.cos(a) * long * 0.5;
    const my = top + Math.sin(a) * long * 0.62 - 9;
    const at = (t: number): [number, number] => [
      (1 - t) ** 2 * hx + 2 * t * (1 - t) * mx + t * t * ex,
      (1 - t) ** 2 * top + 2 * t * (1 - t) * my + t * t * ey,
    ];
    p.shape(crown, green, (c) => {
      const N = 9;
      for (const s of [-1, 1])
        for (let i = 1; i <= N; i++) {
          const [px, py] = at(i / N);
          const [qx, qy] = at((i - 0.8) / N);
          const reach = 13 * Math.sin((i / (N + 1)) * Math.PI) + 3;
          const dx = px - qx;
          const dy = py - qy;
          const d = Math.hypot(dx, dy) || 1;
          c.moveTo(qx, qy);
          c.lineTo(px + (-dy / d) * reach * s + dx * 0.9, py + (dx / d) * reach * s + dy * 0.9 + 3);
          c.lineTo(px, py);
          c.closePath();
        }
    });
    p.stroke(shade(green, 0.13), 1.1, (c) => {
      c.moveTo(hx, top);
      c.quadraticCurveTo(mx, my, ex, ey);
    });
  });
  if (layer === "front") p.ellipse(hx, top + 2, 4.6, 3.6, "#6b8f3f");
}
