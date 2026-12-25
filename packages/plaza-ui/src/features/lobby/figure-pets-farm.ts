import { onSkull } from "./figure-pets-animals";
import type { Coat } from "./figure-pets-coats";
import {
  arc3,
  bird,
  type Bird,
  celShade,
  four,
  J,
  lighten,
  lite,
  oval,
  type PetArt,
  type PetPose,
  poly,
  SIDES,
  stroke,
  vol,
} from "./figure-pets-draw";
import { atHead, headSeen, headSide, turnHead } from "./figure-pets-heads";
import { curls } from "./figure-pets-home";
import { LATE_HEADS as HEADS } from "./figure-pets-late-heads";
import { locks, ribbon, ribX, ribY, soft } from "./figure-pets-shapes";
import { lerp } from "./procedural";

/** From the village and the woods round it: cow, goat, rooster, squirrel, water buffalo, deer, wolf. */

type Ctx = CanvasRenderingContext2D;

/** A horn from (x, y) through a bend to its tip, ringed near the root. `w` half its root. */
export function horn(
  c: Ctx,
  fill: string,
  x: number,
  y: number,
  bx: number,
  by: number,
  tx: number,
  ty: number,
  w: number,
  rings = 0,
): void {
  const a = Math.atan2(by - y, bx - x) + Math.PI / 2;
  const nx = Math.cos(a) * w;
  const ny = Math.sin(a) * w;
  for (let i = lite ? 1 : 0; i < 2; i++) {
    const k = i === 0 ? 1.18 : 0.94;
    c.fillStyle = i === 0 ? celShade(fill, 0.3) : fill;
    c.beginPath();
    c.moveTo(x + nx * k, y + ny * k);
    c.quadraticCurveTo(bx + nx * k * 0.8, by + ny * k * 0.8, tx, ty);
    c.quadraticCurveTo(bx - nx * k * 0.8, by - ny * k * 0.8, x - nx * k, y - ny * k);
    c.fill();
  }
  if (lite || rings === 0) return;
  c.strokeStyle = celShade(fill, 0.3);
  c.lineWidth = w * 0.26;
  c.beginPath();
  for (let i = 1; i <= rings; i++) {
    const k = i / (rings + 2.4);
    const u = 1 - k;
    const px = u * u * x + 2 * u * k * bx + k * k * tx;
    const py = u * u * y + 2 * u * k * by + k * k * ty;
    c.moveTo(px + nx * u * 0.9, py + ny * u * 0.9);
    c.lineTo(px - nx * u * 0.9, py - ny * u * 0.9);
  }
  c.stroke();
}

/** Blotches with soft edges, as a cow's lie: over the rump, the middle, the shoulder. */
const BLOTCH = [-0.9, -0.5, -0.2, -1.05, 0.7, -0.86, 1.06, -0.1, 0.58, 0.5, 0.2, 1.02, -0.6, 0.74, -1.08, 0.2] as const;

const cow = four({
  face: HEADS.cow,
  marked: true,
  len: 8.2,
  rh: 3.6,
  rs: 3.6,
  leg: 4.4,
  foot: "cloven",
  skin: "bare",
  tuck: 0,
  lw: 2.1,
  hr: 4,
  hx: 3.2,
  hy: -3.6,
  neck: [3, 2.4],
  ear: "side",
  tail: { len: 9.4, up: -0.75, on: -0.32, w0: 1.1, w1: 0.8, beat: 520, tip: "dark" },
  paw: "dark",
  hide(c, co, hx, hy, sx, sy, f) {
    if (co.dark === "#5a3324") return oval(c, hx - 1.6 * f, hy + 0.8, 2.4, 3.2, co.belly);
    if (co.accent === "#c9ccd6") return;
    soft(c, co.dark, BLOTCH, hx - 0.6 * f, hy - 1.6, 2.7, 2.5);
    soft(c, co.dark, BLOTCH, lerp(hx, sx, 0.6), lerp(hy, sy, 0.6) - 0.6, -1.9, 2.4);
    soft(c, co.dark, BLOTCH, sx + 1.4 * f, sy - 2.6, 2, -1.8);
  },
  under(c, p, _co, hx, hy) {
    if (p.nap > 0.5 || p.sit > 0.5 || p.lie > 0.5) return;
    // An udder.
    vol(c, hx + 1.4 * p.f, hy + 3.6, 1.7, 1.3, "#f6bcb4");
    for (const d of [-0.6, 0.7])
      stroke(
        c,
        "#e89a98",
        0.6,
        hx + (1.4 + d) * p.f + d * (1 - p.f),
        hy + 4.5,
        hx + (1.4 + d) * p.f + d * (1 - p.f),
        hy + 5.3,
      );
  },
  nape(c, p) {
    if (p.e < -0.3) return;
    // The strap and its bell, swinging out of step with the feet.
    const x = lerp(J.sx, J.x, 0.62);
    const y = lerp(J.sy, J.y, 0.62) + 2.5;
    arc3(c, "#c2453a", 1, x - 1.8, y - 2, x, y + 0.7, x + 2, y - 1.4);
    c.save();
    c.translate(x + 0.4 * p.f, y);
    c.rotate((p.drag * 0.4 - p.bounce * 0.26 + (p.t ? Math.sin(p.phase * 2 - 1) * 0.34 * p.walk : 0)) * 1);
    soft(c, "#d99a2c", BELL, 0.1, 0.1, 1.45, 1.7);
    soft(c, "#ffd05a", BELL, 0, 0, 1.24, 1.5);
    oval(c, 0, 2.5, 0.5, 0.5, "#8a5a1c");
    c.restore();
  },
  over(c, p, co, m) {
    onSkull(c, m, (r) => {
      for (const e of SIDES) {
        const x = r * atHead(-0.02, e * 0.44);
        horn(
          c,
          "#f3e6c8",
          x,
          -r * 0.74,
          x + e * r * 0.44 * (1 - Math.abs(headSide()) * 0.6),
          -r * 0.94,
          x + (e * 0.34 * (1 - Math.abs(headSide())) + 0.26 * headSide()) * r,
          -r * 1.36,
          r * 0.13,
        );
      }
      curls(c, r * atHead(0.12), -r * 0.8, r * 0.26, co.accent === "#c9ccd6" ? co.dark : co.body);
      if (co.accent === "#c9ccd6" && headSeen())
        locks(c, co.body, r * atHead(0.3, -0.7), -r * 0.7, r * atHead(0.5, 0.7), -r * 0.7, r * 0.66, 4, p.drag);
      // Forever chewing: a stalk goes round and round at the corner of its mouth.
      if (!headSeen() || p.nap > 0.4 || p.walk > 0.4 || lite) return;
      const chew = p.t ? p.t / 210 : 0;
      const x = r * atHead(1.3, 0.24);
      const dx = Math.cos(chew) * 0.4;
      arc3(
        c,
        "#6fae4c",
        0.55,
        x,
        r * 0.64,
        x + 1 * (headSide() || 1) + dx,
        r * 0.6,
        x + 2.2 * (headSide() || 1) + dx,
        r * 0.9 + Math.sin(chew) * 0.5,
      );
    });
  },
});
const BELL = [-0.42, 0, 0.42, 0, 0.66, 0.9, 1.02, 1.44, 0, 1.62, -1.02, 1.44, -0.66, 0.9] as const;

const goat = four({
  face: HEADS.goat,
  len: 6,
  rh: 3,
  rs: 3,
  leg: 3.9,
  foot: "cloven",
  tuck: 0.02,
  lw: 1.45,
  hr: 3.6,
  hx: 2.4,
  hy: -5.4,
  neck: [2.2, 1.7],
  ear: "side",
  tail: { len: 3.4, up: 1.1, on: 0.4, w0: 1.4, w1: 1.9, beat: 120, plump: true },
  paw: "dark",
  hide(c, co, hx, hy, sx, sy) {
    // A dark line down the back.
    if (!lite) arc3(c, co.dark, 1.3, hx - 2, hy - 2.7, (hx + sx) / 2, (hy + sy) / 2 - 2.6, sx + 1.4, sy - 2.9);
  },
  nape(c, p, co) {
    // Shaggy under the neck.
    locks(
      c,
      co.belly,
      lerp(J.sx, J.x, 0.2) + 1 * p.f,
      J.sy - 0.6,
      lerp(J.sx, J.x, 0.8) + 1.4 * p.f,
      J.y + 1.6,
      2,
      3,
      p.drag * p.f,
    );
  },
  over(c, p, co, m) {
    onSkull(c, m, (r) => {
      // Horns that go up and sweep back, ringed.
      const s = headSide();
      for (const e of SIDES) {
        const x = r * atHead(0.16, e * 0.28);
        horn(
          c,
          co.accent,
          x,
          -r * 0.7,
          x - r * 0.05 * s + e * r * 0.16 * (1 - Math.abs(s)),
          -r * 1.62,
          x - r * 0.95 * s + e * r * 0.52 * (1 - Math.abs(s)),
          -r * 1.56,
          r * 0.15,
          4,
        );
      }
      if (!headSeen()) return;
      const x = r * atHead(0.98);
      const lag = p.drag * 0.8 * p.f - p.bounce * 0.3 + (p.t ? Math.sin(p.t / 380) * 0.16 : 0);
      locks(
        c,
        co.belly === "#8d8796" ? co.belly : co.dark,
        x - r * 0.24,
        r * 0.64,
        x + r * 0.2,
        r * 0.64,
        r * 0.8,
        2,
        lag,
      );
    });
  },
});

// ---------------------------------------------------------------------------------------------
// Rooster

const SICKLE = [
  [1.9, 7.6, 0],
  [1.5, 7.2, 1],
  [1.1, 6.4, 0],
  [0.72, 5.6, 1],
  [0.32, 4.8, 0],
] as const;
const ROOSTER: Bird = {
  bw: 4.4,
  bh: 3.7,
  by: -7.2,
  hr: 2.9,
  hx: 3.2,
  hy: -6.2,
  wing: {
    arm: 2.4,
    fore: 3.2,
    hand: 1.6,
    prim: [4, 4.9, 0.85],
    sec: [5, 4.6, 1.02],
    thick: 1.3,
    rest: -0.18,
    high: 0.8,
  },
  feet: 1.7,
  face: HEADS.rooster,
  rump(c, p, co, x, y) {
    // Long sickles, up and over, each a beat behind the last.
    const away = 1 - p.f;
    for (let i = 0; i < SICKLE.length; i++) {
      const [a, l, dark] = SICKLE[i]!;
      const s = p.drag * 0.16 + (p.t ? Math.sin(p.t / 420 - i * 0.5) * 0.05 : 0) - p.bounce * 0.03;
      const b = a - s;
      const dx = -Math.cos(b) * l * p.f + (i - 2) * 1.3 * away;
      const dy = -Math.sin(b) * l;
      const tx = x + dx - (3.4 - i * 0.2) * p.f + (i - 2) * 0.8 * away;
      const ty = y + dy + 1.4 + i * 0.5;
      const fill = dark ? co.dark : lighten(co.dark, 0.14);
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(x - 0.5, y + 0.6);
      c.bezierCurveTo(x + dx * 0.5 - 0.9, y + dy * 0.66, x + dx - 0.8, y + dy - 0.7, tx, ty);
      c.bezierCurveTo(x + dx + 0.6, y + dy + 1.4, x + dx * 0.5 + 1.2, y + dy * 0.5 + 0.8, x + 0.7, y + 1.3);
      c.fill();
    }
  },
  hackle(c, p, co, x, y) {
    // A cape of pointed feathers from the head over the shoulders.
    const by = -8.4;
    stroke(c, co.belly, 3.4, x - 0.3 * p.f, y + 1, x * 0.62, by);
    locks(
      c,
      celShade(co.belly, 0.12),
      x * 0.62 - 3 * lerp(0.8, 1, p.f),
      by - 0.6,
      x * 0.62 + 2.8,
      by - 0.2,
      3.2,
      5,
      p.drag * 0.7 * p.f,
    );
    locks(c, co.belly, x * 0.8 - 2.2, (y + by) / 2 - 0.4, x * 0.8 + 2.1, (y + by) / 2, 2.8, 4, p.drag * 0.5 * p.f);
  },
  crown(c, p, _co, r) {
    // The comb, five points, and it wobbles.
    const w = p.bounce * 0.12 + p.drag * 0.14 + (p.shake ? Math.sin(p.t / 26) * 0.2 * p.shake : 0);
    const k = lerp(0.42, 1, Math.abs(headSide()));
    c.save();
    c.rotate(-w * p.f);
    c.fillStyle = "#e23a3a";
    c.beginPath();
    c.moveTo(-r * 0.7 * k, -r * 0.5);
    for (let i = 0; i < 5; i++) {
      const a = lerp(-0.86, 0.72, i / 4) * k;
      const h = [0.98, 1.36, 1.6, 1.5, 1.2][i]!;
      c.quadraticCurveTo(r * (a - 0.13 * k), -r * h, r * a, -r * h);
      c.quadraticCurveTo(r * (a + 0.13 * k), -r * h, r * (a + 0.2 * k), -r * 0.96);
    }
    c.lineTo(r * 0.7 * k, -r * 0.4);
    c.fill();
    c.restore();
  },
};
const rooster: PetArt = {
  width: 5,
  draw(c, p, co) {
    const m = bird(c, ROOSTER, p, co);
    if (m.front) {
      // Wattles, swinging after the head.
      const s = (p.drag * 0.8 - p.bounce * 0.2) * p.f;
      turnHead(p, HEADS.rooster);
      for (const e of SIDES) {
        if (e * headSide() > 0.6) continue;
        const x = m.hx + 2.9 * atHead(0.72, e * 0.24);
        soft(c, e < 0 ? "#e23a3a" : "#c22f34", WATTLE, x - s * 0.3, m.hy + 1.5, 0.85, 2);
      }
      // It crows when it stretches: three short lines on the air.
      if (p.yawn > 0.4 && p.t && !lite)
        for (let i = -1; i < 2; i++) {
          const k = 2.4 + Math.sin(p.t / 90) * 0.4;
          stroke(
            c,
            "rgba(110,96,80,0.6)",
            0.5,
            m.hx + (3.8 + k * 0.4) * p.f,
            m.hy + i * 1.6 - 1,
            m.hx + (4.6 + k) * p.f,
            m.hy + i * 2.4 - 1.6,
          );
        }
    }
    return m;
  },
};
const WATTLE = [-0.4, 0, 0.4, 0, 0.86, 0.6, 0.5, 1.08, -0.5, 1.08, -0.86, 0.6] as const;

// ---------------------------------------------------------------------------------------------

const squirrel = four({
  face: HEADS.squirrel,
  len: 4.8,
  rh: 2.7,
  rs: 2.4,
  leg: 2.4,
  foot: "hand",
  tuck: 0.1,
  lw: 1.5,
  hr: 3.7,
  hx: 1.7,
  hy: -4,
  chest: 1.12,
  ear: "point",
  tail: "none",
  hands: true,
  hide(c, co, _hx, _hy, sx, sy, f) {
    oval(c, sx + 1.4 * f, sy + 1, 1.8, 3, co.belly);
  },
  under(c, p, co, hx, hy) {
    if (p.e >= -0.2) brush(c, p, co, hx, hy);
  },
  over(c, p, co, m) {
    if (p.e < -0.2) brush(c, p, co, J.hx, J.hy);
    if (p.groom < 0.25 || !headSeen()) return;
    // An acorn, turned round and round in its paws.
    c.save();
    c.translate(m.hx + m.hr * 0.95 * p.f, m.hy + m.hr * 1);
    c.rotate(p.t ? Math.sin(p.t / 260) * 0.5 : 0);
    soft(c, "#c98a4a", NUT, 0, 0, 1.4, 1.6);
    soft(c, "#7a4c2c", CAP, 0, -0.5, 1.6, 1.1);
    stroke(c, "#7a4c2c", 0.4, 0, -1.3, 0.2, -1.9);
    c.restore();
  },
});
const NUT = [-0.9, -0.4, 0.9, -0.4, 0.86, 0.5, 0, 1.3, -0.86, 0.5] as const;
const CAP = [-1, 0.2, -0.86, -0.7, 0, -1.02, 0.86, -0.7, 1, 0.2, 0, 0.46] as const;
const FULL = (k: number): number => 1.5 + Math.sin(k ** 0.8 * Math.PI) * 1.5 + k * 0.5;
const INNER = (k: number): number => FULL(k) * 0.72;
const CORE = (k: number): number => Math.sin(k * Math.PI) * 0.8;
/** The tail: as big as the rest of it, up over its back and out again at the top, a pale edge to its fur. */
function brush(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  const { f, e } = p;
  const run = p.walk * (1 - p.nap);
  const flick = (p.t ? Math.sin(p.t / 900) * 0.3 : 0) + p.ear * 1.1 + p.bounce * 0.5;
  const x0 = hx - 1.8 * f;
  const y0 = hy + 0.6;
  // Streaming out behind on the run, an s at rest, wrapped round it asleep.
  const mx = x0 - lerp(lerp(4.2, 5.4, run), 1, p.nap) * f;
  const my = y0 - lerp(lerp(5.4, 1.6, run), 1, p.nap) + Math.max(0, e) * -2;
  const tx = x0 - lerp(lerp(2.2, 11, run), -5.2, p.nap) * f + flick * (1 - f);
  const ty = Math.min(-1.4, y0 - lerp(lerp(12.6, 2.2, run), -0.6, p.nap) + flick);
  const cx = x0 - lerp(lerp(5.4, 9, run), -1, p.nap) * f;
  const cy = Math.min(-1.4, y0 - lerp(lerp(11.4, 3.2, run), -0.6, p.nap));
  // Points along the way, for one smooth plume that fills and closes again.
  for (let i = 0; i < 10; i++) {
    const k = i / 9;
    const u = 1 - k;
    const hold = 3 * u * k;
    ribX[i] = u ** 3 * x0 + hold * u * mx + hold * k * cx + k ** 3 * tx;
    ribY[i] = Math.min(-1.6, u ** 3 * y0 + hold * u * my + hold * k * cy + k ** 3 * ty);
  }
  ribbon(c, lighten(co.body, 0.3), 10, FULL);
  ribbon(c, co.body, 10, INNER);
  if (!lite) ribbon(c, co.dark, 10, CORE, 0, 0.9);
}

// ---------------------------------------------------------------------------------------------

const buffalo = four({
  face: HEADS.buffalo,
  len: 8.6,
  rh: 3.9,
  rs: 4,
  leg: 4.3,
  foot: "cloven",
  skin: "bare",
  tuck: -0.02,
  lw: 2.6,
  hr: 4,
  hx: 3.8,
  hy: -2,
  chest: 0.9,
  neck: [3.4, 2.7],
  ear: "side",
  tail: { len: 8.4, up: -0.8, on: -0.3, w0: 1.2, w1: 0.8, beat: 620, tip: "dark" },
  paw: "dark",
  hide(c, co, _hx, _hy, sx, sy, f) {
    // Two pale crescents at the throat, as they have.
    if (J.e > -0.3) arc3(c, co.belly, 0.8, sx + 1.4 * f, sy + 0.4, sx + 2.6 * f, sy + 2, sx + 3.8 * f, sy + 0.6);
    if (!lite) arc3(c, celShade(co.body, 0.16), 0.5, sx - 2.6 * f, sy - 3, sx - 1.6 * f, sy, sx - 2.4 * f, sy + 3);
  },
  over(c, p, co, m) {
    onSkull(c, m, (r) => {
      // The horns: flat out to the sides and round up to a point, wider than its body.
      const s = Math.abs(headSide());
      const seen = headSide() < 0 ? -1 : 1;
      for (const e of SIDES) {
        const x = r * atHead(-0.04, e * 0.4);
        const out = e * (1 - s * 0.62) - 0.4 * s * seen;
        horn(
          c,
          co.accent,
          x,
          -r * 0.62,
          x + out * r * 1.5,
          -r * (0.7 + 0.1 * s),
          x + out * r * 1.62 + e * r * 0.1,
          -r * (1.5 + (e > 0 ? 0.1 : 0)),
          r * 0.2,
          5,
        );
      }
      locks(c, co.dark, r * atHead(0.1, -0.3), -r * 0.8, r * atHead(0.3, 0.3), -r * 0.8, r * 0.36, 3, p.drag * 0.4);
    });
    // A small white egret rides along while it stands about, and minds its own business.
    if (lite || !p.t) return;
    const on = Math.max(p.sit, p.lie, p.nap) * (1 - p.walk) * (1 - p.hop);
    if (on < 0.6 || p.shake > 0.1) return;
    const k = (on - 0.6) / 0.4;
    const x = m.bx - 1.6 * p.f;
    const y = m.by - (1 - k) * 8;
    const peck = Math.max(0, Math.sin(p.t / 1_300 + p.seed)) ** 6;
    const hx = x + (1.6 + peck * 0.6) * (p.f + 0.3);
    const hy = y - 4.3 + peck * 2.6;
    c.globalAlpha *= k;
    stroke(c, "#4a4450", 0.35, x - 0.2, y - 1, x - 0.1, y + 0.7);
    soft(c, "#ffffff", EGRET, x, y - 1.6, 1.9, 1.2);
    arc3(c, "#ffffff", 0.75, x + 0.9, y - 1.8, x + 2, y - 3, hx, hy);
    oval(c, hx, hy, 0.68, 0.6, "#ffffff");
    poly(c, "#f2a93a", hx + 0.4, hy - 0.2, hx + 2, hy + 0.35 + peck, hx + 0.4, hy + 0.3);
    oval(c, hx + 0.2, hy - 0.1, 0.17, 0.17, "#241f26");
    c.globalAlpha /= k;
  },
});
const EGRET = [-1.3, 0.3, -0.5, -0.8, 0.6, -0.9, 1, 0, 0.4, 0.9, -0.5, 0.8] as const;

const SPOTS = [
  [-0.2, -1.4],
  [0.1, -2.1],
  [0.36, -1.3],
  [0.6, -2.1],
  [0.84, -1.3],
  [0.02, -0.4],
  [0.5, -0.2],
  [0.24, 0.6],
] as const;
const deer = four({
  face: HEADS.deer,
  marked: true,
  len: 6.6,
  rh: 2.8,
  rs: 2.8,
  leg: 5.2,
  foot: "cloven",
  skin: "bare",
  tuck: 0.28,
  lw: 1.35,
  hr: 3.5,
  hx: 2.7,
  hy: -7.2,
  neck: [2.2, 1.6],
  ear: "leaf",
  tail: { len: 3.6, up: 0.2, on: 0.3, w0: 1.5, w1: 2, beat: 160, plump: true, tone: "belly" },
  paw: "dark",
  hide(c, co, hx, hy, sx, sy) {
    c.fillStyle = co.belly;
    c.beginPath();
    for (let i = 0; i < (lite ? 5 : 8); i++) {
      const [k, d] = SPOTS[i]!;
      const x = lerp(hx, sx, k);
      const y = lerp(hy, sy, k) + d;
      c.moveTo(x + 0.55, y);
      c.ellipse(x, y, 0.55, 0.42, 0.4, 0, Math.PI * 2);
    }
    c.fill();
  },
  over(c, _p, co, m) {
    // Antlers: a beam that goes back and up, tines off the front of it.
    onSkull(c, m, (r) => {
      const s = headSide();
      c.lineCap = "round";
      for (const e of SIDES) {
        const x = r * atHead(0.02, e * 0.3);
        const out = e * (1 - Math.abs(s) * 0.7) - 0.36 * s;
        const tx = x + out * r * 1.1;
        horn(
          c,
          co.accent,
          x,
          -r * 0.7,
          x + out * r * 1.24,
          -r * 1.3,
          tx - out * r * 0.3 + 0.2 * r * s,
          -r * 2.26,
          r * 0.13,
        );
        for (const [k, l] of [
          [0.3, 0.52],
          [0.62, 0.6],
        ] as const) {
          const px = lerp(x, x + out * r * 0.82, k * 1.2);
          const py = lerp(-r * 0.7, -r * 2, k);
          horn(
            c,
            co.accent,
            px,
            py,
            px + r * (0.16 * s + e * 0.14),
            py - r * l * 0.4,
            px + r * (0.34 * s + e * 0.06),
            py - r * l,
            r * 0.085,
          );
        }
      }
    });
  },
});

const wolf = four({
  face: HEADS.wolf,
  len: 8,
  rh: 2.8,
  rs: 3.2,
  leg: 4.7,
  socks: true,
  legs: "belly",
  paw: "belly",
  tuck: 0.36,
  lw: 1.75,
  hr: 4,
  hx: 2.5,
  hy: -3.6,
  neck: [2.6, 2.2],
  ear: "point",
  // Hung low and full, not waved about.
  tail: { len: 9, up: -0.5, on: 0.12, w0: 2.2, w1: 4.2, beat: 900, plump: true, tip: "dark" },
  hide(c, co, hx, hy, sx, sy, f) {
    // A dark saddle, frayed at its lower edge.
    locks(c, co.dark, hx - 1.8 * f, hy - 2.2, sx + 1.4 * f, sy - 2.2, 2.1, 6, 0.8 * f);
  },
  nape(c, p, co) {
    // The ruff: two layers of long fur off the neck, thickest at the chest.
    const x = lerp(J.sx, J.x, 0.4);
    const y = lerp(J.sy, J.y, 0.4);
    const lag = p.drag * 0.9 * p.f;
    if (!lite) locks(c, celShade(co.body, 0.14), x - 3.7 * lerp(0.9, 1, p.f), y - 0.8, x + 2.6, y + 1.4, 2.8, 5, lag);
    soft(c, co.body, BLOTCH, x - 0.7 * p.f, y - 0.4, 3.5, 2.9);
    if (p.e < -0.3) return;
    // White down the front of it, softly parted.
    locks(
      c,
      co.belly,
      x - 0.6 * p.f - 2.4 * (1 - p.f),
      y + 1.2,
      x + 3.2 * lerp(0.76, 1, p.f),
      y + 0.8,
      2.3,
      4,
      lag * 0.8,
    );
    soft(c, co.belly, BLOTCH, x + 1.3 * p.f, y + 1.3, lerp(3, 2.4, p.f), 2.2);
  },
  over(c, p, _co, m) {
    if (p.howl < 0.5 || lite || !p.t) return;
    // The sound of it, going up.
    for (let i = 0; i < 3; i++) {
      const k = (p.t / 1_100 + i / 3) % 1;
      const r = 1 + k * 2.4;
      const x = m.hx + (4 + k * 5) * p.f;
      const y = m.hy - 6 - k * 6;
      c.strokeStyle = `rgba(110,124,160,${0.6 * (1 - k) * p.howl})`;
      c.lineWidth = 0.5;
      c.beginPath();
      c.arc(x, y, r, -1.6, 0.2);
      c.stroke();
    }
  },
});

export const FARM_PETS = { cow, goat, rooster, squirrel, buffalo, deer, wolf };
