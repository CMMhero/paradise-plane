import type { LobbyPetExtra } from "@plaza/contracts";
import { celShade, lighten } from "./figure-kit";
import { oval, stroke, vol, type Mount, type PetPose } from "./figure-pets-draw";

/**
 * What a companion wears, drawn onto the `Mount` its body reports: hats sit on the crown and tip with
 * the head, collars ring the neck, capes and wings hang off the back. Sizes follow the pet, so one
 * drawing fits a hamster and a panda.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;

/** Hung off its back, shown as much as its side is: end on it is behind it. */
const sideOn = (m: Mount): number => Math.max(0.12, m.f);

function onHead(c: Ctx, m: Mount, draw: (r: number) => void) {
  c.save();
  c.translate(m.hx, m.hy);
  c.rotate(m.rot);
  draw(m.hr);
  c.restore();
}
function onNeck(c: Ctx, m: Mount, draw: (r: number) => void) {
  c.save();
  c.translate(m.nx, m.ny);
  c.rotate(Math.max(-0.7, Math.min(0.7, m.nrot)));
  draw(m.nr);
  c.restore();
}

/** A band round the neck, dipping toward us. */
function band(c: Ctx, r: number, w: number, fill: string) {
  c.strokeStyle = fill;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(-r, -0.5);
  c.quadraticCurveTo(0, r * 0.5, r, -0.5);
  c.stroke();
}

const WEAR: Record<Exclude<LobbyPetExtra, "none">, (c: Ctx, m: Mount, p: PetPose) => void> = {
  collar(c, m, p) {
    onNeck(c, m, (r) => {
      band(c, r, 1.3, "#e5486d");
      // The bell swings on.
      c.rotate(p.bounce * 0.2 - p.drag * 0.2);
      vol(c, 0.2, r * 0.25 + 1.4, 1.2, 1.2, "#ffd447");
      oval(c, 0.2, r * 0.25 + 1.9, 0.35, 0.35, "#8a6210");
    });
  },
  bandana(c, m, p) {
    onNeck(c, m, (r) => {
      const red = "#e2473a";
      c.fillStyle = red;
      c.beginPath();
      c.moveTo(-r - 0.3, -0.9);
      c.quadraticCurveTo(0, r * 0.4, r + 0.3, -0.9);
      c.quadraticCurveTo(r * 0.7, r * 0.7, 0.6 - p.drag * 1.2, r * 0.9 + 2.2 + p.bounce * 0.3);
      c.quadraticCurveTo(-r * 0.7, r * 0.7, -r - 0.3, -0.9);
      c.fill();
      for (const [x, y] of [
        [-0.45, 0.35],
        [0.4, 0.4],
        [0, 0.85],
      ] as const)
        oval(c, x * r, y * r + 0.5, 0.42, 0.42, "#fff4e0");
    });
  },
  bow(c, m, p) {
    onHead(c, m, (r) => {
      c.translate(-r * 0.42, -r * 0.82);
      c.rotate(-0.35 + p.bounce * 0.1);
      const pink = "#ff6f9f";
      for (const e of SIDES) {
        c.fillStyle = e < 0 ? pink : celShade(pink, 0.2);
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(e * r * 0.3, -r * 0.5, e * r * 0.62, -r * 0.3);
        c.quadraticCurveTo(e * r * 0.7, r * 0.1, e * r * 0.56, r * 0.3);
        c.quadraticCurveTo(e * r * 0.24, r * 0.3, 0, 0);
        c.fill();
      }
      oval(c, 0, 0, r * 0.17, r * 0.19, lighten(pink, 0.3));
    });
  },
  flower(c, m) {
    onHead(c, m, (r) => {
      c.translate(-r * 0.46, -r * 0.7);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.3;
        oval(c, Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24, r * 0.2, r * 0.2, "#fffaf0");
      }
      oval(c, 0, 0, r * 0.17, r * 0.17, "#ffc93c");
    });
  },
  scarf(c, m, p) {
    onNeck(c, m, (r) => {
      // The tail flies out behind on a run.
      const fly = Math.max(0, Math.min(1.2, p.drag)) * m.f;
      const swing = p.bounce * 0.4 + p.tip * m.f;
      c.strokeStyle = celShade("#3f7fdc", 0.18);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-r * 0.7, 0.2);
      c.quadraticCurveTo(
        -r - fly * 2,
        1.4 - fly,
        -r * 0.9 - fly * 4.4 - swing,
        4 - fly * 4 + (p.t ? Math.sin(p.t / 90) * fly * 0.7 : 0),
      );
      c.stroke();
      band(c, r + 0.2, 2.6, "#3f7fdc");
      c.lineWidth = 0.8;
      c.strokeStyle = "#ffffff";
      for (const x of [-0.5, 0.1, 0.65]) {
        c.beginPath();
        c.moveTo(x * r, -0.9 + (1 - x * x) * r * 0.24);
        c.lineTo(x * r + 0.3, 1 + (1 - x * x) * r * 0.24);
        c.stroke();
      }
    });
  },
  "party-hat"(c, m, p) {
    onHead(c, m, (r) => {
      c.translate(r * 0.06, -r * 0.8 - Math.max(0, p.bounce) * 0.4);
      c.rotate(0.12 - p.drag * 0.08 * m.f + p.bounce * 0.05);
      c.fillStyle = "#7c4fe0";
      c.beginPath();
      c.moveTo(-r * 0.46, 0.2);
      c.lineTo(0, -r * 1.24);
      c.lineTo(r * 0.46, 0.2);
      c.quadraticCurveTo(0, r * 0.16, -r * 0.46, 0.2);
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = "#ffd447";
      c.fillRect(-r, -r * 0.42, r * 2, r * 0.18);
      c.fillRect(-r, -r * 0.84, r * 2, r * 0.14);
      c.restore();
      oval(c, 0, -r * 1.26, r * 0.2, r * 0.2, "#ff6f9f");
    });
  },
  glasses(c, m) {
    if (!m.front) return;
    c.save();
    c.translate(m.ex, m.ey);
    c.rotate(m.rot);
    c.strokeStyle = "#2b2932";
    c.lineWidth = 0.75;
    // Lenses the size of its eyes; one only where the other eye is out of sight.
    const s = m.er ? Math.max(1.1, Math.min(m.er, m.side ? 99 : m.eg * 0.96)) : Math.max(1.2, m.eg * 0.92);
    if (m.side) {
      // From the side: one lens, the bridge over the snout and the arm back to the ear.
      c.fillStyle = "rgba(210,238,255,0.4)";
      c.beginPath();
      c.arc(0, 0, s, 0, TAU);
      c.fill();
      c.stroke();
      stroke(c, "#2b2932", 0.75, s, -0.2, s + m.hr * 0.24, m.er ? -0.3 : -m.hr * 0.4);
      stroke(c, "#2b2932", 0.75, -s, -0.1, -m.hr * 0.86, -m.hr * 0.12);
      c.restore();
      return;
    }
    for (const e of SIDES) {
      c.fillStyle = "rgba(210,238,255,0.4)";
      c.beginPath();
      c.arc(e * m.eg, 0, s, 0, TAU);
      c.fill();
      c.stroke();
    }
    stroke(c, "#2b2932", 0.75, -m.eg + s, 0, m.eg - s, 0);
    stroke(c, "#2b2932", 0.75, -m.eg - s, -0.1, -m.eg - s - m.hr * 0.42, 0.1);
    c.restore();
  },
  "hard-hat"(c, m, p) {
    onHead(c, m, (r) => {
      c.translate(r * 0.1 * m.f, -r * 0.62 - Math.max(0, p.bounce) * 0.35);
      const y = "#ffc12e";
      oval(c, r * 0.12, 0.1, r * 0.92, r * 0.17, celShade(y, 0.3));
      c.fillStyle = y;
      c.beginPath();
      c.ellipse(0, 0, r * 0.7, r * 0.66, 0, Math.PI, 0);
      c.fill();
      c.fillStyle = lighten(y, 0.4);
      c.beginPath();
      c.roundRect(-r * 0.12, -r * 0.72, r * 0.24, r * 0.62, r * 0.1);
      c.fill();
    });
  },
  headphones(c, m, p) {
    onHead(c, m, (r) => {
      c.strokeStyle = "#2b3445";
      c.lineWidth = r * 0.24;
      if (m.side) {
        // From the side: the band down behind the crown to the one cup on its ear.
        stroke(c, "#2b3445", r * 0.24, -r * 0.24, -r * 0.92, -r * 0.42, -r * 0.2);
        oval(c, -r * 0.44, -r * 0.1, r * 0.36, r * 0.42, "#2b3445");
        oval(c, -r * 0.44, -r * 0.1, r * 0.2, r * 0.25, "#38d6c4");
      } else {
        c.beginPath();
        c.ellipse(r * 0.08, 0, r * 1, r * 1.04, 0, Math.PI * 1.08, Math.PI * 1.92);
        c.stroke();
        for (const e of SIDES) {
          c.fillStyle = "#2b3445";
          c.beginPath();
          c.roundRect(r * 0.08 + e * r * 0.98 - r * 0.2, -r * 0.4, r * 0.4, r * 0.8, r * 0.18);
          c.fill();
          oval(c, r * 0.08 + e * r * 1.04, 0, r * 0.11, r * 0.24, "#38d6c4");
        }
      }
      // A note now and then.
      if (!p.t || p.nap > 0.3) return;
      const k = (p.t / 2200 + p.seed * 0.1) % 1;
      const a = c.globalAlpha;
      c.globalAlpha = a * Math.sin(k * Math.PI);
      const x = r * 1.3 + Math.sin(k * 7) * 0.6;
      const y = -r * 0.9 - k * 5;
      oval(c, x, y, 0.95, 0.75, "#7c4fe0", -0.4);
      stroke(c, "#7c4fe0", 0.55, x + 0.8, y, x + 0.8, y - 2.8, x + 1.8, y - 2.1);
      c.globalAlpha = a;
    });
  },
  cape(c, m, p) {
    c.save();
    c.translate(m.nx, m.ny);
    c.scale(sideOn(m), 1);
    const fly = Math.max(0, Math.min(1.2, p.drag));
    const w = p.t ? Math.sin(p.t / (360 - fly * 200)) : 0;
    const len = m.br * 2.1 + 1.6;
    const ex = -len - fly * 1.6;
    const ey = Math.min(-m.ny - 0.6, m.br * 0.7 + 1.6) - fly * 2.2 + w * (0.3 + fly) - p.bounce * 0.6 - p.hop * 2;
    const red = "#d8343f";
    // On an upright, wide-necked pet it hangs from the back of the neck, clear of the face.
    const top = Math.min(m.nr, 2.3);
    const from = m.nr > 3 ? -m.nr * 0.35 : m.nr * 0.7;
    const cloth = (dy: number) => {
      c.beginPath();
      c.moveTo(from, -top * 0.5 + dy);
      c.quadraticCurveTo(-len * 0.4, -top * 1.5 + dy, ex, ey - m.br * 0.9 + dy);
      c.quadraticCurveTo(ex + 0.6, ey + dy, ex + 1.4 + w * 0.4, ey + 0.6 + dy);
      c.quadraticCurveTo(-len * 0.4, ey - 0.4 + w * 0.3 + dy, from - 2.4, top * 0.5 + dy);
      c.closePath();
    };
    c.fillStyle = celShade(red, 0.26);
    cloth(0);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = red;
    cloth(-1.1);
    c.fill();
    c.restore();
    band(c, m.nr, 1.2, red);
    oval(c, m.nr * 0.5, 0.2, 0.9, 0.9, "#ffd447");
    c.restore();
  },
  crown(c, m, p) {
    onHead(c, m, (r) => {
      c.translate(r * 0.08, -r * 0.8 - Math.max(0, p.bounce) * 0.4);
      c.rotate(p.bounce * 0.04 - p.drag * 0.05 * m.f);
      const gold = "#ffc93c";
      c.fillStyle = gold;
      c.beginPath();
      c.moveTo(-r * 0.56, r * 0.1);
      c.lineTo(-r * 0.62, -r * 0.62);
      c.lineTo(-r * 0.28, -r * 0.3);
      c.lineTo(0, -r * 0.78);
      c.lineTo(r * 0.28, -r * 0.3);
      c.lineTo(r * 0.62, -r * 0.62);
      c.lineTo(r * 0.56, r * 0.1);
      c.quadraticCurveTo(0, r * 0.24, -r * 0.56, r * 0.1);
      c.fill();
      c.fillStyle = celShade(gold, 0.3);
      c.fillRect(-r * 0.56, -r * 0.08, r * 1.12, r * 0.16);
      for (const x of [-0.62, 0, 0.62]) oval(c, x * r, x === 0 ? -r * 0.8 : -r * 0.64, r * 0.1, r * 0.1, "#fff3c4");
      oval(c, 0, 0, r * 0.11, r * 0.11, "#e5486d");
    });
  },
  wings(c, m, p) {
    const flap = p.t ? Math.sin(p.t / (p.walk > 0.3 ? 80 : 460)) * (0.14 + p.walk * 0.4 + p.hop) * (1 - p.nap) : 0;
    c.save();
    c.translate(m.bx, m.by);
    c.scale(sideOn(m), 1);
    c.rotate(m.brot * 0.4);
    const s = Math.max(0.7, m.br / 3);
    for (const [dx, k, fill, low] of [
      [1, 0.86, "#d9e2f4", "#c3cfe8"],
      [0, 1, "#ffffff", "#dde6f7"],
    ] as const) {
      c.save();
      c.translate(dx, 0.4);
      c.rotate(-0.2 + flap * (dx ? 0.8 : 1) - p.nap * 0.6);
      c.scale(s * k, s * k);
      for (const [y, f] of [
        [0.9, low],
        [0, fill],
      ] as const) {
        c.fillStyle = f;
        c.beginPath();
        c.moveTo(0.6, 0.8);
        c.quadraticCurveTo(-1, -5.4 + y, -5.6, -6.2 + y * 1.6);
        c.quadraticCurveTo(-6.4, -4.4 + y, -4.8, -3.6 + y);
        c.quadraticCurveTo(-5.4, -1.8 + y, -3.6, -1.4 + y);
        c.quadraticCurveTo(-3.6, 0.4 + y * 0.6, 0.6, 0.8);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  },
};

export function drawPetExtra(c: Ctx, extra: Exclude<LobbyPetExtra, "none">, m: Mount, p: PetPose) {
  c.lineCap = "round";
  c.lineJoin = "round";
  WEAR[extra](c, m, p);
}
