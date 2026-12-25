import { onCanvasReset } from "./canvas-reset";
import { celShade } from "./cel";
import { BUNCH, FLOWER_GAP } from "./flower-row";
import { flower, shrubTop, type Bloom, type GreenMark } from "./prop-green";
import { climberLeaves, palmFronds } from "./prop-roof";
import { hash, richPaint, type Paint } from "./room-art-kit";
import { sharpScale } from "./sharp-scale";

/**
 * The smaller things that move in the wind: a shrub's crown, single flowers, a palm's near fronds, climbing
 * green down a wall, sprigs out of a hedge. Like the potted plants (prop-green.ts), each
 * painter leaves its moving part out of the still room and marks where it goes; here it is painted once into a
 * small sprite and leaned from its root every frame.
 *
 * Kinds are few and shared, and flowers go by the bunch, so there is little to draw whatever the room.
 */

type Ctx = CanvasRenderingContext2D;
type Soft = {
  /** The sprite's box round its root, in units. */
  box: { x: number; y: number; w: number; h: number };
  /** The root, from the mark. */
  dx: number;
  dy: number;
  /** How much of the wind it takes. Below 0: it hangs, and its loose end is under the root. */
  give: number;
  /** Bends when somebody brushes past. */
  brush: boolean;
  paint(p: Paint, variant: string): void;
};

const sprig = (p: Paint, variant: string) => {
  const seed = Number(variant);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.42 + (hash(i, seed) - 0.5) * 0.3;
    const len = 5 + hash(seed, i) * 4;
    const [ex, ey] = [Math.cos(a) * len, Math.sin(a) * len];
    const tone = i % 2 ? "#5f9d47" : "#4f8a3a";
    p.shape({ x: -10, y: -10, w: 20, h: 12 }, i % 3 ? tone : celShade(tone, 0.2), (c) => {
      c.moveTo(0, 1);
      c.quadraticCurveTo(ex * 0.4 - ey * 0.28, ey * 0.4 + ex * 0.28, ex, ey);
      c.quadraticCurveTo(ex * 0.6 + ey * 0.2, ey * 0.6 - ex * 0.2, 0, 1);
    });
  }
};

const SOFT: Record<string, Soft> = {
  shrub: {
    box: { x: -28, y: -34, w: 56, h: 36 },
    dx: 0,
    dy: 12,
    give: 0.62,
    brush: true,
    paint: (p, variant) => shrubTop(p, 0, -12, Number(variant)),
  },
  // A few neighbors together, their feet in one line.
  flowers: {
    box: { x: -8, y: -23, w: 16 + (BUNCH - 1) * FLOWER_GAP, h: 27 },
    dx: 7,
    dy: 21,
    give: 1.25,
    brush: true,
    paint: (p, variant) =>
      variant.split(";").forEach((one, i) => {
        const [kind, color, drop] = one.split(",") as [Bloom, string, string];
        flower(p, i * FLOWER_GAP - 7, Number(drop) - 21, kind, color);
      }),
  },
  palm: {
    box: { x: -66, y: -48, w: 132, h: 96 },
    dx: 0,
    dy: 0,
    give: 0.8,
    brush: false,
    paint: (p) => palmFronds(p, 0, 0, "front"),
  },
  climber: {
    box: { x: -4, y: -4, w: 42, h: 58 },
    dx: 0,
    dy: 0,
    give: -0.34,
    brush: false,
    paint: (p, variant) => {
      const [w, h, seed] = variant.split(",").map(Number) as [number, number, number];
      climberLeaves(p, { x: 0, y: 0, w, h }, seed);
    },
  },
  sprig: { box: { x: -11, y: -11, w: 22, h: 14 }, dx: 0, dy: 0, give: 1.3, brush: true, paint: sprig },
};

/** A mark's kind and its variant: `flower:tulip,#e5533d`. */
type Found = { soft: Soft; variant: string; k: number; want: number; scale: number; image: HTMLCanvasElement | null };
const parsed = new Map<string, Found | null>();
function softOf(kind: string) {
  let found = parsed.get(kind);
  if (found === undefined) {
    const at = kind.indexOf(":");
    const soft = SOFT[at < 0 ? kind : kind.slice(0, at)];
    parsed.set(
      kind,
      (found = soft ? { soft, variant: at < 0 ? "" : kind.slice(at + 1), k: 0, want: 0, scale: 0, image: null } : null),
    );
  }
  return found;
}

/** Whether somebody walking past bends it. Potted plants, trees and reeds (prop-green.ts) all do. */
export const brushes = (kind: string): boolean => softOf(kind)?.soft.brush ?? true;

/** The most pixels one picture takes: whole at the closest zoom for all but the palm. */
const MOST = 6_500_000;
/** Kinds are few and shared, so each keeps the one picture it was last painted as. */
onCanvasReset(() => {
  for (const found of parsed.values()) if (found) found.scale = 0;
});

/** Draws the moving part marked at `mark`, leaned by `angle`. False when the kind is not one of these. */
export function drawSoft(ctx: Ctx, mark: GreenMark, angle: number, k: number): boolean {
  const found = softOf(mark.kind);
  if (!found) return false;
  if (typeof document === "undefined") return true;
  const { soft, variant } = found;
  if (found.k !== k) {
    found.k = k;
    found.want = sharpScale(k, soft.box.w, soft.box.h, MOST);
  }
  const scale = found.want;
  if (found.scale !== scale) {
    const { x, y, w, h } = soft.box;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const g = canvas.getContext("2d");
    if (g) {
      g.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
      soft.paint(richPaint(g, { scale }).p, variant);
    }
    found.scale = scale;
    found.image = g ? canvas : null;
  }
  const sprite = found.image;
  if (!sprite) return true;
  const lean = Math.max(-0.42, Math.min(0.42, angle * soft.give));
  const rx = mark.x + soft.dx;
  const ry = mark.y + soft.dy;
  // The shear by hand, so no save and restore: the tips travel, the root stays.
  ctx.imageSmoothingEnabled = true;
  ctx.transform(1, 0, -lean, 1, rx, ry);
  ctx.drawImage(sprite, soft.box.x, soft.box.y, sprite.width / scale, sprite.height / scale);
  ctx.transform(1, 0, lean, 1, -rx - lean * ry, -ry);
  return true;
}
