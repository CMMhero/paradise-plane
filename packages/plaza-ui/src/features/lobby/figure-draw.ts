import {
  AVATAR_RADIUS,
  type LobbyAura,
  type LobbyAvatar,
  type LobbyExtra,
  type LobbyFacing,
  type LobbyGlasses,
  type LobbyHat,
  type LobbyOutfit,
  type LobbyPet,
} from "@plaza/contracts";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";

/**
 * One character, drawn around its feet at (0, 0) in lobby units: aura, pet, legs, outfit, head,
 * face, glasses, hat and the rest. The room canvas and the customiser preview both draw with it,
 * so what you pick is exactly what the room shows. Each part is a table entry, not a branch in the
 * body, so adding a hat is adding a row.
 */

const R = AVATAR_RADIUS;
export const HEAD_R = R * 0.72;

export type Figure = {
  avatar: LobbyAvatar;
  initials: string;
  /** The checked profile photo, for the `photo` face. */
  photo: string | null;
  facing: LobbyFacing;
  seated: boolean;
  walking: boolean;
  now: number;
  reducedMotion: boolean;
  font: string;
  photos: PhotoCache;
};

type Ctx = CanvasRenderingContext2D;

export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

/** Where the head sits over the feet; walking bobs it. */
export function headY(seated: boolean, bob: number) {
  return seated ? -R * 0.55 : -R * 0.85 - bob;
}

function headPath(ctx: Ctx, shape: LobbyAvatar["shape"], r: number) {
  ctx.beginPath();
  if (shape === "blob") ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.6);
  else ctx.arc(0, 0, r, 0, Math.PI * 2);
}

function ears(ctx: Ctx, shape: LobbyAvatar["shape"], r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (shape === "cat") {
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.95, -r * 0.2);
      ctx.lineTo(side * r * 0.75, -r * 1.35);
      ctx.lineTo(side * r * 0.2, -r * 0.85);
    }
  } else if (shape === "bear") {
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.72 + r * 0.38, -r * 0.78);
      ctx.arc(side * r * 0.72, -r * 0.78, r * 0.38, 0, Math.PI * 2);
    }
  } else if (shape === "bunny") {
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.42 + r * 0.24, -r * 1.3);
      ctx.ellipse(side * r * 0.42, -r * 1.3, r * 0.24, r * 0.62, side * 0.15, 0, Math.PI * 2);
    }
  } else {
    return;
  }
  ctx.fill();
}

/** The torso box every outfit draws into. */
type Torso = { x: number; y: number; w: number; h: number; colour: string; dark: string; light: string };

const OUTFITS: Record<LobbyOutfit, (ctx: Ctx, t: Torso) => void> = {
  tee(ctx, t) {
    torso(ctx, t, t.colour);
    rect(ctx, t.x - 3, t.y + 2, 4, t.h * 0.45, t.colour);
    rect(ctx, t.x + t.w - 1, t.y + 2, 4, t.h * 0.45, t.colour);
  },
  hoodie(ctx, t) {
    torso(ctx, t, t.colour);
    rect(ctx, t.x - 3, t.y + 2, 4, t.h * 0.75, t.colour);
    rect(ctx, t.x + t.w - 1, t.y + 2, 4, t.h * 0.75, t.colour);
    rect(ctx, t.x + t.w * 0.25, t.y + t.h * 0.55, t.w * 0.5, t.h * 0.3, t.dark);
    rect(ctx, t.x + t.w * 0.38, t.y + 1, 1.5, t.h * 0.35, "#f4f1ea");
    rect(ctx, t.x + t.w * 0.6, t.y + 1, 1.5, t.h * 0.35, "#f4f1ea");
  },
  shirt(ctx, t) {
    torso(ctx, t, t.colour);
    ctx.fillStyle = "#f4f1ea";
    ctx.beginPath();
    ctx.moveTo(t.x + t.w * 0.28, t.y);
    ctx.lineTo(t.x + t.w * 0.5, t.y + t.h * 0.3);
    ctx.lineTo(t.x + t.w * 0.72, t.y);
    ctx.fill();
    for (let i = 0; i < 2; i++) rect(ctx, t.x + t.w * 0.5 - 0.8, t.y + t.h * (0.45 + i * 0.25), 1.6, 1.6, t.dark);
  },
  suit(ctx, t) {
    torso(ctx, t, t.colour);
    ctx.fillStyle = "#f4f1ea";
    ctx.beginPath();
    ctx.moveTo(t.x + t.w * 0.3, t.y);
    ctx.lineTo(t.x + t.w * 0.5, t.y + t.h * 0.7);
    ctx.lineTo(t.x + t.w * 0.7, t.y);
    ctx.fill();
    rect(ctx, t.x + t.w * 0.5 - 1.5, t.y + 1, 3, t.h * 0.55, "#b3202d");
    rect(ctx, t.x + 1, t.y + t.h * 0.2, 2, t.h * 0.5, t.dark);
    rect(ctx, t.x + t.w - 3, t.y + t.h * 0.2, 2, t.h * 0.5, t.dark);
  },
  dress(ctx, t) {
    ctx.fillStyle = t.colour;
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(t.x + 2, t.y);
    ctx.lineTo(t.x + t.w - 2, t.y);
    ctx.lineTo(t.x + t.w + 4, t.y + t.h + 3);
    ctx.lineTo(t.x - 4, t.y + t.h + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    rect(ctx, t.x, t.y + t.h * 0.35, t.w, 2, t.light);
  },
  overalls(ctx, t) {
    torso(ctx, t, "#f4f1ea");
    rect(ctx, t.x + 1, t.y + t.h * 0.35, t.w - 2, t.h * 0.65, t.colour);
    rect(ctx, t.x + t.w * 0.25, t.y + t.h * 0.15, t.w * 0.5, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.2, t.y, 2, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.8 - 2, t.y, 2, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.3, t.y + t.h * 0.22, 2, 2, "#f2d06b");
    rect(ctx, t.x + t.w * 0.7 - 2, t.y + t.h * 0.22, 2, 2, "#f2d06b");
  },
  jacket(ctx, t) {
    torso(ctx, t, "#f4f1ea");
    rect(ctx, t.x, t.y, t.w * 0.38, t.h, t.colour);
    rect(ctx, t.x + t.w * 0.62, t.y, t.w * 0.38, t.h, t.colour);
    rect(ctx, t.x - 3, t.y + 2, 4, t.h * 0.75, t.colour);
    rect(ctx, t.x + t.w - 1, t.y + 2, 4, t.h * 0.75, t.colour);
    rect(ctx, t.x + t.w * 0.38 - 1, t.y, 1.2, t.h, t.light);
  },
};

function torso(ctx: Ctx, t: Torso, fill: string) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = t.dark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(t.x, t.y, t.w, t.h, R * 0.3);
  ctx.fill();
  ctx.stroke();
}

/** Hats sit on the head, drawn around the head's centre with radius `r`. */
const HATS: Record<Exclude<LobbyHat, "none">, (ctx: Ctx, r: number, side: number) => void> = {
  cap(ctx, r, side) {
    ctx.fillStyle = "#c81e2c";
    ctx.beginPath();
    ctx.arc(0, -r * 0.35, r * 0.9, Math.PI, 0);
    ctx.fill();
    rect(ctx, side >= 0 ? 0 : -r * 1.45, -r * 0.42, r * 1.45, r * 0.18, "#8e1520");
    rect(ctx, -1, -r * 1.27, 2, 2, "#f4f1ea");
  },
  beanie(ctx, r) {
    ctx.fillStyle = "#3c64b1";
    ctx.beginPath();
    ctx.arc(0, -r * 0.3, r * 0.95, Math.PI, 0);
    ctx.fill();
    rect(ctx, -r * 0.98, -r * 0.42, r * 1.96, r * 0.28, "#2a4a8a");
    ctx.fillStyle = "#f4f1ea";
    ctx.beginPath();
    ctx.arc(0, -r * 1.3, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  },
  hardhat(ctx, r) {
    ctx.fillStyle = "#f2b705";
    ctx.beginPath();
    ctx.arc(0, -r * 0.4, r * 0.88, Math.PI, 0);
    ctx.fill();
    rect(ctx, -r * 1.15, -r * 0.46, r * 2.3, r * 0.2, "#d49a00");
    rect(ctx, -1.2, -r * 1.25, 2.4, r * 0.8, "#ffd84d");
  },
  party(ctx, r) {
    ctx.fillStyle = "#b2477d";
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.7);
    ctx.lineTo(0, -r * 2);
    ctx.lineTo(r * 0.6, -r * 0.7);
    ctx.fill();
    rect(ctx, -r * 0.35, -r * 1.2, r * 0.7, 2, "#f2d06b");
    ctx.fillStyle = "#f2d06b";
    ctx.beginPath();
    ctx.arc(0, -r * 2, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  },
  crown(ctx, r) {
    ctx.fillStyle = "#e9b824";
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.7);
    ctx.lineTo(-r * 0.7, -r * 1.4);
    ctx.lineTo(-r * 0.35, -r * 1.05);
    ctx.lineTo(0, -r * 1.5);
    ctx.lineTo(r * 0.35, -r * 1.05);
    ctx.lineTo(r * 0.7, -r * 1.4);
    ctx.lineTo(r * 0.7, -r * 0.7);
    ctx.fill();
    rect(ctx, -1.2, -r * 1.0, 2.4, 2.4, "#c81e2c");
  },
  flower(ctx, r, side) {
    const x = (side >= 0 ? 1 : -1) * r * 0.6;
    const y = -r * 0.75;
    ctx.fillStyle = "#f472b6";
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#f2d06b";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  },
};

const GLASSES: Record<Exclude<LobbyGlasses, "none">, (ctx: Ctx, r: number, dx: number) => void> = {
  round(ctx, r, dx) {
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dx + side * r * 0.4, -r * 0.05, r * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    rect(ctx, dx - r * 0.12, -r * 0.1, r * 0.24, 1.2, "#1f2937");
  },
  shades(ctx, r, dx) {
    ctx.fillStyle = "#111827";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(dx + side * r * 0.42 - r * 0.32, -r * 0.25, r * 0.64, r * 0.4, r * 0.12);
      ctx.fill();
    }
    rect(ctx, dx - r * 0.12, -r * 0.18, r * 0.24, 1.4, "#111827");
    rect(ctx, dx - r * 0.62, -r * 0.2, 2, 1.4, "rgba(255,255,255,0.7)");
  },
  visor(ctx, r, dx) {
    ctx.fillStyle = "rgba(56,189,248,0.75)";
    ctx.beginPath();
    ctx.roundRect(dx - r * 0.85, -r * 0.28, r * 1.7, r * 0.42, r * 0.2);
    ctx.fill();
    rect(ctx, dx - r * 0.6, -r * 0.22, r * 0.5, 1.2, "rgba(255,255,255,0.8)");
  },
};

type ExtraLayer = { back?: (ctx: Ctx, t: Torso, hy: number) => void; front?: (ctx: Ctx, t: Torso, hy: number) => void };

const EXTRAS: Record<Exclude<LobbyExtra, "none">, ExtraLayer> = {
  headphones: {
    front(ctx, _t, hy) {
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, hy, HEAD_R * 1.05, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = "#1f2937";
        ctx.beginPath();
        ctx.roundRect(side * HEAD_R * 1.02 - 3, hy - 4, 6, 9, 2);
        ctx.fill();
        rect(ctx, side * HEAD_R * 1.02 - 1.5, hy - 2.5, 3, 6, "#c81e2c");
      }
    },
  },
  scarf: {
    front(ctx, t) {
      rect(ctx, t.x - 1, t.y - 2, t.w + 2, 4.5, "#e5533d");
      rect(ctx, t.x + t.w * 0.65, t.y, 4, t.h * 0.55, "#c2412f");
      rect(ctx, t.x + 2, t.y - 1, 3, 2, "#f4f1ea");
    },
  },
  bowtie: {
    front(ctx, t) {
      const cx = t.x + t.w / 2;
      ctx.fillStyle = "#c81e2c";
      ctx.beginPath();
      ctx.moveTo(cx, t.y + 1.5);
      ctx.lineTo(cx - 5, t.y - 1.5);
      ctx.lineTo(cx - 5, t.y + 4.5);
      ctx.closePath();
      ctx.moveTo(cx, t.y + 1.5);
      ctx.lineTo(cx + 5, t.y - 1.5);
      ctx.lineTo(cx + 5, t.y + 4.5);
      ctx.closePath();
      ctx.fill();
    },
  },
  backpack: {
    back(ctx, t) {
      ctx.fillStyle = "#2f7d5b";
      ctx.beginPath();
      ctx.roundRect(t.x - 4, t.y - 1, t.w + 8, t.h + 1, 4);
      ctx.fill();
    },
    front(ctx, t) {
      rect(ctx, t.x + t.w * 0.18, t.y, 2, t.h * 0.8, "#1d5a41");
      rect(ctx, t.x + t.w * 0.82 - 2, t.y, 2, t.h * 0.8, "#1d5a41");
    },
  },
};

/** Pets are drawn beside the feet, in a few pixels. */
const PETS: Record<Exclude<LobbyPet, "none">, (ctx: Ctx) => void> = {
  cat(ctx) {
    rect(ctx, -5, -4, 10, 6, "#e08a3c");
    rect(ctx, 3, -9, 6, 6, "#e08a3c");
    rect(ctx, 3, -11, 2, 2, "#e08a3c");
    rect(ctx, 7, -11, 2, 2, "#e08a3c");
    rect(ctx, -8, -7, 3, 2, "#e08a3c");
    rect(ctx, 5, -7, 1, 1, "#111");
    rect(ctx, 7, -7, 1, 1, "#111");
  },
  dog(ctx) {
    rect(ctx, -6, -4, 11, 6, "#a0703f");
    rect(ctx, 3, -10, 7, 7, "#a0703f");
    rect(ctx, 2, -9, 2, 5, "#6b4423");
    rect(ctx, 9, -9, 2, 5, "#6b4423");
    rect(ctx, 6, -7, 1, 1, "#111");
    rect(ctx, 8, -5, 2, 1.5, "#111");
    rect(ctx, -8, -6, 2, 3, "#a0703f");
  },
  duck(ctx) {
    rect(ctx, -5, -5, 9, 6, "#f5d33b");
    rect(ctx, 1, -10, 6, 6, "#f5d33b");
    rect(ctx, 7, -8, 3, 2, "#f08a24");
    rect(ctx, 4, -8, 1, 1, "#111");
  },
  bot(ctx) {
    rect(ctx, -5, -10, 10, 9, "#9aa3ab");
    rect(ctx, -3, -7, 2, 2, "#38bdf8");
    rect(ctx, 1, -7, 2, 2, "#38bdf8");
    rect(ctx, -0.5, -13, 1, 3, "#6b7280");
    rect(ctx, -1.5, -14, 3, 2, "#e5533d");
    rect(ctx, -4, -1, 8, 2, "#6b7280");
  },
};

function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.fill();
}

const AURAS: Record<Exclude<LobbyAura, "none">, (ctx: Ctx, f: Figure, t: number) => void> = {
  glow(ctx, f) {
    const g = ctx.createRadialGradient(0, -R * 0.3, R * 0.2, 0, -R * 0.3, R * 1.6);
    g.addColorStop(0, `${f.avatar.color}66`);
    g.addColorStop(1, `${f.avatar.color}00`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -R * 0.3, R * 1.6, 0, Math.PI * 2);
    ctx.fill();
  },
  sparkle(ctx, _f, t) {
    ctx.fillStyle = "#fde68a";
    for (let i = 0; i < 4; i++) {
      const a = t / 900 + (i * Math.PI) / 2;
      const x = Math.cos(a) * R * 1.25;
      const y = -R * 0.3 + Math.sin(a) * R * 0.7;
      const s = 1.5 + ((i + Math.floor(t / 300)) % 2);
      ctx.fillRect(x - s / 2, y - s * 1.5, s, s * 3);
      ctx.fillRect(x - s * 1.5, y - s / 2, s * 3, s);
    }
  },
  hearts(ctx, _f, t) {
    ctx.fillStyle = "rgba(244,114,182,0.9)";
    for (let i = 0; i < 3; i++) {
      const phase = (((t / 1600 + i / 3) % 1) + 1) % 1;
      heart(ctx, (i - 1) * R * 0.9, -R * 0.2 - phase * R * 1.6, 5 * (1 - phase * 0.4));
    }
  },
  leaves(ctx, _f, t) {
    ctx.fillStyle = "#4fa66b";
    for (let i = 0; i < 3; i++) {
      const a = t / 1200 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * R * 1.2, R * 0.2 + Math.sin(a) * R * 0.35, 3.5, 1.8, a, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

/** The face inside the head: photo (clipped), emoji or initials. Nothing from behind. */
function drawFace(ctx: Ctx, f: Figure, r: number, dx: number) {
  if (f.facing === "up") return;
  const { face } = f.avatar;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (face === "photo") {
    const image = f.photos.get(f.photo);
    if (image) {
      ctx.save();
      headPath(ctx, f.avatar.shape, r - 1);
      ctx.clip();
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      ctx.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        -r,
        -r,
        r * 2,
        r * 2,
      );
      ctx.restore();
      return;
    }
  }
  if (face === "initials" || face === "photo") {
    ctx.fillStyle = "#fff";
    ctx.font = canvasFont(f.font, r * 0.9, 700);
    ctx.fillText(f.initials, dx, 1);
    return;
  }
  ctx.font = canvasFont(f.font, r * 1.2);
  ctx.fillText(face, dx, 1.5);
}

/** Draws the figure with its feet at the current origin. */
export function drawFigure(ctx: Ctx, f: Figure) {
  const { avatar, seated, walking, now, reducedMotion, facing } = f;
  const t = reducedMotion ? 0 : now;
  const step = walking && !reducedMotion ? Math.sin(now / 90) : 0;
  const bob = walking && !reducedMotion ? Math.abs(step) * 1.5 : 0;
  const body = avatar.color;
  const cloth = avatar.outfit_color ?? body;
  const hy = headY(seated, bob);
  const side = facing === "left" ? -1 : 1;
  const faceDx = facing === "left" ? -HEAD_R * 0.18 : facing === "right" ? HEAD_R * 0.18 : 0;

  if (avatar.aura !== "none") {
    ctx.save();
    AURAS[avatar.aura](ctx, f, t);
    ctx.restore();
  }

  if (avatar.pet !== "none") {
    const hop = walking && !reducedMotion ? Math.abs(Math.sin(now / 110)) * 2.5 : 0;
    ctx.save();
    ctx.translate(-side * R * 1.45, R * 0.75 - hop);
    if (side < 0) ctx.scale(-1, 1);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(0, 2 + hop, 7, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    PETS[avatar.pet](ctx);
    ctx.restore();
  }

  const t0: Torso = {
    x: -R * 0.62,
    y: -R * 0.2 - bob,
    w: R * 1.24,
    h: seated ? R * 0.75 : R * 0.7,
    colour: cloth,
    dark: shade(cloth, -0.3),
    light: shade(cloth, 0.18),
  };
  const extra = avatar.extra === "none" ? null : EXTRAS[avatar.extra];
  const backpackOnTop = avatar.extra === "backpack" && facing === "up";

  if (!seated) {
    const legs = shade(avatar.outfit === "dress" ? body : cloth, -0.35);
    rect(ctx, -R * 0.45, R * 0.35 + step * 2, R * 0.32, R * 0.42, legs);
    rect(ctx, R * 0.13, R * 0.35 - step * 2, R * 0.32, R * 0.42, legs);
  }
  if (avatar.outfit === "hoodie" && facing !== "up") {
    ctx.fillStyle = t0.dark;
    ctx.beginPath();
    ctx.arc(0, hy + 2, HEAD_R * 1.12, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!backpackOnTop) extra?.back?.(ctx, t0, hy);
  OUTFITS[avatar.outfit](ctx, t0);
  if (backpackOnTop) extra?.back?.(ctx, t0, hy);
  if (avatar.extra !== "headphones") extra?.front?.(ctx, t0, hy);

  ctx.save();
  ctx.translate(0, hy);
  ears(ctx, avatar.shape, HEAD_R, shade(body, -0.12));
  ctx.fillStyle = facing === "up" ? shade(body, 0.02) : shade(body, 0.12);
  ctx.strokeStyle = shade(body, -0.3);
  ctx.lineWidth = 1.5;
  headPath(ctx, avatar.shape, HEAD_R);
  ctx.fill();
  ctx.stroke();
  drawFace(ctx, f, HEAD_R, faceDx);
  if (avatar.glasses !== "none" && facing !== "up") GLASSES[avatar.glasses](ctx, HEAD_R, faceDx);
  if (avatar.hat !== "none") HATS[avatar.hat](ctx, HEAD_R, side);
  ctx.restore();
  if (avatar.extra === "headphones") extra?.front?.(ctx, t0, hy);
}
