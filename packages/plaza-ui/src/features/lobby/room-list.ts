import type { Caster } from "./light";
import {
  OVERHEAD,
  richPaint,
  SHADOW,
  snap,
  SPRITE_PAD,
  type Box,
  type Light,
  type Paint,
  type PathPen,
} from "./room-art-kit";

/**
 * A room's painting written down as a list of steps, each with the box it can reach. The painters run
 * once, against `listPaint`; `play` then repeats just the steps near one part of the room. Everything
 * is worked out while recording (paths are kept as numbers, a sprite as its own steps), so nothing a
 * painter changes afterwards can change the picture.
 */

type Ctx = CanvasRenderingContext2D;
export type Hooks = { cast(c: Caster): void; item(body: () => void): void } | null;
type Run = (p: Paint, view: Box, ctx: Ctx, hooks: Hooks) => void;
export type Step = { x0: number; y0: number; x1: number; y1: number; run: Run };

/** Repeats the steps that reach `view`, in order. */
export function play(steps: readonly Step[], p: Paint, view: Box, ctx: Ctx, hooks: Hooks): void {
  const x1 = view.x + view.w;
  const y1 = view.y + view.h;
  for (const s of steps) if (s.x0 < x1 && s.x1 > view.x && s.y0 < y1 && s.y1 > view.y) s.run(p, view, ctx, hooks);
}

const PEN = [
  "moveTo",
  "lineTo",
  "quadraticCurveTo",
  "bezierCurveTo",
  "arc",
  "ellipse",
  "closePath",
  "rect",
  "roundRect",
] as const satisfies readonly (keyof PathPen)[];

type Piece = { calls: { at: number; args: unknown[] }[]; x0: number; y0: number; x1: number; y1: number };
/** How far a piece of a path may lie outside the part and still show in it: half a wide line, a rim. */
const NEAR = 24;

/**
 * A path as its calls, piece by piece (a floor's whole pattern is one path of a thousand pieces), and
 * the box round everything it goes through (control points too: never too small). `trace` leaves out
 * the pieces that are nowhere near `view`.
 */
function pathOf(draw: (pen: PathPen) => void): { trace: (view: Box) => (pen: PathPen) => void; box: Box } {
  const pieces: Piece[] = [];
  let piece: Piece | null = null;
  const to = (x: number, y: number) => {
    const p = piece!;
    if (x < p.x0) p.x0 = x;
    if (x > p.x1) p.x1 = x;
    if (y < p.y0) p.y0 = y;
    if (y > p.y1) p.y1 = y;
  };
  const pen = {} as Record<string, (...args: number[]) => void>;
  PEN.forEach((name, at) => {
    pen[name] = (...args) => {
      if (!piece || name === "moveTo" || name === "rect" || name === "roundRect") {
        piece = { calls: [], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        pieces.push(piece);
      }
      piece.calls.push({ at, args });
      const [a = 0, b = 0, c = 0, d = 0] = args;
      if (name === "arc" || name === "ellipse") {
        const r = name === "arc" ? c : Math.max(c, d);
        to(a - r, b - r);
        to(a + r, b + r);
      } else if (name === "rect" || name === "roundRect") {
        to(a, b);
        to(a + c, b + d);
      } else for (let i = 0; i + 1 < args.length; i += 2) to(args[i]!, args[i + 1]!);
    };
  });
  draw(pen as unknown as PathPen);
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of pieces) {
    x0 = Math.min(x0, p.x0);
    y0 = Math.min(y0, p.y0);
    x1 = Math.max(x1, p.x1);
    y1 = Math.max(y1, p.y1);
  }
  return {
    box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
    trace: (view) => (c) => {
      const target = c as unknown as Record<string, (...args: unknown[]) => void>;
      for (const p of pieces) {
        if (p.x0 > view.x + view.w + NEAR || p.x1 < view.x - NEAR) continue;
        if (p.y0 > view.y + view.h + NEAR || p.y1 < view.y - NEAR) continue;
        for (const { at, args } of p.calls) target[PEN[at]!]!(...args);
      }
    },
  };
}

/** How far past its own box a filled shape may reach (a rim, a stroke's end). */
const EDGE = 6;
/** How far the shadow of something `lift` high can fall. */
const thrown = (lift: number | undefined) => (lift ? 30 + lift * 26 : EDGE);

type Look = { scale: number; light: Light; lampsOn: boolean; crown: boolean };

/** A painter that writes down what it is asked to paint. */
export function listPaint(look: Look) {
  const steps: Step[] = [];
  let into = steps;
  const add = (x: number, y: number, w: number, h: number, by: number, run: Run) =>
    void into.push({ x0: x - by, y0: y - by, x1: x + w + by, y1: y + h + by, run });
  /** What `body` paints, as a list of its own. */
  const apart = (body: () => void): Step[] => {
    const outer = into;
    const inner: Step[] = [];
    into = inner;
    try {
      body();
    } finally {
      into = outer;
    }
    return inner;
  };
  const block = ((x, y, w, h, fill) =>
    add(x, y, w, h, fill === SHADOW ? thrown(5) : EDGE, (p) => p(x, y, w, h, fill))) as Paint;
  const p: Paint = Object.assign(block, {
    rect: (x, y, w, h, fill) => add(x, y, w, h, 1, (to) => to.rect(x, y, w, h, fill)),
    box: (x, y, w, h, fill, r, lift) => add(x, y, w, h, thrown(lift), (to) => to.box(x, y, w, h, fill, r, lift)),
    ellipse: (x, y, rx, ry, fill, lift) =>
      add(x - rx, y - ry, rx * 2, ry * 2, thrown(lift), (to) => to.ellipse(x, y, rx, ry, fill, lift)),
    shape: (b, fill, draw, lift) => {
      const { box, trace } = pathOf(draw);
      const x = Math.min(b.x, box.x);
      const y = Math.min(b.y, box.y);
      const w = Math.max(b.x + b.w, box.x + box.w) - x;
      const h = Math.max(b.y + b.h, box.y + box.h) - y;
      add(x, y, w, h, thrown(lift), (to, view) => to.shape(b, fill, trace(view), lift));
    },
    stroke: (colour, width, draw, dash) => {
      const { box, trace } = pathOf(draw);
      if (box.w >= 0)
        add(box.x, box.y, box.w, box.h, width * 2 + 1, (to, view) => to.stroke(colour, width, trace(view), dash));
    },
    text: (value, x, y, px, colour, words) => {
      const w = Math.max(words?.width ?? 0, value.length * px);
      add(x - w, y - px, w * 2, px * 2, 2, (to) => to.text?.(value, x, y, px, colour, words));
    },
    contact: (x, y, rx, ry, a) => add(x - rx, y - ry, rx * 2, ry * 2, 90, (to) => to.contact(x, y, rx, ry, a)),
    shadow: (x, y, w, h, lift) => add(x, y, w, h, thrown(lift ?? 4), (to) => to.shadow(x, y, w, h, lift)),
    crown: look.crown
      ? (x, y, h, rx, ry) => add(x - rx, y - ry, rx * 2, ry * 2, h * 3 + 40, (to) => to.crown?.(x, y, h, rx, ry))
      : undefined,
    glow: (x, y, r, colour, a, squash) =>
      add(x - r, y - r, r * 2, r * 2, 1, (to) => to.glow(x, y, r, colour, a, squash)),
    clip: (draw, body) => {
      const { box, trace } = pathOf(draw);
      const inner = apart(body);
      if (inner.length === 0 || !(box.w >= 0)) return;
      add(box.x, box.y, box.w, box.h, 1, (to, view, ctx, hooks) =>
        to.clip(trace(view), () => play(inner, to, view, ctx, hooks)),
      );
    },
    // Straight into the part: a sprite this sharp would cost more memory than the part itself.
    sprite: (_key, x, y, w, h, draw, zoom = 1) => {
      const scale = look.scale * zoom;
      const own = listPaint({ scale, light: OVERHEAD, lampsOn: false, crown: false });
      draw(own.p, 0, 0);
      const pad = SPRITE_PAD * zoom;
      // Where the sprite's copy would lie: on whole pixels, cut at its edges.
      const ox = snap(x - pad, look.scale) + pad;
      const oy = snap(y - pad, look.scale) + pad;
      const wide = w * zoom + pad * 2;
      const high = h * zoom + pad * 2;
      add(ox - pad, oy - pad, wide, high, 1, (_to, view, ctx) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox - pad, oy - pad, wide, high);
        ctx.clip();
        ctx.translate(ox, oy);
        ctx.scale(zoom, zoom);
        const local = { x: (view.x - ox) / zoom, y: (view.y - oy) / zoom, w: view.w / zoom, h: view.h / zoom };
        play(own.steps, richPaint(ctx, { scale }).p, local, ctx, null);
        ctx.restore();
      });
    },
    rich: true,
    scale: look.scale,
    light: look.light,
    lampsOn: look.lampsOn,
  } satisfies Partial<Paint>);
  return {
    p,
    steps,
    /** A step of the caller's own, reaching `box` (none: never needed). */
    step: (box: Box | null, run: Run) => box && add(box.x, box.y, box.w, box.h, 0, run),
    /** Records `body` as one step that `wrap` puts something round. */
    within: (body: () => void, wrap: (play: () => void, hooks: Hooks) => void) => {
      const inner = apart(body);
      if (inner.length === 0) return;
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const s of inner) {
        x0 = Math.min(x0, s.x0);
        y0 = Math.min(y0, s.y0);
        x1 = Math.max(x1, s.x1);
        y1 = Math.max(y1, s.y1);
      }
      add(x0, y0, x1 - x0, y1 - y0, 0, (to, view, ctx, hooks) => wrap(() => play(inner, to, view, ctx, hooks), hooks));
    },
  };
}
