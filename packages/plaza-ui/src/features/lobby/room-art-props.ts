import type { RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { flatPanel, keyboard, laptopBack, mouse, openLaptop } from "./prop-desk";
import { facesAway } from "./desk-side";
import { drawerCabinet, packCrate, trophyCase } from "./prop-store";
import { punchbag, pullup, treadmill, yoga } from "./prop-gym";
import { bookcase } from "./prop-appliances";
import { bigPlant } from "./prop-green";
import { EDGE, rod, slab, WALNUT } from "./prop-kit";
import {
  directorySheet,
  ledHousing,
  letterBox,
  millPicture,
  switchPlate,
  tearCalendar,
  tipBoard,
  wallScreen,
  whiteboard,
} from "./prop-walls";
import { ACCESS_ART } from "./prop-access";
import { receptionDesk } from "./prop-reception";
import { shade, type Fill, type Paint, type Radius } from "./room-art-kit";
import { UPSTAIRS_THINGS } from "./room-art-upstairs";
import { ANNEX_THINGS } from "./room-art-annex";
import { MUSHOLLA_ART } from "./room-art-musholla";
import { WARDROBE_ART } from "./room-art-wardrobe";
import { RESTROOM_ART } from "./room-art-restroom";
import { PHONE_ART } from "./room-art-phone";
import { PAPER_ART } from "./room-art-paper";
import { STICKY_ART } from "./room-art-stickies";
import { OFFICE_KIT_ART } from "./room-art-office-kit";
import { paintGolfBoard, paintMinigolf } from "./minigolf-draw";

/**
 * Still art of the playful objects: clocks' housings, switches, gym kit, games tables, gadgets,
 * garden things, the TVs and the office's security wall, painted once with the room in the
 * smooth phase-2 style: rounded shapes, soft gradients, contact shadows and a highlight on top.
 * Whatever moves (clock hands, a fan's blades, the TV picture, lava, fish) is drawn every frame by
 * world-props.ts and world-gadgets.ts on top of this, inside the same box.
 *
 * Keyed by `bind`, falling back to the kind (the machines and boards are room-art-world.ts's), so a new thing is one row here and one in world-props.ts.
 * Things whose look is already in the room's decor (the lounge's arcade cabinets, the hallway's
 * pictures) paint nothing extra. Every painter stays inside its object's box, apart from its
 * shadow on the floor or wall.
 */

type Painter = (p: Paint, o: RoomObject) => void;

const WOOD = "#b07b4f";
const WOOD_DARK = "#8a5a2b";
const WOOD_LIGHT = "#c99a68";
const INK = "#2b2b33";

const white = (a: number) => `rgba(255,255,255,${a})`;
const dark = (a: number) => `rgba(20,16,28,${a})`;
const v = (...stops: string[]): Fill => ({ v: stops });
const hz = (...stops: string[]): Fill => ({ h: stops });
/** Brushed steel lit from above. */
const METAL = v("#eef1f3", "#b9c0c6", "#848d95");
const CHROME = hz("#7d868e", "#e9edf0", "#a9b1b8", "#6f7880");
/** A colour as a rounded body lit from above. */
const lit = (colour: string, amount = 0.08): Fill => v(shade(colour, amount), colour, shade(colour, -amount * 1.4));

/** A soft highlight along the top of a rounded shape. */
function gloss(p: Paint, x: number, y: number, w: number, h: number, r: Radius = 2, a = 0.28) {
  if (w > 2 && h > 0.5) p.box(x + 1, y + 0.6, w - 2, h, v(white(a), white(0)), r);
}

/** Soft occlusion where a thing stands on the floor, centred under `x`..`x + w` at `y`. */
const foot = (p: Paint, x: number, y: number, w: number, depth = 4, alpha = 0.3) =>
  p.contact(x + w / 2, y, w * 0.6, depth, alpha);

/** A wall-hung thing's drop shadow on the wall behind it. */
const wallShadow = (p: Paint, x: number, y: number, w: number, h: number, lift = 3) => p.shadow(x, y, w, h, lift);

// ---------------------------------------------------------------------------------------------
// Clocks, switches, windows
// ---------------------------------------------------------------------------------------------

/** A window with its frame and the blind's head rail: the blinds take the window's place in the wall. */
const windowFrame: Painter = (p, { x, y, w, h }) => {
  wallShadow(p, x, y, w, h, 2);
  p.box(x, y, w, h, lit("#4d5566", 0.06), 3);
  p.box(x + 3.5, y + 3.5, w - 7, h - 7, v("#e6f3fb", "#bcd9ee"), 1.5);
  p.box(x + w / 2 - 1.5, y + 3.5, 3, h - 7, "#4d5566", 1);
  // The sill and the head rail the slats hang from.
  p.box(x - 2, y + h - 2.5, w + 4, 4, lit("#e9e4d8"), 1.5);
  p.box(x + 1, y + 0.5, w - 2, 4, METAL, 2);
  gloss(p, x + 1, y + 0.5, w - 2, 1.4, 2, 0.5);
};

/** The rocker switch's wall plate; the rocker itself is drawn live. */
const lightPlate: Painter = (p, { x, y, w, h }) => {
  switchPlate(p, { x, y, w, h });
};

// ---------------------------------------------------------------------------------------------
// Games
// ---------------------------------------------------------------------------------------------

/** The two near legs of a games table and the rail between them. */
function tableLegs(p: Paint, left: number, right: number, top: number, h: number, colour = "#40464c") {
  p.rect(left, top + h * 0.45, right - left + 5, 2, shade(colour, -0.08));
  for (const lx of [left, right]) {
    p.box(lx, top, 5, h, hz(shade(colour, 0.08), shade(colour, -0.06)), 1.2);
    p.box(lx - 1, top + h - 2.4, 7, 2.8, INK, 1.2);
  }
}

const pingpong: Painter = (p, { x, y, w, h }) => {
  foot(p, x + 6, y + h + 13, w - 12, 7, 0.34);
  // The near legs and their rail, on castors.
  tableLegs(p, x + 12, x + w - 17, y + h - 2, 15);
  p.box(x, y, w, h, v("#2f8a63", "#1f6f50"), 4);
  p.box(x + 2, y + 2, w - 4, h - 4, v("#36a676", "#2a9468", "#23855c"), 3);
  // White edge lines and the centre line.
  p.stroke("#f4f1ea", 1.6, (c) => c.roundRect(x + 3.5, y + 3.5, w - 7, h - 7, 2));
  p.stroke(white(0.75), 0.8, (c) => {
    c.moveTo(x + 4, y + h / 2);
    c.lineTo(x + w - 4, y + h / 2);
  });
  // The net, its shadow and posts.
  p.box(x + w / 2 + 1, y - 1, 3, h + 2, dark(0.18), 1.5);
  p.box(x + w / 2 - 1.5, y - 2, 3, h + 4, v("#ffffff", "#dad6cc"), 1.5);
  p.ellipse(x + w / 2, y - 2, 2.2, 2.2, "#40464c");
  p.ellipse(x + w / 2, y + h + 2, 2.2, 2.2, "#40464c");
  gloss(p, x, y, w, 4, 4, 0.18);
};

const foosball: Painter = (p, { x, y, w, h }) => {
  foot(p, x + 4, y + h + 13, w - 8, 6, 0.34);
  tableLegs(p, x + 6, x + w - 11, y + h - 2, 15, WOOD_DARK);
  p.box(x, y, w, h, v(WOOD_LIGHT, WOOD, WOOD_DARK), 5);
  gloss(p, x, y, w, 3, 5, 0.3);
  p.box(x + 5, y + 5, w - 10, h - 10, v("#4aa266", "#3f8f5a", "#357d4d"), 3);
  p.stroke(white(0.7), 1, (c) => {
    c.moveTo(x + w / 2, y + 6);
    c.lineTo(x + w / 2, y + h - 6);
    c.moveTo(x + w / 2 + 7, y + h / 2);
    c.arc(x + w / 2, y + h / 2, 7, 0, Math.PI * 2);
  });
  // Goals.
  p.box(x + 4, y + h / 2 - 7, 4, 14, "#1b1f27", 1.5);
  p.box(x + w - 8, y + h / 2 - 7, 4, 14, "#1b1f27", 1.5);
  // The rods, their men and handles are live (table-stations.ts).
};

/** A play mat with a little rounded road loop on it; the car drives it live. */
const rccar: Painter = (p, { x, y, w, h }) => {
  p.box(x, y, w, h, v("#e3dab6", "#d9cfa8", "#cfc398"), 8, 0.6);
  p.box(x + 8, y + 8, w - 16, h - 16, v("#737c88", "#666f7b"), 16);
  p.box(x + 18, y + 18, w - 36, h - 36, v("#e0d6ae", "#d6cba1"), 8);
  p.stroke(white(0.8), 1, (c) => c.roundRect(x + 13, y + 13, w - 26, h - 26, 11), [5, 5]);
  // Grass in the middle, and two toy blocks on the corners.
  p.ellipse(x + w / 2, y + h / 2, 10, 8, lit("#6cbf6a"));
  p.ellipse(x + w / 2 - 3, y + h / 2 - 3, 4, 3, white(0.25));
  p.box(x + 4, y + h - 10, 10, 6, lit("#d0473a"), 2);
  p.box(x + w - 14, y + 4, 10, 6, lit("#3c64b1"), 2);
};

const remote: Painter = (p, { x, y, w, h }) => {
  p.contact(x + w / 2, y + h, w * 0.6, 2, 0.3);
  p.box(x, y, w, h, v("#3a3a44", "#24242b"), 3);
  p.ellipse(x + 3, y + h / 2, 1.6, 1.6, "#e5533d");
  for (let i = 0; i < 3; i++) p.ellipse(x + 6.5 + i * 2.4, y + h / 2, 0.8, 0.8, "#9aa3ab");
  gloss(p, x, y, w, 1.6, 3, 0.25);
};

const piano: Painter = (p, { x, y, w, h }) => {
  foot(p, x + 10, y + h + 13, w - 20, 5, 0.32);
  // It stands on a crossed frame.
  for (const [a, b] of [
    [x + 22, x + w - 26],
    [x + w - 26, x + 22],
  ] as const)
    rod(p, a, y + h - 2, b, y + h + 13, 2.6, "#4d555c");
  p.box(x, y, w, h, v("#2b2b31", "#18181c"), 4);
  gloss(p, x, y, w, 2.5, 4, 0.18);
  // Panel: an LCD, two knobs and a speaker slot (the power LED breathes live).
  p.box(x + 6, y + 2.5, 14, 5, v("#2e6b55", "#3fb68b"), 1.5);
  p.ellipse(x + 26, y + 5, 2, 2, METAL);
  p.ellipse(x + 32, y + 5, 2, 2, METAL);
  p.box(x + w - 30, y + 3.5, 22, 3, dark(0.6), 1.5);
  // White keys.
  const keyTop = y + 10;
  const keyH = h - 13;
  p.box(x + 4, keyTop, w - 8, keyH, "#d9d6cc", 1.5);
  const keys = Math.floor((w - 8) / 8);
  for (let i = 0; i < keys; i++)
    p.box(x + 4.4 + i * 8, keyTop, 7.2, keyH - 0.5, v("#ffffff", "#f1eee6", "#dcd8cc"), [0, 0, 1.5, 1.5]);
  // Black keys: two then three per octave.
  for (let i = 0; i < keys - 1; i++) {
    const step = i % 7;
    if (step === 2 || step === 6) continue;
    p.box(x + 9.5 + i * 8, keyTop, 4.6, keyH * 0.6, v("#3a3a42", "#121216"), [0, 0, 1.2, 1.2]);
  }
};

/** A glass display case on a wooden plinth, a gold trophy and a ribbon inside. */
const vitrine: Painter = (p, o) => trophyCase(p, o);

/** A bookcase of albums: coloured spines on three shelves. */
const albumshelf: Painter = (p, o) => bookcase(p, o, WALNUT, 3, 5);

/** A wooden crate with a lid ajar and a card pack standing in it. */
const packbox: Painter = (p, o) => packCrate(p, o);

/** A tall filing cabinet with four drawers, handles and name slots. */
const cabinet: Painter = (p, o) => drawerCabinet(p, o, "#7f9ab5");

const jukebox: Painter = (p, { x, y, w, h }) => {
  foot(p, x + 2, y + h + 1, w - 4, 5, 0.34);
  p.shadow(x, y + 8, w, h - 8, 4);
  // An arched cabinet with chrome trim.
  p.shape({ x, y, w, h }, v("#c24f88", "#8a3156", "#5f1f3a"), (c) => {
    c.moveTo(x, y + h);
    c.lineTo(x, y + w / 2);
    c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    c.lineTo(x + w, y + h);
    c.closePath();
  });
  p.stroke("#e9edf0", 1.4, (c) => {
    c.moveTo(x + 3, y + h - 2);
    c.lineTo(x + 3, y + w / 2);
    c.arc(x + w / 2, y + w / 2, w / 2 - 3, Math.PI, 0);
    c.lineTo(x + w - 3, y + h - 2);
  });
  // The glowing window where the record shows (lit and animated live), and the selector strip.
  p.box(x + 7, y + 12, w - 14, 20, v("#ffe9a0", "#f2c94c", "#e09b2d"), [8, 8, 2, 2]);
  p.box(x + 6, y + 36, w - 12, 5, METAL, 1.5);
  // Speaker grille.
  p.box(x + 7, y + 44, w - 14, h - 50, v("#3e1424", "#2a0d18"), 3);
  p.stroke(dark(0.5), 0.7, (c) => {
    for (let gy = y + 47; gy < y + h - 8; gy += 2.6) {
      c.moveTo(x + 9, gy);
      c.lineTo(x + w - 9, gy);
    }
  });
  gloss(p, x + 4, y + 2, w - 8, 6, 8, 0.25);
};

/** A dartboard: twenty segments, the treble and double rings, the bull. */
const dartboard: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(w, h) / 2;
  wallShadow(p, x + 1, y + 1, w - 2, h - 2, 2.5);
  p.ellipse(cx, cy, r, r, v("#3a3a42", "#17171b"));
  const wedges = (from: number, to: number, even: boolean, colour: string) =>
    p.shape({ x: cx - to, y: cy - to, w: to * 2, h: to * 2 }, colour, (c) => {
      for (let i = even ? 0 : 1; i < 20; i += 2) {
        const a0 = ((i - 0.5) / 20) * Math.PI * 2 - Math.PI / 2;
        const a1 = ((i + 0.5) / 20) * Math.PI * 2 - Math.PI / 2;
        c.moveTo(cx + Math.cos(a0) * from, cy + Math.sin(a0) * from);
        c.arc(cx, cy, to, a0, a1);
        c.lineTo(cx + Math.cos(a1) * from, cy + Math.sin(a1) * from);
        c.closePath();
      }
    });
  const ro = r * 0.82;
  wedges(0, ro, true, "#efe6cf");
  wedges(0, ro, false, "#1e1e22");
  // Double and treble rings, red and green in turn.
  for (const [inner, outer] of [
    [ro * 0.9, ro],
    [ro * 0.52, ro * 0.6],
  ] as const) {
    wedges(inner, outer, true, "#c81e2c");
    wedges(inner, outer, false, "#2f9e6e");
  }
  p.ellipse(cx, cy, r * 0.12, r * 0.12, "#2f9e6e");
  p.ellipse(cx, cy, r * 0.06, r * 0.06, "#c81e2c");
  p.stroke("rgba(200,205,210,0.55)", 0.4, (c) => c.arc(cx, cy, ro, 0, Math.PI * 2));
  p.ellipse(cx - r * 0.3, cy - r * 0.45, r * 0.4, r * 0.18, white(0.08));
};

const photobooth: Painter = (p, { x, y, w, h }) => {
  // The studio corner (v2.40): a paper backdrop on a rail at the left, the booth cabinet at its side.
  // `drawPhotoBooth` (world-gadgets.ts) animates the curtain and the flash with the same split.
  const bw = Math.round(w * 0.62);
  foot(p, x + 2, y + h + 2, w - 4, 6, 0.34);
  p.shadow(x, y + 6, bw, h - 6, 4);
  p.box(x, y + 6, bw, h - 6, v("#e6e0d0", "#c9c1ac"), 3);
  p.box(x + 4, y + 10, bw - 8, h - 20, v("#fff6d8", "#e8dcb0"), 2);
  // The rail and two stands.
  p.box(x - 2, y + 3, bw + 4, 4, CHROME, 1.5);
  p.box(x + 2, y + 6, 3, h - 6, CHROME, 1);
  p.box(x + bw - 5, y + 6, 3, h - 6, CHROME, 1);
  // Floor marks where people stand: a taped strip along the front.
  p.box(x + 8, y + h - 8, bw - 16, 2, hz("#e0a800", "#f6c945", "#c99400"), 1);
  // The booth cabinet.
  const bx = x + bw + 8;
  const cw = w - bw - 8;
  p.shadow(bx, y, cw, h, 5);
  p.box(bx, y, cw, h, lit("#3c64b1", 0.07), 5);
  p.box(bx + 3, y + 2, cw - 6, 10, v("#ffe08a", "#f2c94c"), 3);
  p.box(bx + 8, y + 5, cw - 16, 3, dark(0.35), 1.5);
  const cur = cw * 0.62;
  p.box(bx + 6, y + 15, cur, h - 20, "#a0161f", 2);
  for (let i = 0; i < 5; i++)
    p.box(bx + 6 + (i * cur) / 5, y + 15, cur / 5, h - 20, hz("#b11a25", "#e0313d", "#a0161f"), 1.5);
  p.box(bx + 4, y + 14, cur + 4, 3, CHROME, 1.5);
  p.box(bx + cw * 0.72, y + 18, cw * 0.2, 14, v("#20262f", "#0f1318"), 2);
  p.ellipse(bx + cw * 0.82, y + 25, 3.2, 3.2, v("#5a6b80", "#1b2433"));
  p.ellipse(bx + cw * 0.81, y + 24, 1, 1, white(0.7));
  p.box(bx + cw * 0.72, y + 38, cw * 0.2, 28, v("#fbf8f1", "#e6e0d2"), 2);
  p.box(bx + cw * 0.74, y + 72, cw * 0.16, 3, dark(0.6), 1.5);
  gloss(p, bx, y, cw, 3, 5, 0.22);
};

// ---------------------------------------------------------------------------------------------
// Library, hallway, cafe
// ---------------------------------------------------------------------------------------------

const book: Painter = (p, { x, y, w, h }) => {
  // One red book sticking out of the shelf, a little crooked.
  p.shape({ x: x - 1, y, w: w + 2, h }, hz("#8a1520", "#d0473a", "#a01a26"), (c) => {
    c.moveTo(x, y + 1);
    c.lineTo(x + w + 0.5, y);
    c.lineTo(x + w, y + h);
    c.lineTo(x - 0.5, y + h);
    c.closePath();
  });
  p.box(x + 0.8, y + 3.5, w - 1.4, 1.6, "#f2d06b", 0.6);
  p.box(x + 0.8, y + h - 5, w - 1.4, 1.2, "#f2d06b", 0.6);
};

const globe: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  p.contact(cx, y + h, w * 0.5, 2.5, 0.32);
  p.ellipse(cx, y + h - 2, 5.5, 2.2, v(WOOD_LIGHT, WOOD_DARK));
  p.box(cx - 0.8, y + h - 9, 1.6, 7, WOOD_DARK, 0.8);
  // The meridian ring behind the ball (the ball turns live).
  p.stroke("#c9a227", 1.1, (c) => c.arc(cx, y + h / 2 - 3, 8.2, Math.PI * 0.6, Math.PI * 2.4));
};

const laptop: Painter = (p, o) => {
  const { x, y, w, h } = o;
  p.contact(x + w / 2, y + h, w * 0.6, 2.5, 0.32);
  if (facesAway(o)) return laptopBack(p, x, y, w, h);
  // Its screen is drawn live (laptop-draw.ts).
  openLaptop(p, x, y, w, h, null);
};

/** Its flag is drawn live. */
const mailbox: Painter = (p, o) => letterBox(p, o);

const inbox: Painter = (p, o) => {
  const { x, y, w, h } = o;
  p.contact(x + w / 2, y + h, w * 0.6, 2.5, 0.32);
  // Two stacked wire trays with paper in them.
  p.box(x, y + h - 6, w, 6, v(WOOD_LIGHT, WOOD_DARK), 1.5);
  p.box(x + 1.5, y + 2, w - 3, 4, v("#ffffff", "#eef3f8"), 0.8);
  p.box(x + 2, y + 5, w - 4, 3, v("#f8f5ee", "#e4ddd0"), 0.8);
  p.box(x, y + 8, w, h - 12, v("#a5b0bc", "#7d8894"), 1.5);
  // The slot they take their mail out of is on their side; from behind, two ribs hold the tray.
  if (facesAway(o)) for (const rx of [x + 3.4, x + w - 4.6]) p.box(rx, y + 9.4, 1.2, h - 14.4, dark(0.18), 0.5);
  else p.box(x + 2, y + 10, w - 4, 1.4, dark(0.4), 0.7);
  gloss(p, x, y + 8, w, 1.4, 1.5, 0.35);
};

const piggy: Painter = (p, { x, y, w, h }) => {
  p.contact(x + w / 2, y + h - 1, w * 0.55, 2.5, 0.32);
  const cx = x + w / 2 - 1;
  const cy = y + h / 2 + 1;
  // Legs, then the round body, an ear, the snout and an eye.
  for (const lx of [x + 4, x + 8, x + w - 9, x + w - 5]) p.box(lx, y + h - 5, 3, 4, "#e27fa0", 1.2);
  p.ellipse(cx, cy, w / 2 - 1, h / 2 - 2, v("#fbc3d0", "#f4a4b4", "#e2889d"));
  p.shape({ x: cx - 2, y: y + 1, w: 6, h: 5 }, "#e98aa5", (c) => {
    c.moveTo(cx - 1, y + 4);
    c.lineTo(cx + 2, y + 0.5);
    c.lineTo(cx + 4, y + 4.5);
    c.closePath();
  });
  p.ellipse(x + w - 2, cy, 2.4, 2.6, v("#f7b1c1", "#e27fa0"));
  p.ellipse(x + w - 2.4, cy - 0.6, 0.5, 0.5, "#a24a64");
  p.ellipse(x + w - 2.4, cy + 0.8, 0.5, 0.5, "#a24a64");
  p.ellipse(cx + 4, cy - 2, 0.8, 0.8, INK);
  p.box(cx - 3, y + 2.5, 6, 1.4, dark(0.6), 0.7);
  p.ellipse(cx - 2, cy - 3, 3, 1.6, white(0.4));
  // A curly tail.
  p.stroke("#e27fa0", 0.8, (c) => {
    c.moveTo(x + 1, cy);
    c.quadraticCurveTo(x - 1.5, cy - 2, x + 0.5, cy - 3);
  });
};

const fishtank: Painter = (p, { x, y, w, h }) => {
  // Only its shadow: the tank, its stand and the fish are drawn live (aquarium.ts, the same art as the aquariums).
  foot(p, x - 2, y + h + 2, w + 4, 5, 0.34);
};

/** The month and the date are drawn live. */
const wallcalendar: Painter = (p, o) => tearCalendar(p, o);

const planes: Painter = (p, { x, y, w, h }) => {
  p.contact(x + w / 2, y + h, w * 0.6, 2.5, 0.28);
  p.box(x + 1, y + 2, w - 1, h - 2, v("#efebe2", "#dcd6c8"), 1.5);
  p.box(x, y + 1, w - 1, h - 2, v("#ffffff", "#f1eee6"), 1.5);
  // A folded plane resting on the stack.
  p.shape({ x: x + 3, y: y + 2, w: w - 6, h: h - 4 }, v("#ffffff", "#e3e8ee"), (c) => {
    c.moveTo(x + w - 3, y + h / 2);
    c.lineTo(x + 3, y + 2.5);
    c.lineTo(x + 7, y + h / 2);
    c.lineTo(x + 3, y + h - 2.5);
    c.closePath();
  });
  p.stroke("rgba(120,130,140,0.5)", 0.5, (c) => {
    c.moveTo(x + w - 3, y + h / 2);
    c.lineTo(x + 7, y + h / 2);
  });
};

// ---------------------------------------------------------------------------------------------
// Garden
// ---------------------------------------------------------------------------------------------

const planter: Painter = (p, { x, y, w, h }) => {
  const top = y + h * 0.35;
  foot(p, x, y + h + 1, w, 5, 0.32);
  p.box(x, top, w, h - (top - y), v(WOOD_LIGHT, WOOD, WOOD_DARK), 3, 2);
  // Planks and the rim.
  p.stroke("rgba(90,50,20,0.35)", 0.8, (c) => {
    for (let px = x + 24; px < x + w; px += 24) {
      c.moveTo(px, top + 4);
      c.lineTo(px, y + h - 1);
    }
  });
  p.box(x - 1.5, top - 1, w + 3, 5, v("#dcb084", WOOD_LIGHT), 2);
  p.box(x + 4, top + 4, w - 8, 6, v("#3e2716", "#5b3a22"), 2);
  gloss(p, x - 1.5, top - 1, w + 3, 1.5, 2, 0.4);
};

const pondfeed: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  p.contact(cx, y + h, 6, 2.5, 0.3);
  p.box(cx - 2, y + 10, 4, h - 10, hz(WOOD_DARK, WOOD_LIGHT, WOOD_DARK), 1.5);
  p.box(x, y, w, 12, v("#f6cf4a", "#e9b824", "#c9971a"), 3, 2);
  p.box(x + 3, y + 3, w - 6, 3, v("#5b3a22", "#7a5434"), 1.5);
  gloss(p, x, y, w, 1.6, 3, 0.4);
};

const feeder: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  p.contact(cx, y + h, 8, 3, 0.32);
  p.box(cx - 2, y + 18, 4, h - 18, hz(WOOD_DARK, WOOD_LIGHT, WOOD_DARK), 1.5);
  // A little house: pitched roof, open front with seed, a perch.
  p.box(x + 1, y + 9, w - 2, 11, v(WOOD_LIGHT, WOOD), 2);
  p.box(x + 4, y + 11, w - 8, 6, v("#3e2716", "#5b3a22"), 1.5);
  p.ellipse(cx, y + 15.5, w / 2 - 5, 1.6, "#d9b26a");
  p.shape({ x: x - 4, y: y + 1, w: w + 8, h: 10 }, v("#d0473a", "#a8302a"), (c) => {
    c.moveTo(x - 4, y + 10);
    c.lineTo(cx, y + 1);
    c.lineTo(x + w + 4, y + 10);
    c.closePath();
  });
  p.box(x - 4, y + 19.5, w + 8, 3, v(WOOD_LIGHT, WOOD_DARK), 1.5);
};

const gnome: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  p.contact(cx, y + h, w * 0.55, 2.5, 0.34);
  // Boots, a round blue body, a big white beard, a face and the tall red hat.
  p.ellipse(cx - 3, y + h - 1.5, 2.6, 1.6, "#3b2a1f");
  p.ellipse(cx + 3, y + h - 1.5, 2.6, 1.6, "#3b2a1f");
  p.box(x + 2, y + 10, w - 4, h - 12, v("#4b9dd6", "#2e86c1", "#226aa0"), [5, 5, 3, 3]);
  p.box(x + 2, y + h - 7, w - 4, 2, "#5b3a22", 1);
  p.shape({ x: x + 3, y: y + 8, w: w - 6, h: 9 }, v("#ffffff", "#e9e6df"), (c) => {
    c.moveTo(x + 3, y + 9);
    c.quadraticCurveTo(cx, y + 20, x + w - 3, y + 9);
    c.closePath();
  });
  p.ellipse(cx, y + 8, 3.6, 2.8, v("#f6d6b4", "#e8b98e"));
  p.ellipse(cx, y + 8.8, 1.2, 1, "#e58f7a");
  p.shape({ x: x + 2, y: y - 6, w: w - 4, h: 13 }, v("#e0473f", "#c0392b", "#9e2a20"), (c) => {
    c.moveTo(x + 2.5, y + 7);
    c.quadraticCurveTo(cx - 1, y - 2, cx + 1, y - 6);
    c.quadraticCurveTo(cx + 3, y + 1, x + w - 2.5, y + 7);
    c.closePath();
  });
  p.ellipse(cx - 2, y + 2, 1.2, 2, white(0.25));
};

const vane: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  p.contact(cx, y + h, 8, 3, 0.32);
  p.box(cx - 5, y + h - 6, 10, 6, v("#7d868e", "#4d555c"), 2);
  p.box(cx - 1.3, y + 12, 2.6, h - 16, hz("#4d555c", "#a9b1b8", "#4d555c"), 1.3);
  // The compass cross under the arrow (the letters and the arrow are live).
  p.box(cx - 9, y + 13, 18, 1.4, "#4d555c", 0.7);
  p.ellipse(cx, y + 14, 2, 2, "#c9a227");
};

/** The office fern: a tall plant like the others, so its leaves sway with theirs (world-ambient.ts). */
const fern: Painter = (p, { x, y, w, h }) => bigPlant(p, x + w / 2, y + h - 24);

// ---------------------------------------------------------------------------------------------
// Desk gadgets (16 × 18 units on the office desks)
// ---------------------------------------------------------------------------------------------

/** The desk fan's foot and stem; its head, cage and blades are drawn live. */
const fan: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  p.contact(cx, y + h - 1, w * 0.5, 2.2, 0.32);
  p.ellipse(cx, y + h - 2.4, w * 0.38, 2.2, v("#e9edf0", "#9aa3ab"));
  p.box(cx - 1, y + h * 0.42, 2, h * 0.5, hz("#7d868e", "#d5dadd", "#7d868e"), 1);
};

const lavalamp: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  p.contact(cx, y + h, w * 0.4, 2, 0.32);
  // The base cone and the cap; the glass, the wax and its glow are live.
  p.shape({ x: cx - 4.5, y: y + h - 6, w: 9, h: 6 }, hz("#6c4a7a", "#c8a6d6", "#4f3460"), (c) => {
    c.moveTo(cx - 2.6, y + h - 6);
    c.lineTo(cx + 2.6, y + h - 6);
    c.lineTo(cx + 4.5, y + h);
    c.lineTo(cx - 4.5, y + h);
    c.closePath();
  });
  p.box(cx - 1.8, y, 3.6, 2.4, hz("#6c4a7a", "#c8a6d6", "#4f3460"), 1);
};

const newton: Painter = (p, { x, y, w, h }) => {
  p.contact(x + w / 2, y + h, w * 0.55, 2, 0.32);
  p.box(x, y + h - 3, w, 3, v(WOOD_LIGHT, WOOD_DARK), 1.2);
  // Two chrome arches the strings hang from.
  p.stroke("#c4cad0", 0.9, (c) => {
    c.moveTo(x + 1.5, y + h - 3);
    c.lineTo(x + 1.5, y + 1.5);
    c.quadraticCurveTo(x + 1.5, y + 0.5, x + 2.5, y + 0.5);
    c.lineTo(x + w - 2.5, y + 0.5);
    c.quadraticCurveTo(x + w - 1.5, y + 0.5, x + w - 1.5, y + 1.5);
    c.lineTo(x + w - 1.5, y + h - 3);
  });
};

const spinner: Painter = (p, { x, y, w, h }) => p.contact(x + w / 2, y + h / 2 + 2, 6, 3, 0.22);

const calendar: Painter = (p, o) => {
  const { x, y, w, h } = o;
  p.contact(x + w / 2, y + h, w * 0.55, 2, 0.3);
  if (facesAway(o)) {
    // From behind: the card of the stand, the flap that props it up, the rings over the top.
    p.box(x, y + 2, w, h - 3, celShade("#cfc3a8", 0.14), 1.5);
    p.box(x, y + 2, w - 1.4, h - 4.2, "#d8cdb4", 1.5);
    p.shape({ x: x + 3, y: y + 6, w: w - 6, h: h - 7 }, celShade("#c4b797", 0.12), (c) => {
      c.moveTo(x + 4.4, y + 6);
      c.lineTo(x + w - 4.4, y + 6);
      c.lineTo(x + w - 2.8, y + h - 0.6);
      c.lineTo(x + 2.8, y + h - 0.6);
      c.closePath();
    });
    p.rect(x + 4.4, y + 6, w - 8.8, 0.7, "rgba(90,70,40,0.35)");
    for (let rx = x + 3; rx < x + w - 2; rx += 3.2) p.box(rx, y + 0.6, 1, 3, METAL, 0.5);
    return;
  }
  // A tent calendar: the stand behind, the page with its red band and rings.
  p.box(x + 1, y + 3, w - 2, h - 3, "#c9c2b4", 1.5);
  p.box(x, y + 2, w, h - 3, v("#ffffff", "#f4f1ea", "#e6e0d2"), 1.5);
  p.box(x, y + 2, w, 4.5, v("#e0473f", "#c81e2c"), [1.5, 1.5, 0, 0]);
  for (let rx = x + 3; rx < x + w - 2; rx += 3.2) p.box(rx, y + 0.6, 1, 3, METAL, 0.5);
};

const snowglobe: Painter = (p, { x, y, w, h }) => {
  const cx = x + w / 2;
  const cy = y + (h - 5) / 2 + 0.5;
  const r = Math.min(w / 2 - 1, (h - 5) / 2);
  p.contact(cx, y + h, w * 0.5, 2, 0.32);
  p.box(x + 1.5, y + h - 5, w - 3, 5, v(WOOD_LIGHT, WOOD, WOOD_DARK), [1, 1, 2, 2]);
  p.ellipse(cx, cy, r, r, v("#e9f5fc", "#c8e4f4", "#a9d2ea"));
  // The scene inside: a snow mound and a little tree (the flakes are live).
  p.ellipse(cx, cy + r * 0.65, r * 0.85, r * 0.35, "#ffffff");
  p.shape({ x: cx - 2.4, y: cy - r * 0.45, w: 4.8, h: r }, v("#4fa66b", "#2f7d4a"), (c) => {
    c.moveTo(cx, cy - r * 0.5);
    c.lineTo(cx + 2.4, cy + r * 0.45);
    c.lineTo(cx - 2.4, cy + r * 0.45);
    c.closePath();
  });
  p.ellipse(cx - r * 0.35, cy - r * 0.4, r * 0.3, r * 0.18, white(0.55));
};

const radio: Painter = (p, o) => {
  const { x, y, w, h } = o;
  p.contact(x + w / 2, y + h, w * 0.55, 2, 0.32);
  if (facesAway(o)) {
    // From behind: the aerial on the other side, a pressed back board with slots, the battery lid, the cable.
    p.stroke("#9aa3ab", 0.6, (c) => {
      c.moveTo(x + 3, y + 4.5);
      c.lineTo(x + 1, y);
    });
    p.box(x, y + 4, w, h - 4, v("#c48a5c", "#a86f44", "#8a5733"), 3);
    p.box(x + 1.5, y + 5.6, w - 3, h - 7.2, "#7a5a44", 1.8);
    for (let i = 0; i < 4; i++) p.box(x + 3, y + 7 + i * 1.3, w * 0.42, 0.6, dark(0.45), 0.3);
    p.box(x + w * 0.58, y + 9.6, w * 0.28, 4.2, "#8c6a52", 0.6);
    p.ellipse(x + w * 0.72, y + 7.6, 0.8, 0.8, dark(0.5));
    gloss(p, x, y + 4, w, 1.4, 3, 0.3);
    return;
  }
  p.stroke("#9aa3ab", 0.6, (c) => {
    c.moveTo(x + w - 3, y + 4.5);
    c.lineTo(x + w - 1, y);
  });
  p.box(x, y + 4, w, h - 4, v("#c48a5c", "#a86f44", "#8a5733"), 3);
  // Speaker cloth with a few dots, the tuning dial window and a knob.
  p.box(x + 1.8, y + 6, w * 0.46, h - 8, v("#6b5444", "#4e3c30"), 2);
  for (let i = 0; i < 6; i++) p.ellipse(x + 3.5 + (i % 2) * 3, y + 8.5 + Math.floor(i / 2) * 2.8, 0.5, 0.5, dark(0.5));
  p.box(x + w * 0.58, y + 6.5, w * 0.34, 3.2, v("#fff3c4", "#f2d06b"), 1);
  p.ellipse(x + w * 0.75, y + h - 4, 1.8, 1.8, METAL);
  gloss(p, x, y + 4, w, 1.4, 3, 0.3);
};

const miniplant: Painter = (p, { x, y, w, h }) => {
  p.contact(x + w / 2, y + h, w * 0.45, 2, 0.3);
  p.shape({ x: x + 3, y: y + h - 7, w: w - 6, h: 7 }, hz("#b0584f", "#e08a7e", "#a24f46"), (c) => {
    c.moveTo(x + 3, y + h - 7);
    c.lineTo(x + w - 3, y + h - 7);
    c.lineTo(x + w - 4.5, y + h);
    c.lineTo(x + 4.5, y + h);
    c.closePath();
  });
  p.box(x + 2.5, y + h - 8, w - 5, 2.2, v("#e8998d", "#c8665c"), 1);
  p.ellipse(x + w / 2, y + h - 7.4, w / 2 - 4, 0.8, "#3a2618");
};

// ---------------------------------------------------------------------------------------------
// Screens: the TVs, the office's security wall, the drawing board
// ---------------------------------------------------------------------------------------------

/** A slim wall TV; the picture (watch-draw.ts) fills the glass 5 units in. */
const tv: Painter = (p, o) => wallScreen(p, o, 5);

/**
 * The office's security wall, after the real control room: a two-by-two video wall of big panels
 * (24 camera tiles in all, drawn live by world-fx.ts `drawMonitorBank`), a small monitor each side,
 * and the operators' desk under it with two keyboards and a little screen.
 */
export const MONITOR_WALL = {
  /** The video wall's area inside the object, as shares of its box. */
  wall: { x: 0.12, y: 0, w: 0.76, h: 0.62 },
  cols: 2,
  rows: 2,
  /** Camera tiles per panel, across and down. */
  tiles: { x: 3, y: 2 },
} as const;

/** Where panel `i` (0..3) of the monitor wall is, in room units. */
export function monitorPanel(o: Pick<RoomObject, "x" | "y" | "w" | "h">, i: number) {
  const m = MONITOR_WALL.wall;
  const wx = o.x + o.w * m.x;
  const wy = o.y + o.h * m.y;
  const pw = (o.w * m.w) / MONITOR_WALL.cols;
  const ph = (o.h * m.h) / MONITOR_WALL.rows;
  const col = i % MONITOR_WALL.cols;
  const row = Math.floor(i / MONITOR_WALL.cols);
  return { x: wx + col * pw + 1, y: wy + row * ph + 1, w: pw - 2, h: ph - 2 };
}

const cctvWall: Painter = (p, o) => {
  const { x, y, w, h } = o;
  const m = MONITOR_WALL.wall;
  // The panels on their mount; what they show is live.
  const [wx, ww, wh] = [x + w * m.x, w * m.w, h * m.h];
  p.box(wx + ww * 0.24, y + wh - 2, 6, h * 0.12, "#2b3038", 1);
  p.box(wx + ww * 0.72, y + wh - 2, 6, h * 0.12, "#2b3038", 1);
  p.shadow(wx, y, ww, wh, 6);
  p.box(wx - 3, y - 3, ww + 6, wh + 6, celShade("#3a414b", 0.36), 2.4);
  p.box(wx - 3, y - 3, ww + 4.4, wh + 4.4, "#3a414b", 2.4);
  p.rect(wx, y - 2.4, ww - 2, 0.9, EDGE);
  for (let i = 0; i < 4; i++) {
    const panel = monitorPanel(o, i);
    p.box(panel.x, panel.y, panel.w, panel.h, "#1c232b", 0.6);
  }
  // A small monitor on an arm each side.
  const mw = w * m.x - 3;
  for (const sx of [x + 1, x + w - w * m.x + 2]) {
    p.box(sx - 0.8, y + 9, mw + 1.6, 15, celShade("#3a414b", 0.36), 1.4);
    p.box(sx - 0.8, y + 9, mw + 0.6, 14, "#3a414b", 1.4);
    p.box(sx + 1, y + 11, mw - 2, 10, "#24323a", 0.6);
  }
  // The operators' desk: a grey top on a panelled front, two keyboards, a phone and a small screen.
  const dy = y + h * 0.68;
  const grey = "#8b96a2";
  p.shadow(x, dy, w, y + h - dy, 7);
  p.contact(x + w / 2, y + h + 1, w * 0.52, 5, 0.34);
  p.box(x + 4, y + h - 3, w - 8, 3, "#24272c", 1);
  p.box(x, dy + 15, w, y + h - dy - 17, celShade(grey, 0.34), [0, 0, 2.4, 2.4]);
  for (let i = 0; i < 3; i++) {
    const px = x + 4 + (i * (w - 8)) / 3;
    p.box(px, dy + 20, (w - 8) / 3 - 2, y + h - dy - 25, celShade(grey, 0.22), 1.2);
    p.box(px + (w - 8) / 6 - 7, dy + 23, 12, 1.8, "#c3cad1", 0.9);
  }
  slab(p, x - 2, dy - 3, w + 4, 17, 3, grey, 2.6);
  keyboard(p, x + w * 0.14, dy + 5, w * 0.24, 6.4, "#e2e7eb");
  mouse(p, x + w * 0.42, dy + 8.6, "#e2e7eb");
  keyboard(p, x + w * 0.62, dy + 5, w * 0.24, 6.4, "#e2e7eb");
  mouse(p, x + w * 0.9, dy + 8.6, "#e2e7eb");
  flatPanel(p, x + w / 2 - 10, dy - 11, 21, 12.4, "chart", 3);
  p.box(x + w / 2 - 5, dy + 2.4, 11, 2.4, "#2b3038", 1.2);
};

/** The hallway camera's wall bracket (the camera itself turns live). */
const cctv: Painter = (p, { x, y, w }) => {
  p.box(x + w / 2 - 4, y - 1, 8, 4, METAL, 1.5);
  p.box(x + w / 2 - 1.5, y + 1, 3, 6, hz("#4d555c", "#9aa3ab", "#4d555c"), 1);
};

/** The training room's drawing board; the strokes on its sheet are live (doodle-board.ts). */
const drawing: Painter = (p, { x, y, w, h }) => {
  whiteboard(p, { x, y, w, h: h + 1 }, false);
};

const PAINTERS: Record<string, Painter> = {
  // v2.35: the lobby's reception desk and directory, the gym's machines, the meeting room's screens.
  reception: receptionDesk,
  // The shop, the "Go to" screens and the wall pieces for Plaza's pages (prop-access.ts).
  ...ACCESS_ART,
  directory: (p, o) => directorySheet(p, o),
  ...UPSTAIRS_THINGS,
  // The server room's racks and the archive's shelving rails (room-art-annex.ts).
  ...ANNEX_THINGS,
  // The musholla's mihrab, shelf, jadwal board and taps (room-art-musholla.ts).
  ...MUSHOLLA_ART,
  // The hall's painting: the mill at first light; its hidden line is live.
  painting: (p, o) => millPicture(p, o),
  // Clocks: the face and digits are drawn live, crisp at any zoom; the wall gets a shadow and a housing.
  analog: (p, o) => p.ellipse(o.x + o.w / 2 + 1.5, o.y + o.h / 2 + 2.5, o.w / 2, o.h / 2, "rgba(24,14,30,0.18)"),
  digital: (p, o) => {
    ledHousing(p, o);
  },
  lights: lightPlate,
  blinds: windowFrame,
  fan,
  tv,
  treadmill,
  punchbag,
  yoga,
  pullup,
  pingpong,
  foosball,
  cctv,
  "cctv-wall": cctvWall,
  drawing,
  jukebox,
  vitrine,
  albumshelf,
  packbox,
  cabinet,
  dartboard,
  photobooth,
  rccar,
  remote,
  piano,
  book,
  globe,
  laptop,
  mailbox,
  inbox,
  piggy,
  fishtank,
  planter,
  pondfeed,
  feeder,
  gnome,
  vane,
  fern,
  lavalamp,
  newton,
  spinner,
  calendar,
  wallcalendar,
  snowglobe,
  radio,
  miniplant,
  planes,
  // Pipo moves, so nothing of him is in the painted room (mascots.ts).
  "mascot-pipo": () => {},
  // Shoe racks and mirrors (room-art-wardrobe.ts).
  ...WARDROBE_ART,
  // The restrooms (room-art-restroom.ts); doors, water and air are live (world-restroom.ts).
  ...RESTROOM_ART,
  // Desk phones (room-art-phone.ts); the handset and the ring are live (world-phone.tsx).
  ...PHONE_ART,
  // Sticky note pads (room-art-stickies.ts); the top sheet curls live (world-stickies.tsx).
  ...STICKY_ART,
  // Paper stacks (room-art-paper.ts); the top sheet and its scribble are live (world-paper.tsx).
  ...PAPER_ART,
  // The office kit (room-art-office-kit.ts); pumps, doors, lids, pages and drawers are live (world-office-kit.ts).
  ...OFFICE_KIT_ART,
  // Mini golf (minigolf-draw.ts): the putter rack paints the whole course with it.
  minigolf: paintMinigolf,
  golfcard: paintGolfBoard,
  // Painted by the room's own decor, or entirely live.
  arcade: () => {},
  fridge: () => {},
  // The dumbbell rack is the gym's decor too (room-art-upstairs.ts); two pairs on it are live.
  dumbbells: () => {},
  // The gym's locker row is painted by the gym's decor (room-art-upstairs.ts).
  locker: () => {},
  tips: (p, o) => tipBoard(p, o),
  duck: () => {},
  rubik: (p, o) => p.contact(o.x + o.w / 2, o.y + o.h - 1, o.w * 0.55, 2.5, 0.3),
};

/** A small gadget that stands on a desk or table: painted after the furniture so it sits on top. */
export const onFurniture = (o: Pick<RoomObject, "kind" | "w" | "h">): boolean =>
  (o.kind === "prop" || o.kind === "toggle") && o.w <= 24 && o.h <= 24;

/** Paints an object's still art. True when it knew the object. */
export function paintThing(p: Paint, object: RoomObject): boolean {
  const painter = (object.bind ? PAINTERS[object.bind] : undefined) ?? PAINTERS[object.kind];
  if (!painter) return false;
  painter(p, object);
  return true;
}

/** Binds with still art, for tests. */
export const THING_ART = Object.keys(PAINTERS);
