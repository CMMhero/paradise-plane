import { celShade } from "./cel";
import { EDGE, rod, under } from "./prop-kit";
import { rgba, shade, type Box, type Paint, type PathPen, type Radius } from "./room-art-kit";

/**
 * How every vehicle in the building is drawn: company trucks, van and pickup, cars, scooters, the
 * forklift. Side on, front to the right, wheels on the ground at y = 0 under the middle of its length
 * (x = 0), in the furniture's cel look: flat fills, the shading laid on in hard steps, light from the
 * upper left.
 *
 * Painted once: into the room layer for what never moves (`placed` puts it there), into sprites for
 * what does (vehicles-draw.ts). A vehicle comes in three parts so its wheels can turn and its body
 * can dip on its springs: what is behind the wheels, the wheels, and the body over them, its arches
 * cut out. Lettering is not mirrored with the vehicle, so it is a part of its own there (`BRANDS`).
 */

const TYRE = "#1c1d21";
const BLACK = "#24272d";
const TRIM = "#343941";
const STEEL = "#c6cdd4";
export const PARADISE_RED = "#ed1c24";

type Pt = readonly [number, number];
type Trace = (c: PathPen) => void;

/** `p` with its origin moved to (`ox`, `oy`) and everything `k` times as large. */
export function placed(p: Paint, ox: number, oy: number, k = 1): Paint {
  const X = (x: number) => ox + x * k;
  const Y = (y: number) => oy + y * k;
  const R = (r?: Radius): Radius | undefined =>
    r === undefined || typeof r === "number"
      ? r === undefined
        ? undefined
        : r * k
      : [r[0] * k, r[1] * k, r[2] * k, r[3] * k];
  const box = (b: Box): Box => ({ x: X(b.x), y: Y(b.y), w: b.w * k, h: b.h * k });
  const pen =
    (draw: Trace): Trace =>
    (c) =>
      draw({
        moveTo: (x, y) => c.moveTo(X(x), Y(y)),
        lineTo: (x, y) => c.lineTo(X(x), Y(y)),
        quadraticCurveTo: (a, b, x, y) => c.quadraticCurveTo(X(a), Y(b), X(x), Y(y)),
        bezierCurveTo: (a, b, d, e, x, y) => c.bezierCurveTo(X(a), Y(b), X(d), Y(e), X(x), Y(y)),
        arc: (x, y, r, a, b, back) => c.arc(X(x), Y(y), r * k, a, b, back),
        ellipse: (x, y, rx, ry, turn, a, b, back) => c.ellipse(X(x), Y(y), rx * k, ry * k, turn, a, b, back),
        closePath: () => c.closePath(),
        rect: (x, y, w, h) => c.rect(X(x), Y(y), w * k, h * k),
        roundRect: (x, y, w, h, r) => c.roundRect(X(x), Y(y), w * k, h * k, typeof r === "number" ? r * k : r),
      });
  return Object.assign(((x, y, w, h, fill) => p(X(x), Y(y), w * k, h * k, fill)) as Paint, {
    rect: (x, y, w, h, fill) => p.rect(X(x), Y(y), w * k, h * k, fill),
    box: (x, y, w, h, fill, r, lift) => p.box(X(x), Y(y), w * k, h * k, fill, R(r), lift && lift * k),
    ellipse: (x, y, rx, ry, fill, lift) => p.ellipse(X(x), Y(y), rx * k, ry * k, fill, lift && lift * k),
    shape: (b, fill, draw, lift) => p.shape(box(b), fill, pen(draw), lift && lift * k),
    stroke: (colour, width, draw, dash) =>
      p.stroke(
        colour,
        width * k,
        pen(draw),
        dash?.map((d) => d * k),
      ),
    contact: (x, y, rx, ry, a) => p.contact(X(x), Y(y), rx * k, ry * k, a),
    shadow: (x, y, w, h, lift) => p.shadow(X(x), Y(y), w * k, h * k, lift && lift * k),
    glow: (x, y, r, colour, a, squash) => p.glow(X(x), Y(y), r * k, colour, a, squash),
    clip: (draw, body) => p.clip(pen(draw), body),
    rich: p.rich,
    scale: p.scale * k,
    light: p.light,
    lampsOn: p.lampsOn,
  } satisfies Partial<Paint>);
}

// ---------------------------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------------------------

const boxOf = (x0: number, y0: number, x1: number, y1: number): Box => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
const poly =
  (...pts: Pt[]): Trace =>
  (c) => {
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  };

/** Room round a tyre in its arch. */
const ARCH = 3.4;
/** The body's lower edge from the front to the back at height `y`, up and round each wheel. */
function sill(c: PathPen, y: number, wheels: readonly number[], r: number, gap = ARCH) {
  const R = r + gap;
  const a = Math.asin(Math.max(-1, Math.min(1, (y + r) / R)));
  for (const x of [...wheels].sort((p, q) => q - p)) {
    c.lineTo(x + Math.cos(a) * R, y);
    c.arc(x, -r, R, a, Math.PI - a, true);
  }
}
/** The dark well behind a wheel and the lip round it. */
function wells(p: Paint, y: number, wheels: readonly number[], r: number) {
  for (const x of wheels) p.box(x - r - 6, y - r * 1.9, r * 2 + 12, r * 1.9 + 4, "#131418", 4);
}
function archLips(p: Paint, wheels: readonly number[], r: number, colour: string, width = 1.6) {
  const a = 0.16;
  for (const x of wheels)
    p.stroke(colour, width, (c) => c.arc(x, -r, r + ARCH + width * 0.4, Math.PI + a, Math.PI * 2 - a));
}

/** Glass in a frame: dark inside, the sky lying across its upper part, one clean glint. */
function pane(p: Paint, box: Box, trace: Trace, seats: readonly number[] = []) {
  p.shape(box, "#2c3a47", trace);
  p.clip(trace, () => {
    for (const x of seats) p.box(x - 4, box.y + box.h * 0.36, 8, box.h, "#1e2831", 3);
    const { x, y, w, h } = box;
    p.shape(box, "#7fa9c2", poly([x - 4, y - 2], [x + w + 4, y - 2], [x + w + 4, y + h * 0.3], [x - 4, y + h * 0.5]));
    p.shape(
      box,
      "rgba(255,255,255,0.55)",
      poly([x + w * 0.56, y - 1], [x + w * 0.7, y - 1], [x + w * 0.46, y + h + 1], [x + w * 0.32, y + h + 1]),
    );
    p.shape(
      box,
      "rgba(255,255,255,0.32)",
      poly([x + w * 0.76, y - 1], [x + w * 0.8, y - 1], [x + w * 0.56, y + h + 1], [x + w * 0.52, y + h + 1]),
    );
  });
}

const seam = (p: Paint, colour: string, draw: Trace, width = 0.9) =>
  p.stroke(rgba(shade(colour, -0.42), 0.6), width, draw);

function handle(p: Paint, x: number, y: number, w = 8) {
  p.box(x, y + 0.8, w, 2.6, "rgba(20,16,30,0.35)", 1.3);
  p.box(x, y, w, 2.4, STEEL, 1.2);
  p.rect(x + 1, y + 0.3, w - 2, 0.7, "#f6f8fa");
}

/** A door mirror on its arm. */
function mirror(p: Paint, x: number, y: number, colour = BLACK, s = 1) {
  p.stroke(BLACK, 1.8 * s, (c) => {
    c.moveTo(x - 3 * s, y + 6 * s);
    c.lineTo(x, y + 3 * s);
  });
  p.box(x - 2 * s, y - 3 * s, 6.4 * s, 7.6 * s, celShade(colour, 0.3), 2.2 * s);
  p.box(x - 2 * s, y - 3 * s, 5 * s, 6.4 * s, colour, 2 * s);
}

/** A headlamp unit: a dark housing with its lens; the light itself is drawn when it is on. */
function headlamp(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, "#4a525c", h * 0.4);
  p.box(x + w * 0.16, y + h * 0.14, w * 0.8, h * 0.66, "#f4f1e4", h * 0.34);
  p.rect(x + w * 0.3, y + h * 0.22, w * 0.42, h * 0.16, "#ffffff");
}
function tailLamp(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, "#7e1418", Math.min(w, h) * 0.35);
  p.box(x, y, w * 0.74, h * 0.88, "#c9242b", Math.min(w, h) * 0.35);
  p.box(x + w * 0.12, y + h * 0.7, w * 0.56, h * 0.18, "#f7ead9", 0.6);
}
/** A plate seen at a slant on the bumper's corner. */
function plate(p: Paint, x: number, y: number, w = 5, h = 6) {
  p.box(x, y, w, h, "#14161a", 0.8);
  p.box(x + 0.7, y + 0.8, w - 1.4, h - 1.6, "#f3f4f2", 0.5);
  p.rect(x + 1.2, y + h * 0.42, w - 2.4, 0.9, "#14161a");
}

/** A body panel: its colour, the shaded lower side, the light along its shoulder, all inside its outline. */
function panelled(p: Paint, box: Box, colour: string, outline: Trace, shoulder: number, low: number) {
  p.shape(box, colour, outline);
  p.clip(outline, () => {
    const { x, w } = box;
    const foot = box.y + box.h + 6;
    p.rect(x - 2, low, w + 4, foot - low, celShade(colour, 0.2));
    p.rect(x - 2, low + (foot - low) * 0.55, w + 4, foot, celShade(colour, 0.34));
    p.rect(x - 2, shoulder, w + 4, 1.8, shade(colour, 0.1));
    p.rect(x - 2, shoulder + 1.8, w + 4, 1, rgba(shade(colour, -0.3), 0.22));
  });
}

export type WheelLook = "alloy" | "aero" | "truck" | "pickup" | "scooter" | "fork";

/** The tyre, which looks the same however far it has turned: sidewall, tread shoulder, the shade of the arch. */
export function paintTyre(p: Paint, r: number, look: WheelLook) {
  p.ellipse(0, 0, r, r, TYRE);
  p.stroke("#33363c", r * 0.07, (c) => c.arc(0, 0, r * 0.86, 0, Math.PI * 2));
  if (look !== "scooter")
    p.stroke("#0b0c0f", r * 0.07, (c) => {
      const n = look === "alloy" || look === "aero" ? 24 : 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        c.moveTo(Math.cos(a) * r * 0.91, Math.sin(a) * r * 0.91);
        c.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      }
    });
  p.stroke("rgba(255,255,255,0.2)", r * 0.06, (c) => c.arc(0, 0, r * 0.93, Math.PI * 1.08, Math.PI * 1.44));
}

/** The rim, turned about its middle as the wheel rolls. */
export function paintRim(p: Paint, r: number, look: WheelLook) {
  const spokes = (n: number, inner: number, outer: number, width: number, colour: string) =>
    p.stroke(colour, width, (c) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        c.moveTo(Math.cos(a) * r * inner, Math.sin(a) * r * inner);
        c.lineTo(Math.cos(a) * r * outer, Math.sin(a) * r * outer);
      }
    });
  if (look === "truck" || look === "fork") {
    // A pressed steel rim: deep dish, hand holes, a ring of nuts round the hub.
    const face = look === "fork" ? "#e8ecef" : "#d4dae0";
    p.ellipse(0, 0, r * 0.66, r * 0.66, "#7d8791");
    p.ellipse(0, 0, r * 0.61, r * 0.61, face);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      p.ellipse(Math.cos(a) * r * 0.43, Math.sin(a) * r * 0.43, r * 0.09, r * 0.09, "#3b424a");
    }
    p.ellipse(0, 0, r * 0.28, r * 0.28, "#9aa4ad");
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      p.ellipse(Math.cos(a) * r * 0.21, Math.sin(a) * r * 0.21, r * 0.045, r * 0.045, "#4b535c");
    }
    p.ellipse(0, 0, r * 0.12, r * 0.12, "#5d666f");
    return;
  }
  p.ellipse(0, 0, r * 0.7, r * 0.7, "#3a4048");
  p.ellipse(0, 0, r * 0.5, r * 0.5, "#8b949d");
  if (look === "aero") {
    // An electric car's covered wheel: a disc with five slots.
    p.ellipse(0, 0, r * 0.68, r * 0.68, "#dfe5ea");
    spokes(5, 0.3, 0.56, r * 0.12, "#56606a");
    p.ellipse(0, 0, r * 0.14, r * 0.14, "#39b8a6");
    return;
  }
  if (look === "pickup") spokes(6, 0.1, 0.62, r * 0.2, "#59626c");
  p.stroke("#eef1f4", r * 0.07, (c) => c.arc(0, 0, r * 0.66, 0, Math.PI * 2));
  const n = look === "pickup" ? 6 : look === "scooter" ? 5 : 5;
  spokes(n, 0.1, 0.62, r * (look === "scooter" ? 0.11 : 0.17), look === "pickup" ? "#c3cbd2" : "#f2f5f7");
  p.ellipse(0, 0, r * 0.19, r * 0.19, "#aeb7bf");
  p.ellipse(0, 0, r * 0.09, r * 0.09, "#4b535c");
}

// ---------------------------------------------------------------------------------------------
// Cars
// ---------------------------------------------------------------------------------------------

export type CarShape = "sedan" | "hatch";
export type CarLook = { shape: CarShape; colour: string; roof?: string; electric?: boolean };

/** Half a car's length, its wheels and their size. */
export const CAR = {
  sedan: { half: 97, wheels: [-58, 58], r: 14, top: 69 },
  hatch: { half: 88, wheels: [-52, 53], r: 14.5, top: 71 },
} as const;
/** Where an electric car's cable goes in: the rear wing. */
export const CHARGE_PORT = { x: -72, y: -37 } as const;

const carOutline: Record<CarShape, Trace> = {
  sedan: (c) => {
    c.moveTo(-94, -13);
    c.quadraticCurveTo(-98, -20, -97, -34);
    c.quadraticCurveTo(-97, -43, -88, -45);
    c.lineTo(-68, -47.5);
    c.quadraticCurveTo(-50, -63, -32, -66.5);
    c.quadraticCurveTo(-8, -70, 13, -67);
    c.quadraticCurveTo(28, -62, 47, -48);
    c.quadraticCurveTo(74, -45, 88, -38);
    c.quadraticCurveTo(97, -33, 97, -24);
    c.quadraticCurveTo(97, -16, 93, -13);
    sill(c, -13, CAR.sedan.wheels, CAR.sedan.r);
    c.closePath();
  },
  hatch: (c) => {
    c.moveTo(-84, -13);
    c.quadraticCurveTo(-88, -22, -88, -36);
    c.quadraticCurveTo(-88, -47, -83, -52);
    c.quadraticCurveTo(-76, -66, -60, -69);
    c.quadraticCurveTo(-24, -72.5, 8, -69.5);
    c.quadraticCurveTo(24, -65, 46, -48.5);
    c.quadraticCurveTo(70, -46, 81, -38.5);
    c.quadraticCurveTo(88, -33, 88, -24);
    c.quadraticCurveTo(88, -16, 84, -13);
    sill(c, -13, CAR.hatch.wheels, CAR.hatch.r);
    c.closePath();
  },
};
const carGlass: Record<CarShape, { all: Trace; box: Box; pillars: readonly [number, number][] }> = {
  sedan: {
    box: boxOf(-62, -65, 42, -47),
    all: (c) => {
      c.moveTo(-61, -48);
      c.quadraticCurveTo(-47, -60, -31, -63);
      c.quadraticCurveTo(-8, -66, 11, -63.6);
      c.quadraticCurveTo(24, -59, 39, -48);
      c.closePath();
    },
    pillars: [
      [-4, -1],
      [-42, -7],
    ],
  },
  hatch: {
    box: boxOf(-78, -67, 39, -48),
    all: (c) => {
      c.moveTo(-77, -49);
      c.quadraticCurveTo(-71, -62, -57, -65.4);
      c.quadraticCurveTo(-24, -68.6, 6, -66);
      c.quadraticCurveTo(20, -61, 37, -48.6);
      c.closePath();
    },
    pillars: [
      [-7, -1],
      [-46, 4],
    ],
  },
};
/** The car's silhouette over its wheels, for what lies on its paint: dirt, foam, a shine. */
export const carShape = (shape: CarShape): Trace => carOutline[shape];

/** What shows behind a car's wheels: the wells and the floor pan. */
export function carUnder(p: Paint, shape: CarShape) {
  const { wheels, r, half } = CAR[shape];
  wells(p, -13, wheels, r);
  p.box(-half + 10, -16, half * 2 - 20, 6.5, "#17191d", 2);
}

export function carBody(p: Paint, { shape, colour, roof, electric }: CarLook) {
  const { half, wheels, r, top } = CAR[shape];
  const box = boxOf(-half, -top, half, -13);
  const outline = carOutline[shape];
  const glass = carGlass[shape];
  panelled(p, box, colour, outline, -45.5, -29);
  p.clip(outline, () => {
    // The roof from above, the bonnet's top, a crease low on the doors, the dark sill.
    if (roof) p.rect(-half, -top - 2, half * 2, 24, roof);
    p.shape(box, shade(roof ?? colour, 0.1), (c) => {
      c.moveTo(-60, -top - 3);
      c.lineTo(20, -top - 3);
      c.quadraticCurveTo(12, -top + 3.4, -20, -top + 2.6);
      c.quadraticCurveTo(-46, -top + 3, -60, -top + 8);
      c.closePath();
    });
    p.stroke(rgba(shade(colour, 0.16), 0.75), 1.3, (c) => {
      c.moveTo(48, -46.6);
      c.quadraticCurveTo(74, -43.6, 88, -36.4);
    });
    p.rect(wheels[0] + r + 2, -20.4, wheels[1] - wheels[0] - r * 2 - 4, 1.2, rgba(shade(colour, 0.12), 0.6));
    p.rect(-half, -16.6, half * 2, 5, "#1d1f24");
  });
  pane(p, glass.box, glass.all, [-28, 12]);
  for (const [x, lean] of glass.pillars)
    p.stroke(BLACK, 3, (c) => {
      c.moveTo(x, -47.5);
      c.lineTo(x - lean, -66);
    });
  p.stroke("#c9d0d6", 0.9, (c) => {
    c.moveTo(shape === "sedan" ? -62 : -78, -47);
    c.lineTo(39, -47);
  });
  // Doors: the shut lines, handles, the filler or charging flap.
  const rear = shape === "sedan" ? -44 : -40;
  seam(p, colour, (c) => {
    c.moveTo(-4, -46.5);
    c.lineTo(-5, -18);
    c.moveTo(39, -46.5);
    c.quadraticCurveTo(42, -34, 34, -18);
    c.moveTo(rear, -46.5);
    c.quadraticCurveTo(rear + 2, -36, rear + 6, -30);
    c.moveTo(half - 34, -43);
    c.quadraticCurveTo(half - 27, -37, half - 24, -29);
    c.moveTo(-half + 6, -30);
    c.lineTo(-half + 22, -30);
    c.moveTo(half - 6, -25);
    c.lineTo(half - 20, -25);
  });
  handle(p, -17, -41);
  handle(p, 26, -41);
  if (electric) {
    p.box(CHARGE_PORT.x - 4.6, CHARGE_PORT.y - 4.6, 9.2, 9.2, celShade(colour, 0.3), 2.4);
    p.box(CHARGE_PORT.x - 3.6, CHARGE_PORT.y - 3.6, 7.2, 7.2, "#20252b", 2);
    p.ellipse(CHARGE_PORT.x, CHARGE_PORT.y, 2.2, 2.2, "#4b545d");
  } else seam(p, colour, (c) => c.roundRect(-half + 22, -43, 8, 7, 2), 0.8);
  mirror(p, 35, -50, roof ?? colour, 0.95);
  archLips(p, wheels, r, rgba(shade(colour, -0.3), 0.55), 1.2);
  // Lamps front and back, with the bumper's vent and a plate at the corner.
  const nose = half - 1;
  if (electric) {
    p.box(nose - 17, -35.6, 16, 3, "#eafffb", 1.5);
    p.box(-half + 0.6, -44, 11, 3, "#e8303a", 1.5);
  } else {
    p.shape(
      boxOf(nose - 19, -38, nose, -30),
      "#4a525c",
      poly([nose - 19, -36.6], [nose - 4, -34], [nose - 0.6, -29.6], [nose - 11, -31.4]),
    );
    p.shape(
      boxOf(nose - 17, -37, nose, -30),
      "#fdfaf0",
      poly([nose - 16.4, -35.8], [nose - 5, -33.6], [nose - 2, -30.6], [nose - 10, -32.4]),
    );
    tailLamp(p, -half + 0.4, -43, 13, 6.4);
  }
  p.box(nose - 9, -22, 8, 4.4, "#24272d", 1.6);
  p.box(-half + 1.4, -21, 8, 3.6, "#24272d", 1.4);
  plate(p, nose - 3.4, -28.4, 3.8, 5);
  if (shape === "hatch") p.box(-half + 8, -top + 1, 16, 3, roof ?? BLACK, 1.4);
  else p.shape(boxOf(-32, -72, -24, -66), BLACK, poly([-32, -66.4], [-24, -67.6], [-26, -71.6]));
}

// ---------------------------------------------------------------------------------------------
// Company vehicles
// ---------------------------------------------------------------------------------------------

/** Wheels and their size, from the middle of each vehicle. */
export const AXLES = {
  boxtruck: { wheels: [-134, -88, 128], r: 22, look: "truck" },
  pickup: { wheels: [-68, 73], r: 17, look: "pickup" },
  van: { wheels: [-68, 70], r: 17, look: "alloy" },
  flatbed: { wheels: [-108, -62, 98], r: 21, look: "truck" },
  forklift: { wheels: [-32, 15], r: 13, look: "fork" },
} as const satisfies Record<string, { wheels: readonly number[]; r: number; look: WheelLook }>;

/** A cab-over truck cab from its back wall at `x` to its nose `w` further on, roof at `-top`. */
function truckCab(p: Paint, x: number, w: number, top: number, colour: string, axle: number, r: number) {
  const nose = x + w;
  const box = boxOf(x, -top, nose, -26);
  const outline: Trace = (c) => {
    c.moveTo(x, -28);
    c.lineTo(x, -top + 7);
    c.quadraticCurveTo(x, -top, x + 8, -top);
    c.lineTo(nose - 27, -top);
    c.quadraticCurveTo(nose - 15, -top, nose - 11, -top + 14);
    c.lineTo(nose - 3, -66);
    c.quadraticCurveTo(nose, -58, nose, -46);
    c.lineTo(nose, -28);
    sill(c, -28, [axle], r, 5);
    c.closePath();
  };
  panelled(p, box, colour, outline, -65, -44);
  p.clip(outline, () => {
    p.rect(x, -top, w, 5, shade(colour, 0.12));
    p.rect(x, -top + 5, w, 1, rgba(shade(colour, -0.3), 0.3));
  });
  // The door's window, then the windscreen wrapping round the corner.
  const sideW = w - 44;
  pane(p, boxOf(x + 9, -top + 11, x + 9 + sideW, -70), (c) => c.roundRect(x + 9, -top + 11, sideW, top - 81, 3), [
    x + 20,
  ]);
  pane(p, boxOf(nose - 30, -top + 10, nose - 5, -69), (c) => {
    c.moveTo(nose - 30, -top + 10);
    c.lineTo(nose - 22, -top + 10);
    c.quadraticCurveTo(nose - 16, -top + 11, nose - 13.6, -top + 19);
    c.lineTo(nose - 6, -69);
    c.lineTo(nose - 30, -69);
    c.closePath();
  });
  seam(p, colour, (c) => {
    c.moveTo(x + 5, -top + 8);
    c.lineTo(x + 5, -36);
    c.moveTo(nose - 32, -top + 7);
    c.lineTo(nose - 32, -52);
  });
  handle(p, x + 9, -63, 10);
  // Steps, the corner lamp group, the grille's edge, the bumper.
  p.box(x + 6, -42, 12, 3, BLACK, 1);
  for (let i = 0; i < 4; i++) p.rect(nose - 10, -60 + i * 3.4, 9.4, 1.6, "rgba(20,16,30,0.42)");
  p.box(nose - 19, -41, 21, 13, celShade(TRIM, 0.3), [2, 3, 3, 2]);
  p.box(nose - 19, -41, 20, 9, TRIM, [2, 3, 1, 1]);
  headlamp(p, nose - 12, -40, 12.4, 7.6);
  p.box(nose - 17.4, -39, 4.4, 5.4, "#f39a2c", 1.4);
  plate(p, nose - 2, -32.6, 4, 5);
  // A tall mirror on two arms, a wiper.
  p.stroke(BLACK, 1.7, (c) => {
    c.moveTo(nose - 20, -top + 14);
    c.lineTo(nose - 6, -top + 15);
    c.moveTo(nose - 8, -72);
    c.lineTo(nose - 5, -76);
  });
  p.box(nose - 8, -top + 13, 7, 25, celShade(BLACK, 0.3), 2.4);
  p.box(nose - 8, -top + 13, 5.4, 23, "#3a4049", 2.2);
  p.stroke(rgba(shade(colour, -0.34), 0.5), 1.4, (c) => c.arc(axle, -r, r + 6, Math.PI * 1.06, Math.PI * 1.94));
}

/** The frame, tank, mudguards and lamps under a truck's load. */
function chassis(p: Paint, rear: number, front: number, wheels: readonly number[], r: number) {
  p.box(rear + 4, -43, front - rear - 8, 9, "#1c1f24", 1.6);
  p.rect(rear + 4, -43, front - rear - 8, 1.4, "#454c55");
  for (const x of wheels) {
    p.stroke("#15171b", 4, (c) => c.arc(x, -r, r + 5, Math.PI * 1.08, Math.PI * 1.92));
    p.box(x - 3, -r - 14, 6, 12, "#2a2e35", 2);
  }
}
function sideGuard(p: Paint, x: number, w: number) {
  // A fuel tank with its straps, and the guard rails beside it.
  p.box(x, -37, w * 0.42, 19, celShade(STEEL, 0.3), 5);
  p.box(x, -37, w * 0.42, 12, STEEL, 5);
  p.rect(x + 4, -35.4, w * 0.42 - 8, 1.6, "#ffffff");
  for (const k of [0.1, 0.3]) p.rect(x + w * k, -37, 2, 19, "#5b646d");
  for (const y of [-33, -24]) p.box(x + w * 0.5, y, w * 0.5, 3, "#aeb7bf", 1);
  for (const k of [0.56, 0.92]) p.box(x + w * k, -40, 2.6, 20, "#6b747d", 0.8);
}

export function boxTruckUnder(p: Paint) {
  chassis(p, -190, 188, AXLES.boxtruck.wheels, 22);
  sideGuard(p, -56, 118);
  p.box(-192, -44, 12, 12, "#1c1f24", 1.6);
}
/** The box: ribbed white panels, its roof from above, rails, marker lamps, red and white tape. */
export function boxTruckBody(p: Paint, colour: string) {
  const [x, y, w, h] = [-190, -152, 270, 108];
  const white = "#f4f6f7";
  p.box(x, y, w, h, celShade(white, 0.2), 3);
  p.box(x, y, w - 3, h - 4, white, 3);
  p.box(x, y, w, 9, "#ffffff", [3, 3, 0, 0]);
  p.rect(x, y + 9, w, 1.2, "rgba(40,36,60,0.3)");
  p.rect(x, y + h - 18, w - 3, 14, celShade(white, 0.1));
  for (let rx = x + 27; rx < x + w - 6; rx += 27) {
    p.rect(rx, y + 11, 1, h - 20, "rgba(40,36,60,0.14)");
    p.rect(rx + 1, y + 11, 1, h - 20, "rgba(255,255,255,0.9)");
  }
  // The red sweep low on the box.
  p.clip(
    (c) => c.rect(x + 1, y + 10, w - 4, h - 14),
    () => {
      const sweep =
        (d: number): Trace =>
        (c) => {
          c.moveTo(x - 2, y + 68 + d);
          c.bezierCurveTo(x + 70, y + 60 + d, x + 150, y + 104 + d, x + w + 4, y + 78 + d);
          c.lineTo(x + w + 4, y + h + 20);
          c.lineTo(x - 2, y + h + 20);
          c.closePath();
        };
      const box = boxOf(x, y + 56, x + w, y + h);
      p.shape(box, "#343a43", sweep(0));
      p.shape(box, PARADISE_RED, sweep(4));
      p.rect(x, y + h - 10, w, 12, celShade(PARADISE_RED, 0.22));
    },
  );
  p.box(x - 1, y + h - 5, w + 2, 6, "#9ba5ae", 1);
  for (let i = 0; i * 16 + 8 < w; i++) p.rect(x + 3 + i * 16, y + h - 4, 8, 3, i % 2 ? "#ffffff" : "#d9262e");
  for (const lx of [x + 6, x + w * 0.5, x + w - 12]) p.box(lx, y + 4, 6, 2.6, "#f39a2c", 1);
  // The rear frame with its hinges.
  p.box(x - 2, y + 2, 6, h - 2, "#aab3bb", 1.4);
  for (const k of [0.16, 0.5, 0.84]) p.box(x - 3, y + h * k, 6, 5, "#5d666f", 1);
  tailLamp(p, -192.6, -42, 8, 7);
  // The cab, with the deflector on its roof.
  p.shape(boxOf(88, -146, 150, -118), celShade(colour, 0.2), (c) => {
    c.moveTo(90, -117);
    c.lineTo(92, -140);
    c.quadraticCurveTo(94, -146, 104, -145);
    c.quadraticCurveTo(130, -140, 156, -117);
    c.closePath();
  });
  p.shape(boxOf(88, -146, 150, -118), shade(colour, 0.05), (c) => {
    c.moveTo(94, -119);
    c.lineTo(95.6, -139);
    c.quadraticCurveTo(97, -143.6, 104, -142.6);
    c.quadraticCurveTo(126, -138, 148, -120);
    c.closePath();
  });
  truckCab(p, 86, 104, 118, colour, 128, 22);
}

export function tipperUnder(p: Paint) {
  chassis(p, -150, 148, AXLES.flatbed.wheels, 21);
  sideGuard(p, -32, 84);
  p.box(-146, -49, 192, 8, "#23272d", 1);
  // The ram that tips the body.
  rod(p, 40, -40, 52, -52, 6, "#aeb7bf");
}
/** A tipper: a ribbed steel body with a rolled tarp, dust along its foot, and the cab. */
export function tipperBody(p: Paint, colour: string) {
  const [x, y, w] = [-150, -104, 196];
  const inside = celShade(colour, 0.6);
  p.box(x + 4, y - 5, w - 8, 12, inside, 2);
  // A load of steel offcuts showing over the side.
  for (let i = 0; i < 9; i++) p.ellipse(x + 20 + i * 19, y - 2 - (i % 3), 11, 5, i % 2 ? "#8d969f" : "#a7b0b8");
  const side: Trace = (c) => {
    c.moveTo(x, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, -47);
    c.lineTo(x + 8, -47);
    c.quadraticCurveTo(x, -52, x, -60);
    c.closePath();
  };
  const box = boxOf(x, y, x + w, -47);
  panelled(p, box, colour, side, y + 9, -66);
  p.box(x - 1, y - 2, w + 3, 7, celShade(colour, 0.24), 1.6);
  p.box(x - 1, y - 2, w + 2, 4.4, shade(colour, 0.12), 1.6);
  for (let rx = x + 16; rx < x + w - 6; rx += 25) {
    p.box(rx, y + 5, 7, 50, celShade(colour, 0.26), 1);
    p.box(rx, y + 5, 4.4, 50, shade(colour, 0.05), 1);
  }
  p.clip(side, () => {
    for (let i = 0; i < 14; i++) p.ellipse(x + 8 + i * 14.6, -48, 10, 3 + ((i * 7) % 4), "rgba(168,140,98,0.42)");
  });
  // The tarp rolled along the far edge, its straps; the tailgate's hinge and hook.
  p.box(x + 8, y - 13, 150, 9, celShade("#2f8f86", 0.26), 4.5);
  p.box(x + 8, y - 13, 150, 6, "#38a196", 3.4);
  for (const sx of [x + 30, x + 82, x + 134]) p.box(sx, y - 13.6, 4, 10.4, "#f0c33a", 1);
  p.box(x - 5, y - 1, 7, 12, "#59626c", 2);
  p.box(x - 4, -60, 7, 9, "#59626c", 2);
  tailLamp(p, x - 2, -43, 9, 7);
  // The name board on the ribs.
  p.box(-112, -90, 106, 21, celShade(colour, 0.4), 2);
  p.box(-112, -90, 105, 19.6, shade(colour, -0.05), 2);
  // The guard behind the cab.
  p.box(x + w + 1, y - 9, 5, 62, celShade(colour, 0.34), 1);
  truckCab(p, 52, 98, 113, colour, 98, 21);
}

export function vanUnder(p: Paint) {
  wells(p, -17, AXLES.van.wheels, 17);
  p.box(-100, -20, 200, 8, "#17191d", 2);
}
export function vanBody(p: Paint, colour: string) {
  const { wheels, r } = AXLES.van;
  const box = boxOf(-110, -114, 110, -17);
  const outline: Trace = (c) => {
    c.moveTo(-107, -17);
    c.quadraticCurveTo(-110, -24, -110, -40);
    c.lineTo(-109, -104);
    c.quadraticCurveTo(-109, -113, -99, -113.6);
    c.lineTo(34, -113.6);
    c.quadraticCurveTo(48, -112, 58, -99);
    c.lineTo(80, -69);
    c.quadraticCurveTo(102, -64, 107, -53);
    c.quadraticCurveTo(110, -44, 110, -32);
    c.quadraticCurveTo(110, -20, 106, -17);
    sill(c, -17, wheels, r);
    c.closePath();
  };
  panelled(p, box, colour, outline, -66, -34);
  p.clip(outline, () => {
    p.rect(-110, -115, 170, 6.6, "#ffffff");
    p.rect(-110, -108.4, 160, 1, "rgba(40,36,60,0.24)");
    // The company's red sweep along the side.
    const sweep =
      (d: number): Trace =>
      (c) => {
        c.moveTo(-112, -50 + d);
        c.bezierCurveTo(-60, -58 + d, -20, -30 + d, 112, -46 + d);
        c.lineTo(112, -8);
        c.lineTo(-112, -8);
        c.closePath();
      };
    p.shape(box, "#343a43", sweep(0));
    p.shape(box, PARADISE_RED, sweep(3));
    p.rect(-110, -26, 220, 10, celShade(PARADISE_RED, 0.26));
    p.rect(-110, -20.6, 220, 6, "#1d1f24");
  });
  // Cab window and windscreen, the rear quarter glass.
  pane(p, boxOf(14, -103, 52, -69), (c) => c.roundRect(14, -103, 30, 33, [4, 3, 3, 3]), [27]);
  pane(p, boxOf(46, -104, 78, -68), (c) => {
    c.moveTo(47.6, -102);
    c.quadraticCurveTo(52, -99, 56, -93);
    c.lineTo(74, -68.6);
    c.lineTo(47.6, -68.6);
    c.closePath();
  });
  pane(p, boxOf(-104, -102, -84, -78), (c) => c.roundRect(-104, -102, 20, 23, 4));
  seam(p, "#f4f6f8", (c) => {
    c.moveTo(10, -107);
    c.lineTo(10, -21);
    c.moveTo(46, -106);
    c.quadraticCurveTo(52, -60, 48, -40);
    c.moveTo(-52, -105);
    c.lineTo(-52, -21);
    c.moveTo(-106, -73);
    c.lineTo(-80, -73);
  });
  // The sliding door's rail and the handles.
  p.box(-100, -73.4, 46, 2.6, "#5b646d", 1.2);
  handle(p, 1, -66, 8);
  handle(p, 14, -63, 9);
  mirror(p, 52, -78, BLACK, 1.4);
  archLips(p, wheels, r, "rgba(30,26,46,0.36)", 1.8);
  headlamp(p, 93, -57, 15, 9.6);
  p.box(89.6, -55.4, 4, 5.4, "#f39a2c", 1.4);
  tailLamp(p, -109.4, -74, 7, 22);
  p.box(97, -33, 13.4, 13, celShade(TRIM, 0.3), [2, 4, 4, 2]);
  p.box(97, -33, 12.6, 8, TRIM, [2, 4, 1, 1]);
  p.box(-111, -31, 14, 11, TRIM, 2.4);
  plate(p, 107, -30, 4, 6);
}

export function pickupUnder(p: Paint) {
  wells(p, -19, AXLES.pickup.wheels, 17);
  p.box(-104, -23, 206, 8, "#17191d", 2);
}
export function pickupBody(p: Paint, colour: string) {
  const { wheels, r } = AXLES.pickup;
  // The load first: the far rail of the bed, the black rack and the pipes on it.
  p.box(-110, -66, 92, 9, celShade(colour, 0.5), 1.6);
  for (const x of [-106, -64, -24]) rod(p, x, -56, x, -102, 3.2, BLACK);
  p.box(-108, -106, 118, 4, BLACK, 1.4);
  p.box(-106, -84, 86, 3, BLACK, 1.4);
  for (const [i, y] of [
    [0, -111],
    [1, -116.4],
  ] as const) {
    p.box(-114 + i * 3, y, 152 - i * 6, 6.4, celShade("#b9c2ca", 0.32), 3.2);
    p.box(-114 + i * 3, y, 152 - i * 6, 4.2, "#c6ced5", 2.2);
    p.rect(-110 + i * 3, y + 0.8, 140 - i * 6, 1, "#ffffff");
    p.ellipse(-113 + i * 3, y + 3.2, 1.9, 3, "#4b545d");
  }
  for (const x of [-92, -18]) p.box(x, -118, 4, 15, "#f39a2c", 1);
  const box = boxOf(-114, -100, 114, -19);
  const outline: Trace = (c) => {
    c.moveTo(-112, -19);
    c.lineTo(-114, -58);
    c.lineTo(-17, -59);
    c.lineTo(-13, -92);
    c.quadraticCurveTo(-11, -99, -3, -99.6);
    c.lineTo(24, -99.6);
    c.quadraticCurveTo(36, -98, 42, -88);
    c.lineTo(59, -62);
    c.quadraticCurveTo(96, -59, 108, -53);
    c.quadraticCurveTo(114, -49, 114, -38);
    c.quadraticCurveTo(114, -24, 110, -19);
    sill(c, -19, wheels, r, 4.4);
    c.closePath();
  };
  panelled(p, box, colour, outline, -56.6, -37);
  p.clip(outline, () => {
    p.rect(-14, -101, 50, 5, "#ffffff");
    p.stroke("rgba(255,255,255,0.8)", 1.6, (c) => {
      c.moveTo(60, -60.4);
      c.quadraticCurveTo(94, -57.4, 106, -51.6);
    });
    p.rect(-114, -23.4, 228, 5, "#1d1f24");
  });
  p.box(-115, -61, 98, 4.6, BLACK, 1.6);
  p.rect(-114, -61, 96, 1.2, "#59626c");
  pane(
    p,
    boxOf(-9, -93, 53, -63),
    (c) => {
      c.moveTo(-9.6, -64);
      c.lineTo(-7, -90);
      c.quadraticCurveTo(-6, -93.4, -2, -93.6);
      c.lineTo(23, -93.6);
      c.quadraticCurveTo(33, -92.6, 37, -86);
      c.lineTo(51, -64);
      c.closePath();
    },
    [8],
  );
  p.stroke(BLACK, 3, (c) => {
    c.moveTo(29, -64);
    c.lineTo(24, -94);
  });
  seam(p, colour, (c) => {
    c.moveTo(-14, -58);
    c.lineTo(-12, -24);
    c.moveTo(35, -60);
    c.quadraticCurveTo(43, -42, 39, -24);
    c.moveTo(-18, -56);
    c.lineTo(-18, -24);
    c.moveTo(84, -57);
    c.quadraticCurveTo(92, -50, 94, -42);
  });
  handle(p, -7, -53, 9);
  mirror(p, 47, -70, BLACK, 1.2);
  // Wide black arches, a step, lamps and bumpers.
  archLips(p, wheels, r, BLACK, 4);
  p.box(-42, -21, 84, 4.6, BLACK, 2);
  headlamp(p, 97, -52, 15, 9);
  p.box(93.6, -50.4, 3.8, 5.4, "#f39a2c", 1.3);
  tailLamp(p, -114, -54, 7.4, 16);
  p.box(99, -35, 17, 13, celShade(BLACK, 0.3), [2, 4, 4, 2]);
  p.box(99, -35, 16, 8, "#3a4049", [2, 4, 1, 1]);
  p.box(-118, -33, 15, 9, "#3a4049", 2);
  plate(p, 112.4, -32, 4, 6);
}

// ---------------------------------------------------------------------------------------------
// The forklift
// ---------------------------------------------------------------------------------------------

/** Behind the wheels: the far mast rail and the floor. */
export function forkliftUnder(p: Paint) {
  p.box(-48, -17, 74, 8, "#17191d", 2);
  p.box(35, -102, 4, 100, "#1f2228", 1);
}
export function forkliftBody(p: Paint, colour: string) {
  const dark = "#33383f";
  // The guard's far posts, the seat, the wheel on its column.
  for (const x of [-22, 24]) rod(p, x, -46, x - 1, -96, 3, celShade(dark, 0.3));
  p.box(-28, -70, 8, 24, dark, 3);
  p.box(-28, -52, 25, 8, dark, 3);
  p.rect(-26, -51.4, 20, 1.2, "rgba(255,255,255,0.26)");
  rod(p, 14, -44, 6, -62, 2.6, dark);
  p.stroke(TYRE, 2.6, (c) => c.ellipse(5, -63, 2.6, 6.6, 0.5, 0, Math.PI * 2));
  const body =
    (low: number): Trace =>
    (c) => {
      c.moveTo(-52, low);
      c.lineTo(-52, -33);
      c.quadraticCurveTo(-52, -47, -37, -47);
      c.lineTo(-3, -47);
      c.lineTo(1, -29);
      c.lineTo(11, -29);
      c.lineTo(14, -47);
      c.lineTo(22, -47);
      c.quadraticCurveTo(30, -44, 30, -34);
      c.lineTo(30, low);
      if (low > -14) sill(c, low, AXLES.forklift.wheels, 12, 2.6);
      c.closePath();
    };
  const box = boxOf(-52, -47, 30, -11);
  p.shape(box, celShade(colour, 0.28), body(-11));
  p.shape(box, colour, (c) => {
    c.moveTo(-52, -26);
    c.lineTo(-52, -33);
    c.quadraticCurveTo(-52, -47, -37, -47);
    c.lineTo(-3, -47);
    c.lineTo(1, -29);
    c.lineTo(11, -29);
    c.lineTo(14, -47);
    c.lineTo(22, -47);
    c.quadraticCurveTo(30, -44, 30, -34);
    c.lineTo(30, -26);
    c.closePath();
  });
  p.rect(-36, -46.4, 31, 1.4, "rgba(255,255,255,0.6)");
  p.box(-54, -30, 11, 17, dark, [4, 1, 1, 4]);
  p.box(-35, -39, 20, 8, celShade(colour, 0.36), 2);
  p.stroke(colour, 1.1, (c) => {
    for (let i = 0; i < 5; i++) {
      c.moveTo(-31.5 + i * 3.6, -37.6);
      c.lineTo(-31.5 + i * 3.6, -32.4);
    }
  });
  tailLamp(p, -53, -40, 4, 8);
  p.box(24, -52, 6, 6, "#f4f1e4", 2);
  // Near posts and the slatted roof.
  rod(p, -34, -46, -30, -98, 4, dark);
  rod(p, 24, -46, 19, -98, 4, dark);
  p.box(-37, -104, 64, 7, celShade(dark, 0.3), 2.6);
  p.box(-37, -104, 62, 4.6, shade(dark, 0.09), 2.4);
  for (let i = 0; i < 7; i++) p.rect(-31 + i * 8.4, -103.6, 2.4, 3.6, "#1f2228");
  p.rect(-35, -103.6, 58, 0.9, EDGE);
}
/** The mast's near rail and the chain; the carriage slides on it. */
export function forkliftMast(p: Paint) {
  p.box(31, -106, 9, 104, "#23272d", 1.6);
  p.box(31, -106, 4.6, 104, "#4b535d", 1.6);
  p.rect(36.6, -100, 1.2, 80, "#aeb6be");
  p.box(29.6, -108, 12, 5, "#33383f", 1.4);
}
/** The carriage and forks with their tips at x = 73, the forks' top at y = 0. */
export function forkliftForks(p: Paint) {
  p.box(39, -32, 5, 35, "#59616b", 1.4);
  p.box(38, -28, 8, 4, "#7d8791", 1);
  p.box(38, -10, 8, 4, "#7d8791", 1);
  p.box(42, 0, 31, 4, "#6b747d", [0, 1, 2, 1]);
  p.rect(43, 0, 28, 1.2, "#dbe1e6");
}

// ---------------------------------------------------------------------------------------------
// Scooters
// ---------------------------------------------------------------------------------------------

export const SCOOTER = { half: 41, wheels: [-27, 27], r: 11 } as const;
export const SCOOTER_COLOURS = ["#d5323a", "#6b747f", "#eef1f3", "#2f6fb5", "#38b7a4", "#2b2f36"] as const;
const HELMET_COLOURS = ["#f4f6f8", "#e9b824", "#c8322f", "#2f5fb0", "#22262c"] as const;

function helmet(p: Paint, x: number, y: number, colour: string) {
  p.ellipse(x, y, 9, 8.6, celShade(colour, 0.24));
  p.ellipse(x - 0.8, y - 1, 8, 7.4, colour);
  p.box(x - 8.6, y + 2, 15, 6, celShade(colour, 0.3), [1, 2, 3, 3]);
  // The visor, its glint, a stripe over the crown.
  p.box(x + 0.6, y - 3, 9, 6.6, "#20303c", [2, 3.4, 3.4, 2]);
  p.box(x + 2, y - 2.2, 6, 2, "#7fa9c2", 1);
  p.stroke(rgba(shade(colour, colour === "#f4f6f8" ? -0.5 : 0.3), 0.8), 1.2, (c) =>
    c.arc(x - 1, y, 6.4, Math.PI * 1.05, Math.PI * 1.5),
  );
}

/** A parked scooter with its wheels, 82 long; `lid`: a helmet on the seat, by colour. */
export function scooter(p: Paint, colour: string, lid: number | null, electric = colour === "#38b7a4") {
  const { wheels, r } = SCOOTER;
  const dark = celShade(colour, 0.26);
  const seat = electric ? "#9a5a3a" : BLACK;
  // Exhaust and the swing arm, or the hub motor's arm; the stand.
  p.box(-30, -14, 26, 6, electric ? "#c3cbd2" : "#3a4048", 3);
  rod(p, -4, -7, -8, 0, 2, "#5b646d");
  for (const x of wheels) {
    const w = placed(p, x, -r);
    paintTyre(w, r, "scooter");
    paintRim(w, r, "scooter");
  }
  if (!electric) {
    p.box(-37, -15.6, 23, 7.4, celShade("#3d444d", 0.3), 3.6);
    p.box(-37, -15.6, 21, 5, "#4b535d", 3);
    p.box(-32, -14.4, 11, 2.8, "#dfe4e8", 1.2);
  } else p.ellipse(wheels[0], -r, 4.6, 4.6, "#dfe4e8");
  // The fork, the front mudguard.
  rod(p, 27, -r, 19, -40, 3.2, "#59626c");
  p.shape(boxOf(14, -27, 42, -14), dark, (c) => {
    c.moveTo(14, -18);
    c.quadraticCurveTo(20, -27, 30, -25.6);
    c.quadraticCurveTo(39, -23, 41, -13);
    c.quadraticCurveTo(33, -21, 26, -20.4);
    c.quadraticCurveTo(19, -20, 14, -18);
    c.closePath();
  });
  // The rear cowl from the tail to under the seat, and the floorboard.
  const cowl =
    (o: number): Trace =>
    (c) => {
      c.moveTo(-40 + o, -38 + o);
      c.quadraticCurveTo(-28, -40 + o, -10, -36 + o);
      c.quadraticCurveTo(-3 - o, -26, 0 - o, -14 - o);
      c.lineTo(-10, -13 - o * 2);
      c.quadraticCurveTo(-20, -25 - o, -33 + o, -28 - o);
      c.quadraticCurveTo(-39 + o, -31, -40 + o, -38 + o);
      c.closePath();
    };
  p.shape(boxOf(-40, -40, 0, -12), dark, cowl(0));
  p.shape(boxOf(-40, -40, 0, -12), colour, cowl(1.6));
  p.box(-11, -14.6, 29, 5.6, "#2b2f36", 2);
  p.rect(-9, -14.4, 25, 1.2, "#59626c");
  // The apron: a tall shield leaning back to the bars, dark inside.
  p.shape(boxOf(10, -48, 28, -8), "#2b2f36", (c) => {
    c.moveTo(14, -9);
    c.quadraticCurveTo(12, -28, 13, -46);
    c.lineTo(20, -46);
    c.lineTo(20, -9);
    c.closePath();
  });
  const apron =
    (o: number): Trace =>
    (c) => {
      c.moveTo(16, -9);
      c.quadraticCurveTo(17, -30, 15, -47);
      c.quadraticCurveTo(22, -52, 26 - o, -45);
      c.quadraticCurveTo(29 - o, -34, 24 - o, -23);
      c.quadraticCurveTo(21 - o, -14, 22 - o, -8 - o);
      c.closePath();
    };
  p.shape(boxOf(14, -52, 29, -8), dark, apron(0));
  p.shape(boxOf(14, -52, 29, -8), colour, apron(2.4));
  p.stroke(rgba("#ffffff", 0.55), 1.3, (c) => {
    c.moveTo(20, -45);
    c.quadraticCurveTo(22.4, -34, 20, -22);
    c.moveTo(-34, -36);
    c.quadraticCurveTo(-22, -37.4, -12, -33.6);
  });
  // The seat, the grab rail, lamp and plate at the tail.
  p.stroke("#3a4048", 2, (c) => {
    c.moveTo(-36, -40);
    c.quadraticCurveTo(-44, -45, -36, -45.6);
  });
  p.shape(boxOf(-37, -47, 0, -36), celShade(seat, 0.3), (c) => {
    c.moveTo(-37, -40);
    c.quadraticCurveTo(-37, -46, -28, -45.6);
    c.quadraticCurveTo(-16, -41, -4, -43);
    c.quadraticCurveTo(1, -42, -3, -36);
    c.quadraticCurveTo(-20, -39, -37, -40);
    c.closePath();
  });
  p.stroke(shade(seat, 0.18), 1.4, (c) => {
    c.moveTo(-33, -44);
    c.quadraticCurveTo(-16, -40.4, -5, -41.6);
  });
  p.box(-41.6, -37.6, 4.4, 5.4, "#d9262e", 1.4);
  p.box(-43, -31, 8, 5.4, "#14161a", 0.8);
  p.box(-42.2, -30.2, 6.4, 3.8, "#f3f4f2", 0.4);
  // The bars in their cowl, mirrors, the headlight.
  p.shape(boxOf(8, -59, 26, -48), dark, (c) => {
    c.moveTo(12, -49);
    c.quadraticCurveTo(11, -57, 18, -58);
    c.quadraticCurveTo(26, -57, 26, -51);
    c.quadraticCurveTo(22, -47, 12, -49);
    c.closePath();
  });
  p.ellipse(24.4, -52.6, 3, 3.6, "#59626c");
  p.ellipse(25, -52.6, 2.3, 2.9, "#fff8e2");
  p.box(4, -56.4, 11, 3.6, BLACK, 1.8);
  for (const [mx, my] of [
    [14, -68],
    [19, -69],
  ] as const) {
    p.stroke("#3a4048", 1.2, (c) => {
      c.moveTo(16, -56);
      c.quadraticCurveTo(mx + 2, -62, mx, my + 3);
    });
    p.ellipse(mx, my, 3.4, 4.2, BLACK);
    p.ellipse(mx - 0.8, my - 0.8, 1.9, 2.5, "#8fb2c6");
  }
  if (lid !== null) helmet(p, -17, -51, HELMET_COLOURS[lid % HELMET_COLOURS.length]!);
}

/** A petrol pump on its island, 74 wide, the hose hanging at its right. */
export function fuelPump(p: Paint) {
  const red = "#d5323a";
  p.contact(0, 0, 44, 9, 0.32);
  // The island: a kerb with its yellow edge, a bollard at each end.
  p.box(-37, -17, 74, 17, under("#c9cbca", 0.26), 5);
  p.box(-37, -20, 74, 13, "#d6d8d6", 5);
  for (let i = 0; i < 6; i++) p.box(-33 + i * 12, -6, 6, 5, i % 2 ? BLACK : "#f0c33a", 0.8);
  for (const x of [-32, 32]) {
    p.box(x - 3, -34, 6, 22, celShade("#f0c33a", 0.26), 3);
    p.box(x - 3, -34, 4, 21, "#f0c33a", 2.4);
    p.rect(x - 3, -26, 6, 3.4, BLACK);
  }
  // The cabinet: a paler top, the front, its shaded side.
  p.box(-21, -92, 42, 78, celShade(red, 0.28), 4);
  p.box(-21, -92, 37, 77, red, 4);
  p.box(-21, -92, 42, 7, shade(red, 0.1), [4, 4, 1, 1]);
  p.box(-23, -99, 46, 9, celShade("#eef1f3", 0.2), 3);
  p.box(-23, -99, 45, 6.6, "#ffffff", 3);
  p.rect(-19, -96.6, 37, 2, red);
  // Display: litres and price; keypad; the reader.
  p.box(-17, -82, 29, 23, "#f3f4f2", 2);
  p.box(-15, -80, 25, 8, "#15241d", 1);
  p.box(-15, -70.6, 25, 8, "#15241d", 1);
  for (const [y, n] of [
    [-78.4, 5],
    [-69, 4],
  ] as const)
    for (let i = 0; i < n; i++) p.box(-13 + i * 4.6, y, 3, 4.8, "#5fe39a", 0.6);
  p.box(-17, -56, 14, 13, "#343a43", 1.6);
  for (let i = 0; i < 9; i++) p.ellipse(-14 + (i % 3) * 4, -53 + Math.floor(i / 3) * 3.4, 1, 1, "#c6cdd4");
  p.box(0, -55, 12, 3, "#14161a", 1);
  p.box(0, -49, 12, 6, "#59626c", 1.4);
  p.box(-17, -38, 29, 19, celShade(red, 0.14), 2);
  p.rect(-17, -38, 29, 1.2, "rgba(255,255,255,0.3)");
  // The nozzle in its cradle and the hose down and round.
  p.box(20, -70, 7, 22, "#343a43", 2);
  p.stroke("#17191d", 3.4, (c) => {
    c.moveTo(24, -52);
    c.bezierCurveTo(46, -34, 42, -4, 29, -14);
    c.quadraticCurveTo(22, -22, 20, -40);
  });
  p.stroke("rgba(255,255,255,0.22)", 0.9, (c) => {
    c.moveTo(25, -51.6);
    c.bezierCurveTo(45, -34, 41, -5, 30, -14.6);
  });
  p.box(21.6, -74, 10, 8, "#2e9e5b", 2.4);
  p.box(29, -72, 9, 3, "#aeb7bf", 1.4);
  p.stroke("#2e9e5b", 2, (c) => {
    c.moveTo(25, -66);
    c.quadraticCurveTo(24, -60, 28, -61);
  });
}
