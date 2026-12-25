import { GARAGE_BAYS } from "@plaza/contracts";
import { celShade } from "./cel";
import { paintParadiseMark } from "./paradise-mark.ts";
import { CHROME, EDGE, IRON, RUBBER, glint, rod, slab, under } from "./prop-kit";
import { rgba, shade, stamp, type Paint } from "./room-art-kit";
import { wear } from "./room-surface";
import {
  AXLES,
  CAR,
  carBody,
  carUnder,
  forkliftBody,
  forkliftForks,
  forkliftMast,
  forkliftUnder,
  paintRim,
  paintTyre,
  placed,
  SCOOTER,
  SCOOTER_COLOURS,
  scooter,
  type CarLook,
} from "./vehicle-art";

/**
 * The still art of the garage's working corners (contracts lobby-garage.ts): the floors of the
 * charging, wash and repair bays and what stands in them, and the vehicles that never move, painted
 * into the room layer from the same drawings the moving ones use. The cars in the bays, the cable,
 * the water and the lift are live (garage-bays.ts).
 */

const YELLOW = "#e9b824";
const { charge, wash, lift } = GARAGE_BAYS;

// ---------------------------------------------------------------------------------------------
// Vehicles that never move
// ---------------------------------------------------------------------------------------------

/** A parked car with its middle on (`x`, `y`), front to the right. Each look is one sprite. */
export function stillCar(p: Paint, x: number, y: number, look: CarLook) {
  const { half, top, wheels, r } = CAR[look.shape];
  p.contact(x, y - 1, half + 12, 12, 0.42);
  if (!p.rich) return p.box(x - half, y - top, half * 2, top, look.colour);
  const w = half * 2 + 6;
  stamp(p, `car-${look.shape}-${look.colour}`, x - half - 3, y - top - 6, w, top + 10, (q, ox, oy) => {
    const at = placed(q, ox + half + 3, oy + top + 6);
    carUnder(at, look.shape);
    for (const wx of wheels) {
      const wheel = placed(at, wx, -r);
      paintTyre(wheel, r, "alloy");
      paintRim(wheel, r, "alloy");
    }
    carBody(at, look);
  });
}

/** `count` scooters nose to the right, `step` apart, the first's middle on (`x`, `y`); helmets on some seats. */
export function scooterRow(p: Paint, x: number, y: number, count: number, step: number) {
  const { half } = SCOOTER;
  for (let i = count - 1; i >= 0; i--) {
    const colour = SCOOTER_COLOURS[i % SCOOTER_COLOURS.length]!;
    const lid = i % 3 === 1 ? null : i;
    const sx = x + i * step;
    p.contact(sx, y - 1, half, 5.5, 0.34);
    if (!p.rich) {
      p.box(sx - half, y - 46, half * 2, 46, colour);
      continue;
    }
    stamp(p, `scooter-${colour}-${lid ?? "none"}`, sx - half - 3, y - 76, half * 2 + 6, 80, (q, ox, oy) =>
      scooter(placed(q, ox + half + 3, oy + 76), colour, lid),
    );
  }
}

/** The warehouse's forklift, parked with its forks down, its middle on (`x`, `y`). */
export function stillForklift(p: Paint, x: number, y: number, colour = YELLOW) {
  const at = placed(p, x, y, 0.92);
  p.shadow(x - 50, y - 96, 84, 96, 14);
  p.contact(x - 6, y, 52, 8, 0.36);
  p.contact(x + 54, y - 1, 20, 4, 0.22);
  if (!p.rich) return p.box(x - 48, y - 60, 76, 60, colour);
  const { wheels, r, look } = AXLES.forklift;
  forkliftUnder(at);
  for (const wx of wheels) {
    const wheel = placed(at, wx, -r);
    paintTyre(wheel, r, look);
    paintRim(wheel, r, look);
  }
  forkliftBody(at, colour);
  paintParadiseMark(at, -9, -21, 9, "#2b3038", colour);
  forkliftForks(placed(at, 0, -6));
  forkliftMast(at);
}

// ---------------------------------------------------------------------------------------------
// Bay floors
// ---------------------------------------------------------------------------------------------

/** A painted bay: its colour, a pale line round it, worn where wheels roll. */
function bayFloor(p: Paint, f: { x: number; y: number; w: number; h: number }, colour: string, line: string) {
  p.box(f.x, f.y, f.w, f.h, colour, 4);
  if (!p.rich) return;
  p.rect(f.x + 10, f.y + f.h - 24, f.w - 20, 15, rgba(shade(colour, -0.12), 0.35));
  p.stroke(line, 3, (c) => c.roundRect(f.x + 4, f.y + 4, f.w - 8, f.h - 8, 3));
}

/** The charging bay's floor: solid blue between yellow lines, with a lightning bolt over the car. */
function chargeFloor(p: Paint) {
  const { floor, car } = charge;
  p.rect(floor.x, floor.y, floor.w, floor.h, "#2f7fc4");
  wear(p, floor, "#7f9fb8", 77, 1);
  if (p.rich) p.stroke("#e9b824", 4, (c) => c.rect(floor.x + 2, floor.y + 2, floor.w - 4, floor.h - 4));
  if (!p.rich) return;
  const x = car.x - 4;
  const y = floor.y + 32;
  p.ellipse(x, y, 19, 11.6, "#2569a8");
  p.shape({ x: x - 9, y: y - 10, w: 18, h: 20 }, "#e6f3ec", (c) => {
    c.moveTo(x + 4, y - 9);
    c.lineTo(x - 8, y + 1.6);
    c.lineTo(x - 0.6, y + 1.6);
    c.lineTo(x - 4, y + 9);
    c.lineTo(x + 8, y - 1.6);
    c.lineTo(x + 0.6, y - 1.6);
    c.closePath();
  });
}

/** The wash bay: a dark tiled floor falling to a long steel drain, and the splash screen behind the car. */
function washBay(p: Paint) {
  const { floor: f, screen, car } = wash;
  bayFloor(p, f, "#6f8e9e", "#dbe8ee");
  if (p.rich) {
    p.stroke("rgba(30,50,66,0.24)", 1, (c) => {
      for (let y = f.y + 26; y < f.y + f.h - 6; y += 22) {
        c.moveTo(f.x + 8, y);
        c.lineTo(f.x + f.w - 8, y);
      }
      for (let x = f.x + 34; x < f.x + f.w - 6; x += 30) {
        c.moveTo(x, f.y + 8);
        c.lineTo(x, f.y + f.h - 8);
      }
    });
    // The drain along the front, its bars.
    const y = car.y + 7;
    p.box(f.x + 20, y, f.w - 40, 8, "#2b333b", 2);
    p.stroke("#a9b5be", 1.4, (c) => {
      for (let x = f.x + 25; x < f.x + f.w - 24; x += 5) {
        c.moveTo(x, y + 1.8);
        c.lineTo(x, y + 6.2);
      }
    });
    p.stroke("#d3dce2", 0.9, (c) => c.roundRect(f.x + 20, y, f.w - 40, 8, 2));
  }
  // The screen: clear panels in a steel frame, a rail of brushes and bottles on it.
  const { x, y, w } = screen;
  const h = 66;
  p.shadow(x, y - h, w, h, 6);
  p.contact(x + w / 2, y, w * 0.52, 5, 0.26);
  p.box(x, y - h, w, h, "rgba(176,214,230,0.62)", 2);
  const n = 3;
  for (let i = 0; i < n; i++) glint(p, x + (i * w) / n + 4, y - h + 5, w / n - 8, h - 14, 0.3);
  p.box(x - 2, y - h - 3, w + 4, 6, celShade(CHROME, 0.26), 2);
  p.box(x - 2, y - h - 3, w + 3, 3.8, "#e3e9ed", 2);
  p.box(x - 2, y - 5, w + 4, 6, celShade(CHROME, 0.3), 1.4);
  for (let i = 0; i <= n; i++) {
    const px = x + (i * (w - 5)) / n;
    p.box(px, y - h, 5, h, celShade(CHROME, 0.24), 1.4);
    p.box(px, y - h, 3, h, CHROME, 1.2);
  }
  // The hose reel, a brush and three bottles hang above the car's roof line.
  p.ellipse(x + 34, y - 45, 13, 13, "#23272d");
  p.ellipse(x + 34, y - 45, 10.4, 10.4, "#2f6fb5");
  for (const r of [8.4, 6]) p.stroke("#1f4f86", 1.2, (c) => c.arc(x + 34, y - 45, r, 0, Math.PI * 2));
  p.ellipse(x + 34, y - 45, 3.2, 3.2, YELLOW);
  p.box(x + 58, y - 34, 78, 3.4, "#8b949d", 1);
  for (const [i, colour] of ["#ed5a4f", "#f0c33a", "#46b8a6", "#f2f4f5"].entries()) {
    const bx = x + 64 + i * 18;
    p.box(bx, y - 49, 11, 15, celShade(colour, 0.26), 2);
    p.box(bx, y - 49, 7.6, 15, colour, 2);
    p.box(bx + 3, y - 53, 5, 5, "#3a4048", 1);
    p.box(bx + 1.4, y - 44, 8, 5, "rgba(255,255,255,0.75)", 0.8);
  }
  rod(p, x + 166, y - 56, x + 166, y - 22, 2.4, "#b98f4a");
  p.box(x + 159, y - 24, 14, 5, "#3a4048", 1.4);
  p.box(x + 159.6, y - 20, 13, 7, "#7fc4e0", [0, 0, 3, 3]);
  // Bucket and sponge on the dry side.
  const bx = f.x + f.w - 20;
  p.contact(bx, f.y + 86, 11, 4, 0.3);
  p.box(bx - 9, f.y + 68, 18, 18, celShade("#d5323a", 0.26), [1, 1, 5, 5]);
  p.box(bx - 9, f.y + 68, 12, 18, "#d5323a", [1, 1, 1, 5]);
  p.ellipse(bx, f.y + 68, 9, 3.4, "#f7fbfd");
  p.box(bx - 5, f.y + 62.6, 11, 6, "#f0c33a", 2);
}

/** The repair bay: a grey floor with a yellow and black edge, the tool cart and the waste oil drain. */
function repairBay(p: Paint) {
  const { floor: f, cart } = lift;
  bayFloor(p, f, "#7b8088", "#8e949c");
  if (p.rich)
    p.clip(
      (c) => {
        c.rect(f.x, f.y, f.w, 7);
        c.rect(f.x, f.y + f.h - 7, f.w, 7);
        c.rect(f.x, f.y, 7, f.h);
        c.rect(f.x + f.w - 7, f.y, 7, f.h);
      },
      () => {
        p.rect(f.x, f.y, f.w, f.h, YELLOW);
        p.stroke("#24272d", 5, (c) => {
          for (let d = -f.h; d < f.w; d += 16) {
            c.moveTo(f.x + d, f.y + f.h);
            c.lineTo(f.x + d + f.h, f.y);
          }
        });
      },
    );
  // The waste oil drain behind the cart: a wheeled drum with a wide funnel on its stem.
  const dx = cart.x - 4;
  const dy = f.y + 74;
  p.contact(dx, dy, 18, 5, 0.32);
  p.box(dx - 12, dy - 30, 24, 28, celShade("#4a525c", 0.3), 5);
  p.box(dx - 12, dy - 30, 16, 28, "#59626d", 5);
  p.box(dx - 12, dy - 20, 24, 3, YELLOW, 1);
  for (const x of [dx - 9, dx + 9]) p.ellipse(x, dy - 1, 3, 3, RUBBER);
  rod(p, dx, dy - 30, dx, dy - 46, 4, "#aeb7bf");
  p.shape({ x: dx - 15, y: dy - 56, w: 30, h: 12 }, celShade("#d5323a", 0.24), (c) => {
    c.moveTo(dx - 15, dy - 54);
    c.lineTo(dx + 15, dy - 54);
    c.lineTo(dx + 4, dy - 44);
    c.lineTo(dx - 4, dy - 44);
    c.closePath();
  });
  p.ellipse(dx, dy - 54, 15, 4.4, "#d5323a");
  p.ellipse(dx, dy - 53.6, 12, 3, "#1c1f24");
  // The tool cart: red drawers on castors, tools on its mat.
  const red = "#cf2f3a";
  const [x, y, w] = [cart.x - 17, cart.y - 46, 34];
  p.shadow(x, y, w, 46, 7);
  p.contact(cart.x, cart.y, 22, 5, 0.32);
  for (const cx of [x + 5, x + w - 5]) p.ellipse(cx, cart.y - 2.4, 3.4, 3.4, RUBBER);
  slab(p, x, y, w, 12, 29, red, 2.5);
  p.box(x + 2, y + 2, w - 4, 8, "#2b2f36", 1.4);
  for (const [i, h] of [6, 6, 11].entries()) {
    const top = y + 14.4 + [0, 7.4, 14.8][i]!;
    p.box(x + 2.4, top, w - 6, h, shade(under(red), 0.05), 1);
    p.box(x + 8, top + 1.6, w - 17, 1.6, CHROME, 0.8);
  }
  p.stroke(CHROME, 1.6, (c) => {
    c.moveTo(x + 6, y + 7.4);
    c.lineTo(x + 16, y + 4);
  });
  p.ellipse(x + 5.6, y + 7.6, 2, 1.8, CHROME);
  p.box(x + 18, y + 4, 10, 2.6, YELLOW, 1);
  p.stroke(IRON, 2.2, (c) => {
    c.moveTo(x + w, y + 3);
    c.lineTo(x + w + 6, y - 3);
  });
}

export function paintGarageBays(p: Paint) {
  chargeFloor(p);
  washBay(p);
  repairBay(p);
}

// ---------------------------------------------------------------------------------------------
// The machines people use
// ---------------------------------------------------------------------------------------------

/** The charger is 24 by 66 round its post: its screen, light bar and the plug's holster, from the foot's middle. */
export const CHARGER = {
  screen: { x: -8, y: -54, w: 16, h: 12 },
  bar: { x: -8, y: -39, w: 16, h: 3 },
  holster: { x: 9.6, y: -30 },
  hose: { x: 9, y: -14 },
} as const;
export function paintCharger(p: Paint) {
  const { x, y } = charge.post;
  const at = placed(p, x, y);
  const white = "#eef2f4";
  p.contact(x, y, 17, 5.4, 0.34);
  at.box(-14, -6, 28, 7, celShade("#aeb6bd", 0.26), 2);
  at.box(-14, -8, 28, 6, "#c3cad0", 2);
  at.box(-11, -64, 22, 58, celShade(white, 0.24), [6, 6, 2, 2]);
  at.box(-11, -64, 19, 57.4, white, [6, 6, 2, 2]);
  at.box(-11, -64, 22, 5, "#ffffff", [6, 6, 1, 1]);
  at.rect(-11, -28, 22, 9, "#39a98f");
  at.rect(8, -28, 3, 9, "#2a8872");
  at.shape({ x: -4, y: -28, w: 8, h: 9 }, "#ffffff", (c) => {
    c.moveTo(1.6, -27.6);
    c.lineTo(-3.4, -22.8);
    c.lineTo(-0.4, -22.8);
    c.lineTo(-1.6, -19.4);
    c.lineTo(3.4, -24.2);
    c.lineTo(0.4, -24.2);
    c.closePath();
  });
  const { screen: s, bar } = CHARGER;
  at.box(s.x - 1, s.y - 1, s.w + 2, s.h + 2, "#59626c", 1.8);
  at.box(s.x, s.y, s.w, s.h, "#12201f", 1.2);
  at.box(bar.x, bar.y, bar.w, bar.h, "#2c4a46", 1.5);
  at.box(8, -36, 6, 11, "#343a43", 2);
  // Bollards either side keep bumpers off it.
  for (const bx of [-19]) {
    at.box(bx - 3, -20, 6, 21, celShade(YELLOW, 0.26), 3);
    at.box(bx - 3, -20, 4, 20, YELLOW, 2.4);
    at.rect(bx - 3, -13, 6, 3.4, "#24272d");
  }
}

/** Where the lance rests on the washer, and where its hose leaves, from the washer's foot. */
export const WASHER = { rest: { x: 13, y: -33 }, hose: { x: 6, y: -8 } } as const;
export function paintWasher(p: Paint) {
  const { x, y } = wash.washer;
  const at = placed(p, x, y);
  p.contact(x, y, 21, 5.6, 0.34);
  // The frame and push bar, the motor's yellow hood, the detergent tank, wheels.
  at.stroke(IRON, 3, (c) => {
    c.moveTo(-15, -4);
    c.lineTo(-15, -42);
    c.quadraticCurveTo(-14, -47, -8, -46);
  });
  at.box(-14, -26, 30, 21, celShade(YELLOW, 0.26), 5);
  at.box(-14, -26, 26, 14, YELLOW, 5);
  at.rect(-10, -25.4, 18, 1.2, EDGE);
  for (let i = 0; i < 4; i++) at.box(-9 + i * 4.6, -20, 2.4, 6, "#7a5f12", 1);
  at.box(4, -36, 12, 12, "rgba(120,196,226,0.92)", 2.4);
  at.box(4, -31, 12, 7, "#4f9fd6", [0, 0, 2.4, 2.4]);
  at.box(7, -38.6, 5, 3.4, "#24272d", 1);
  at.ellipse(8, -11, 3.4, 3.4, "#24272d");
  at.ellipse(8, -11, 2.4, 2.4, "#f2f4f5");
  at.stroke("#d5323a", 0.9, (c) => {
    c.moveTo(8, -11);
    c.lineTo(9.4, -12.6);
  });
  for (const wx of [-10, 11]) {
    at.ellipse(wx, -5, 5.4, 5.4, RUBBER);
    at.ellipse(wx, -5, 2.4, 2.4, "#aeb7bf");
  }
}

/** The lift's post: its two buttons and beacon, from the foot's middle; how high the car goes. */
export const LIFT = { button: { x: 0, y: -29 }, beacon: { x: 0, y: -57 }, rise: 62, half: 98, deck: 10 } as const;
export function paintLift(p: Paint) {
  const { post, car } = lift;
  // The base frame on the floor under the platform.
  p.contact(car.x, car.y, LIFT.half + 6, 9, 0.34);
  p.box(car.x - LIFT.half, car.y - 5, LIFT.half * 2, 6, celShade("#c23a34", 0.4), 1.6);
  p.box(car.x - LIFT.half, car.y - 6, LIFT.half * 2, 4, "#a8332f", 1.6);
  const at = placed(p, post.x, post.y);
  p.contact(post.x, post.y, 14, 4.6, 0.32);
  at.box(-9, -4, 18, 5, celShade(IRON, 0.3), 1.6);
  at.box(-6, -50, 12, 47, celShade("#d5323a", 0.28), 2.4);
  at.box(-6, -50, 9.4, 46, "#d5323a", 2.4);
  at.box(-6, -50, 12, 4, "#e8645f", [2.4, 2.4, 0, 0]);
  at.box(-5, -38, 10, 18, "#2b2f36", 1.6);
  at.ellipse(0, LIFT.button.y - 3, 2.6, 2.6, "#3fae6a");
  at.ellipse(0, LIFT.button.y + 4.4, 2.6, 2.6, "#d5323a");
  at.box(-2, -55, 4, 6, IRON, 1);
}
