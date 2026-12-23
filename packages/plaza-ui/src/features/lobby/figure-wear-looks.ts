import type { ExtraLayer } from "./figure-draw";
import { ball, capsule, celShade, shade } from "./figure-kit";
import { crownDome, frame, hatBand, lensX, pom } from "./figure-wear";
import type { LobbyExtra, LobbyFacing, LobbyGlasses, LobbyHat } from "@plaza/contracts";

/**
 * The looks pack (p243): hats, glasses and accessories, in the same shape as `figure-wear.ts`.
 * `figure-draw.ts` spreads them into its tables. Head parts draw round the head's centre with
 * radius `r`; accessories into the torso box, inside the body sprite (about ±26 wide, -32 up).
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

/** A closed shape through `pts` (x, y pairs). */
function poly(ctx: Ctx, fill: string, ...pts: number[]) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

function line(ctx: Ctx, colour: string, width: number, ...pts: number[]) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.stroke();
}

/** A dome over the crown, its base at `y`, `w` radii wide and `h` tall. */
function dome(ctx: Ctx, r: number, y: number, w: number, h: number, fill: string) {
  crownDome(ctx, r, y, w * 1.04, h, fill);
}

type NewHat = Extract<
  LobbyHat,
  | "caping"
  | "blangkon"
  | "earflap"
  | "propeller"
  | "frog-hat"
  | "mushroom-cap"
  | "pirate"
  | "moto-helmet"
  | "jester"
  | "viking"
>;

export const LOOK_HATS: Record<NewHat, (ctx: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  caping(ctx, r) {
    // The woven bamboo cone.
    // A wide cone, its rim's thickness one shade step down, and two bold woven bands.
    oval(ctx, 0, -r * 0.36, r * 1.62, r * 0.22, celShade("#dfb96f", 0.3));
    ctx.fillStyle = "#dfb96f";
    ctx.beginPath();
    ctx.moveTo(-r * 1.64, -r * 0.44);
    ctx.quadraticCurveTo(-r * 0.4, -r * 1.2, 0, -r * 1.78);
    ctx.quadraticCurveTo(r * 0.4, -r * 1.2, r * 1.64, -r * 0.44);
    ctx.quadraticCurveTo(0, -r * 0.26, -r * 1.64, -r * 0.44);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#c7a05a";
    ctx.fillRect(-r * 2, -r * 1.2, r * 4, r * 0.14);
    ctx.fillRect(-r * 2, -r * 0.82, r * 4, r * 0.14);
    ctx.restore();
  },
  blangkon(ctx, r, side, facing) {
    const base = "#4a2c1a";
    dome(ctx, r, -r * 0.42, 1.03, 0.85, base);
    hatBand(ctx, r, -r * 0.62, 0.28, 1.08, shade(base, -0.2));
    for (let i = -2; i <= 2; i++) dot(ctx, i * r * 0.36, -r * (0.86 - (i % 2) * 0.14), r * 0.08, "#d9b36c");
    // The mondolan, the knot at the back.
    if (facing === "up") oval(ctx, 0, -r * 0.3, r * 0.32, r * 0.26, "#6b4423");
    else if (facing !== "down") oval(ctx, -side * r * 0.98, -r * 0.45, r * 0.24, r * 0.3, "#6b4423");
    else poly(ctx, "#d9b36c", -r * 0.3, -r * 0.6, 0, -r * 0.92, r * 0.3, -r * 0.6);
  },
  earflap(ctx, r, _side, facing) {
    const base = "#2f7d5b";
    dome(ctx, r, -r * 0.35, 1.05, 0.95, base);
    for (const s of SIDES) {
      poly(ctx, base, s * r * 1.05, -r * 0.4, s * r * 0.66, -r * 0.38, s * r * 0.85, r * 0.45, s * r * 1.12, r * 0.25);
      line(ctx, "#f4f1ea", 1.3, s * r * 0.92, r * 0.4, s * r * 0.98, r * 0.95);
      pom(ctx, s * r * 0.98, r * 1.02, 1.9, "#f4f1ea");
    }
    if (facing !== "up") hatBand(ctx, r, -r * 0.58, 0.26, 1.08, "#f4f1ea");
    for (let i = -2; i <= 2; i++) dot(ctx, i * r * 0.34, -r * 0.98, r * 0.08, "#e9b824");
    pom(ctx, 0, -r * 1.36, r * 0.24, "#f4f1ea");
  },
  propeller(ctx, r) {
    const colours = ["#c81e2c", "#e9b824", "#3c64b1"];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = colours[i]!;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.45);
      ctx.ellipse(0, -r * 0.45, r * 0.95, r * 0.8, 0, Math.PI * (1 + i / 3), Math.PI * (1 + (i + 1) / 3));
      ctx.fill();
    }
    line(ctx, "#4b5563", 1.5, 0, -r * 1.22, 0, -r * 1.55);
    oval(ctx, -r * 0.45, -r * 1.58, r * 0.45, r * 0.13, "#e5533d", -0.15);
    oval(ctx, r * 0.45, -r * 1.58, r * 0.45, r * 0.13, "#38a3d8", -0.15);
    pom(ctx, 0, -r * 1.58, 1.4, "#2b3445");
  },
  "frog-hat"(ctx, r, _side, facing) {
    const green = "#6cbb5a";
    dome(ctx, r, -r * 0.35, 1.1, 1.0, green);
    for (const s of SIDES) {
      dot(ctx, s * r * 0.55, -r * 1.25, r * 0.34, green);
      if (facing === "up") continue;
      dot(ctx, s * r * 0.55, -r * 1.27, r * 0.22, "#ffffff");
      dot(ctx, s * r * 0.52, -r * 1.25, r * 0.11, "#1f2937");
      oval(ctx, s * r * 0.7, -r * 0.6, r * 0.14, r * 0.09, "#f2a0b4");
    }
    if (facing !== "up") line(ctx, "#2f6b2a", 1.4, -r * 0.32, -r * 0.68, 0, -r * 0.55, r * 0.32, -r * 0.68);
  },
  "mushroom-cap"(ctx, r) {
    oval(ctx, 0, -r * 0.46, r * 1.45, r * 0.24, celShade("#f1e3c8", 0.2));
    dome(ctx, r, -r * 0.52, 1.5, 1.15, "#d2362f");
    for (const [x, y, s] of [
      [-0.85, -0.9, 0.24],
      [0, -1.4, 0.28],
      [0.8, -1.0, 0.2],
      [0.2, -0.78, 0.13],
    ] as const)
      oval(ctx, x * r, y * r, s * r, s * r * 0.8, "#fbfaf6");
  },
  pirate(ctx, r, _side, facing) {
    const black = "#1c1a22";
    ctx.fillStyle = black;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, -r * 0.75);
    ctx.quadraticCurveTo(-r * 0.9, -r * 0.75, -r * 0.75, -r * 1.15);
    ctx.quadraticCurveTo(0, -r * 2.05, r * 0.75, -r * 1.15);
    ctx.quadraticCurveTo(r * 0.9, -r * 0.75, r * 1.5, -r * 0.75);
    ctx.quadraticCurveTo(r * 0.7, -r * 0.3, 0, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.7, -r * 0.3, -r * 1.5, -r * 0.75);
    ctx.fill();
    line(
      ctx,
      "#e0a526",
      1.4,
      -r * 1.4,
      -r * 0.72,
      -r * 0.6,
      -r * 0.6,
      0,
      -r * 0.66,
      r * 0.6,
      -r * 0.6,
      r * 1.4,
      -r * 0.72,
    );
    if (facing === "up") return;
    line(ctx, "#f4f1ea", 1.4, -r * 0.3, -r * 1.3, r * 0.3, -r * 0.9);
    line(ctx, "#f4f1ea", 1.4, r * 0.3, -r * 1.3, -r * 0.3, -r * 0.9);
    dot(ctx, 0, -r * 1.15, r * 0.22, "#f4f1ea");
  },
  "moto-helmet"(ctx, r, side, facing) {
    const shell = "#e5533d";
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, r * 1.2, Math.PI * 0.92, Math.PI * 0.08);
    ctx.lineTo(r * 0.95, -r * 0.38);
    ctx.lineTo(-r * 0.95, -r * 0.38);
    ctx.closePath();
    ctx.fill();
    // Cheek guards down the sides, a racing stripe and the raised visor.
    for (const s of SIDES)
      poly(
        ctx,
        shade(shell, -0.14),
        s * r * 1.2,
        -r * 0.2,
        s * r * 0.9,
        -r * 0.4,
        s * r * 0.82,
        r * 0.7,
        s * r * 1.12,
        r * 0.45,
      );
    if (facing === "up") {
      // From behind the shell closes over the back of the head down to the nape.
      ctx.fillStyle = shell;
      ctx.beginPath();
      ctx.roundRect(-r * 1.14, -r * 0.5, r * 2.28, r * 1.12, [0, 0, r * 0.5, r * 0.5]);
      ctx.fill();
      poly(ctx, "#f4f1ea", -r * 0.17, -r * 1.28, r * 0.17, -r * 1.28, r * 0.17, r * 0.6, -r * 0.17, r * 0.6);
      return;
    }
    poly(ctx, "#f4f1ea", -r * 0.17, -r * 1.28, r * 0.17, -r * 1.28, r * 0.17, -r * 0.4, -r * 0.17, -r * 0.4);
    const x = facing === "down" ? 0 : side * r * 0.2;
    // The raised visor: a flat dark band with a hard lit strip along its top (no gloss).
    oval(ctx, x, -r * 0.62, r * 0.92, r * 0.26, "#2b3340");
    oval(ctx, x, -r * 0.72, r * 0.8, r * 0.1, "#46546a");
  },
  jester(ctx, r) {
    const red = "#c81e5a";
    const purple = "#6d3fb0";
    for (const s of SIDES) {
      ctx.fillStyle = s < 0 ? red : purple;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.55);
      ctx.quadraticCurveTo(s * r * 0.5, -r * 1.85, s * r * 1.55, -r * 0.75);
      ctx.quadraticCurveTo(s * r * 1.0, -r * 1.0, s * r * 0.98, -r * 0.45);
      ctx.lineTo(0, -r * 0.45);
      ctx.fill();
      dot(ctx, s * r * 1.55, -r * 0.68, r * 0.17, "#f2c94c");
    }
    poly(ctx, "#2f8a7a", -r * 0.3, -r * 0.6, 0, -r * 1.8, r * 0.3, -r * 0.6);
    dot(ctx, 0, -r * 1.82, r * 0.17, "#f2c94c");
    for (let i = -4; i <= 3; i++)
      poly(ctx, "#f2c94c", i * r * 0.25, -r * 0.58, (i + 1) * r * 0.25, -r * 0.58, (i + 0.5) * r * 0.25, -r * 0.3);
  },
  viking(ctx, r, _side, facing) {
    for (const s of SIDES) {
      ctx.fillStyle = "#f1e6cc";
      ctx.beginPath();
      ctx.moveTo(s * r * 0.85, -r * 0.9);
      ctx.quadraticCurveTo(s * r * 1.75, -r * 0.95, s * r * 1.55, -r * 1.95);
      ctx.quadraticCurveTo(s * r * 1.3, -r * 1.3, s * r * 0.75, -r * 1.2);
      ctx.fill();
    }
    dome(ctx, r, -r * 0.45, 1.05, 0.9, "#8a94a3");
    hatBand(ctx, r, -r * 0.64, 0.3, 1.1, "#6b4423");
    line(ctx, "#6b7585", 2.2, 0, -r * 1.34, 0, -r * 0.62);
    for (let i = -2; i <= 2; i++) pom(ctx, i * r * 0.4, -r * 0.48, r * 0.08, "#e0a526");
    if (facing !== "up") line(ctx, "#8a94a3", 2.2, 0, -r * 0.4, 0, r * 0.12);
  },
};

type NewGlasses = Extract<
  LobbyGlasses,
  "nerd" | "tinted" | "wraparound" | "threed" | "swirl" | "shutter" | "pixel" | "scouter"
>;

export const LOOK_GLASSES: Record<NewGlasses, (ctx: Ctx, r: number, dx: number) => void> = {
  nerd(ctx, r, dx) {
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.7;
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      ctx.fillStyle = "rgba(200,230,255,0.25)";
      ctx.beginPath();
      ctx.roundRect(x - r * 0.3, -r * 0.24, r * 0.6, r * 0.52, 1.5);
      ctx.fill();
      ctx.stroke();
    }
    frame(ctx, r, dx, "#111827");
    // The tape on the bridge.
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(dx * 1.15 - 1.3, -r * 0.14, 2.6, 2.4);
  },
  tinted(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      dot(ctx, x, r * 0.03, r * 0.25, "rgba(122,79,163,0.78)");
      ctx.strokeStyle = "#e0a526";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(x, r * 0.03, r * 0.25, 0, TAU);
      ctx.stroke();
      dot(ctx, x - r * 0.08, -r * 0.05, r * 0.06, "rgba(255,255,255,0.8)");
    }
    frame(ctx, r, dx, "#e0a526");
  },
  wraparound(ctx, r, dx) {
    const x = dx * 1.15;
    const g = ctx.createLinearGradient(x - r * 0.8, 0, x + r * 0.8, 0);
    g.addColorStop(0, "#22d3ee");
    g.addColorStop(0.5, "#6d28d9");
    g.addColorStop(1, "#f97316");
    ctx.fillStyle = g;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.86, -r * 0.18);
    ctx.quadraticCurveTo(x, -r * 0.34, x + r * 0.86, -r * 0.18);
    ctx.quadraticCurveTo(x + r * 0.62, r * 0.34, x + r * 0.16, r * 0.18);
    ctx.quadraticCurveTo(x, r * 0.04, x - r * 0.16, r * 0.18);
    ctx.quadraticCurveTo(x - r * 0.62, r * 0.34, x - r * 0.86, -r * 0.18);
    ctx.fill();
    ctx.stroke();
    line(ctx, "rgba(255,255,255,0.7)", 0.8, x - r * 0.6, -r * 0.12, x - r * 0.2, -r * 0.16);
  },
  threed(ctx, r, dx) {
    const x = dx * 1.15;
    ctx.fillStyle = "#fbfaf6";
    ctx.beginPath();
    ctx.roundRect(x - r * 0.8, -r * 0.3, r * 1.6, r * 0.6, 1.5);
    ctx.fill();
    for (const s of SIDES) {
      ctx.fillStyle = s < 0 ? "#e23b3b" : "#2aa8d8";
      ctx.fillRect(lensX(r, dx, s) - r * 0.23, -r * 0.2, r * 0.46, r * 0.4);
    }
  },
  swirl(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      dot(ctx, x, 0, r * 0.3, "#fbfaf6");
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let k = 0; k <= 30; k++) {
        const a = k * 0.45;
        const rad = (r * 0.3 * k) / 30;
        ctx.lineTo(x + Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, 0, r * 0.3, 0, TAU);
      ctx.stroke();
    }
    frame(ctx, r, dx, "#1f2937");
  },
  shutter(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      ctx.fillStyle = "#f43f8e";
      for (let i = 0; i < 4; i++) ctx.fillRect(x - r * 0.34, -r * 0.3 + i * r * 0.17, r * 0.68, r * 0.08);
      for (const e of SIDES) ctx.fillRect(x + e * r * 0.32 - 0.6, -r * 0.3, 1.2, r * 0.6);
    }
    frame(ctx, r, dx, "#f43f8e");
  },
  pixel(ctx, r, dx) {
    const u = r * 0.13;
    const x = dx * 1.15;
    ctx.fillStyle = "#0b0b10";
    ctx.fillRect(x - u * 7, -u * 2, u * 14, u * 1.2);
    for (const s of SIDES) {
      const cx = lensX(r, dx, s);
      ctx.fillRect(cx - u * 2.5, -u, u * 5, u);
      ctx.fillRect(cx - u * 2, 0, u * 4, u);
      ctx.fillRect(cx - u * 1.2, u, u * 2.4, u);
    }
    ctx.fillStyle = "#ffffff";
    for (const s of SIDES) {
      const cx = lensX(r, dx, s);
      ctx.fillRect(cx - u * 1.6, -u, u * 0.8, u * 0.8);
      ctx.fillRect(cx - u * 0.8, 0, u * 0.8, u * 0.8);
    }
  },
  scouter(ctx, r, dx) {
    const x = lensX(r, dx, 1);
    ctx.fillStyle = "rgba(74,222,128,0.6)";
    ctx.strokeStyle = "#166534";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(x - r * 0.32, -r * 0.3, r * 0.66, r * 0.56, 2);
    ctx.fill();
    ctx.stroke();
    line(ctx, "#dcfce7", 0.5, x - r * 0.2, -r * 0.1, x + r * 0.2, -r * 0.1);
    line(ctx, "#dcfce7", 0.5, x - r * 0.2, r * 0.06, x + r * 0.08, r * 0.06);
    // The earpiece.
    line(ctx, "#4b5563", 1.6, x + r * 0.34, -r * 0.14, r * 0.98, 0);
    dot(ctx, r * 0.98, 0, r * 0.2, "#c81e2c");
    dot(ctx, r * 0.98, 0, r * 0.09, "#f4f1ea");
  },
};

type NewExtra = Extract<
  LobbyExtra,
  "coffee" | "bouquet" | "walkie" | "balloon" | "sash" | "parrot" | "shield" | "katana" | "butterfly" | "jetpack"
>;

/** The side a hand-held thing shows on: the screen's left side on facing left, else the right. */
const handSide = (facing: LobbyFacing) => (facing === "left" ? -1 : 1);

export const LOOK_EXTRAS: Record<NewExtra, ExtraLayer> = {
  coffee: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const s = handSide(facing);
      const x = s * (t.w / 2 + 2);
      const y = t.y + t.h * 0.55;
      poly(ctx, "#fbfaf6", x - 3.4, y, x + 3.4, y, x + 2.6, y + 8.4, x - 2.6, y + 8.4);
      ctx.fillStyle = "#7a4e29";
      ctx.fillRect(x - 3.1, y + 2.6, 6.2, 3.2);
      ctx.fillStyle = "#4b5563";
      ctx.beginPath();
      ctx.roundRect(x - 3.9, y - 1.6, 7.8, 2.2, 1.1);
      ctx.fill();
      ctx.strokeStyle = "rgba(150,160,180,0.75)";
      ctx.lineWidth = 1.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - 1, y - 2.5);
      ctx.bezierCurveTo(x - 3, y - 5, x + 1, y - 6, x - 0.5, y - 9);
      ctx.stroke();
      ctx.lineCap = "butt";
    },
  },
  bouquet: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const s = handSide(facing);
      const x = s * (t.w / 2 - 1);
      const y = t.y + t.h * 0.55;
      poly(ctx, "#e9dcc2", x - 4.5, y - 1, x + 4.5, y - 1, x, y + 9);
      const blooms = ["#ef5a7a", "#f2c94c", "#8b7fe0", "#ffffff", "#f08a24"];
      for (let i = 0; i < 5; i++) {
        const bx = x - 5 + i * 2.5;
        const by = y - 2.5 - (i % 2) * 3;
        dot(ctx, bx, by + 1.6, 1.8, "#3f9a5f");
        dot(ctx, bx, by, 2.4, blooms[i]!);
        dot(ctx, bx, by, 0.9, "#9a4a1a");
      }
      line(ctx, "#d0222f", 1.8, x - 2.2, y + 4, x + 2.2, y + 4);
    },
  },
  walkie: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const s = handSide(facing);
      const x = s * (t.w / 2 + 1.5);
      const y = t.y + t.h * 0.4;
      ctx.lineCap = "round";
      line(ctx, "#1f2937", 1.8, x + s * 1.5, y, x + s * 1.5, y - 7);
      ctx.lineCap = "butt";
      ctx.fillStyle = "#30303a";
      ctx.beginPath();
      ctx.roundRect(x - 3.2, y, 6.4, 10.4, 1.8);
      ctx.fill();
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.roundRect(x - 2, y + 1.4, 4, 2.8, 0.8);
      ctx.fill();
      for (let i = 0; i < 2; i++) dot(ctx, x - 0.9 + i * 1.8, y + 6.6, 0.8, "#9aa3ab");
    },
  },
  balloon: {
    back(ctx, t) {
      const x = -t.w / 2 - 8;
      const y = t.y - 16;
      ctx.strokeStyle = "#6b7280";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(t.x + 2, t.y + t.h * 0.75);
      ctx.bezierCurveTo(x - 3, t.y + 4, x + 4, t.y - 2, x, y + 8);
      ctx.stroke();
      poly(ctx, "#c42a48", x - 2, y + 9.4, x + 2, y + 9.4, x, y + 7.2);
      ball(ctx, x, y, 6.8, 8.2, "#e8405e", celShade("#e8405e", 0.28));
    },
  },
  sash: {
    front(ctx, t) {
      poly(ctx, "#e9b824", t.x + 1, t.y + 1, t.x + 7, t.y, t.x + t.w - 1, t.y + t.h - 3, t.x + t.w - 4, t.y + t.h + 1);
      line(ctx, "#c0283a", 1.8, t.x + 4, t.y + 0.5, t.x + t.w - 2.4, t.y + t.h - 1);
      const x = t.x + t.w * 0.72;
      const y = t.y + t.h * 0.72;
      pom(ctx, x, y, 2.9, "#c0283a");
      dot(ctx, x, y, 1.3, "#f4f1ea");
    },
  },
  parrot: {
    front(ctx, t, _hy, facing) {
      const s = facing === "left" ? -1 : 1;
      const x = s * (t.w / 2 + 4);
      const y = t.y + 1;
      poly(ctx, "#1e3a8a", x - 1.5, y + 3, x + 1.5, y + 3, x + s * 2.5, y + 12);
      oval(ctx, x, y, 3.6, 5.4, "#1fa85a", s * 0.15);
      oval(ctx, x + s * 1, y + 0.8, 1.8, 3.6, "#2a78c8", s * 0.3);
      pom(ctx, x - s * 0.4, y - 5.6, 3.6, "#e8403f");
      dot(ctx, x - s * 1.3, y - 6.2, 0.9, "#1a1a22");
      poly(ctx, "#f2b705", x - s * 3.2, y - 7, x - s * 6, y - 4.8, x - s * 2.8, y - 3.8);
    },
  },
  shield: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const s = handSide(facing);
      const x = s * (t.w / 2 + 2);
      const y = t.y + t.h * 0.15;
      // A chunky steel rim as a slightly bigger plate behind the blue face (no stroke outline).
      for (const [fill, k] of [
        ["#c9ced6", 1.4],
        ["#2a5fb4", 0],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(x - 6 - k, y - k);
        ctx.lineTo(x + 6 + k, y - k);
        ctx.quadraticCurveTo(x + 6 + k, y + 10, x, y + 14.5 + k);
        ctx.quadraticCurveTo(x - 6 - k, y + 10, x - 6 - k, y - k);
        ctx.fill();
      }
      line(ctx, "#f2c94c", 2.4, x, y + 2, x, y + 11.5);
      line(ctx, "#f2c94c", 2.4, x - 4, y + 5, x + 4, y + 5);
    },
  },
  katana: {
    onTopFromBehind: true,
    back(ctx, t) {
      // Across the back: the scabbard out past one hip, the hilt over the other shoulder.
      line(ctx, "#1c1a22", 3, -t.w / 2 - 6, t.y + t.h + 3, t.w / 2 + 3, t.y - 4);
      line(ctx, "#e0a526", 1.6, t.w / 2 + 0.6, t.y - 6, t.w / 2 + 5, t.y - 1.4);
      line(ctx, "#b3202d", 2.8, t.w / 2 + 3.4, t.y - 4.4, t.w / 2 + 10, t.y - 10.4);
      for (let i = 1; i < 3; i++) dot(ctx, t.w / 2 + 3.4 + i * 2.2, t.y - 4.4 - i * 2, 0.85, "#f4f1ea");
    },
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      line(ctx, "#1c1a22", 1.6, t.x + t.w - 2, t.y + 1, t.x + 3, t.y + t.h - 1);
    },
  },
  butterfly: {
    back(ctx, t) {
      for (const s of SIDES) {
        const x = s * 4;
        const y = t.y + 4;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(s, 1);
        oval(ctx, 11, -7, 10, 7.5, "#7c3aed", -0.55);
        oval(ctx, 11, -7, 7, 5, "#f472b6", -0.55);
        dot(ctx, 15, -10, 2.2, "#fde047");
        oval(ctx, 10, 5, 7, 5.5, "#2563eb", 0.5);
        oval(ctx, 10, 5, 4.4, 3.2, "#22d3ee", 0.5);
        ctx.restore();
      }
    },
  },
  jetpack: {
    onTopFromBehind: true,
    back(ctx, t) {
      for (const s of SIDES) {
        const x = s * (t.w / 2 + 2);
        poly(ctx, "#f97316", x - 3, t.y + t.h, x + 3, t.y + t.h, x, t.y + t.h + 10);
        poly(ctx, "#fde047", x - 1.6, t.y + t.h, x + 1.6, t.y + t.h, x, t.y + t.h + 5.5);
        ctx.fillStyle = "#aab2bd";
        ctx.beginPath();
        ctx.roundRect(x - 4, t.y - 5, 8, t.h + 4, 4);
        ctx.fill();
        ctx.fillStyle = "#c81e2c";
        ctx.fillRect(x - 4, t.y - 0.5, 8, 2.4);
        ctx.fillStyle = "#4b5563";
        ctx.beginPath();
        ctx.roundRect(x - 3.2, t.y + t.h - 2, 6.4, 2.8, 1);
        ctx.fill();
      }
    },
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      for (const s of SIDES) capsule(ctx, s * t.w * 0.28, t.y + 1, s * t.w * 0.34, t.y + t.h - 2, 2.2, "#374151");
    },
  },
};
