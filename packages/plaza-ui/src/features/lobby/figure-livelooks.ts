import type { LobbyAvatar, LobbyFacing, LobbyGlasses, LobbyHair, LobbyHat, LobbyOutfit } from "@plaza/contracts";
import type { Sleeve, Torso } from "./figure-draw";
import type { HairStyle } from "./figure-head";
import { celShade, lighten } from "./figure-kit";
import type { LiveHead } from "./figure-more-looks";
import { body, clipped, hem, nape, patch, poly } from "./figure-outfits-packs";
import { crownDome, hatBrim, lensX } from "./figure-wear";
import { box, dot, line, oval, star4 } from "./figure-wear-packs";
import { BEHIND, CHEST, cueOf, leapOf, type Worn } from "./figure-worn";
import { note } from "./live-bits";
import { hitOf, NO_CUE, swell } from "./live-cues";
import { REST } from "./jump";

/**
 * Hats, hair, glasses and clothes that live (live-moves.ts says when, v2.48). The still part of each is painted once
 * into the head's or body's sprite like any other; what moves is drawn over it each frame: `LIVE_*` in head space,
 * `OVERLAYS` on the body's anchors (figure-worn.ts). Under reduced motion the clock is 0 and they hold one calm pose.
 */

type Ctx = CanvasRenderingContext2D;
const SIDES = [-1, 1] as const;
const GOLD = "#f0bf26";

// ---------------------------------------------------------------------------------------------
// Hats

type NewHat = Extract<LobbyHat, "magic-hat" | "beacon-helmet">;
const VELVET = "#3b2a6b";
const SHELL = "#f26a21";
export const LIVE_HATS_STILL: Record<NewHat, (c: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  "beacon-helmet"(c, r, side, facing) {
    // An orange site helmet with a white stripe, a lamp in front and a beacon on top.
    hatBrim(c, r, -r * 0.44, 1.26, 0.2, celShade(SHELL, 0.12));
    crownDome(c, r, -r * 0.42, 1, 0.92, SHELL);
    box(c, -r * 0.98, -r * 0.66, r * 1.96, r * 0.14, r * 0.05, "#fdf6ea");
    box(c, -r * 0.24, -r * 1.42, r * 0.48, r * 0.16, r * 0.06, "#3a4254");
    if (facing === "up") return;
    const x = facing === "down" ? 0 : side * r * 0.82;
    dot(c, x, -r * 0.76, r * 0.21, "#3a4254");
    dot(c, x, -r * 0.76, r * 0.14, "#fff3c0");
  },
  "magic-hat"(c, r) {
    // A conjurer's hat: tall, waisted, a gold band with a star.
    hatBrim(c, r, -r * 0.6, 1.16, 0.22, "#2c1f54");
    c.fillStyle = VELVET;
    c.beginPath();
    c.moveTo(-r * 0.62, -r * 0.62);
    c.quadraticCurveTo(-r * 0.54, -r * 1.3, -r * 0.74, -r * 1.94);
    c.lineTo(r * 0.74, -r * 1.94);
    c.quadraticCurveTo(r * 0.54, -r * 1.3, r * 0.62, -r * 0.62);
    c.quadraticCurveTo(0, -r * 0.48, -r * 0.62, -r * 0.62);
    c.fill();
    oval(c, 0, -r * 1.94, r * 0.74, r * 0.15, "#5a43a0");
    oval(c, 0, -r * 1.92, r * 0.62, r * 0.1, "#1b1238");
    poly(c, GOLD, -r * 0.6, -r * 0.94, r * 0.6, -r * 0.94, r * 0.62, -r * 0.68, -r * 0.62, -r * 0.68);
    star4(c, r * 0.28, -r * 0.82, r * 0.12, "#fff6d0");
    star4(c, -r * 0.3, -r * 1.42, r * 0.09, GOLD);
    star4(c, r * 0.36, -r * 1.6, r * 0.07, GOLD);
  },
};

/** The rabbit, `up` head radii out of the hat: ears first, then eyes, then the nose. */
function rabbit(c: Ctx, r: number, up: number, t: number, back: boolean) {
  const rim = -r * 1.92;
  c.save();
  c.beginPath();
  c.rect(-r * 1.2, rim - r * 2.4, r * 2.4, r * 2.4 + r * 0.04);
  c.clip();
  const y = rim + r * 0.95 - up * r;
  const flick = t ? Math.max(0, Math.sin(t / 170)) * 0.14 : 0;
  for (const s of SIDES) {
    c.save();
    c.translate(s * r * 0.2, y - r * 0.34);
    c.rotate(s * (0.16 + (s > 0 ? flick : 0)));
    oval(c, 0, -r * 0.4, r * 0.13, r * 0.42, "#f7f3ee");
    if (!back) oval(c, 0, -r * 0.38, r * 0.06, r * 0.3, "#f3a6b8");
    c.restore();
  }
  oval(c, 0, y, r * 0.44, r * 0.4, celShade("#f7f3ee", 0.16));
  oval(c, -r * 0.03, y - r * 0.03, r * 0.4, r * 0.36, "#f7f3ee");
  if (!back) {
    const shut = t && t % 1_700 < 110 ? 0.15 : 1;
    for (const s of SIDES) oval(c, s * r * 0.16, y - r * 0.05, r * 0.06, r * 0.08 * shut, "#2a2238");
    oval(c, 0, y + r * 0.08, r * 0.06, r * 0.045, "#ef7f9a");
  }
  c.restore();
  // The near edge of the hat goes back over it.
  c.strokeStyle = "#5a43a0";
  c.lineWidth = r * 0.07;
  c.beginPath();
  c.ellipse(0, rim, r * 0.68, r * 0.12, 0, 0, Math.PI);
  c.stroke();
}
const CONFETTI = ["#ff5d8f", "#ffd447", "#4be0c0", "#7cc0ff"] as const;

/** The lamp's light in the dark: how far, how strong. */
const BEAM = [
  [1, 0.2],
  [0.7, 0.26],
] as const;
export const LIVE_NEW_HATS: Record<NewHat, LiveHead> = {
  "beacon-helmet"(c, r, facing, _dx, m) {
    const cue = m.cue ?? NO_CUE;
    const base = c.globalAlpha;
    const s = facing === "left" ? -1 : facing === "right" ? 1 : 0;
    // The beacon idles with a slow blink; it turns on the run and in the dark.
    const on = Math.max(cue.run, cue.dark);
    const a = m.t / 150;
    const facingUs = on > 0.1 ? Math.max(0, Math.sin(a)) : m.t && Math.sin(m.t / 640 + m.seed) > 0.75 ? 0.7 : 0;
    if (on > 0.1) {
      c.fillStyle = "#ffb52e";
      for (const e of SIDES) {
        const x = Math.cos(a) * e;
        c.globalAlpha = base * on * Math.abs(x) * 0.42;
        c.beginPath();
        c.moveTo(0, -r * 1.55);
        c.lineTo(x * r * 2.3, -r * 1.98);
        c.lineTo(x * r * 2.3, -r * 1.12);
        c.fill();
      }
    }
    c.globalAlpha = base * facingUs * 0.5;
    dot(c, 0, -r * 1.55, r * 0.5, "#ffb52e");
    c.globalAlpha = base;
    box(c, -r * 0.18, -r * 1.74, r * 0.36, r * 0.34, r * 0.14, facingUs > 0.4 ? "#ffd98a" : "#e8901e");
    box(c, -r * 0.11, -r * 1.7, r * 0.09, r * 0.2, r * 0.04, "rgba(255,255,255,0.7)");
    if (cue.dark < 0.02 || facing === "up") return;
    for (const [k, alpha] of BEAM) {
      c.globalAlpha = base * cue.dark * alpha;
      c.fillStyle = "#fff2b0";
      c.beginPath();
      if (s === 0) c.arc(0, -r * 0.76, r * 0.72 * k, 0, Math.PI * 2);
      else {
        c.moveTo(s * r * 0.9, -r * 0.86);
        c.lineTo(s * r * (0.9 + 4.4 * k), -r * (0.75 + 1.1 * k));
        c.quadraticCurveTo(s * r * (1.2 + 4.4 * k), r * 0.3, s * r * (0.9 + 4.4 * k), r * 1.4 * k);
        c.lineTo(s * r * 0.9, -r * 0.6);
      }
      c.fill();
    }
    c.globalAlpha = base;
  },
  "magic-hat"(c, r, facing, _dx, m) {
    const cue = m.cue ?? NO_CUE;
    const j = m.jump ?? REST;
    const idle = hitOf(cue, "idle");
    // Out in two goes: a look over the edge, then all the way; a jump throws it up.
    const peek = idle > 0 ? Math.min(1, idle * 5, (1 - idle) * 6) * (idle < 0.35 ? 0.55 : 1) : 0;
    const up = Math.max(peek, j.fly * (0.9 + Math.max(0, -j.rise) * 0.5));
    if (up > 0.02) rabbit(c, r, up * 1.15, m.t, facing === "up");
    if (cue.wave < 0.05 || !m.t) return;
    const base = c.globalAlpha;
    for (let i = 0; i < 10; i++) {
      const p = (m.t / 1_100 + i / 10) % 1;
      const a = -Math.PI / 2 + ((i * 7) % 10) * 0.2 - 0.9;
      c.globalAlpha = base * cue.wave * (1 - p);
      star4(
        c,
        Math.cos(a) * r * 2.3 * p,
        -r * 1.95 + Math.sin(a) * r * 2.2 * p + p * p * r * 0.9,
        r * 0.13,
        CONFETTI[i % 4]!,
      );
    }
    c.globalAlpha = base;
  },
};

// ---------------------------------------------------------------------------------------------
// Hair

type NewHair = Extract<LobbyHair, "flame">;
export const LIVE_HAIR_STILL: Record<NewHair, HairStyle> = {
  flame: {
    // Swept up short, glowing at the roots; the fire itself is live.
    line: [
      0.96, 0.02, 0.8, -0.3, 0.6, -0.24, 0.42, -0.5, 0.2, -0.32, 0, -0.54, -0.2, -0.32, -0.42, -0.5, -0.6, -0.24, -0.8,
      -0.3, -0.96, 0.02,
    ],
    nape: 0.5,
    vol: 0.09,
    texture: "straight",
    sharp: true,
  },
};
/** The tongues over the crown: where, how high, how wide, in head radii. */
const TONGUES = [
  [-0.78, 0.5, 0.26],
  [0.8, 0.5, 0.26],
  [-0.5, 0.84, 0.32],
  [0.52, 0.8, 0.32],
  [-0.18, 1.1, 0.36],
  [0.2, 1.02, 0.36],
] as const;
const FIRE = [
  [1, 1, "#d8321f"],
  [0.76, 0.76, "#fb7a1e"],
  [0.5, 0.52, "#ffc53a"],
  [0.24, 0.28, "#fff2b8"],
] as const;

export const LIVE_NEW_HAIR: Record<NewHair, LiveHead> = {
  flame(c, r, facing, _dx, m) {
    const cue = m.cue ?? NO_CUE;
    const j = m.jump ?? REST;
    const way = facing === "left" ? 1 : facing === "right" ? -1 : 0;
    const flare = 1 + swell(cue, "arrive") * 0.9 + j.burst * 0.6 + j.fly * 0.25 + cue.run * 0.12 - cue.rain * 0.62;
    const base = c.globalAlpha;
    if (cue.dark > 0.02) {
      c.globalAlpha = base * cue.dark * 0.2;
      dot(c, 0, -r * 0.9, r * 2.3, "#ff9a3c");
      c.globalAlpha = base;
    }
    const lean = way * (cue.run * 0.75 + j.fly * 0.1);
    for (const [wide, high, fill] of FIRE) {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i < TONGUES.length; i++) {
        const [x0, h0, w0] = TONGUES[i]!;
        const lick = m.t ? Math.sin(m.t / 95 + i * 2.1 + m.seed) : 0;
        const h = h0 * high * flare * (1 + lick * 0.13) * r;
        const w = w0 * wide * r;
        const x = x0 * r;
        const y = -r * (1.0 - Math.abs(x0) * 0.42) + r * 0.16;
        const tipX = x + lean * h + lick * r * 0.09;
        c.moveTo(x - w, y);
        c.quadraticCurveTo(x - w * 0.9 + lean * h * 0.3, y - h * 0.5, tipX, y - h);
        c.quadraticCurveTo(x + w * 0.9 + lean * h * 0.3, y - h * 0.5, x + w, y);
        c.quadraticCurveTo(x, y + w * 0.7, x - w, y);
      }
      c.fill();
    }
    if (!m.t) return;
    if (cue.rain > 0.1) {
      // Rain on it: it spits and smokes.
      for (let i = 0; i < 4; i++) {
        const p = (m.t / 1_250 + i / 4) % 1;
        c.globalAlpha = base * cue.rain * Math.sin(p * Math.PI) * 0.8;
        dot(
          c,
          (i - 1.5) * r * 0.36 + Math.sin(p * 6 + i) * r * 0.1,
          -r * (1.3 + p * 0.95),
          r * (0.1 + p * 0.14),
          i % 2 ? "#e4e8ee" : "#bcc4ce",
        );
      }
      c.globalAlpha = base;
    }
    // A few embers go up from it.
    for (let i = 0; i < 3; i++) {
      const p = (m.t / 900 + i * 0.37) % 1;
      c.globalAlpha = base * (1 - p) * (1 - cue.rain);
      dot(
        c,
        (i - 1) * r * 0.5 + lean * r * p + Math.sin(p * 9 + i) * r * 0.1,
        -r * (1.5 + p * 0.8 * flare),
        r * 0.06,
        "#ffb52e",
      );
    }
    c.globalAlpha = base;
  },
};

// ---------------------------------------------------------------------------------------------
// Glasses

type NewGlasses = Extract<LobbyGlasses, "status-visor" | "sun-smart">;
export const LIVE_GLASSES_STILL: Record<NewGlasses, (c: Ctx, r: number, dx: number) => void> = {
  "status-visor"(c, r, dx) {
    // One piece of curved dark glass in a white shell.
    const x = dx * 1.15;
    const w = r * (dx === 0 ? 0.86 : 0.74);
    box(c, x - w, -r * 0.34, w * 2, r * 0.7, r * 0.3, "#eef2f8");
    box(c, x - w, r * 0.16, w * 2, r * 0.2, r * 0.1, "#bcc6d4");
    box(c, x - w + r * 0.08, -r * 0.26, w * 2 - r * 0.16, r * 0.54, r * 0.23, "#0d1430");
    line(c, "rgba(150,190,255,0.5)", r * 0.05, x - w + r * 0.3, -r * 0.2, x - w + r * 0.72, -r * 0.2);
  },
  "sun-smart"(c, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      box(c, x - r * 0.33, -r * 0.24, r * 0.66, r * 0.54, r * 0.2, "#c8643c");
      box(c, x - r * 0.25, -r * 0.16, r * 0.5, r * 0.38, r * 0.14, "#dff0f6");
    }
    line(c, "#c8643c", r * 0.1, lensX(r, dx, -1) + r * 0.3, -r * 0.04, lensX(r, dx, 1) - r * 0.3, -r * 0.04);
  },
};
const GLOW = "#5ff0ff";
/** Two eyes on the glass, `open` 0 shut to 1; `up` curves them into a smile. */
function eyes(c: Ctx, x: number, r: number, open: number, smile: boolean) {
  c.strokeStyle = GLOW;
  c.lineWidth = r * 0.1;
  c.lineCap = "round";
  for (const s of SIDES) {
    const ex = x + s * r * 0.3;
    c.beginPath();
    if (smile) c.arc(ex, r * 0.08, r * 0.13, Math.PI * 1.1, Math.PI * 1.9);
    else {
      c.moveTo(ex, r * 0.01 - r * 0.11 * open);
      c.lineTo(ex, r * 0.01 + r * 0.11 * open);
    }
    c.stroke();
  }
}
export const LIVE_NEW_GLASSES: Record<NewGlasses, LiveHead> = {
  "status-visor"(c, r, facing, dx, m) {
    if (facing === "up") return;
    const cue = m.cue ?? NO_CUE;
    const x = dx * 1.15;
    const t = m.t;
    const base = c.globalAlpha;
    if (cue.dark > 0.02) {
      c.globalAlpha = base * cue.dark * 0.24;
      oval(c, x, 0, r * 1.15, r * 0.66, GLOW);
      c.globalAlpha = base;
    }
    c.fillStyle = GLOW;
    if (cue.talk > 0.4) {
      // Three dots, like somebody typing.
      for (let i = 0; i < 3; i++) {
        const hop = t ? Math.max(0, Math.sin(t / 150 - i * 0.9)) : 0.4;
        dot(c, x + (i - 1) * r * 0.27, r * 0.03 - hop * r * 0.1, r * (0.075 + hop * 0.025), GLOW);
      }
    } else if (cue.music > 0.4) {
      for (let i = 0; i < 2; i++)
        note(
          c,
          x + (i ? 0.2 : -0.34) * r,
          r * (0.12 + (t ? Math.sin(t / 160 + i * 2) * 0.05 : 0)),
          r * 0.36,
          i ? "#ff8fd0" : GLOW,
        );
    } else if (cue.run > 0.4) {
      const s = facing === "left" ? -1 : 1;
      c.strokeStyle = GLOW;
      c.lineWidth = r * 0.09;
      c.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const p = ((t / 420 + i / 3) % 1) - 0.5;
        c.globalAlpha = base * (1 - Math.abs(p) * 1.7);
        c.beginPath();
        c.moveTo(x + s * (p * r * 1.05 - r * 0.07), -r * 0.12);
        c.lineTo(x + s * (p * r * 1.05 + r * 0.07), r * 0.01);
        c.lineTo(x + s * (p * r * 1.05 - r * 0.07), r * 0.14);
        c.stroke();
      }
      c.globalAlpha = base;
    } else if (cue.hit === "idle") {
      // Nodding off: eyes shut, and a z or two.
      eyes(c, x, r, 0.1, false);
      c.strokeStyle = GLOW;
      c.lineWidth = r * 0.06;
      for (let i = 0; i < 2; i++) {
        const p = (cue.k * 2 + i * 0.5) % 1;
        const z = r * (0.1 + p * 0.1);
        const zx = x + r * (0.62 + p * 0.5);
        const zy = -r * (0.3 + p * 0.75);
        c.globalAlpha = base * Math.sin(p * Math.PI);
        c.beginPath();
        c.moveTo(zx - z, zy - z);
        c.lineTo(zx + z, zy - z);
        c.lineTo(zx - z, zy + z);
        c.lineTo(zx + z, zy + z);
        c.stroke();
      }
      c.globalAlpha = base;
    } else eyes(c, x, r, t && (t + m.seed * 90) % 3_900 < 130 ? 0.1 : 1, cue.wave > 0.3);
  },
  "sun-smart"(c, r, facing, dx, m) {
    if (facing === "up") return;
    const cue = m.cue ?? NO_CUE;
    const base = c.globalAlpha;
    const shine = hitOf(cue, "turn");
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      if (cue.sun > 0.02) {
        c.globalAlpha = base * Math.min(1, cue.sun * 1.3) * 0.9;
        box(c, x - r * 0.25, -r * 0.16, r * 0.5, r * 0.38, r * 0.14, "#2b2136");
        c.globalAlpha = base;
      }
      line(c, "rgba(255,255,255,0.75)", r * 0.05, x - r * 0.12, r * 0.05, x, -r * 0.08);
      if (shine > 0) star4(c, x + (shine - 0.5) * r * 0.34, -r * 0.02, r * 0.2 * Math.sin(shine * Math.PI), "#ffffff");
    }
  },
};
export const LIVE_TEMPLES = { "status-visor": "#eef2f8", "sun-smart": "#c8643c" } as const;

// ---------------------------------------------------------------------------------------------
// Clothes

type NewOutfit = Extract<LobbyOutfit, "neon-jacket">;
const NIGHT = "#1d2238";
/** The coat in the color they picked, and its shade. */
const coatTone = { of: "", dark: "" };
export const LIVE_SLEEVES: Record<NewOutfit, Sleeve> = {
  "neon-jacket": { cover: 0.88, fill: NIGHT, cuff: "#2fd9e8" },
};
export const LIVE_OUTFITS: Record<NewOutfit, (c: Ctx, t: Torso) => void> = {
  "neon-jacket"(c, t) {
    body(c, t, NIGHT);
    clipped(c, t, 0, () => {
      patch(c, -2.6, t.y, 5.2, t.h, t.colour, 0);
      poly(c, "#2b3252", -8, t.y, -2.2, t.y, -4.4, t.y + 7);
      poly(c, "#2b3252", 8, t.y, 2.2, t.y, 4.4, t.y + 7);
    });
    hem(c, t, "#131729", 2.2);
  },
};
export const LIVE_OUTFIT_BACKS: Record<NewOutfit, (c: Ctx, t: Torso) => void> = {
  "neon-jacket"(c, t) {
    body(c, t, NIGHT);
    nape(c, t, "#2b3252");
    hem(c, t, "#131729", 2.2);
  },
};
const NEON = ["#35e6ff", "#ff4fb0", "#ffe04a", "#6dff9c"] as const;
/** The jacket's wire: down both fronts and round the hem, or an arrow on the back. */
function wire(c: Ctx, v: "front" | "near" | "far" | "back", h: number) {
  c.beginPath();
  if (v === "front") {
    for (const s of SIDES) {
      c.moveTo(s * 7.8, 1);
      c.lineTo(s * 4.2, 7);
      c.lineTo(s * 4.2, h - 3);
      c.lineTo(s * 9.2, h - 3);
    }
  } else if (v === "back") {
    c.moveTo(-6.4, 9);
    c.lineTo(0, 3.6);
    c.lineTo(6.4, 9);
    c.moveTo(-6.4, 12.4);
    c.lineTo(0, 7);
    c.lineTo(6.4, 12.4);
  } else {
    c.moveTo(6.6, 1.6);
    c.lineTo(3.4, h - 3);
    c.lineTo(-7.6, h - 3);
  }
  c.stroke();
}
const neonJacket: Worn = {
  pieces: [
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, CHEST],
      live(c, v, m) {
        const cue = cueOf(m);
        const j = leapOf(m);
        // With music it beats and changes color; a stop sends one bright pulse through it.
        const beat = m.t ? Math.max(0, Math.sin(m.t / 118)) : 0.5;
        const pulse = swell(cue, "stop");
        const lit = Math.min(1, 0.62 + cue.dark * 0.4 + cue.music * (beat * 0.6 - 0.1) + pulse * 0.5 + j.fly * 0.3);
        const fill = NEON[cue.music > 0.3 && m.t ? Math.floor(m.t / 370) % 4 : 0]!;
        const base = c.globalAlpha;
        c.lineCap = "round";
        c.lineJoin = "round";
        c.strokeStyle = fill;
        for (const [wide, a] of HALO) {
          c.globalAlpha = base * a * lit * (1 + cue.dark * 0.8 + pulse);
          c.lineWidth = wide * (1 + cue.dark * 0.5 + pulse * 0.6);
          wire(c, v, m.h);
        }
        c.globalAlpha = base * Math.min(1, lit + 0.2);
        c.lineWidth = 1.2;
        wire(c, v, m.h);
        c.strokeStyle = "#ffffff";
        c.globalAlpha = base * lit * 0.7;
        c.lineWidth = 0.5;
        wire(c, v, m.h);
        c.globalAlpha = base;
      },
    },
  ],
};
const HALO = [
  [5, 0.13],
  [2.8, 0.24],
] as const;

/** The raincoat's hood over the head as far as it is up; under a hat it stays down. */
export const raincoatHood: LiveHead = (c, r, facing, dx, m) => {
  const up = (m.cue ?? NO_CUE).rain;
  if (up < 0.03) return;
  const coat = m.coat ?? "#f6c21c";
  if (coatTone.of !== coat) {
    coatTone.of = coat;
    coatTone.dark = celShade(coat, 0.32);
  }
  c.save();
  c.globalAlpha *= Math.min(1, up * up * 1.6);
  // It comes over from the nape.
  c.translate(0, r * 0.95);
  c.scale(1, up);
  c.translate(0, -r * 0.95);
  const s = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  c.fillStyle = coatTone.dark;
  c.beginPath();
  c.ellipse(-s * r * 0.08, -r * 0.06, r * 1.24, r * 1.26, 0, 0, Math.PI * 2);
  if (facing !== "up") c.ellipse(dx * 1.5, r * 0.12, r * (s ? 0.72 : 0.84), r * 0.84, 0, 0, Math.PI * 2, true);
  c.fill("evenodd");
  c.fillStyle = coat;
  c.beginPath();
  c.ellipse(-s * r * 0.08, -r * 0.1, r * 1.18, r * 1.2, 0, 0, Math.PI * 2);
  if (facing !== "up") c.ellipse(dx * 1.5, r * 0.1, r * (s ? 0.8 : 0.92), r * 0.92, 0, 0, Math.PI * 2, true);
  c.fill("evenodd");
  if (facing === "up") line(c, coatTone.dark, r * 0.06, 0, -r * 1.24, 0, r * 0.7);
  c.restore();
  if (!m.t) return;
  // Drops burst on it and run off the edge.
  const base = c.globalAlpha;
  for (let i = 0; i < 6; i++) {
    const p = (m.t / 620 + i * 0.37) % 1;
    const a = -Math.PI * (0.16 + (((i * 5) % 6) / 6) * 0.72);
    const x = Math.cos(a) * r * 1.2;
    const y = Math.sin(a) * r * 1.24 - r * 0.08;
    c.globalAlpha = base * up * (1 - p);
    for (const e of SIDES) dot(c, x + e * r * 0.26 * p, y - r * 0.22 * p * (1.6 - p), r * 0.05, "#a8dcff");
  }
  c.globalAlpha = base;
};
const raincoatStrip: Worn = {
  pieces: [
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, CHEST],
      when: (m) => cueOf(m).dark > 0.02,
      live(c, _v, m) {
        const base = c.globalAlpha;
        const { dark } = cueOf(m);
        c.globalAlpha = base * dark * 0.35;
        line(c, "#f4fbff", 4.4, -9.6, m.h * 0.76, 9.6, m.h * 0.76);
        c.globalAlpha = base * dark;
        line(c, "#ffffff", 1.7, -9.8, m.h * 0.76, 9.8, m.h * 0.76);
        c.globalAlpha = base;
      },
    },
  ],
};

const skirtTone = { of: "", dark: "", lining: "" };
/** A full circle of cloth: it hangs in folds, and any quick turn or drop opens it like a flower. */
const twirlSkirt: Worn = {
  pieces: [
    {
      at: "torso",
      layer: [BEHIND, BEHIND, BEHIND, BEHIND],
      when: (m) => !m.seated,
      live(c, v, m) {
        const cloth = m.cloth ?? "#d6457f";
        if (skirtTone.of !== cloth) {
          skirtTone.of = cloth;
          skirtTone.dark = celShade(cloth, 0.36);
          skirtTone.lining = lighten(cloth, 0.55);
        }
        const cue = cueOf(m);
        const j = leapOf(m);
        const spin = swell(cue, "turn");
        const sway =
          Math.sin(m.phase - 0.7) * m.stride * 1.4 + (cue.music > 0.05 ? Math.sin(m.t / 190) * 3 * cue.music : 0);
        const open = Math.min(
          1.15,
          spin + Math.max(0, -j.rise) * 0.95 + j.land * j.land * 0.7 + cue.music * 0.24 + cue.run * 0.14,
        );
        const side = v === "near" || v === "far";
        const half = (side ? 9.6 : 11.8) + open * 9;
        const y = m.h + 6.2 - open * 3;
        const deep = 1.6 + open * 3;
        const wind = m.t / 95;
        // The lining, seen from under once it opens.
        if (open > 0.08) oval(c, sway, y, half, deep, skirtTone.dark);
        c.fillStyle = cloth;
        c.beginPath();
        c.moveTo(-8.2, m.h - 3);
        c.lineTo(8.2, m.h - 3);
        c.quadraticCurveTo(9.4 + open * 5, m.h + 0.6, half + sway, y);
        for (let i = 5; i > 0; i--) {
          const a = ((i * 2) / 5 - 1) * half + sway;
          const b = (((i - 1) * 2) / 5 - 1) * half + sway;
          const lift = Math.sin(wind + i * 1.7) * spin * 1.2;
          const edge = (x: number) =>
            y + deep * Math.sqrt(Math.max(0, 1 - ((x - sway) / half) ** 2)) * (0.35 - open * 0.1);
          c.quadraticCurveTo((a + b) / 2, edge((a + b) / 2) + 2.2 + lift, b, edge(b));
        }
        c.quadraticCurveTo(-9.4 - open * 5, m.h + 0.6, -8.2, m.h - 3);
        c.fill();
        // Folds fan out from the waist; a pale band near the hem.
        for (let i = -2; i <= 2; i++) {
          const x = (i / 2.6) * half + sway;
          line(c, i % 2 ? skirtTone.dark : skirtTone.lining, 0.9, (i / 2.6) * 7, m.h - 1.6, x, y + deep * 0.2);
        }
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------

/** What clothes draw live on the body, by part. */
const OVERLAYS: { readonly [part: string]: Worn } = {
  "outfit:neon-jacket": neonJacket,
  "outfit:raincoat": raincoatStrip,
  "pants:twirl-skirt": twirlSkirt,
};
const OVER_FIELDS = ["outfit", "pants"] as const;
const NONE: readonly Worn[] = [];
const found = new WeakMap<LobbyAvatar, readonly Worn[]>();
/** The live layers of somebody's clothes. Kept per look, so a frame makes nothing. */
export function overlaysOf(look: LobbyAvatar): readonly Worn[] {
  let list = found.get(look);
  if (!list) {
    const all = OVER_FIELDS.flatMap((field) => OVERLAYS[`${field}:${look[field]}`] ?? []);
    found.set(look, (list = all.length > 0 ? all : NONE));
  }
  return list;
}
