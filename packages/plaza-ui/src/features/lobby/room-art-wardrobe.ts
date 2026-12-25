import type { RoomObject } from "@plaza/contracts";
import { litMirror } from "./room-art-restroom";
import { celShade } from "./cel";
import { CHROME, EDGE, slab } from "./prop-kit";
import { shade, type Paint } from "./room-art-kit";

/**
 * Still art of the shoe racks and mirrors (v2.35), painted once with the room and spread into
 * room-art-props.ts's painters by `bind`. The racks copy the real office's entrance: a low
 * dark-wood rack with a grey cushioned bench on top, shelves of paired slippers and sandals (beige,
 * teal, black), a basket of guest sandals, a doormat and an umbrella stand. The mirrors have
 * wooden frames round cool glass that already holds the room's reflection (the far wall, the
 * floor, the ceiling light and a sheen); world-wardrobe.tsx draws the people in it live.
 */

type Painter = (p: Paint, o: RoomObject) => void;

const WOOD = "#6b4a34";
const WOOD_LIGHT = "#8f6748";
const CUSHION = "#8a929c";
const CUBBY = "#3a2820";

/** Slippers and sandals on the shelves, in the real rack's colours, cycled per cubby. */
const PAIRS = ["#e3d3b5", "#3fa7a0", "#2b2b33", "#e3d3b5", "#f4f1ea", "#3fa7a0", "#c9b48f", "#2b2b33"];
/** What sits in each cubby: slippers, sandals, sneakers, boots, flip-flops, in turn. */
const STYLES = ["slipper", "sandal", "sneaker", "flipflop", "boot", "slipper", "sandal", "sneaker"] as const;

/** One pair seen from the front, standing in a cubby whose floor is at `y`, centred on `cx`. */
function pairOf(p: Paint, cx: number, y: number, colour: string, style: (typeof STYLES)[number], s: number) {
  p.box(cx - 7 * s, y - 1, 14 * s, 1.6, "rgba(10,6,14,0.4)", 0.8);
  const dark = celShade(colour, 0.34);
  for (const side of [-1, 1]) {
    const x = cx + side * 3.5 * s;
    const box = { x: x - 3 * s, y: y - 9 * s, w: 6 * s, h: 9 * s };
    switch (style) {
      case "boot":
        p.box(x - 2.6 * s, y - 9 * s, 5.2 * s, 8.6 * s, celShade("#8a5c3a", 0.34), [1.6 * s, 1.6 * s, 1, 1]);
        p.box(x - 2.6 * s, y - 9 * s, 3.6 * s, 8.4 * s, "#8a5c3a", [1.6 * s, 1, 0.6, 1]);
        p.box(x - 2.6 * s, y - 9 * s, 5.2 * s, 1.6 * s, "#d9b98c", 0.8);
        p.box(x - 3 * s, y - 1.6 * s, 6 * s, 1.6 * s, "#24272c", 0.7);
        break;
      case "sneaker":
        p.box(x - 3 * s, y - 1.8 * s, 6 * s, 1.8 * s, "#f6f3ec", 0.9);
        p.shape(box, dark, (c) => {
          c.moveTo(x - 2.7 * s, y - 1.6 * s);
          c.quadraticCurveTo(x - 2.8 * s, y - 5.4 * s, x, y - 5.6 * s);
          c.quadraticCurveTo(x + 2.8 * s, y - 5.4 * s, x + 2.7 * s, y - 1.6 * s);
          c.closePath();
        });
        p.box(x - 1.2 * s, y - 5.2 * s, 2.4 * s, 3 * s, shade(colour, 0.12), 0.8);
        p.stroke("#f6f3ec", 0.6 * s, (c) => {
          for (const dy of [4.4, 3.3]) {
            c.moveTo(x - 1.4 * s, y - dy * s);
            c.lineTo(x + 1.4 * s, y - dy * s);
          }
        });
        break;
      case "flipflop":
        p.ellipse(x, y - 1.2 * s, 2.9 * s, 1.5 * s, dark);
        p.ellipse(x, y - 1.7 * s, 2.7 * s, 1.3 * s, shade(colour, 0.1));
        p.stroke("#f6f3ec", 0.9 * s, (c) => {
          c.moveTo(x - 2.1 * s, y - 1.6 * s);
          c.quadraticCurveTo(x - 0.4 * s, y - 4 * s, x, y - 4 * s);
          c.quadraticCurveTo(x + 0.4 * s, y - 4 * s, x + 2.1 * s, y - 1.6 * s);
        });
        break;
      case "sandal":
        p.box(x - 2.8 * s, y - 1.8 * s, 5.6 * s, 1.8 * s, "#8a5c3a", 0.8);
        p.box(x - 2.5 * s, y - 4.6 * s, 5 * s, 2.6 * s, dark, 1);
        p.box(x - 2.5 * s, y - 4.6 * s, 5 * s, 1.5 * s, colour, 0.8);
        break;
      default:
        // A closed-toe slipper with a fleece lining.
        p.ellipse(x, y - 1 * s, 3 * s, 1.2 * s, "#d9cfbf");
        p.shape(box, dark, (c) => {
          c.moveTo(x - 2.8 * s, y - 1 * s);
          c.quadraticCurveTo(x - 2.8 * s, y - 5.2 * s, x, y - 5.2 * s);
          c.quadraticCurveTo(x + 2.8 * s, y - 5.2 * s, x + 2.8 * s, y - 1 * s);
          c.closePath();
        });
        p.shape(box, colour, (c) => {
          c.moveTo(x - 2.8 * s, y - 1.4 * s);
          c.quadraticCurveTo(x - 2.8 * s, y - 5 * s, x - 0.4 * s, y - 5 * s);
          c.quadraticCurveTo(x + 1.6 * s, y - 5 * s, x + 1.8 * s, y - 1.4 * s);
          c.closePath();
        });
        p.box(x - 1.8 * s, y - 5.4 * s, 3.6 * s, 1.4 * s, "#ffffff", 0.7);
    }
  }
}

/** A rack's body: dark wood, `rows` of `cols` cubbies with a pair in each. */
function rackBody(p: Paint, x: number, y: number, w: number, h: number, rows: number, cols: number, seed: number) {
  p.shadow(x, y, w, h, 6);
  p.contact(x + w / 2, y + h, w / 2 + 3, 4, 0.3);
  p.box(x + 1, y + h - 3, w - 2, 3, celShade(WOOD, 0.5), 0.8);
  p.box(x, y, w, h - 2, celShade(WOOD, 0.26), 1.4);
  p.box(x, y, w - 1.6, h - 3, WOOD, 1.4);
  const pad = 3;
  const cw = (w - pad * (cols + 1)) / cols;
  const ch = (h - 2 - pad * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const bx = x + pad + c * (cw + pad);
      const by = y + pad + r * (ch + pad);
      p.rect(bx, by, cw, ch, CUBBY);
      p.rect(bx, by, cw, ch * 0.24, "rgba(10,4,10,0.35)");
      p.rect(bx, by, 1.8, ch, shade(CUBBY, 0.05));
      p.rect(bx, by + ch - 1.6, cw, 2, WOOD_LIGHT);
      const k = (seed + r * cols + c) % PAIRS.length;
      pairOf(p, bx + cw / 2, by + ch - 1.4, PAIRS[k]!, STYLES[k]!, Math.min(1.3, ch / 10));
    }
}

/** The padded seat on a rack: a buttoned cushion with piping, seen from above and in front. */
function cushion(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, celShade(CUSHION, 0.3), 3);
  p.box(x, y, w, h * 0.66, CUSHION, 3);
  p.rect(x + 3, y + 0.8, w - 6, 0.9, EDGE);
  p.stroke(celShade(CUSHION, 0.16), 0.9, (c) => {
    const n = Math.round(w / 26);
    for (let i = 1; i < n; i++) {
      c.moveTo(x + (w * i) / n, y + 1.4);
      c.lineTo(x + (w * i) / n, y + h * 0.62);
    }
  });
}

/** A woven basket of guest sandals (beige, all one size), with a tag. */
function guestBasket(p: Paint, x: number, y: number, w: number, h: number) {
  const cane = "#c08f52";
  p.contact(x + w / 2, y + h, w / 2 + 2, 3, 0.26);
  p.ellipse(x + w / 2, y + 5, w / 2, 3, "#5a3d22");
  // Slippers poking out over the rim.
  for (let i = 0; i < 4; i++) {
    const sx = x + 5 + i * ((w - 10) / 3);
    const sy = y + 3 - (i % 2) * 2.4;
    p.ellipse(sx, sy, 3.6, 4.4, celShade("#e7dcc6", 0.24));
    p.ellipse(sx - 0.4, sy - 0.4, 3, 3.8, "#f4ecd9");
    p.box(sx - 3, sy - 0.6, 6, 2.6, i % 2 ? "#3fa7a0" : "#e8584a", 1);
  }
  p.shape({ x, y: y + 5, w, h: h - 5 }, celShade(cane, 0.28), (c) => {
    c.moveTo(x, y + 5);
    c.quadraticCurveTo(x + w / 2, y + 10, x + w, y + 5);
    c.lineTo(x + w - 2.4, y + h);
    c.lineTo(x + 2.4, y + h);
    c.closePath();
  });
  p.shape({ x, y: y + 5, w: w * 0.8, h: h - 5 }, cane, (c) => {
    c.moveTo(x, y + 5);
    c.quadraticCurveTo(x + w * 0.4, y + 9.4, x + w * 0.8, y + 7.4);
    c.lineTo(x + w * 0.74, y + h - 1);
    c.lineTo(x + 2.4, y + h - 1);
    c.closePath();
  });
  p.stroke("rgba(90,54,20,0.45)", 0.8, (c) => {
    for (let yy = y + 11, r = 0; yy < y + h - 1; yy += 3.2, r++)
      for (let xx = x + 3 + (r % 2) * 2.4; xx < x + w - 5; xx += 4.8) {
        c.moveTo(xx, yy);
        c.lineTo(xx + 2.8, yy);
      }
  });
  p.stroke(shade(cane, 0.1), 2.2, (c) => {
    c.moveTo(x + 0.6, y + 5);
    c.quadraticCurveTo(x + w / 2, y + 10, x + w - 0.6, y + 5);
  });
}

/** An umbrella stand: a steel tube with two folded umbrellas and their hooked handles. */
function umbrellaStand(p: Paint, x: number, y: number, w: number, h: number) {
  p.contact(x + w / 2, y + h, w / 2 + 2, 3, 0.3);
  p.ellipse(x + w / 2, y + 6.5, w / 2, 2.4, "#39414b");
  for (const [dx, lean, colour] of [
    [-4, -3, "#2b4a86"],
    [4, 2.4, "#c8322d"],
  ] as const) {
    const cx = x + w / 2 + dx;
    const tip = cx + lean;
    p.shape({ x: cx - 6, y: y - 15, w: 12, h: 24 }, celShade(colour, 0.26), (c) => {
      c.moveTo(tip, y - 12);
      c.quadraticCurveTo(cx + 4.6, y - 2, cx + 3, y + 9);
      c.lineTo(cx - 3, y + 9);
      c.quadraticCurveTo(cx - 4.2, y - 2, tip, y - 12);
      c.closePath();
    });
    p.stroke(shade(colour, 0.14), 1, (c) => {
      c.moveTo(tip, y - 11);
      c.quadraticCurveTo(cx - 1.4, y - 2, cx - 1, y + 8);
    });
    p.stroke("#a9743f", 1.8, (c) => {
      c.moveTo(tip, y - 12);
      c.lineTo(tip + lean * 0.2, y - 17);
      c.arc(tip + lean * 0.2 - 2.4, y - 17, 2.4, 0, Math.PI, true);
    });
  }
  p.box(x, y + 7, w, h - 7, celShade(CHROME, 0.32), [1, 1, 3, 3]);
  p.box(x, y + 7, w * 0.7, h - 7.6, CHROME, [1, 0, 1, 3]);
  p.rect(x + 3, y + 10, 1.8, h - 14, "rgba(255,255,255,0.6)");
  p.stroke(shade(CHROME, 0.14), 1.4, (c) => {
    c.moveTo(x + 0.4, y + 7);
    c.quadraticCurveTo(x + w / 2, y + 11, x + w - 0.4, y + 7);
  });
}

/** A doormat in front of the rack (on the floor above it, where people stand to use it). */
function doormat(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, { v: ["#4a4f57", "#3c4047"] }, 3);
  p.stroke("rgba(255,255,255,0.08)", 0.8, (c) => {
    for (let xx = x + 4; xx < x + w - 2; xx += 4) {
      c.moveTo(xx, y + 3);
      c.lineTo(xx, y + h - 3);
    }
  });
}

const shoeRack: Painter = (p, { x, y, w, h }) => {
  doormat(p, x + 46, y - 26, 96, 20);
  guestBasket(p, x, y + h - 28, 32, 28);
  const rx = x + 36;
  const rw = w - 70;
  rackBody(p, rx, y + 12, rw, h - 12, 2, 5, 0);
  cushion(p, rx - 1.6, y + 1, rw + 3.2, 13);
  // The card that says whose slippers these are, on its own little easel (its words are live).
  p.box(rx + 3, y - 11.6, 36, 17.6, "rgba(36,22,60,0.24)", 1.4);
  p.box(rx + 4, y - 12, 34, 16, celShade("#a9743f", 0.2), 1.4);
  p.box(rx + 5.6, y - 10.4, 30.8, 12.8, "#fdfaf1", 0.8);
  umbrellaStand(p, x + w - 26, y + h - 34, 20, 34);
};

const shoeRackSmall: Painter = (p, { x, y, w, h }) => {
  doormat(p, x + w * 0.18, y - 22, w * 0.64, 16);
  rackBody(p, x + 4, y + 8, w - 34, h - 8, 2, 3, 3);
  cushion(p, x + 2.6, y - 1, w - 31.2, 11);
  guestBasket(p, x + w - 27, y + h - 23, 26, 23);
};

/** Glass with the room already in it: the far wall, the floor and the ceiling light. */
function glass(p: Paint, x: number, y: number, w: number, h: number, round = false) {
  const draw = (c: Parameters<Parameters<Paint["shape"]>[2]>[0]) => {
    if (round) c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    else c.roundRect(x, y, w, h, 2);
  };
  p.shape({ x, y, w, h }, { v: ["#e6eef3", "#c9d6de", "#aebdc7", "#b9a98e"] }, draw);
  if (!p.rich) return;
  // The floor behind you, in the bottom third, and a soft ceiling light near the top.
  p.shape({ x, y: y + h * 0.66, w, h: h * 0.34 }, { v: ["rgba(150,128,100,0)", "rgba(120,100,78,0.35)"] }, (c) => {
    c.rect(x, y + h * 0.66, w, h * 0.34);
  });
  p.glow(x + w / 2, y + h * 0.18, Math.min(w, h) * 0.5, "#fff6dc", 0.35, 0.6);
}

/** The diagonal streaks of light on glass. */
export function sheenPath(
  c: Pick<CanvasPath, "moveTo" | "lineTo" | "closePath">,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  c.moveTo(x + w * 0.15, y + h);
  c.lineTo(x + w * 0.45, y + h);
  c.lineTo(x + w * 0.95, y + h * 0.25);
  c.lineTo(x + w * 0.95, y + h * 0.05);
  c.closePath();
  c.moveTo(x + w * 0.05, y + h * 0.7);
  c.lineTo(x + w * 0.13, y + h * 0.7);
  c.lineTo(x + w * 0.55, y + h * 0.08);
  c.lineTo(x + w * 0.47, y + h * 0.08);
  c.closePath();
}

/** The glass inside a mirror's frame, where the reflection is drawn (the same box the art fills). */
export function mirrorGlass(o: Pick<RoomObject, "x" | "y" | "w" | "h" | "bind">): {
  x: number;
  y: number;
  w: number;
  h: number;
  round: boolean;
} {
  if (o.bind === "vanity") return { x: o.x + 5, y: o.y + 4, w: o.w - 10, h: o.h - 16, round: true };
  return { x: o.x + 4, y: o.y + 4, w: o.w - 8, h: o.h - 10, round: false };
}

const mirror: Painter = (p, o) => {
  const { x, y, w, h } = o;
  // Wide ones hang over a counter, lit from behind.
  if (w > h * 1.5) return litMirror(p, o);
  const oak = "#8f6748";
  p.shadow(x, y, w, h, 4);
  p.box(x, y, w, h - 2, celShade(oak, 0.3), 3);
  p.box(x, y, w - 1.4, h - 4, oak, 3);
  p.rect(x + 2, y + 0.7, w - 6, 0.9, EDGE);
  const g = mirrorGlass(o);
  p.box(g.x - 1.2, g.y - 1.2, g.w + 2.4, g.h + 2.4, celShade(oak, 0.4), 2.4);
  glass(p, g.x, g.y, g.w, g.h);
  p.shape(g, "rgba(255,255,255,0.22)", (c) => sheenPath(c, g.x, g.y, g.w, g.h));
  p.stroke("rgba(255,255,255,0.4)", 0.7, (c) => c.roundRect(g.x + 1.4, g.y + 1.4, g.w - 2.8, g.h - 2.8, 1.4));
  slab(p, x - 2, y + h - 7, w + 4, 3, 4, shade(oak, 0.08), 1.4);
  p.contact(x + w / 2, y + h, w / 2 + 3, 3, 0.3);
};

const vanity: Painter = (p, o) => {
  const { x, y, w, h } = o;
  const ry = (h - 10) / 2 + 1;
  p.shadow(x + 2, y, w - 4, h - 10, 2);
  p.ellipse(x + w / 2, y + ry, w / 2, ry, celShade("#d9b26a", 0.3));
  p.ellipse(x + w / 2 - 0.5, y + ry - 0.6, w / 2 - 0.8, ry - 0.8, "#d9b26a");
  const g = mirrorGlass(o);
  glass(p, g.x, g.y, g.w, g.h, true);
  p.shape(g, "rgba(255,255,255,0.22)", (c) => {
    c.ellipse(g.x + g.w * 0.62, g.y + g.h * 0.35, g.w * 0.12, g.h * 0.3, -0.5, 0, Math.PI * 2);
  });
  // A small shelf with a cup of brushes, a comb and a bottle.
  slab(p, x + 1, y + h - 9, w - 2, 3, 3, "#8f6748", 1.2);
  p.stroke("#4b83c4", 1, (c) => {
    c.moveTo(x + 9, y + h - 12);
    c.lineTo(x + 8, y + h - 19);
  });
  p.stroke("#e8584a", 1, (c) => {
    c.moveTo(x + 11, y + h - 12);
    c.lineTo(x + 12.6, y + h - 19);
  });
  p.box(x + 7, y + h - 15, 6, 6.4, celShade("#f1ece0", 0.26), 1);
  p.box(x + 7, y + h - 15, 4.2, 6.2, "#f8f5ec", 1);
  p.box(x + w - 15, y + h - 17, 5, 8.4, celShade("#7cc4c0", 0.24), 1.2);
  p.box(x + w - 15, y + h - 17, 3.4, 8.2, "#8fd3cf", 1.2);
  p.box(x + w - 14, y + h - 19.4, 3, 3, "#f8f5ec", 0.6);
};

/** The racks' and mirrors' painters by `bind`, spread into room-art-props.ts's table. */
export const WARDROBE_ART: Record<string, Painter> = {
  shoerack: shoeRack,
  "shoerack-small": shoeRackSmall,
  mirror,
  vanity,
};
