import { LINKS } from "./companion-spine";
import {
  arc3,
  birdFeet,
  celShade,
  facesUs,
  four,
  headMount,
  hookedBeak,
  tableHead,
  INK,
  lighten,
  lite,
  mount,
  mouthOn,
  on,
  oval,
  poly,
  seen,
  setBack,
  setEyes,
  setMount,
  shade,
  SIDES,
  spots,
  spring2,
  stroke,
  TAU,
  turnFace,
  vol,
  waddle,
  J,
  type Mount,
  type PetArt,
  type PetPose,
} from "./figure-pets-draw";
import { HEADS } from "./figure-pets-head-table";
import { soft } from "./figure-pets-shapes";
import { beating, feathered, perchedWing, skinned, type Skin, type Wing } from "./figure-pets-wings";
import { atHead, headFront, headSeen, headSide, turnHead, type Head } from "./figure-pets-heads";
import type { Coat } from "./figure-pets-coats";
import { clamp, clamp01, lerp, smoothstep } from "./procedural";

/**
 * The animals of 2.48. The four-legged ones are rows of the shared rig (`figure-pets-draw.ts`) with their
 * own marks; the others have a drawer each, for the way each moves: the snake along its own track, the bat
 * hanging, the crab sideways, the octopus on its arms and then its jet, the tarsier in long upright leaps.
 */

type Ctx = CanvasRenderingContext2D;
const DEEP = 0.42;

/** A mark on the round skull at `x`, `y` (head radii, as seen side on), out of sight when it has turned away. */
export function onSkull(c: Ctx, m: Mount, draw: (r: number) => void) {
  c.save();
  c.translate(m.hx, m.hy);
  c.rotate(m.rot);
  draw(m.hr);
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// Four-legged

const pig = four({
  face: HEADS.pig,
  len: 6.4,
  rh: 3.6,
  rs: 3.5,
  leg: 2.1,
  foot: "cloven",
  skin: "bare",
  tuck: 0.02,
  lw: 1.9,
  hr: 4.2,
  hx: 1.9,
  hy: -2.7,
  chest: 0.86,
  ear: "fold",
  tail: "pig",
  paw: "dark",
  flops: true,
  hide(c, co, hx, hy, sx, sy) {
    if (co.dark === "#5b525c") spots(c, co.dark, hx, hy, sx, sy, [0.05, -1.5, 1.3, 0.55, 0.3, 1, 0.9, -1.7, 0.9]);
  },
  over(c, p, _co, m) {
    if (p.sniff > 0.3 && p.t && !lite) {
      // Crumbs of dirt thrown up by its rooting.
      for (let i = 0; i < 3; i++) {
        const q = (p.t / 520 + i / 3) % 1;
        const r = 0.5 * (1 - q) * p.sniff;
        oval(c, m.hx + (2.4 + q * 3 + i * 0.6) * p.f, -0.6 - Math.sin(q * Math.PI) * 2.6, r, r, "#8a6a4a");
      }
    }
  },
});

const mouseDeer = four({
  face: HEADS["mouse-deer"],
  len: 4.8,
  rh: 2.9,
  rs: 2.4,
  leg: 4.2,
  foot: "cloven",
  tuck: 0.24,
  lw: 0.95,
  hr: 3.3,
  hx: 2.3,
  hy: -4,
  ear: "leaf",
  tail: "stub",
  paw: "dark",
  pronks: true,
  hide(c, co, hx, hy, sx, sy, f) {
    // White stripes down the throat and a darker back.
    arc3(c, co.dark, 1.6, hx - 2.4 * f, hy - 2.7, (hx + sx) / 2, (hy + sy) / 2 - 3.4, sx + f, sy - 2.4);
    for (const x of [0.5, 1.9]) stroke(c, co.belly, 0.7, sx + x * f, sy - 1.4, sx + (x + 0.7) * f, sy + 1.4);
  },
});

const monkey = four({
  face: HEADS.monkey,
  len: 5.4,
  rh: 2.7,
  rs: 2.9,
  leg: 3.2,
  high: 1.3,
  foot: "hand",
  lw: 1.6,
  hr: 4.3,
  hx: 1.7,
  hy: -4.1,
  chest: 1.06,
  ear: "cup",
  tail: "long",
  paw: "belly",
  hands: true,
  over(c, p, co, m) {
    if (p.groom < 0.3 || !headSeen()) return;
    // A banana, while it eats.
    onSkull(c, m, (r) => {
      c.translate(r * atHead(1.1), r * 0.8);
      c.rotate(-0.5);
      arc3(c, "#ffd84a", 1.6, -1.4, 0.9, 0, 1.7, 1.6, -0.6);
      oval(c, 1.7, -0.9, 0.5, 0.5, co.belly);
    });
  },
});

const sugarGlider = four({
  face: HEADS["sugar-glider"],
  len: 4.8,
  rh: 2.5,
  rs: 2.4,
  leg: 1.5,
  foot: "hand",
  lw: 1.2,
  hr: 3.9,
  hx: 1.7,
  hy: -2.9,
  ear: "cup",
  tail: "bush",
  hops: true,
  leap: 12,
  under(c, p, co, hx, hy, sx, sy) {
    const spread = Math.max(p.glide, J.rise);
    if (spread < 0.03) {
      // At rest the skin is a pale ruffle along its side.
      arc3(c, co.belly, 1, hx, hy + 1.6, (hx + sx) / 2, Math.min(-0.6, (hy + sy) / 2 + 3), sx, sy + 1.6);
      return;
    }
    membrane(c, p, co, hx, hy, sx, sy, spread, celShade(co.belly, 0.22), -1);
  },
  over(c, p, co) {
    const spread = Math.max(p.glide, J.rise);
    if (spread > 0.03) membrane(c, p, co, J.hx, J.hy, J.sx, J.sy, spread, co.belly, 1);
  },
});

/** The skin from wrist to ankle on one side of a glider, bellying in the wind. */
function membrane(
  c: Ctx,
  p: PetPose,
  co: Coat,
  hx: number,
  hy: number,
  sx: number,
  sy: number,
  spread: number,
  fill: string,
  near: -1 | 1,
) {
  const { f, e } = p;
  const mid = (hy + sy) / 2;
  const w = near > 0 ? -e : e;
  // Seen from a little above: the near side hangs our way, the far one shows over its back.
  const down = (near > 0 ? 4.6 : -3.2) * spread * (0.4 + 0.6 * f);
  const wind = p.t ? Math.sin(p.t / 60) * 0.35 * spread : 0;
  const x0 = sx + 3 * spread * f + w * 4 * spread;
  const x1 = hx - 3 * spread * f + w * 4 * spread;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(x0, mid + down + J.sf * e * DEEP);
  c.quadraticCurveTo(
    (x0 + x1) / 2 + w * 1.6,
    mid + down + 1.7 * spread * near + wind,
    x1,
    mid + down + J.hf * e * DEEP,
  );
  c.lineTo(hx, hy);
  c.closePath();
  c.fill();
  if (near > 0 && !lite)
    arc3(
      c,
      co.dark,
      0.6,
      x0,
      mid + down + J.sf * e * DEEP,
      (x0 + x1) / 2 + w * 1.6,
      mid + down + 1.7 * spread + wind,
      x1,
      mid + down + J.hf * e * DEEP,
    );
}

const chameleon = four({
  face: HEADS.chameleon,
  len: 6.2,
  rh: 2.7,
  rs: 2.6,
  leg: 2.4,
  foot: "hand",
  skin: "scales",
  lw: 1.3,
  hr: 3.3,
  hx: 2.5,
  hy: -1.7,
  chest: 0.8,
  ear: "none",
  tail: "spiral",
  rocks: true,
  hide(c, co, hx, hy, sx, sy) {
    for (const k of [0, 0.36, 0.72, 1.06]) {
      const x = lerp(hx, sx, k);
      const y = lerp(hy, sy, k);
      arc3(c, co.dark, 0.95, x + 0.3, y - 3, x - 0.9, y - 0.4, x + 0.2, y + 2);
    }
  },
  under(c, p, co, hx, hy, sx, sy) {
    // A saw of a crest along its back, up when it is pleased.
    if (lite) return;
    const tall = 1 + p.wag * 0.7 + p.hop;
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const x = lerp(hx - 1 * p.f, sx, k);
      const y = lerp(hy, sy, k) - 2.4;
      poly(c, co.dark, x - 0.8, y + 0.8, x - 0.3 * p.f, y - tall, x + 0.8, y + 0.8);
    }
  },
  over(c, p, co, m) {
    // Pleased, its colour comes up: spots of its second colour bloom along its side.
    const glow = clamp01((p.wag - 0.3) * 1.6) * (1 - p.nap);
    if (glow > 0.05 && !lite)
      for (let i = 0; i < 4; i++) {
        const k = i / 3;
        const r = 0.75 * glow;
        oval(c, lerp(J.hx, J.sx, k), lerp(J.hy, J.sy, k) - 0.2 + (i % 2) * 0.9, r, r, co.accent);
      }
    onSkull(c, m, (r) => {
      // The casque.
      const back = lerp(0.9, 0.1, 1 - Math.abs(Math.cos(p.head)));
      c.fillStyle = co.dark;
      c.beginPath();
      c.moveTo(-r * 0.62, -r * 0.5);
      c.quadraticCurveTo(-r * back, -r * 1.5, r * 0.02, -r * 1.36);
      c.quadraticCurveTo(r * 0.36, -r * 1, r * 0.5, -r * 0.62);
      c.closePath();
      c.fill();
      // The tongue: a wind-up, then out in a blink, slower back.
      const q = p.t && p.sniff > 0.5 ? (p.t / 1500) % 1 : 1;
      const shot = q < 0.08 ? q / 0.08 : q < 0.3 ? 1 - (q - 0.08) / 0.22 : 0;
      if (shot > 0.02 && headSide() > 0.3) {
        const x = r * atHead(1.36);
        stroke(c, "#f27c92", 0.9, x, r * 0.3, x + shot * 11, r * 0.3 - shot * 1.4);
        oval(c, x + shot * 11, r * 0.3 - shot * 1.4, 1.1, 0.95, "#e8557a");
      }
      if (!headSeen()) return;
      // Two turrets that look where they like, each on its own.
      for (const e of SIDES) {
        const k = clamp01(0.55 * headFront() - e * 0.86 * headSide() + 0.25);
        if (k < 0.2) continue;
        // Out on the side of its head, standing off it.
        const x = r * atHead(0.46, e * 0.62);
        const y = -r * 0.16;
        const at = p.t ? p.t / (900 + e * 170) + e * 2 : e;
        const lx = Math.sin(at) * (1 - p.nap) * 0.55;
        const ly = Math.cos(at * 0.7) * (1 - p.nap) * 0.4;
        vol(c, x, y, r * 0.44 * Math.min(1, k), r * 0.44, lighten(co.body, 0.22));
        if (p.shut < 0.7) {
          oval(c, x + lx, y + ly, r * 0.2, r * 0.2 * (1 - p.shut), INK);
          if (!lite) oval(c, x + lx + 0.2, y + ly - 0.2, 0.22, 0.22 * (1 - p.shut), "#ffffff");
        } else arc3(c, celShade(co.dark, 0.3), 0.5, x - 0.8, y, x, y + 0.4, x + 0.8, y);
      }
    });
    const one = Math.abs(headSide()) > 0.6;
    setEyes(
      m.hx + m.hr * atHead(0.46, one ? -0.62 * Math.sign(headSide()) : 0),
      m.hy - m.hr * 0.16,
      one ? 0 : m.hr * 0.62 * headFront(),
    );
    mount.er = m.hr * 0.46;
    mount.side = one;
    mount.front = headSeen();
  },
});

/** An elephant's ear from where it joins the head at 0, 0, `s` which way it fans out. */
function fan(c: Ctx, r: number, s: -1 | 1, wide: number, flap: number, fill: string, inside: string | null) {
  c.save();
  c.rotate(s * flap);
  for (let n = 0; n < (inside ? 2 : 1); n++) {
    const k = n === 0 ? 1 : 0.68;
    c.fillStyle = n === 0 ? fill : inside!;
    c.beginPath();
    c.moveTo(0, -r * 0.5 * k);
    c.bezierCurveTo(
      s * r * 1.1 * k * wide,
      -r * 1 * k,
      s * r * 1.5 * k * wide,
      r * 0.1 * k,
      s * r * 0.86 * k * wide,
      r * 0.86 * k,
    );
    c.quadraticCurveTo(s * r * 0.34 * k * wide, r * 0.94 * k, 0, r * 0.4 * k);
    c.closePath();
    c.fill();
  }
  c.restore();
}

const TRUNK = 7;
const elephant = four({
  face: HEADS.elephant,
  len: 7,
  rh: 4.2,
  rs: 4.1,
  leg: 4.6,
  foot: "nails",
  skin: "bare",
  tuck: 0.02,
  lw: 2.9,
  hr: 4.9,
  hx: 2.8,
  hy: -3,
  chest: 0.9,
  ear: "none",
  tail: "whip",
  plods: true,
  under(c, p, co, _hx, _hy, sx, sy) {
    // The far ear, behind it all.
    const flap = 0.12 + (p.t ? Math.sin(p.t / 380 + 0.6) * 0.14 : 0) * (1 - p.nap * 0.7) + p.ear * 0.4 + p.drag * 0.2;
    c.save();
    c.translate(sx + 2.8 * p.f + (2.2 + 1 * (1 - p.f)), sy - 3.4 * (1 - Math.max(p.nap, p.lie) * 0.7) + 2 * p.e * DEEP);
    fan(c, 4.9, 1, lerp(1, 0.45, p.f), -flap, celShade(co.body, 0.22), null);
    c.restore();
  },
  over(c, p, co, m) {
    const flap =
      0.1 + (p.t ? Math.sin(p.t / 380) * 0.16 : 0) * (1 - p.nap * 0.7) + p.ear * 0.4 + p.drag * 0.25 + p.wag * 0.08;
    onSkull(c, m, (r) => {
      const way = Math.cos(p.head);
      // The near ear, set back on the head and fanning.
      c.save();
      c.translate(-r * lerp(0.62, 0.3, Math.max(0, way)), -r * 0.06);
      fan(c, r, -1, lerp(1, 0.86, p.f), -flap, co.body, headSeen() ? co.accent : null);
      c.restore();
      if (!headSeen()) return;
      // Tusks, then the trunk: a chain of rings that swings late, curls to feed and lifts to trumpet.
      const root = r * atHead(0.92);
      const ratio = headSide() * 1.3;
      for (const e of SIDES)
        if (e * headSide() < 0.5)
          arc3(
            c,
            "#fff6e2",
            0.95,
            root + e * r * 0.26,
            r * 0.5,
            root + e * r * 0.34 + 0.7 * ratio,
            r * 0.92,
            root + e * r * 0.3 + 1.7 * ratio,
            r * 0.84,
          );
      const lift = Math.max(p.stretch, p.hop, p.yawn, p.pat * 0.5);
      const feed = Math.max(p.groom, p.sniff * 0.3);
      const sway = p.t ? Math.sin(p.t / 620) * 0.16 + Math.sin(p.phase * 2 - 1.2) * 0.2 * p.walk : 0;
      let x = root;
      let y = r * 0.3;
      let turn = Math.PI / 2 - lerp(0.12, 0.5, clamp01(ratio)) * (1 - lift);
      c.strokeStyle = co.body;
      for (let i = 0; i < TRUNK; i++) {
        const k = i / (TRUNK - 1);
        turn +=
          (0.1 + sway * (0.4 + k) + p.drag * 0.16 - p.bounce * 0.05) * (1 - lift) * (ratio < 0 ? -1 : 1) * (1 - feed) -
          lift * 0.44 * Math.sign(ratio || 1) +
          feed * 0.62 * Math.sign(ratio || 1);
        const s = r * 0.25;
        const nx = x + Math.cos(turn) * s;
        const ny = y + Math.sin(turn) * s;
        const w = r * lerp(0.58, 0.28, k);
        if (!lite) oval(c, nx + 0.25, ny + 0.2, w / 2 + 0.12, w / 2 + 0.12, celShade(co.body, 0.24));
        oval(c, nx, ny, w / 2, w / 2, co.body);
        if (i > 0 && i < TRUNK - 1 && !lite)
          arc3(c, celShade(co.body, 0.26), 0.4, nx - w * 0.36, ny, nx, ny + 0.4, nx + w * 0.36, ny);
        x = nx;
        // It lies along the floor where it meets it.
        y = Math.min(ny, -m.hy - w * 0.5);
        if (y < ny) turn = lerp(turn, ratio < 0 ? Math.PI : 0, 0.6);
      }
      if (lift > 0.6 && p.t && !lite)
        for (let i = 0; i < 3; i++) {
          // A trumpet's puffs.
          const q = (p.t / 420 + i / 3) % 1;
          stroke(
            c,
            `rgba(255,255,255,${0.8 * (1 - q)})`,
            0.6,
            x + (1 + q * 3) * ratio,
            y - 1 - i,
            x + (2.2 + q * 4) * ratio,
            y - 1.8 - i * 1.4,
          );
        }
    });
  },
});

// ---------------------------------------------------------------------------------------------
// Snake

const snake: PetArt = {
  width: 6.4,
  draw(c, p, co) {
    turnHead(p, HEADS.snake);
    const s = p.spine;
    // Thin at the tail, thickest past the middle, a slim neck.
    const fat = (i: number) => {
      const k = i / (LINKS - 1);
      return lerp(1.5, 2.35, smoothstep(k * 3)) * (1 - smoothstep((k - 0.55) / 0.45) * 0.84);
    };
    // Tail first, so a coil lies on itself the right way up: links of band and plain, each with its shade
    // under it, joined into one smooth back.
    for (let i = LINKS - 1; i > 0; i--) {
      const r = fat(i);
      const q = fat(i - 1);
      const x0 = s[i * 2]!;
      const y0 = s[i * 2 + 1]! - r;
      const x1 = s[i * 2 - 2]!;
      const y1 = s[i * 2 - 1]! - q;
      const band = i % 4 === 2 || i % 4 === 3;
      if (!lite)
        stroke(c, celShade(band ? co.dark : co.body, 0.28), r * 2 + 0.3, x0 + 0.3, y0 + 0.65, x1 + 0.3, y1 + 0.65);
      stroke(c, band ? co.dark : co.body, r * 2, x0, y0, x1, y1);
      if (!lite && !band) oval(c, x0 - r * 0.2, y0 - r * 0.4, r * 0.46, r * 0.32, lighten(co.body, 0.28));
    }
    // The head, held up off the floor, level while the neck behind it swings.
    const { f, e } = p;
    const rest = Math.max(p.sit, p.lie, p.nap);
    const swayed = p.stretch * (p.t ? Math.sin(p.t / 260) * 2.4 : 0) + p.shake * (p.t ? Math.sin(p.t / 40) : 0);
    const hx = s[0]! + (1.6 + p.look * 0.4) * f * (1 - rest * 0.4) + swayed;
    const hy =
      lerp(s[1]! - 3.6 - p.hop, s[1]! - 1.4 - p.stretch * 3.6 - p.pat * 0.6, rest) +
      p.nap * 3.6 +
      p.sniff * 2.2 +
      e * 0.9;
    stroke(c, co.body, 3, s[2]!, s[3]! - 1.7, lerp(s[2]!, hx, 0.6), lerp(s[3]! - 1.7, hy, 0.5), hx - 0.6 * f, hy + 0.5);
    const rot = (p.sniff * 0.3 - p.look * 0.14 - p.yawn * 0.2) * f;
    c.save();
    c.translate(hx, hy);
    c.rotate(rot);
    // A flick of the tongue, forked, more often while it smells its way.
    const beat = p.t ? (p.t / 1000 + p.seed) % (p.sniff > 0.3 || p.walk > 0.3 ? 0.8 : 2.4) : 9;
    const flick = beat < 0.34 && p.nap < 0.2 ? Math.sin((beat / 0.34) * Math.PI) : 0;
    const front = headSeen();
    const ratio = headSide() * 1.2;
    if (flick > 0.05 && front) {
      const x = 4.4 * clamp01(ratio);
      const y = 0.7 + (1 - clamp01(ratio)) * 1.4;
      const l = 2.8 * flick;
      const tx = x + l * clamp01(ratio);
      const ty = y + l * (1 - clamp01(ratio)) * 0.8 + 0.2;
      const wag = p.t ? Math.sin(p.t / 30) * 0.4 : 0;
      stroke(c, co.accent, 0.65, x, y, tx, ty + wag);
      stroke(c, co.accent, 0.5, tx, ty + wag, tx + 0.9 * ratio - 0.4 * (1 - ratio), ty - 0.6 + wag);
      stroke(c, co.accent, 0.5, tx, ty + wag, tx + 0.9 * ratio + 0.4 * (1 - ratio), ty + 0.6 + wag);
    }
    tableHead(c, HEADS.snake, p, co, 3.7);
    c.restore();
    setMount(hx, hy, 2.9, rot, lerp(s[2]!, hx, 0.4), lerp(s[3]! - 1.7, hy, 0.4) + 1.2, 1.9, 0.4 * f);
    const mid = Math.floor(LINKS * 0.36) * 2;
    setBack(s[mid]!, s[mid + 1]! - 3.6, 2.6, 0);
    return headMount(hx, hy, Math.cos(rot), Math.sin(rot));
  },
};

// ---------------------------------------------------------------------------------------------
// Bat

const bat: PetArt = {
  width: 4.6,
  lift: (p) => p.air * 8,
  draw(c, p, co) {
    const { f } = p;
    turnHead(p, HEADS.bat);
    const fly = p.air * (1 - p.hang);
    // It dances up and down as it flies, each stroke a jerk.
    const y = -4.8 - fly * (7 - Math.cos(p.flap * 1.25 + 0.6) * 1.5) + Math.max(p.lie, p.nap) * 0.5 * (1 - p.hang);
    c.save();
    if (p.hang > 0) {
      // Feet up at the hem, the rest hanging and swinging from there.
      c.rotate(Math.PI * p.hang + (p.t ? Math.sin(p.t / 900) * 0.09 : 0));
    }
    c.save();
    c.translate(0, y);
    c.rotate((fly * 0.24 + p.tip * 0.3) * f);
    const open = Math.max(fly, p.stretch, p.shake * 0.7, p.hop * 0.8, p.glide);
    for (const s of SIDES) batWing(c, s, open, p, s > 0 ? celShade(co.dark, 0.12) : co.dark, co.body);
    // Little hooked feet.
    for (const s of SIDES)
      stroke(
        c,
        co.dark,
        0.8,
        s * 1.2,
        3.2,
        s * 1.3 - fly * f,
        4.6 - fly * 0.8,
        s * 1.3 + 0.5 - fly * f,
        4.8 - fly * 0.8,
      );
    vol(c, 0, 0.6, 3.1, 3.4 + p.breath * 0.08, co.body);
    if (headSeen()) oval(c, 0.4 * f, 1.4, 1.9, 2, co.belly);
    // Folded, the wings are a cloak it draws round itself, tighter asleep.
    const wrap = (1 - open) * (0.55 + 0.45 * Math.max(p.nap, p.hang * 0.6));
    if (wrap > 0.1)
      for (const s of SIDES) {
        c.fillStyle = s > 0 ? celShade(co.dark, 0.12) : co.dark;
        c.beginPath();
        c.moveTo(s * 2.4, -2.2);
        c.quadraticCurveTo(s * 4.4, 0.4, s * 2.4, 4.2);
        c.quadraticCurveTo(s * (2 - wrap * 1.8), 3, s * (2.3 - wrap * 1.9), -0.4);
        c.closePath();
        c.fill();
      }
    // Its head: huge ears that swivel, upright even when it hangs.
    c.translate(0.6 * f + p.look * 0.4, -3.1 + p.sniff * 0.8 + p.nap * 0.6);
    c.rotate((p.sniff * 0.3 + p.groom * 0.5 - p.look * 0.12) * f - fly * 0.16 * f);
    for (const s of SIDES) {
      const tilt = s * (0.34 + p.drag * 0.2) + (s < 0 ? p.ear * 0.4 : p.look * 0.2) - p.drag * 0.3 * f;
      c.save();
      c.translate(s * 2, -1.8);
      c.rotate(tilt);
      for (let n = 0; n < (headSeen() && !lite ? 2 : 1); n++) {
        const k = n === 0 ? 1 : 0.6;
        c.fillStyle = n === 0 ? co.body : co.accent;
        c.beginPath();
        c.moveTo(-1.5 * k, 0.8);
        c.quadraticCurveTo(-1.7 * k, -3 * k, 0.2 * s, -4.8 * k);
        c.quadraticCurveTo(1.9 * k, -2.6 * k, 1.5 * k, 0.8);
        c.fill();
      }
      c.restore();
    }
    tableHead(c, HEADS.bat, p, co, 3.4);
    // Two small fangs.
    if (headSeen() && !lite && p.yawn < 0.1)
      for (const s of SIDES) {
        const x = 3.4 * atHead(0.98, s * 0.17);
        poly(c, "#ffffff", x - 0.24, 1.3, x + 0.24, 1.3, x, 2.15);
      }
    c.restore();
    c.restore();
    // What it wears goes over with it.
    const down = p.hang > 0.5;
    const hy = down ? 3.1 - y : y - 3.1;
    const hx = (0.6 * f + p.look * 0.4) * (down ? -1 : 1);
    setMount(hx, hy, 3.2, down ? Math.PI : 0, hx * 0.6, hy + (down ? -2.7 : 2.7), 2.3, 0);
    setBack(-0.8 * f, down ? 0.8 - y : y - 0.8, 2.4, -0.2 * f);
    return headMount(hx, hy, down ? -1 : 1, 0);
  },
};

/** Arms short, fingers longer than the whole of it. */
const BAT: Skin = { arm: 2.6, fore: 4.2, hand: 0.4, fingers: [6.6, 7, 6, 4.4], rest: -0.5, high: 0.34, root: [0.4, 4] };
function batWing(c: Ctx, s: -1 | 1, open: number, p: PetPose, fill: string, bone: string) {
  if (open < 0.05) return;
  c.save();
  c.translate(s * 2.2, -0.8);
  c.scale(-s * lerp(0.5, 1, open), 1);
  skinned(c, BAT, beating(open, p.flap * 1.25, (0.35 + p.beat * 0.75) * p.air), fill, bone);
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// Parrot

/** Upright: a deep breast, its back straight, narrowing to the tail. */
const PERCHED = [
  -0.8, -0.86, -0.94, 0, -0.72, 0.86, -0.2, 1.16, 0.5, 0.92, 1.12, 0.3, 1.04, -0.46, 0.5, -1.06,
] as const;

/** A small bird upright on its feet, flat in the air: a parrot and its kin. */
export type Percher = {
  face: Head;
  /** Body half sizes; the head's radius; how long tail and wing are, a parrot's being 1; the beak's size. */
  w: number;
  h: number;
  hr: number;
  tail: number;
  wing: number;
  beak: number;
  /** Feathers standing up on its crown, `up` 0..1 as it is pleased. */
  crest?: (c: Ctx, p: PetPose, co: Coat, up: number) => void;
  /** Over its head, before the beak. */
  mark?: (c: Ctx, co: Coat, r: number) => void;
  /** The colour of a bare beak and of its tail feathers. */
  bill?: string;
  /** A wing of another build, and the colour of its forearm feathers. */
  plumage?: Wing;
  sec?: (co: Coat) => string;
};
export const perching = (sp: Percher): PetArt => ({
  width: sp.w + 1.2,
  lift: (p) => p.air * 8,
  draw(c, p, co) {
    const { f, e } = p;
    turnHead(p, sp.face);
    const fly = p.air;
    const low = Math.max(p.sit * 0.4, p.lie * 0.7, p.nap);
    const y = -sp.h - 1.4 - fly * (8 + Math.cos(p.flap + 0.5) * 0.9) + low * 1 - spring2(p) * 0.7 * (1 - fly);
    if (fly < 0.6 && p.ride < 0.5)
      birdFeet(c, p, co.accent === "#f28a2a" ? "#8a8f99" : "#7d8390", 1.4, y + sp.h * 0.56);
    c.save();
    c.translate(0, y);
    // Upright on its feet, stretched flat in the air; it bobs its whole self when it is pleased.
    const dance = p.t && p.wag > 0.8 && p.walk < 0.1 ? Math.sin(p.t / 150) * 0.16 : 0;
    c.rotate((waddle(p) * 0.16 + (fly * 0.95 + p.tip * 0.2 + dance)) * lerp(0.3, 1, f) * (e < -0.3 ? 0.6 : 1));
    const beyond = e < -0.3;
    if (!beyond) parrotTail(c, sp, p, co);
    if (f < 0.75 || fly > 0.2) parrotWing(c, sp, p, co, 1, fly);
    if (beyond) parrotHead(c, sp, p, co);
    if (!lite) soft(c, celShade(co.body, 0.24), PERCHED, 0, 0, lerp(0.92, 1, f) * sp.w, sp.h + p.breath * 0.08);
    soft(c, co.body, PERCHED, -0.2, -0.3, lerp(0.92, 1, f) * sp.w * 0.93, sp.h * 0.94);
    if (!beyond) oval(c, 0.8 * f, 1, sp.w * 0.67, sp.h * 0.65, co.belly === "#ffd447" ? shade(co.body, 0.1) : co.belly);
    if (fly > 0.5) for (const s of SIDES) oval(c, -0.6 + s * 0.9, 4, 0.7, 0.9, "#7d8390");
    if (beyond) parrotTail(c, sp, p, co);
    parrotWing(c, sp, p, co, -1, fly);
    if (!beyond) parrotHead(c, sp, p, co);
    c.restore();
    const { hx, hy } = mount;
    const lean = fly * 0.95 * f;
    const x = hx * Math.cos(lean) - hy * Math.sin(lean);
    const top = y + hy * Math.cos(lean) + hx * Math.sin(lean);
    setMount(x, top, sp.hr - 0.2, mount.rot, x * 0.6, top + sp.hr * 0.8, sp.w * 0.7, 0.2 * f);
    setBack(-1.6 * f, y - 1, 3, -0.7 * f);
    return headMount(x, top, Math.cos(mount.rot), Math.sin(mount.rot));
  },
});

/** One long tail feather, root up. */
export const QUILL = [-0.4, -0.04, -0.9, 0.5, -0.66, 0.92, 0, 1.08, 0.66, 0.92, 0.9, 0.5, 0.4, -0.04] as const;
function parrotTail(c: Ctx, sp: Percher, p: PetPose, co: Coat) {
  const { f, e } = p;
  const wag = p.t ? Math.sin(p.t / 210) * (0.05 + p.wag * 0.1) : 0;
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(-1.2 * f, sp.h * 0.7);
    c.rotate(
      lerp((i - 1) * 0.24, lerp(1.02, 0.62, Math.max(p.air, p.ride)) + (i - 1) * (0.12 + p.air * 0.16), f) * 1 +
        wag +
        p.drag * 0.1 * f -
        p.bounce * 0.05,
    );
    const l = sp.tail * (i === 1 ? 7.6 : 6) * (e < -0.3 ? 1 : lerp(0.62, 1, f));
    soft(c, i === 0 ? co.dark : i === 1 ? co.body : co.belly, QUILL, 0, 0, 1.2, l * 1.08);
    c.restore();
  }
}

/** Narrow, each row of feathers its own colour: arm, coverts, flight feathers. */
const NARROW: Wing = {
  arm: 2,
  fore: 3.2,
  hand: 1.9,
  prim: [7, 6.8, 0.92],
  sec: [6, 5, 1],
  slots: 0.5,
  thick: 1.25,
  rest: -1.02,
  high: 0.1,
};
function parrotWing(c: Ctx, sp: Percher, p: PetPose, co: Coat, s: -1 | 1, fly: number) {
  const { f } = p;
  const open = Math.max(fly, p.stretch * 0.9, p.shake * 0.5, p.hop * 0.9);
  const show = s < 0 ? 1 : Math.max(1 - f, open);
  if (show < 0.06) return;
  const far = s > 0 && !lite;
  perchedWing(c, s, f, open, s < 0 ? lerp(0.6 - sp.w, 0.5, f) : lerp(sp.w - 0.6, 0.8, f), -sp.h * 0.5, sp.wing, () =>
    feathered(
      c,
      sp.plumage ?? NARROW,
      beating(open, p.flap, (0.4 + p.beat * 0.6) * fly),
      far ? celShade(co.dark, 0.24) : co.dark,
      far ? celShade(sp.sec?.(co) ?? co.dark, 0.2) : (sp.sec?.(co) ?? lighten(co.dark, 0.12)),
      far ? celShade(co.belly, 0.2) : co.belly,
      far ? celShade(co.body, 0.24) : co.body,
    ),
  );
}

function parrotHead(c: Ctx, sp: Percher, p: PetPose, co: Coat) {
  const { f, e } = p;
  // It cocks its head right over at whatever it looks at.
  const cock =
    (p.look * 0.5 + (p.ride > 0.9 && p.t ? smoothstep(Math.sin(p.t / 1100 + p.seed) * 3 - 1.6) * 0.6 : 0)) *
    (1 - p.nap);
  const bob = (Math.cos(p.phase * 2) + 0.35 * Math.cos(p.phase * 4 - 0.8)) * 0.5 * p.walk * (1 - p.air);
  const hx = (1 + bob + p.sniff * 1 - p.groom * 2.4 - p.nap * 1.4) * f;
  const hy = -sp.h - 0.6 + p.sniff * 3 + p.groom * 1.8 + p.nap * 1.4 - p.pat * 0.4 + e * 0.5;
  const rot = cock + (p.sniff * 0.6 + p.groom * 0.8 - p.air * 0.7) * f;
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  // A crest that goes up when it is pleased or startled.
  const up = clamp01(p.wag * 0.9 + p.hop - p.nap);
  sp.crest?.(c, p, co, up);
  tableHead(c, sp.face, p, co, sp.hr);
  if (headSeen()) {
    if (!lite) sp.mark?.(c, co, sp.hr);
    // The great hooked beak, opening to talk back when its owner says hello.
    const talk = p.t && p.wag > 0.7 && p.walk < 0.1 ? Math.max(0, Math.sin(p.t / 85)) * 0.9 : 0;
    hookedBeak(c, sp.bill ?? co.accent, sp.hr, Math.max(p.yawn * 1.6, talk), sp.beak);
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

const parrot = perching({
  face: HEADS.parrot,
  w: 3.6,
  h: 4.6,
  hr: 3.6,
  tail: 1,
  wing: 1,
  beak: 1.16,
  crest(c, p, co, up) {
    const { f } = p;
    const crest = co.body === "#fbf8f1" ? co.belly : co.body;
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate((-0.6 - i * 0.6) * f + (i - 1) * 0.8 * (1 - f), -2.6 + i * 0.3);
      c.rotate(-(0.3 + i * 0.3 + (1 - up) * 0.8 + p.drag * 0.4) * f + (i - 1) * 0.3 * (1 - f));
      oval(c, 0, -1.3 - up * 0.5, 0.7, 1.7 + up * 0.5, i === 1 ? co.dark : crest);
      c.restore();
    }
  },
  mark(c, co, r) {
    // Lines of tiny feathers across the bare face.
    for (let i = 0; i < 3; i++) {
      const x = r * atHead(0.62, -0.66 * Math.sign(headSide() || 1));
      stroke(c, celShade(co.body, 0.1), 0.28, x - 0.8, 0.9 + i * 0.55, x + 0.9, 1.05 + i * 0.55);
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Cassowary

const cassowary: PetArt = {
  width: 5.6,
  draw(c, p, co) {
    const { f, e } = p;
    turnHead(p, HEADS.cassowary);
    const low = Math.max(p.sit * 0.62, p.lie, p.nap);
    // Long legs give as each foot takes its weight, and it runs with its back flat and its neck out.
    const y = lerp(-9.4 - spring2(p) * 1.5, -3.6, low) - p.hop * 0.5;
    for (let n = 0; n < 2; n++) {
      const i = n === 0 ? 1 - p.near : p.near;
      const fx = p.feet[i * 3]!;
      const fy = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!;
      const skin = n === 0 ? celShade("#8a8f7a", 0.24) : "#8a8f7a";
      if (low < 0.8) {
        // The joint bends backward, more the higher the foot.
        const hip = (n === 0 ? 0.7 : -0.3) * f + (n === 0 ? 1 : -1) * 1.4 * (1 - f) * Math.sign(e || 1);
        const kx = (hip + fx) / 2 - (1.6 + p.feet[i * 3 + 2]! * 0.5) * f;
        const ky = (y + 2 + fy) / 2 + 0.4 - p.feet[i * 3 + 2]! * 0.2;
        stroke(c, skin, 1.7, hip, y + 2, kx, ky);
        stroke(c, skin, 1.15, kx, ky, fx, fy - 0.5);
      }
      // Three toes.
      const drop = p.feet[i * 3 + 2]! * 0.18 * f;
      for (const t of [-0.5, 0.2, 0.9])
        stroke(
          c,
          skin,
          0.75,
          fx,
          fy - 0.5,
          fx + (1.3 + t * 0.5) * f + t * (1 - f) * 1.4,
          fy - 0.2 + drop + (1 - f) * 0.3,
        );
    }
    c.save();
    c.translate(0, y);
    c.rotate(waddle(p) * 0.06 + (p.tip * 0.16 + p.drag * 0.05) * f);
    const beyond = e < -0.3;
    if (beyond) cassowaryHead(c, p, co, y);
    // A haystack of long hair-like feathers, lagging the body and swishing.
    const lag = p.drag * 1.4 * f - p.bounce * 0.2;
    vol(c, 0, 0, 5.4 * lerp(0.82, 1, f), 4.2 + p.breath * 0.08, co.body);
    c.fillStyle = co.dark;
    c.beginPath();
    for (let i = 0; i < (lite ? 5 : 9); i++) {
      const k = i / (lite ? 4 : 8);
      const x = lerp(-5.2, 4, k) * lerp(0.8, 1, f);
      const sway = p.t ? Math.sin(p.t / 260 + i) * 0.3 : 0;
      const drop = 2.6 + Math.sin(k * Math.PI) * 2.6;
      c.moveTo(x - 1, 0.4);
      c.quadraticCurveTo(x - lag * 0.5, drop * 0.7, x - 0.7 * f - lag + sway, drop + 1.1);
      c.quadraticCurveTo(x + 0.6, drop * 0.6, x + 1.2, 0.2);
    }
    c.fill();
    for (const [x, dy] of [
      [-3.4, -1.8],
      [-1, -2.8],
      [1.6, -2],
    ] as const)
      if (!lite) arc3(c, co.belly, 0.8, x * f, dy, (x - 1) * f, dy + 1, (x - 1.8) * f - lag * 0.4, dy + 2.6);
    if (!beyond) cassowaryHead(c, p, co, y);
    c.restore();
    const hx = mount.hx;
    const hy = mount.hy + y;
    setMount(hx, hy, 2.6, mount.rot, hx - 0.8 * f, hy + 3.6, 1.6, 0.5 * f);
    setBack(-1.4 * f, y - 2.9, 3.8, -0.1 * f);
    return headMount(hx, hy, Math.cos(mount.rot), Math.sin(mount.rot));
  },
};

const skins = new WeakMap<Coat, Coat>();
/** The bare skin of its head, as a coat for the head alone. */
function bareSkin(co: Coat): Coat {
  let out = skins.get(co);
  if (!out) skins.set(co, (out = { ...co, body: shade(co.accent, -0.06), dark: celShade(co.accent, 0.4) }));
  return out;
}

function cassowaryHead(c: Ctx, p: PetPose, co: Coat, y: number) {
  const { f, e } = p;
  const low = Math.max(p.lie * 0.4, p.nap);
  // The neck pumps with each stride and strikes down at what it finds.
  const u = p.phase * 2;
  const pump = (Math.cos(u) + 0.35 * Math.cos(u * 2 - 0.8)) * 0.8 * p.walk;
  const peck = p.sniff * (0.8 + 0.2 * Math.sin(p.t / 100));
  let hx = 6.2 + pump + p.look * 0.5 + p.drag * 1.7 - p.groom * 5 - low * 4;
  let hy = -7.6 - p.look * 0.5 + p.drag * 1.9 + low * 5.4 - p.pat * 0.5 - p.stretch * 1.2;
  hx = lerp(hx, 7.6, peck);
  hy = lerp(hy, -y - 2.8, peck);
  hy = lerp(hy, -1, p.groom);
  hy += hx * e * DEEP;
  hx *= f;
  const nx = 3.6 * f;
  const ny = -1.2 + 1.6 * e;
  const rot = (peck * 0.7 + p.groom * 1 - p.look * 0.16 + low * 0.2) * f;
  arc3(c, celShade(co.accent, 0.22), 3, nx, ny, nx + 1.8 * f, (ny + hy) / 2, hx - 0.4 * f, hy + 0.6);
  arc3(c, co.accent, 2.3, nx - 0.2, ny - 0.1, nx + 1.6 * f, (ny + hy) / 2, hx - 0.6 * f, hy + 0.4);
  // Red wattles that swing after the neck.
  const swing = p.bounce * 0.5 - p.drag * 1.2 + (p.t ? Math.sin(p.t / 400) * 0.2 : 0);
  if (e > -0.3)
    for (const s of SIDES)
      oval(
        c,
        nx + 2.2 * f + s * 0.6 * (1.4 - f) + swing * f,
        lerp(ny, hy, 0.42) + 1.8,
        0.7,
        1.3,
        "#e2392f",
        swing * 0.3,
      );
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  // The casque.
  c.fillStyle = "#b9975e";
  c.beginPath();
  c.moveTo(-1.8 * lerp(0.6, 1, f), -1.2);
  c.quadraticCurveTo(-1.6 * f, -5.4, 0.5 * f, -5);
  c.quadraticCurveTo(1.7 * lerp(0.7, 1, f), -3.6, 1.6 * lerp(0.7, 1, f), -1.2);
  c.fill();
  tableHead(c, HEADS.cassowary, p, bareSkin(co), 2.9);
  if (headSeen()) {
    // A stout dark beak, a little down at the tip.
    const x0 = 2.9 * atHead(0.76);
    const x1 = 2.9 * atHead(1.86);
    const w = 0.8 * (1 - Math.abs(headSide()) * 0.4);
    poly(c, "#2b2932", x0 - w, 0.7, x0 + w, 0.7, x1 - 0.5 * headSide(), 1.4 + p.yawn);
    c.fillStyle = "#4a4754";
    c.beginPath();
    c.moveTo(x0 - w, -0.6);
    c.quadraticCurveTo((x0 + x1) / 2, -0.4, x1, 1.2);
    c.lineTo(x0 - w, 0.8);
    c.fill();
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

// ---------------------------------------------------------------------------------------------
// Tarsier

const tarsier: PetArt = {
  width: 4.8,
  draw(c, p, co) {
    // Sitting up on folded legs as long as itself: a deep crouch, then a leap with its hands out to grab.
    const { f, e, air, crouch } = p;
    turnFace(p, 0.22);
    const u = p.phase;
    const up = air > 0 ? -Math.cos(u) * Math.min(1, air * 2.4) : 0;
    const perch = Math.max(p.ride, 0);
    const low = Math.max(p.lie * 0.5, p.nap);
    const y = -5 + crouch * 1.3 + low * 1.2 - p.stretch * 1.4;
    const kick = Math.max(air > 0 ? Math.sin(Math.min(1, u / 2) * Math.PI) : 0, p.hop * 0.7) * 5;
    const beyond = e < -0.3;
    const tail = () => {
      // A long bare tail with a brush at the end: its balance in the air.
      const sway = p.t ? Math.sin(p.t / 520) * 0.9 : 0;
      const bx = (-9.6 - kick * 0.3) * f + sway * (1 - f);
      const by = lerp(-2.4, y + 4.6 + up * 3, clamp01(air * 2 + perch)) + sway * f - (e > 0 ? e * 5 : 0) + perch * 3.4;
      arc3(c, co.dark, 0.9, -2.4 * f, y + 2.8, -6 * f, lerp(-0.6, y + 5, clamp01(air * 2)), bx, by);
      oval(c, bx, by, 1.6, 0.95, co.dark, 0.5 - up * 0.5);
    };
    if (!beyond) tail();
    for (let n = 0; n < 2; n++) {
      const near = n === 1;
      const skin = near ? co.body : celShade(co.body, 0.26);
      const wide = (near ? -1 : 1) * 2.8 * (1 - f) + (near ? 0 : 0.8) * f;
      // Thigh up, shin down, a long foot: folded like a spring, straight out behind as it goes.
      const kx = wide * 1.3 + lerp(2.4, -2.6, clamp01(kick / 4)) * f;
      const ky = y + lerp(0.6, 3.2, clamp01(kick / 4));
      const fx = wide * 1.4 + lerp(-0.4, -4.2 - kick * 0.5, clamp01(kick / 4)) * f;
      const fy = lerp(-0.5, y + 5.4, clamp01(kick / 4));
      stroke(c, skin, 1.7, -1.4 * f + wide * 0.6, y + 2, kx, ky, fx, fy);
      oval(
        c,
        fx + 1.2 * f,
        fy + 0.1,
        1.7 * lerp(0.7, 1, f),
        0.62,
        near ? co.dark : celShade(co.dark, 0.2),
        -kick * 0.12 * f,
      );
    }
    c.save();
    c.translate(0, y);
    c.rotate(-up * 0.34 * f + p.tip * 0.1 * f);
    vol(c, 0, 0.6, 3.3, 3.7 + p.breath * 0.08, co.body);
    if (!beyond) oval(c, 0.8 * f, 1.4, 2, 2.4, co.belly);
    // Arms with round finger pads.
    const grab = Math.max(air > 0 ? clamp01(0.3 - Math.cos(u) * -0.9) : 0, p.hop);
    for (const s of SIDES) {
      const near = s < 0;
      const x0 = (near ? 0.6 : 1.8) * f + s * 2.6 * (1 - f);
      const hold = p.groom * (near ? 1 : 0.4);
      const ax = x0 + lerp(1.8, 4.4, grab) * f + s * grab * 1.6 * (1 - f);
      const ay = lerp(lerp(3, -1.6, grab), -2.6 + (p.t ? Math.sin(p.t / 85) * 0.4 : 0), hold);
      stroke(c, near ? co.body : celShade(co.body, 0.26), 1.1, x0, -0.6, ax, ay);
      for (let i = -1; i < 2; i++) oval(c, ax + 0.5 * f + i * 0.45 * (1 - f), ay + i * 0.5 * f, 0.42, 0.42, co.dark);
    }
    c.restore();
    if (beyond) tail();
    // The head turns almost all the way round; the eyes are bigger than anything else about it.
    const hx = (1 + p.look * 0.4 - up * 0.8) * f;
    const hy = y - 4.7 + crouch * 0.4 + low * 1.2 + p.sniff * 1.2 - p.pat * 0.4 + e * 0.4;
    const rot =
      (p.look * 0.3 + p.sniff * 0.2) * f + (p.t && p.wag > 0.7 && p.walk < 0.1 ? Math.sin(p.t / 260) * 0.16 : 0);
    c.save();
    c.translate(hx, hy);
    c.rotate(rot);
    for (const s of SIDES) {
      c.save();
      c.translate(s * 3 + 0.4 * f, -2);
      c.rotate(s * 0.62 + (s < 0 ? p.ear * 0.5 : 0) - p.drag * 0.3 * f);
      oval(c, 0, -1, 1.25, 1.9, co.body);
      if (facesUs() && !lite) oval(c, 0, -0.9, 0.75, 1.3, celShade(co.belly, 0.1));
      c.restore();
    }
    vol(c, 0, 0, 4.1, 3.5, co.body);
    if (facesUs()) {
      for (const s of SIDES) {
        const at = (0.9 + s * 1.75) / 4.1;
        const k = Math.min(1, seen(at));
        if (k < 0.15) continue;
        const x = 4.1 * on(at);
        const blink = Math.max(p.shut, 0);
        oval(c, x, -0.1, 2 * k, 2, co.dark);
        if (blink < 0.72) {
          oval(c, x, -0.1, 1.72 * k, 1.72 * (1 - blink * 0.9), co.accent);
          // Wide in a fright or in the dark of a leap, pinpricks in the light.
          const wide = lerp(0.62, 1.15, clamp01(p.hop + air + p.ear + p.look * 0.4));
          oval(c, x + 0.15 * f, -0.1, wide * k, wide * (1 - blink * 0.9), INK);
          if (!lite) oval(c, x + 0.5 * k, -0.7, 0.36 * k, 0.36, "#ffffff");
        } else arc3(c, co.belly, 0.5, x - 1.2 * k, 0, x, 0.6, x + 1.2 * k, 0);
      }
      oval(c, 4.1 * on(0.22), 1.3, 0.6, 0.42, "#e8a0a0");
      mouthOn(c, 0.95, 2.1, 0.6, 4.1, p.yawn);
    }
    c.restore();
    setMount(hx, hy, 3.8, rot, hx * 0.6, hy + 3.4, 2.4, 0.1 * f);
    setBack(-1.8 * f, y - 1.2, 2.8, -0.8 * f);
    return setEyes(hx + 4.1 * on(0.22), hy - 0.1, 1.75 * seen(0.22));
  },
};

// ---------------------------------------------------------------------------------------------
// Crab

/** A crab's leg or an arm: out over a knee, down to a point. */
function crabLeg(c: Ctx, x0: number, y0: number, fx: number, fy: number, s: number, fill: string, tip: string) {
  const kx = lerp(x0, fx, 0.6) + s * 0.7;
  const ky = Math.min(y0, fy) - 2;
  stroke(c, fill, 1.3, x0, y0, kx, ky);
  stroke(c, tip, 0.9, kx, ky, fx, fy);
}

const crab: PetArt = {
  width: 8.4,
  draw(c, p, co) {
    // Sideways, always facing us: three legs at a time under a shell that hardly bobs but tips into its run.
    turnFace(p, 0.12);
    const low = Math.max(p.sit * 0.5, p.lie, p.nap);
    const y = -5 + low * 2 - Math.abs(Math.sin(p.phase)) * 0.5 * p.walk - p.shake * 0.4 - p.hop * 0.4;
    const lean = clamp(p.slideX, -1.4, 1.4) * 0.1 + (p.t ? Math.sin(p.t / 700) * 0.02 : 0);
    for (let n = 2; n >= 0; n--)
      for (const s of SIDES) {
        const i = n * 2 + (s > 0 ? 1 : 0);
        const x = lerp(p.feet[i * 3]!, p.feet[i * 3]! * 0.86, low);
        const fill = n === 0 ? co.body : celShade(co.body, n === 1 ? 0.12 : 0.26);
        crabLeg(
          c,
          s * (4.2 + n * 0.4),
          y + 0.8 - n * 0.4,
          x,
          p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!,
          s,
          fill,
          co.dark,
        );
      }
    c.save();
    c.translate(clamp(p.slideX, -1.4, 1.4) * -0.7, y);
    c.rotate(lean);
    // Eyes on stalks, trailing its run, dropped to sleep.
    const up = 1 - p.nap * 0.85;
    const lag = -clamp(p.slideX, -1, 1) * 1.1 - p.tip * 0.4;
    for (const s of SIDES) {
      const ex = s * 1.9 + lag + (p.t ? Math.sin(p.t / 800 + s) * 0.25 : 0) + Math.sin(p.head - Math.PI / 2) * -0.8;
      const ey = -3.4 - 2.8 * up - p.look * 0.6 + p.bounce * 0.3;
      stroke(c, co.dark, 0.9, s * 1.6, -2.6, ex, ey);
      // Black beads on cups, that fold down rather than shut.
      oval(c, ex, ey + 0.5, 0.95, 0.7, co.dark);
      oval(c, ex, ey - 0.15, 1.12, 1.4 * (1 - p.shut * 0.6), INK);
      if (!lite && p.shut < 0.5) oval(c, ex + 0.34, ey - 0.62, 0.42, 0.46, "#ffffff");
    }
    vol(c, 0, 0, 6.2, 4.1 + p.breath * 0.06, co.body);
    oval(c, 0, 1.7, 4.4, 1.7, co.belly);
    if (!lite)
      for (const [x, dy] of [
        [-2.8, -1.6],
        [0, -2.4],
        [2.8, -1.6],
      ] as const)
        oval(c, x, dy, 0.6, 0.42, celShade(co.dark, 0));
    // A small smile, chewing on something more often than not.
    const nibble = p.t ? Math.sin(p.t / 130) * 0.16 * (1 - p.nap) + p.groom * 0.2 : 0;
    if (p.yawn > 0.1 || p.groom > 0.3) oval(c, 0, 0.5, 0.85, 0.3 + nibble + p.yawn * 0.9, "#7a2436");
    else arc3(c, celShade(co.dark, 0.35), 0.55, -1.2, 0.05, 0, 1.2 + nibble, 1.2, 0.05);
    if (!lite)
      for (const s of SIDES) {
        oval(c, s * 3.2, 0.2, 0.8, 0.5, "rgba(255,96,120,0.4)");
      }
    if (p.sniff > 0.2 && p.t && !lite)
      for (let i = 0; i < 4; i++) {
        // Blowing bubbles.
        const q = (p.t / 1300 + i / 4) % 1;
        c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - q) * p.sniff})`;
        c.lineWidth = 0.4;
        c.beginPath();
        c.arc(Math.sin(q * 5 + i * 2) * 1.6, 0.6 - q * 6, 0.5 + q * 0.7, 0, TAU);
        c.stroke();
      }
    // One small claw and one great one, that it waves when it is pleased and holds before it as it goes.
    for (const s of SIDES) {
      const big = s > 0 ? 1.34 : 0.92;
      const wave = p.t ? Math.sin(p.t / 170 + (s > 0 ? 0 : 1.4)) : 0;
      const glad = Math.max(p.wag > 0.7 && p.walk < 0.1 ? 1 : 0, p.stretch, p.hop, p.pat * 0.5) * (1 - p.nap);
      const eat = p.groom * (s < 0 ? 1 : 0.2);
      const ax = lerp(lerp(s * 7.2, s * 6.6, glad), s * 1.8, eat) + lag * 0.4;
      const ay = lerp(
        lerp(0.4 + low, -5.4 + wave * 1.4 * (s > 0 ? 1 : 0.5), glad),
        1.2 + (p.t ? Math.sin(p.t / 90) * 0.5 : 0),
        eat,
      );
      stroke(c, co.body, 1.7, s * 4.6, -0.8, s * 6.8, lerp(-0.6, -2.4, glad), ax, ay);
      const snap =
        0.16 + Math.max(0, wave) * 0.3 * glad + p.scratch * 0.3 * (0.5 + 0.5 * Math.sin(p.t / 60)) + p.walk * 0.1;
      c.save();
      c.translate(ax, ay);
      c.rotate(s * lerp(0.5, -0.1, glad) + (s > 0 ? 0 : 0));
      c.scale(s * big, big);
      for (const j of SIDES) {
        c.save();
        c.rotate(j * snap);
        c.fillStyle = j < 0 ? co.body : celShade(co.body, 0.2);
        c.beginPath();
        c.moveTo(-0.6, 0.5);
        c.quadraticCurveTo(j * 2.1, -0.8, j * 0.5, -3.4);
        c.quadraticCurveTo(j * 0.1, -1.6, -0.1, 0.5);
        c.fill();
        c.restore();
      }
      oval(c, 0, 0.3, 1.3, 1.1, co.body);
      c.restore();
    }
    c.restore();
    setMount(0, y - 1.6, 4.4, lean, 0, y + 1.7, 4.4, 0);
    setBack(0, y - 1.6, 3.4, 0);
    return setEyes(lag, y - 3.4 - 2.8 * up, 1.9);
  },
};

// ---------------------------------------------------------------------------------------------
// Octopus

const octopus: PetArt = {
  width: 8,
  lift: (p) => p.air * 7,
  draw(c, p, co) {
    // It walks on the tips of its arms, body swaying above; in a hurry it lets go and jets, arms trailing.
    turnFace(p, 0.14);
    const jet = p.air;
    const pulse = Math.max(0, Math.sin(p.flap * 0.9)) ** 0.6;
    const low = Math.max(p.sit * 0.5, p.lie, p.nap);
    const vx = clamp(p.slideX, -1.3, 1.3);
    const vy = clamp(p.slideY, -1.3, 1.3);
    const y =
      -7 +
      low * 1.7 -
      jet * (6 + (p.t ? Math.sin(p.flap * 0.9 - 0.8) * 1.3 : 0)) -
      Math.abs(Math.sin(p.phase)) * 0.6 * p.walk * (1 - jet) -
      p.hop * 0.5;
    const lean = vx * lerp(0.12, 0.72, jet);
    const arm = (i: number) => {
      const s = i % 2 ? 1 : -1;
      const row = i >> 1;
      const wave = p.t ? Math.sin(p.t / 300 + i * 1.3) : 0;
      const rootX = s * (1.2 + row * 1.2);
      const rootY = y + 3.4 - row * 0.5;
      // On the floor: planted tips. Curled round itself asleep. In the water of the air: streaming behind.
      let tx = lerp(p.feet[i * 3]!, s * (2.4 + row * 1.9), low * 0.8);
      let ty = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]! - 0.5;
      const trail = 7.5 + row * 1.2 + (1 - pulse) * 2;
      tx = lerp(tx, rootX * (0.9 + (1 - pulse) * 0.9) - vx * trail + wave * 0.7, jet);
      ty = lerp(
        ty,
        rootY +
          trail * (0.75 - Math.abs(vx) * 0.45) -
          vy * trail * 0.5 +
          wave +
          (s * (row + 1) - 1) * Math.abs(vx) * (1.1 - pulse * 0.5),
        jet,
      );
      const curl = (1 - jet) * (0.8 + wave * 0.35) + p.shake * 0.6;
      const mx = lerp(rootX + s * (2.6 + row * 0.7), (rootX + tx) / 2 + wave * 1.6, jet);
      const my = lerp(Math.min(rootY, ty) + 0.8 - p.walk * 0.6, (rootY + ty) / 2, jet);
      const fill = row === 0 ? co.body : celShade(co.body, row === 1 ? 0.12 : 0.24);
      arc3(c, fill, 2.3 - row * 0.2, rootX, rootY, mx, my, tx, ty);
      // The very tip curls up off the floor.
      arc3(c, fill, 1.25, tx, ty, tx + s * 1.5, ty + 0.3, tx + s * 1.9, ty - curl * 1.5);
      if (row === 0 && !lite)
        for (let k = 0.35; k < 1; k += 0.24) {
          const a = 1 - k;
          oval(
            c,
            a * a * rootX + 2 * a * k * mx + k * k * tx,
            a * a * rootY + 2 * a * k * my + k * k * ty + 0.5,
            0.42,
            0.34,
            co.accent,
          );
        }
    };
    for (let i = 5; i >= (jet > 0.4 ? 0 : 2); i--) arm(i);
    c.save();
    c.translate(0, y);
    c.rotate(lean + (p.t ? Math.sin(p.t / 640) * 0.04 : 0) + p.look * 0.06);
    // The mantle fills and empties, leaning back from its way.
    const w = 5 * (1 - pulse * 0.1 * jet) * (1 + p.breath * 0.02);
    const h = 5.6 * (1 + pulse * 0.12 * jet + p.stretch * 0.1);
    vol(c, -vx * 1.2 * jet, -2.4, w, h, co.body);
    vol(c, 0, 1.5, 4.5, 2.9, co.body);
    if (!lite)
      for (const [x, dy, r] of [
        [-2.4, -5.4, 0.8],
        [1.9, -6, 0.6],
        [3.1, -3.8, 0.5],
      ] as const)
        oval(c, x - vx * jet, dy, r, r * 0.8, co.accent === "#2f7fe0" ? co.accent : lighten(co.body, 0.3));
    if (facesUs()) {
      // Eyes on swellings at either side, gold, the pupil a level bar however it tilts.
      for (const s of SIDES) {
        const k = seen((0.65 + s * 2.9) / 4.9);
        if (k < 0.15) continue;
        const x = 4.9 * on((0.65 + s * 2.9) / 4.9);
        vol(c, x, 0, 1.75, 1.65, co.body);
        const o = 1 - p.shut;
        if (o < 0.3) {
          arc3(c, celShade(co.dark, 0.35), 0.55, x - 1.1, 0, x, 0.8, x + 1.1, 0);
          continue;
        }
        oval(c, x, 0, 1.2, 1.2 * o, INK);
        oval(c, x, 0, 0.98, 0.98 * o, "#f6d25a");
        c.save();
        c.translate(x, 0);
        c.rotate(-lean);
        c.fillStyle = INK;
        c.beginPath();
        c.roundRect(-0.72, -0.5 * o, 1.44, 1 * o, 0.46 * o);
        c.fill();
        c.restore();
        if (!lite) oval(c, x + 0.42, -0.45, 0.3, 0.3, "#ffffff");
      }
      // The siphon: a small o of a mouth that puffs with each squeeze.
      const r = 0.6 + pulse * 0.3 * jet + p.yawn * 0.6;
      oval(c, 4.7 * on(0.14), 2.2, r, r, celShade(co.dark, 0.2));
    }
    c.restore();
    if (jet <= 0.4) for (let i = 1; i >= 0; i--) arm(i);
    const sn = Math.sin(lean);
    const tilt = lean;
    setMount(sn * 3.4 - vx * 1.2 * jet, y - 2.6, 4.7, tilt, 0, y + 3.2, 4, 0);
    setBack(0, y - 2, 3.4, 0);
    return setEyes(4.9 * on(0.14), y, 2.9 * seen(0.14));
  },
};

export const MORE_ANIMALS = {
  pig,
  "mouse-deer": mouseDeer,
  monkey,
  "sugar-glider": sugarGlider,
  chameleon,
  elephant,
  snake,
  bat,
  parrot,
  cassowary,
  tarsier,
  crab,
  octopus,
} satisfies Record<string, PetArt>;
