import type { RoomObject } from "@plaza/contracts";
import type { Paint } from "./room-art-kit";

/**
 * Still art of the shoe racks and mirrors (v2.35), painted once with the room and spread into
 * room-art-props.ts's painters by `bind`. The racks copy the real office's entrance: a low
 * dark-wood rack with a grey cushioned bench on top, shelves of paired slippers and sandals (beige,
 * teal, black), a basket of guest sandals, a doormat and an umbrella stand. The mirrors have
 * wooden frames round cool glass that already holds the room's reflection (the far wall, the
 * floor, the ceiling light and a sheen); world-wardrobe.tsx draws the people in it live.
 */

type Painter = (p: Paint, o: RoomObject) => void;

const WOOD = { v: ["#6e4b33", "#5a3c28", "#463020"] } as const;
const WOOD_EDGE = "#3a281b";
const WOOD_LIGHT = "#8a6244";
const CUSHION = { v: ["#9aa0a6", "#80868c", "#6d7378"] } as const;
const CUBBY = "#2e2018";

/** Slippers and sandals on the shelves, in the real rack's colours, cycled per cubby. */
const PAIRS = ["#e3d3b5", "#3fa7a0", "#2b2b33", "#e3d3b5", "#f4f1ea", "#3fa7a0", "#c9b48f", "#2b2b33"];
/** What sits in each cubby: slippers, sandals, sneakers, boots, flip-flops, in turn. */
const STYLES = ["slipper", "sandal", "sneaker", "flipflop", "boot", "slipper", "sandal", "sneaker"] as const;

/** One pair seen from the front, standing in a cubby whose floor is at `y`, centred on `cx`. */
function pairOf(p: Paint, cx: number, y: number, colour: string, style: (typeof STYLES)[number], s: number) {
  for (const side of [-1, 1]) {
    const x = cx + side * 3.4 * s;
    switch (style) {
      case "boot":
        p.box(x - 2.4 * s, y - 9 * s, 4.8 * s, 9 * s, { v: ["#7a5236", "#5b3a24"] }, [2 * s, 2 * s, 1, 1]);
        p.ellipse(x, y - 0.8 * s, 3 * s, 1.4 * s, "#2a1d14");
        break;
      case "sneaker":
        p.ellipse(x, y - 1.2 * s, 3 * s, 1.5 * s, "#f4f1ea");
        p.ellipse(x, y - 2.8 * s, 2.6 * s, 2 * s, colour);
        p.box(x - 1.2 * s, y - 4 * s, 2.4 * s, 0.8 * s, "#f4f1ea", 0.4);
        break;
      case "flipflop":
        p.ellipse(x, y - 1 * s, 2.8 * s, 1.3 * s, colour);
        p.stroke("#f4f1ea", 0.7 * s, (c) => {
          c.moveTo(x - 2 * s, y - 1.6 * s);
          c.lineTo(x, y - 3.4 * s);
          c.lineTo(x + 2 * s, y - 1.6 * s);
        });
        break;
      case "sandal":
        p.ellipse(x, y - 1 * s, 2.8 * s, 1.3 * s, "#8a5a2b");
        p.box(x - 2.4 * s, y - 3.4 * s, 4.8 * s, 1.4 * s, colour, 0.6);
        break;
      default:
        // A closed-toe slipper: a soft dome with a pale sole.
        p.ellipse(x, y - 0.9 * s, 3 * s, 1.2 * s, "#d9cfbf");
        p.ellipse(x, y - 2.4 * s, 2.7 * s, 2 * s, colour);
    }
  }
}

/** A rack's body: dark wood, `rows` of `cols` cubbies with a pair in each. */
function rackBody(p: Paint, x: number, y: number, w: number, h: number, rows: number, cols: number, seed: number) {
  p.shadow(x, y, w, h, 4);
  p.contact(x + w / 2, y + h, w / 2 + 4, 4, 0.3);
  p.box(x, y, w, h, WOOD, 2.5);
  const pad = 3;
  const cw = (w - pad * (cols + 1)) / cols;
  const ch = (h - pad * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const bx = x + pad + c * (cw + pad);
      const by = y + pad + r * (ch + pad);
      p.box(bx, by, cw, ch, { v: [CUBBY, "#3d2b1f"] }, 1.5);
      const k = (seed + r * cols + c) % PAIRS.length;
      pairOf(p, bx + cw / 2, by + ch - 1, PAIRS[k]!, STYLES[k]!, Math.min(1.25, ch / 11));
    }
  // The top edge catches the light.
  p.rect(x + 2, y, w - 4, 1.2, WOOD_LIGHT);
}

/** A woven basket of guest sandals (beige, all one size), with a tag. */
function guestBasket(p: Paint, x: number, y: number, w: number, h: number) {
  p.contact(x + w / 2, y + h, w / 2 + 2, 3, 0.25);
  // Sandals poking out over the rim.
  for (let i = 0; i < 4; i++) {
    const sx = x + 4 + i * ((w - 8) / 3);
    p.ellipse(sx, y + 3 - (i % 2) * 2, 3.4, 2, i % 2 ? "#e3d3b5" : "#d6c29d");
    p.box(sx - 3, y + 1.5 - (i % 2) * 2, 6, 1.4, "#3fa7a0", 0.5);
  }
  p.box(x, y + 4, w, h - 4, { v: ["#c79a5b", "#a87b42", "#8d6534"] }, [2, 2, 4, 4]);
  p.stroke("rgba(80,50,20,0.45)", 0.6, (c) => {
    for (let yy = y + 7; yy < y + h - 1; yy += 3) {
      c.moveTo(x + 1, yy);
      c.lineTo(x + w - 1, yy);
    }
    for (let xx = x + 3; xx < x + w; xx += 4) {
      c.moveTo(xx, y + 5);
      c.lineTo(xx, y + h - 1);
    }
  });
}

/** An umbrella stand: a steel tube with two folded umbrellas and their hooked handles. */
function umbrellaStand(p: Paint, x: number, y: number, w: number, h: number) {
  p.contact(x + w / 2, y + h, w / 2 + 2, 3, 0.3);
  // Umbrellas first, so the tube hides their feet.
  for (const [dx, colour] of [
    [-3, "#1e3a8a"],
    [3, "#c81e2c"],
  ] as const) {
    const cx = x + w / 2 + dx;
    p.shape({ x: cx - 3, y: y - 14, w: 6, h: 22 }, colour, (c) => {
      c.moveTo(cx, y - 12);
      c.lineTo(cx + 3, y + 8);
      c.lineTo(cx - 3, y + 8);
      c.closePath();
    });
    p.stroke("#3b2a1f", 1.2, (c) => {
      c.moveTo(cx, y - 12);
      c.lineTo(cx, y - 16);
      c.arc(cx - 2, y - 16, 2, 0, Math.PI, true);
    });
  }
  p.box(x, y + 6, w, h - 6, { h: ["#7c858d", "#cfd5da", "#8d959c", "#5f6870"] }, [2, 2, 3, 3], 3);
  p.ellipse(x + w / 2, y + 6.5, w / 2, 2, "#4b5259");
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
  guestBasket(p, x, y + h - 26, 30, 26);
  const rx = x + 36;
  const rw = w - 70;
  // The bench: a grey cushion on the rack's top.
  rackBody(p, rx, y + 12, rw, h - 12, 2, 5, 0);
  p.box(rx - 1, y + 2, rw + 2, 13, CUSHION, 4, 2);
  p.stroke("rgba(255,255,255,0.18)", 0.8, (c) => {
    c.moveTo(rx + 4, y + 4.5);
    c.lineTo(rx + rw - 4, y + 4.5);
  });
  // The guest-sandals sign, propped on the bench (its words are drawn live, crisp).
  p.box(rx + 4, y - 12, 34, 16, "#f4f1ea", 1.5, 1.5);
  p.rect(rx + 6, y - 10, 30, 12, "#fbfaf6");
  umbrellaStand(p, x + w - 26, y + h - 34, 20, 34);
};

const shoeRackSmall: Painter = (p, { x, y, w, h }) => {
  doormat(p, x + w * 0.18, y - 22, w * 0.64, 16);
  rackBody(p, x + 4, y + 8, w - 34, h - 8, 2, 3, 3);
  p.box(x + 3, y, w - 32, 11, CUSHION, 3.5, 2);
  guestBasket(p, x + w - 26, y + h - 22, 24, 22);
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
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h - 2, WOOD, 3);
  p.rect(x + 1.5, y + 1, w - 3, 1, WOOD_LIGHT);
  const g = mirrorGlass(o);
  glass(p, g.x, g.y, g.w, g.h);
  p.shape(g, "rgba(255,255,255,0.22)", (c) => sheenPath(c, g.x, g.y, g.w, g.h));
  // A thin inner bead and the plinth on the floor line.
  p.stroke("rgba(255,255,255,0.35)", 0.6, (c) => c.roundRect(g.x, g.y, g.w, g.h, 2));
  p.box(x - 2, y + h - 6, w + 4, 6, { v: [WOOD_LIGHT, WOOD_EDGE] }, 1.5);
  p.contact(x + w / 2, y + h, w / 2 + 3, 3, 0.3);
};

const vanity: Painter = (p, o) => {
  const { x, y, w, h } = o;
  p.shadow(x + 2, y, w - 4, h - 10, 2);
  p.ellipse(x + w / 2, y + (h - 10) / 2 + 1, w / 2, (h - 10) / 2 + 1, WOOD);
  const g = mirrorGlass(o);
  glass(p, g.x, g.y, g.w, g.h, true);
  p.shape(g, "rgba(255,255,255,0.22)", (c) => {
    c.ellipse(g.x + g.w * 0.62, g.y + g.h * 0.35, g.w * 0.12, g.h * 0.3, -0.5, 0, Math.PI * 2);
  });
  // A small shelf with a cup and a comb.
  p.box(x + 2, y + h - 9, w - 4, 4, { v: [WOOD_LIGHT, WOOD_EDGE] }, 1.5, 1);
  p.box(x + 8, y + h - 15, 5, 6, "#f4f1ea", 1);
  p.box(x + w - 16, y + h - 11, 9, 2, "#e879a8", 0.8);
};

/** The racks' and mirrors' painters by `bind`, spread into room-art-props.ts's table. */
export const WARDROBE_ART: Record<string, Painter> = {
  shoerack: shoeRack,
  "shoerack-small": shoeRackSmall,
  mirror,
  vanity,
};
