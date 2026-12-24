import { celShade } from "./cel";
import { bin, teaCup } from "./prop-appliances";
import { flatPanel, keyboard, monitorBack, monitorFront, mouse, type Picture } from "./prop-desk";
import { CHROME, EDGE, IRON, PINE, RUBBER, SEAM, WALNUT, grain, slab, under } from "./prop-kit";
import { BOARD_CHAIR, taskChair } from "./prop-seats";
import { rgba, shade, type Paint } from "./room-art-kit";

/**
 * Counters, sideboards, big tables, work benches and what stands about in the yard. Each takes its
 * place and size from the room's decor and looks after its own top, front, feet and shadow.
 */

/** A row of panelled doors on a front, with a knob each. */
function doors(p: Paint, x: number, y: number, w: number, h: number, n: number, colour: string, knob = "#d9b26a") {
  const step = w / n;
  for (let i = 0; i < n; i++) {
    const dx = x + i * step + 1.5;
    p.box(dx, y, step - 3, h, celShade(colour, 0.2), 1.6);
    p.box(dx, y, step - 4, h - 1, shade(colour, 0.035), 1.6);
    if (h > 14) p.stroke(rgba(shade(colour, -0.2), 0.55), 0.8, (c) => c.roundRect(dx + 3, y + 3, step - 10, h - 7, 1));
    p.ellipse(i % 2 ? dx + 3 : dx + step - 6.4, y + h * 0.42, 1.2, 1.2, knob);
  }
}

/** A small bedside or lamp table with a drawer, its box from the top's far edge to the feet. */
export function sideTable(p: Paint, x: number, y: number, w: number, h: number, wood = PINE) {
  p.shadow(x, y, w, h, 5);
  const d = h * 0.36;
  p.contact(x + w / 2, y + h, w * 0.62, 4, 0.24);
  for (const lx of [x + 2, x + w - 5]) p.box(lx, y + h - 5, 3, 5, celShade(under(wood), 0.3), 0.8);
  slab(p, x, y, w, d, h - d - 3, wood, 2.5);
  p.box(x + 3, y + d + 3, w - 7, h - d - 9, shade(under(wood), 0.05), 1.2);
  p.ellipse(x + w / 2, y + d + (h - d) * 0.4, 1.5, 1.2, "#e2bd74");
}

/** A long sideboard with doors under an overhanging top. `y` is the top's far edge, `h` the whole height drawn. */
export function sideboard(p: Paint, x: number, y: number, w: number, h: number, wood = WALNUT) {
  p.shadow(x, y, w, h, 8);
  p.contact(x + w / 2, y + h, w * 0.54, 6, 0.32);
  for (const lx of [x + 5, x + w - 9]) p.box(lx, y + h - 5, 4, 5, IRON, 1);
  const top = Math.min(16, h * 0.34);
  p.box(x + 1, y + top - 2, w - 2, h - top - 2, under(wood), 2);
  p.box(x + w - 4, y + top, 3, h - top - 4, celShade(under(wood), 0.18), 1);
  doors(p, x + 4, y + top + 4.6, w - 9, h - top - 11, Math.max(2, Math.round(w / 34)), under(wood, 0.12));
  slab(p, x - 1, y, w + 2, top, 3, shade(wood, 0.07), 2.5);
  grain(p, x + 4, y + 2, w - 10, top - 3, wood, 2);
}

/** A glass jug of water. */
export function waterJug(p: Paint, x: number, base: number) {
  p.stroke("#a9cfe0", 1.6, (c) => c.arc(x + 7, base - 10, 4, -1.4, 1.5));
  p.box(x - 6.4, base - 19, 12.8, 19, "#a9d2e6", [3, 3, 4, 4]);
  p.box(x - 6.4, base - 19, 9, 18.6, "#cfeaf5", [3, 1, 2, 4]);
  p.box(x - 5.4, base - 12.6, 10.8, 11.4, "#6fb6dc", [0.6, 0.6, 3, 3]);
  p.box(x - 5.4, base - 12.6, 7, 11, "#8fcbe9", [0.6, 0.6, 1, 3]);
  p.ellipse(x, base - 19, 6.4, 1.8, "#e6f5fb");
}

/** A tumbler of water. */
export function glassOf(p: Paint, x: number, base: number) {
  p.box(x - 3, base - 8, 6, 8, "#b9dcec", [0.6, 0.6, 1.8, 1.8]);
  p.box(x - 3, base - 8, 3.8, 7.8, "#ddf1f9", [0.6, 0.4, 0.8, 1.8]);
  p.box(x - 2.4, base - 4.8, 4.8, 4, "#84c5e6", [0.4, 0.4, 1.4, 1.4]);
  p.ellipse(x, base - 8, 3, 0.9, "#f2fbff");
}

/** A meeting table of any proportions: an oak top on two dark plinths, a power strip and a speakerphone down its middle. */
export function conferenceTable(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h + 11, 4);
  const wood = "#c08d56";
  const lip = 7;
  const cx = x + w / 2;
  const cy = y + (h - lip) / 2;
  p.contact(cx, y + h + 11, w * 0.54, 10, 0.32);
  // What holds it up shows under the near edge.
  const plinth = Math.min(90, w * 0.24);
  for (const px of w > h ? [x + w * 0.16, x + w * 0.84 - plinth] : [cx - plinth / 2]) {
    p.box(px, y + h - 4, plinth, 15, celShade(IRON, 0.36), 1.6);
    p.box(px, y + h - 4, plinth - 3, 12, IRON, 1.6);
  }
  slab(p, x, y, w, h - lip, lip, wood, 14);
  p.clip(
    (c) => c.roundRect(x, y, w, h - lip, 14),
    () => {
      for (let i = 0; i * 120 < w; i++)
        grain(p, x + i * 120 + 6, y + 5, 108, h - lip - 10, wood, Math.max(4, Math.round(h / 16)));
    },
  );
  p.stroke(rgba(shade(wood, 0.14), 0.7), 1.2, (c) => c.roundRect(x + 5, y + 4, w - 10, h - lip - 8, 10));
  const across = w > h;
  const [tw, th] = across ? [w * 0.3, 13] : [13, h * 0.42];
  p.box(cx - tw / 2, cy - th / 2, tw, th, celShade(IRON, 0.3), 3);
  p.box(cx - tw / 2, cy - th / 2, tw - 1, th - 1.6, shade(IRON, 0.03), 3);
  for (const s of [-1, 1])
    for (const k of [0.62, 0.82]) {
      const ox = across ? s * tw * 0.5 * k : 0;
      const oy = across ? 0 : s * th * 0.5 * k;
      p.box(cx + ox - 2.6, cy + oy - 2.6, 5.2, 5.2, "#8d959d", 1);
      p.ellipse(cx + ox, cy + oy, 1.4, 1.4, RUBBER);
    }
  // The speakerphone: a three-cornered puck, its lights on.
  p.ellipse(cx, cy + 1.6, 16, 10, celShade(IRON, 0.5));
  p.ellipse(cx, cy, 16, 9.6, "#59616c");
  p.ellipse(cx, cy - 0.6, 11.6, 6.6, "#454c56");
  for (let i = 0; i < 3; i++) p.ellipse(cx - 6 + i * 6, cy - 0.6, 1.3, 1.1, "#5fe39a");
}

/** A place at the table: a notepad with its pen and a glass, on the side `dir` points to. */
export function tablePlace(p: Paint, x: number, y: number, dir: 1 | -1 = 1) {
  p.box(x - 7, y - 8, 14.6, 18, "rgba(60,30,20,0.25)", 1);
  p.box(x - 8, y - 9, 15, 18, "#faf8f2", 1);
  p.rect(x - 8, y - 9, 15, 2.4, "#4b83c4");
  p.stroke("#b9c2cc", 0.7, (c) => {
    for (let i = 0; i < 4; i++) {
      c.moveTo(x - 5.6, y - 3.4 + i * 2.8);
      c.lineTo(x + 4.4 - (i % 2) * 3, y - 3.4 + i * 2.8);
    }
  });
  p.stroke("#2d3b52", 1.2, (c) => {
    c.moveTo(x + dir * 9.6, y - 5);
    c.lineTo(x + dir * 8.6, y + 5);
  });
}

/** The supervisor's console: a dark control desk with a slanted panel, a monitor at each of `screens` (centres). */
export function consoleDesk(
  p: Paint,
  x: number,
  y: number,
  w: number,
  screens: readonly (readonly [number, Picture])[],
) {
  p.shadow(x, y, w, 56, 8);
  const body = "#525a65";
  p.contact(x + w / 2, y + 56, w * 0.54, 7, 0.32);
  p.box(x + 5, y + 50, w - 10, 6, RUBBER, 1);
  p.box(x, y + 18, w, 34, under(body), [0, 0, 4, 4]);
  p.box(x + w - 4, y + 18, 4, 34, celShade(under(body), 0.2), [0, 0, 4, 0]);
  for (let i = 1; i < 4; i++) p.rect(x + (w * i) / 4, y + 27, 1, 24, "rgba(18,14,30,0.4)");
  slab(p, x, y, w, 21, 4, body, 5);
  for (const [cx, picture] of screens) monitorFront(p, cx, y + 9, 46, picture, Math.round(cx));
  keyboard(p, x + w / 2 - 26, y + 11.4, 42, 7.4, "#d9dee3");
  mouse(p, x + w / 2 + 24, y + 15, "#d9dee3");
  // Lit buttons and a phone at the ends.
  for (let i = 0; i < 8; i++)
    p.box(
      x + 14 + (i % 4) * 6,
      y + 9 + Math.floor(i / 4) * 5,
      4.4,
      3.4,
      ["#5fe39a", "#f2c94c", "#e8584a", "#7ee0ff"][i % 4]!,
      0.8,
    );
  teaCup(p, x + w - 24, y + 11, "#f4f1ea", 3);
}

/** The server room's operator desk: a white top on steel legs, two monitors beside the console, the chair pulled out. */
export function operatorDesk(p: Paint, x: number, y: number, w: number, chairY = y + 74) {
  p.shadow(x, y, w, 56, 4);
  const top = "#e4e8ec";
  p.contact(x + w / 2, y + 56, w * 0.54, 7, 0.3);
  for (const lx of [x + 5, x + w - 10]) {
    p.box(lx, y + 38, 5, 17, celShade(CHROME, 0.26), 1);
    p.box(lx, y + 38, 3, 17, CHROME, 1);
  }
  p.box(x + 14, y + 40, w - 28, 9, celShade(top, 0.4), 1);
  slab(p, x, y, w, 38, 5, top, 4);
  for (const mx of [x + 29, x + w - 29])
    monitorFront(p, mx, y + 11, 40, mx < x + w / 2 ? "code" : "map", Math.round(mx));
  keyboard(p, x + w / 2 - 21, y + 24, 40, 8, "#3b4048");
  mouse(p, x + w / 2 + 28, y + 28, "#3b4048");
  teaCup(p, x + 18, y + 24, "#6fb8d6", 3.4);
  const cx = x + w / 2;
  p.contact(cx, chairY + 16, 17, 6.5, 0.3);
  taskChair(p, cx, chairY, "up", BOARD_CHAIR, "body");
}

/** The guard's desk: a counter with a stone front, four camera screens on a rack, a phone and the log. */
export function guardDesk(p: Paint, x: number, y: number, w: number) {
  p.shadow(x - 2, y, w + 4, 56, 8);
  const cx = x + w / 2;
  taskChair(p, cx + 18, y - 4, "down", BOARD_CHAIR, "body");
  p.contact(cx, y + 58, w * 0.55, 8, 0.3);
  p.box(x - 2, y + 20, w + 4, 36, "#b3ab9d", [2, 2, 4, 4]);
  p.box(x + w - 2, y + 22, 4, 33, celShade("#b3ab9d", 0.24), 1.5);
  p.rect(x - 2, y + 50, w + 4, 6, celShade("#b3ab9d", 0.3));
  p.rect(x - 2, y + 32, w + 4, 4, "#2f74bd");
  slab(p, x - 3, y, w + 6, 20, 4, "#454c56", 4);
  // The camera screens on their rack.
  p.box(x + 27, y - 4, 6, 12, IRON, 1);
  p.box(x + 14, y + 6, 32, 4, celShade(IRON, 0.3), 1.6);
  for (let i = 0; i < 4; i++) flatPanel(p, x + 4 + (i % 2) * 27, y - 32 + Math.floor(i / 2) * 16, 26, 15.4, "map", i);
  keyboard(p, x + 58, y + 9, 26, 6, "#d9dee3");
  p.box(x + w - 42, y + 7, 15, 9, celShade("#e6e0d2"), 1.6);
  p.box(x + w - 42, y + 6.4, 15, 8, "#f1ece0", 1.6);
  p.box(x + w - 41, y + 4.6, 4.4, 10.6, IRON, 2);
  p.box(x + w - 21, y + 5, 17, 11.6, celShade("#faf8f2", 0.3), 1);
  p.box(x + w - 21, y + 4.4, 17, 11, "#faf8f2", 1);
  p.rect(x + w - 13, y + 4.4, 1, 11, "rgba(60,50,60,0.35)");
}

/** The monitor on the reception counter, its back to the hall, and a vase of flowers. */
export function receptionKit(p: Paint, monitorX: number, monitorBase: number, vaseX: number, vaseBase: number) {
  monitorBack(p, monitorX, monitorBase, 36);
  p.box(vaseX - 6, vaseBase - 14, 12, 14, "#8fb9d2", [2, 2, 5, 5]);
  p.box(vaseX - 6, vaseBase - 14, 8, 13.6, "#c5dfee", [2, 1, 2, 5]);
  for (const [dx, dy, r, colour] of [
    [-6, -21, 4.2, "#ea7fb0"],
    [7, -20, 4, "#e8584a"],
    [1, -27, 4.4, "#f3cf5c"],
    [-1, -19, 3.4, "#ffffff"],
  ] as const) {
    p.stroke("#3f9159", 1.1, (c) => {
      c.moveTo(vaseX, vaseBase - 13);
      c.lineTo(vaseX + dx, vaseBase + dy);
    });
    p.ellipse(vaseX + dx, vaseBase + dy, r, r * 0.9, celShade(colour, 0.2));
    p.ellipse(vaseX + dx - 0.6, vaseBase + dy - 0.6, r * 0.8, r * 0.7, colour);
    p.ellipse(vaseX + dx, vaseBase + dy, r * 0.3, r * 0.28, "#a8622a");
  }
}

/** The cafe's bar: a thick wooden top over a panelled front with a foot rail. */
export function barCounter(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h, 8);
  const wood = "#a8703f";
  const d = 13;
  p.contact(x + w / 2, y + h + 2, w * 0.52, 7, 0.32);
  p.box(x + 2, y + d, w - 4, h - d, under(wood, 0.34), [0, 0, 3, 3]);
  const n = Math.round(w / 42);
  const step = (w - 12) / n;
  for (let i = 0; i < n; i++) {
    p.box(x + 6 + i * step + 2, y + d + 7, step - 4, h - d - 15, celShade(under(wood, 0.34), 0.24), 1.6);
    p.box(x + 6 + i * step + 3, y + d + 8, step - 6, h - d - 16.6, shade(under(wood, 0.34), 0.03), 1.4);
  }
  p.rect(x + 2, y + h - 5, w - 4, 5, celShade(under(wood, 0.34), 0.4));
  p.box(x + 4, y + h - 7.4, w - 8, 2, "#d9b26a", 1);
  slab(p, x - 2, y, w + 4, d, 4, wood, 3);
  grain(p, x + 6, y + 2, w * 0.45, d - 3, wood, 2);
  grain(p, x + w * 0.5, y + 2, w * 0.45, d - 3, wood, 2);
}

/** A tower of clean cups. */
export function cupStack(p: Paint, x: number, base: number, n: number) {
  for (let i = 0; i < n; i++) {
    const y = base - 6 - i * 3.4;
    p.box(x - 4.4, y, 8.8, 6, under("#f6f3ec"), [1, 1, 3, 3]);
    p.box(x - 4.4, y, 6, 5.8, "#f6f3ec", [1, 0.6, 1, 3]);
  }
  p.ellipse(x, base - 6 - (n - 1) * 3.4, 4.4, 1.5, "#ffffff");
  p.ellipse(x, base - 5.8 - (n - 1) * 3.4, 3.4, 1, "#cfc8ba");
}

/** A tabletop radio: speaker cloth, a dial, two knobs, the aerial up. */
export function counterRadio(p: Paint, x: number, y: number, w: number, h: number) {
  const body = "#c9543f";
  p.stroke(CHROME, 1, (c) => {
    c.moveTo(x + w - 6, y + 1);
    c.lineTo(x + w - 1, y - 13);
  });
  p.contact(x + w / 2, y + h, w * 0.55, 2.4, 0.3);
  p.box(x, y, w, h, celShade(body, 0.26), 4);
  p.box(x, y, w - 2, h - 1.6, body, 4);
  p.rect(x + 4, y + 0.6, w - 9, 0.9, EDGE);
  p.box(x + 3, y + 4, w * 0.42, h - 8.6, "#4b352c", 2);
  p.stroke("#8a6a58", 0.8, (c) => {
    for (let i = 0; i < 5; i++) {
      c.moveTo(x + 5, y + 6 + i * 2.5);
      c.lineTo(x + 1 + w * 0.42, y + 6 + i * 2.5);
    }
  });
  p.box(x + w * 0.52, y + 4, w * 0.38, h * 0.26, "#fbe9b8", 1);
  p.rect(x + w * 0.66, y + 4, 0.9, h * 0.26, "#e5533d");
  for (const kx of [0.58, 0.82]) {
    p.ellipse(x + w * kx, y + h * 0.68, 2.8, 2.8, celShade("#f1ece0", 0.3));
    p.ellipse(x + w * kx - 0.4, y + h * 0.68 - 0.4, 2.3, 2.3, "#f1ece0");
  }
}

/** An arcade cabinet centred on `x`, from `y` to its feet: marquee, screen, control deck, coin door. The game on the screen is live. */
export function arcadeCabinet(p: Paint, x: number, y: number, h: number, i: number) {
  p.shadow(x - 24, y, 48, h, 16);
  const body = "#4c3d86";
  const art = ["#ff5a7a", "#46c9e8", "#7ee08a", "#ffb347"][i % 4]!;
  p.contact(x, y + h + 1, 28, 7, 0.35);
  p.box(x - 22, y + h - 4, 44, 4, RUBBER, 1);
  p.box(x - 24, y, 48, h - 2.4, celShade(body, 0.3), [8, 8, 3, 3]);
  p.box(x - 24, y, 44.6, h - 2.4, body, [8, 6, 1, 3]);
  // A stripe of side art runs round the front.
  p.box(x - 24, y + 62, 48, 4, art, 0);
  p.box(x - 24, y + 67.4, 48, 1.8, "#f4f1ea", 0);
  // Marquee and the screen in its hood.
  p.box(x - 20, y + 2, 40, 7.6, celShade(art, 0.3), 2.4);
  p.box(x - 20, y + 2, 38.6, 6.4, shade(art, 0.08), 2.4);
  p.box(x - 19, y + 11.4, 38, 31, "#161127", 3);
  p.box(x - 16, y + 14, 32, 26, "#0b2a3a", 2);
  // The deck leans out: its top with stick and buttons, then its lip.
  p.box(x - 23, y + 46, 46, 15, celShade("#2b2250", 0.3), 2.6);
  p.box(x - 23, y + 45, 46, 12, "#372c66", 2.6);
  p.rect(x - 20, y + 45.6, 38, 0.8, EDGE);
  p.ellipse(x - 10, y + 52.6, 4, 2, RUBBER);
  p.stroke("#aeb6be", 1.4, (c) => {
    c.moveTo(x - 10, y + 52);
    c.lineTo(x - 10.6, y + 47);
  });
  p.ellipse(x - 10.6, y + 46.2, 2.3, 2.3, "#e8584a");
  for (const [bx, by, colour] of [
    [2, 50, "#ff5a7a"],
    [8, 49.4, "#ffd166"],
    [14, 50, "#7ee0ff"],
    [5, 53.4, "#7ee08a"],
    [11, 53, "#f4f1ea"],
  ] as const) {
    p.ellipse(x + bx, y + by + 0.8, 1.9, 1.3, celShade(colour, 0.35));
    p.ellipse(x + bx, y + by, 1.9, 1.3, colour);
  }
  // Coin door.
  p.box(x - 9, y + 71, 18, h - 78, celShade("#2b2250", 0.4), 1.4);
  p.box(x - 5.4, y + 73, 3.4, 5, "#e8584a", 0.8);
  p.box(x + 2, y + 73, 3.4, 5, "#e8584a", 0.8);
}

// ---------------------------------------------------------------------------------------------
// The yard
// ---------------------------------------------------------------------------------------------

/** A stack of `n` empty pallets on the floor at `y`, `w` wide. */
export function palletStack(p: Paint, x: number, y: number, w: number, n: number) {
  p.shadow(x, y - n * 8 - 7, w, n * 8 + 7, 4);
  p.contact(x + w / 2, y, w * 0.56, 5, 0.32);
  for (let i = 0; i < n; i++) {
    const base = y - i * 8;
    const wood = i % 2 ? "#b48d5c" : "#a67f50";
    p.box(x + 1, base - 6, w - 2, 6, celShade(wood, 0.6), 0);
    for (const bx of [x, x + w / 2 - 5, x + w - 10]) p.box(bx, base - 6, 10, 6, under(wood), 0.6);
    p.box(x - 1, base - 8.4, w + 2, 3, shade(wood, 0.05), 0.8);
  }
  const top = y - n * 8 - 7;
  p.box(x - 1, top, w + 2, 8, celShade("#b48d5c", 0.6), 1);
  for (let i = 0; i < 5; i++) p.box(x - 1 + (i * (w + 2)) / 5, top, (w + 2) / 5 - 1.6, 7.4, "#c39c6b", 0.6);
}

/** A stack of `n` tyres standing on `floor`, centred on `x`. */
export function tyreStack(p: Paint, x: number, floor: number, n: number, r = 24) {
  p.shadow(x - r, floor - n * 11 - 12, r * 2, n * 11 + 10, 6);
  p.contact(x, floor - 2, r * 1.2, 7, 0.34);
  for (let i = 0; i < n; i++) {
    const y = floor - 10 - i * 11;
    p.ellipse(x, y + 4, r, r * 0.4, "#17181b");
    p.rect(x - r, y - 1, r * 2, 5, "#17181b");
    p.stroke("#3c3f45", 1.1, (c) => {
      for (let k = -4; k <= 4; k++) {
        c.moveTo(x + k * r * 0.2, y + 4 + Math.sqrt(1 - (k * 0.2) ** 2) * r * 0.36 - 5);
        c.lineTo(x + k * r * 0.2, y + 4 + Math.sqrt(1 - (k * 0.2) ** 2) * r * 0.36 - 1);
      }
    });
    p.ellipse(x, y - 1, r, r * 0.4, "#2b2d32");
  }
  const top = floor - 11 - (n - 1) * 11;
  p.stroke("#4a4d54", 1.2, (c) => c.ellipse(x, top, r * 0.8, r * 0.3, 0, 0, Math.PI * 2));
  p.ellipse(x, top, r * 0.52, r * 0.2, "#101114");
}

/** A steel oil drum with two ribs, its lid towards us. */
export function oilDrum(p: Paint, x: number, y: number, w: number, h: number, colour = "#3677bf") {
  p.shadow(x, y, w, h, 9);
  const cx = x + w / 2;
  p.contact(cx, y + h, w * 0.62, 6, 0.34);
  p.ellipse(cx, y + h - 4, w / 2, w * 0.17, celShade(colour, 0.3));
  p.rect(x, y + 3, w, h - 7, celShade(colour, 0.26));
  p.box(x, y + 3, w * 0.64, h - 3, colour, [0, 0, 1, w * 0.2]);
  p.rect(x + w * 0.12, y + 5, w * 0.09, h - 11, "rgba(255,255,255,0.4)");
  for (const k of [0.36, 0.66]) {
    p.box(x - 1, y + h * k, w + 2, 3, celShade(colour, 0.4), 1.4);
    p.box(x - 1, y + h * k, w * 0.66, 2, shade(colour, 0.12), 1.2);
  }
  p.box(x + w * 0.3, y + h * 0.46, w * 0.36, h * 0.15, "#f3cf5c", 1);
  p.ellipse(cx, y + 3, w / 2, w * 0.17, celShade(colour, 0.34));
  p.ellipse(cx, y + 2, w / 2, w * 0.17, shade(colour, 0.08));
  p.ellipse(cx, y + 2.4, w * 0.42, w * 0.13, colour);
  p.ellipse(cx + w * 0.2, y + 2, 2.6, 1.4, celShade(colour, 0.5));
}

/** The mechanics' bench: a thick scarred top on steel legs, a vice, a red toolbox, a shelf of tins. */
export function toolBench(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h, 7);
  const wood = "#a87747";
  p.contact(x + w / 2, y + h, w * 0.55, 7, 0.32);
  for (const lx of [x + 4, x + w - 11]) {
    p.box(lx, y + 18, 7, h - 18, celShade(IRON, 0.3), 1);
    p.box(lx, y + 18, 4, h - 18, shade(IRON, 0.06), 1);
  }
  p.box(x + 9, y + h - 15, w - 18, 4, under(wood), 1);
  for (const [i, colour] of ["#e8584a", "#8d959d", "#f3cf5c", "#4b83c4"].entries()) {
    p.box(x + 18 + i * 25, y + h - 28, 15, 13, celShade(colour, 0.36), 1.4);
    p.box(x + 18 + i * 25, y + h - 28, 10, 13, celShade(colour, 0.12), 1.4);
  }
  slab(p, x, y, w, 17, 6, wood, 2.5);
  grain(p, x + 4, y + 2, w - 12, 14, wood, 3);
  // The vice bolted to the near edge.
  p.box(x + 12, y + 6, 22, 8, celShade("#717a84", 0.3), 1.6);
  p.box(x + 12, y + 1, 9, 11, "#8a939d", 1.6);
  p.box(x + 24, y + 1, 9, 11, "#717a84", 1.6);
  p.stroke(CHROME, 1.6, (c) => {
    c.moveTo(x + 33, y + 7);
    c.lineTo(x + 41, y + 7);
    c.moveTo(x + 41, y + 2.6);
    c.lineTo(x + 41, y + 11.4);
  });
  // The toolbox.
  const bx = x + w * 0.46;
  p.stroke(IRON, 2, (c) => c.roundRect(bx + 11, y - 16, 20, 8, 3));
  p.box(bx, y - 10, 42, 21, celShade("#d2343c", 0.3), 2);
  p.box(bx, y - 10, 40, 10, "#d2343c", 2);
  p.box(bx, y - 1, 40, 11, celShade("#d2343c", 0.14), 1.4);
  p.rect(bx + 2, y - 9.4, 34, 0.9, EDGE);
  for (const cx of [bx + 9, bx + 29]) p.box(cx, y - 2.6, 4, 5, CHROME, 0.8);
  // A spanner and a rag.
  p.stroke("#aeb6be", 2, (c) => {
    c.moveTo(x + w - 34, y + 11);
    c.lineTo(x + w - 18, y + 6);
  });
  p.ellipse(x + w - 35, y + 11.4, 2.6, 2.2, "#aeb6be");
  p.rect(x + 4, y + 17.4, w - 8, 0.8, SEAM);
}

/** The stainless bins by the lift. */
export const steelBin = (p: Paint, x: number, floor: number) => bin(p, x, floor, 18, 30, "#c2cad2");
