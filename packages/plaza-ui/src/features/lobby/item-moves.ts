import type { ItemPlay } from "@plaza/contracts";
import {
  doodleAt,
  paintBall,
  paintBubble,
  paintBubbleBottle,
  paintCrane,
  paintDart,
  paintDrone,
  paintDuck,
  paintEightBall,
  paintFan,
  paintHoop,
  paintKite,
  paintPad,
  paintPadSheet,
  paintPencil,
  paintPocketPet,
  paintCarShelf,
  paintSnowGlobe,
  paintSpinner,
  paintWand,
  paintYoyoBare,
  paintYoyoPrint,
} from "./item-art";
import {
  HEN_BELLY,
  HEN_NECK,
  PACK_ITEM_ART,
  paintChicken,
  paintCoin,
  paintCoinFace,
  paintMaraca,
  paintStressBall,
  paintTopBody,
  paintTopFace,
  paintTopPeg,
  TOP_OPEN,
  TOP_TIP,
} from "./item-art-packs";
import {
  cord,
  type Ctx,
  floorShadow,
  hump,
  live,
  mix,
  Motes,
  type Point,
  ramp,
  type Rig,
  SIZE,
  stamp,
  TAU,
  toy,
  type Toy,
} from "./item-rig";
import { burst, click, noteOf, pluck, squeak, thud, tone, whoosh } from "./item-sound";
import {
  easeInCubic,
  easeOutCubic,
  noise1,
  smoothDamp,
  type Spin,
  spinState,
  type Spring,
  spring,
  stepSpin,
  stepSpring,
} from "./procedural";
import { chance } from "./world-play";

/**
 * How the inventory's first items play (the toys played in rhythm are item-toys.ts). Each is a
 * `ToyDef`: physics in `step`, the body in `pose`, the art at the hands in `draw`; see item-rig.ts.
 */

/** Seconds from the throw's start to the plane leaving the hand. */
export const PLANE_RELEASE = 0.3;
export const CAR_MS = 6_000;
/** The car is put down for this long before it drives, and picked up for as long at the end. */
export const CAR_PLACE = 0.42;
const HOOP_FLIGHT = 0.6;
const HOOP_RELEASE = 0.24;

/** Whether the shot from `key` drops in (about three in four). */
export const hoopScores = (key: string): boolean => chance(`${key}:hoop`) < 0.75;

// ---------------------------------------------------------------------------------------------
// Holding
// ---------------------------------------------------------------------------------------------

/** The hand that carries, bent a little forward, with an open palm under the item. */
const carry = (rig: Rig, x = 11, y = 3.4) => rig.put(1, x, y);
/** Where an item of the standard size sits on the carrying palm. */
const palm: Point = { x: 0, y: 0 };
const onPalm = (rig: Rig, up = 5.4): Point => {
  palm.x = rig.R.x + rig.dir * 0.3;
  palm.y = rig.R.y - up;
  return palm;
};
/** The point between both hands. */
const between: Point = { x: 0, y: 0 };
const midHands = (rig: Rig, dx = 0, dy = 0): Point => {
  between.x = (rig.L.x + rig.R.x) / 2 + dx;
  between.y = (rig.L.y + rig.R.y) / 2 + dy;
  return between;
};
const pack = (id: string) => PACK_ITEM_ART[id]!;

// ---------------------------------------------------------------------------------------------
// Squeezed: the ducks, the stress ball, the chicken
// ---------------------------------------------------------------------------------------------

type Squeeze = {
  q: Spring;
  out: boolean;
  /** The chicken's neck and legs, which flop after the rest. */
  head: Spring;
  legs: Spring;
};
/** How far a rubber chicken's neck hangs over when it is held by it. */
const LIMP = 1.05;
const squeeze = toy<Squeeze>({
  ms: 900,
  make: () => ({ q: spring(0), out: true, head: spring(LIMP), legs: spring(0) }),
  onPress: (rig, s) => {
    s.out = false;
    burst(rig.loud, 700, 0.06, 0.05);
  },
  step: (rig, s) => {
    // Squeezed in, let go: the rubber springs back past its shape and wobbles out.
    const held = rig.since < 0.12;
    // Foam comes back slowly, and swells a little past round before it settles.
    const foam = rig.item.id === "stress-ball";
    const give = foam ? 44 : 380;
    stepSpring(s.q, held && !rig.reduced ? 1 : 0, held ? 620 : give, held ? 26 : foam ? 5 : 9, rig.dt);
    if (rig.item.id === "squeaky-chicken") {
      const on = rig.on.x;
      stepSpring(s.head, mix(LIMP, 0.5, on) - s.q.x * 0.95 + rig.swing.x, 150, 6, rig.dt);
      stepSpring(s.legs, s.q.x * 0.75 * on + rig.swing.x * 1.4, 90, 5, rig.dt);
    }
    if (!held && !s.out) {
      s.out = true;
      const pitch = 2 ** (Math.min(12, rig.combo.step - 1) / 12);
      if (rig.item.id === "stress-ball") burst(rig.loud, 900, 0.16, 0.16, { to: 300, q: 0.7 });
      else if (rig.item.id === "squeaky-chicken") {
        tone(rig.loud, 700 * pitch, 0.32, { to: 420 * pitch, type: "sawtooth", vol: 0.05 });
        tone(rig.loud, 1400 * pitch, 0.3, { to: 800 * pitch, type: "triangle", vol: 0.06 });
      } else squeak(rig.loud, (rig.item.id === "golden-duck" ? 1.25 : 1) * pitch);
    }
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const q = s.q.x;
    carry(rig);
    // The chicken is slim: the hands start closer.
    const wide = rig.item.id === "squeaky-chicken" ? 4.2 : 5.6;
    const press = q * wide * 0.34;
    rig.put(0, -wide + press, 0.8 - q * 0.4, on);
    rig.put(1, wide - press, 0.8 - q * 0.4, on);
    rig.crouch = Math.max(0, q) * 1.1 * on;
    rig.look(2, 8, on * 0.8);
    // Every fifth squeeze in a row is worth a hop.
    if (rig.combo.step % 5 === 0) rig.bodyLift = 5 * hump(rig.since, 0.1, 0.22, 0.24, 0.42);
  },
  draw: (ctx, rig, s) => {
    const { id } = rig.item;
    if (id === "stress-ball") return drawFoam(ctx, rig, s);
    if (id === "squeaky-chicken") return drawHen(ctx, rig, s);
    const on = rig.on.x;
    const p = onPalm(rig);
    const m = midHands(rig, 0, -1.2);
    const q = s.q.x;
    const gold = id === "golden-duck";
    stamp(
      ctx,
      id,
      (c) => paintDuck(c, gold),
      mix(p.x, m.x, on),
      mix(p.y, m.y, on) + q * 1.1,
      SIZE * (1 + 0.12 * on),
      rig.swing.x * (1 - on),
      (rig.dir === -1 ? -1 : 1) * (1 - q * 0.2),
      1 + q * 0.26,
    );
    if (on > 0.3) {
      rig.grip(ctx, 0, 2 * on);
      rig.grip(ctx, 1, 2 * on);
    }
  },
});

/** The foam ball: it gives where the fingers are and swells out above and below them. */
function drawFoam(ctx: Ctx, rig: Rig, s: Squeeze): void {
  const on = rig.on.x;
  const p = onPalm(rig, 4.8);
  const m = midHands(rig, 0, -0.6);
  const size = SIZE * (1 + 0.16 * on);
  const q = s.q.x;
  ctx.save();
  ctx.translate(mix(p.x, m.x, on), mix(p.y, m.y, on));
  if (Math.abs(q) < 0.01 && Math.abs(s.q.v) < 0.05) stamp(ctx, "stress-ball", paintStressBall, 0, 0, size, rig.swing.x);
  else {
    ctx.scale(size / 24, size / 24);
    paintStressBall(ctx, q);
  }
  ctx.restore();
  if (on < 0.3) return;
  // Three fingers a side, the foam between them.
  ctx.fillStyle = rig.skin;
  ctx.beginPath();
  for (const side of [-1, 1] as const) {
    const h = side < 0 ? rig.L : rig.R;
    for (let i = -1; i <= 1; i++) {
      const x = h.x - side * (0.9 + (i === 0 ? 0.5 : 0)) * on;
      const y = h.y + 0.2 + i * 1.5;
      ctx.moveTo(x + 1.4 * on, y);
      ctx.ellipse(x, y, 1.4 * on, 0.72 * on, side * i * -0.3, 0, TAU);
    }
  }
  ctx.fill();
  rig.grip(ctx, 0, 1.7 * on);
  rig.grip(ctx, 1, 1.7 * on);
}

const paintLimpHen = (ctx: Ctx) => paintChicken(ctx, 0, LIMP, 0);
/** The chicken hangs from its neck in one fist; to squeeze it, both hands take it round the belly. */
function drawHen(ctx: Ctx, rig: Rig, s: Squeeze): void {
  const on = rig.on.x;
  const m = midHands(rig, 0, 0.4);
  const k = (SIZE * 1.3) / 24;
  const still =
    on < 0.01 && Math.abs(s.head.x - LIMP) + Math.abs(s.head.v) + Math.abs(s.legs.x) + Math.abs(s.legs.v) < 0.03;
  ctx.save();
  ctx.translate(mix(rig.R.x, m.x, on), mix(rig.R.y, m.y, on));
  ctx.rotate(rig.swing.x * 0.8 * (1 - on));
  ctx.scale(k * rig.dir, k);
  ctx.translate(0, -mix(HEN_NECK, HEN_BELLY, on));
  if (still) stamp(ctx, "squeaky-chicken:limp", paintLimpHen, 0, 0, 24);
  else paintChicken(ctx, s.q.x, s.head.x, s.legs.x);
  ctx.restore();
  rig.grip(ctx, 1, 2);
  if (on > 0.3) rig.grip(ctx, 0, 2 * on);
}

// ---------------------------------------------------------------------------------------------
// The RC car: put down, driven with a pad in both hands, picked up. world-items.ts drives it.
// ---------------------------------------------------------------------------------------------

/** The car is on the floor (not in the hand) at `t` seconds into its run. */
export const carOut = (rig: Rig): boolean =>
  rig.playing && !rig.reduced && rig.time > CAR_PLACE * 0.7 && rig.time < CAR_MS / 1000 - CAR_PLACE * 0.6;
const carBend = (t: number): number => {
  const end = CAR_MS / 1000;
  return Math.max(
    hump(t, 0, CAR_PLACE * 0.6, CAR_PLACE, CAR_PLACE + 0.25),
    hump(t, end - CAR_PLACE * 1.4, end - CAR_PLACE * 0.7, end - CAR_PLACE * 0.4, end),
  );
};
export type CarView = {
  /** Where the car is, from the driver, and how hard it steers (world-items.ts fills them in). */
  x: number;
  y: number;
  steer: number;
};
const car = toy<CarView>({
  ms: CAR_MS,
  front: false,
  make: () => ({ x: 0, y: 0, steer: 0 }),
  onPress: (rig) => {
    // Pressed on the move: the horn, and a spin (the floor drawing turns it).
    if (rig.combo.step > 1) {
      tone(rig.loud, 620, 0.12, { type: "square", vol: 0.04 });
      tone(rig.loud, 780, 0.16, { type: "square", vol: 0.04, delay: 0.14 });
      burst(rig.loud, 1500, 0.6, 0.05, { to: 900, q: 4, delay: 0.1 });
    }
  },
  pose: (rig, s) => {
    const t = rig.time;
    const down = rig.playing && !rig.reduced ? carBend(t) : 0;
    carry(rig);
    const pad = carOut(rig) ? ramp(t, CAR_PLACE, CAR_PLACE + 0.35) * (1 - ramp(t, 5.1, 5.4)) : 0;
    rig.put(0, -3.4, 2.4, pad);
    rig.put(1, 3.4 + s.steer * 0.5, 2.4 - Math.abs(s.steer) * 0.4, pad);
    rig.put(1, 9.5, 10.6, down);
    rig.crouch = 4.4 * down;
    rig.look(s.x, s.y, pad * 0.9);
    rig.look(8, 14, down);
    rig.turn = s.steer * 0.03 * pad;
  },
  draw: (ctx, rig) => {
    if (!carOut(rig)) {
      const p = onPalm(rig, 4.6 - (rig.playing ? carBend(rig.time) * 2.4 : 0));
      stamp(ctx, "rc-car", drawCarStill, p.x, p.y, SIZE, rig.swing.x, rig.dir);
      return;
    }
    // The controller, its aerial bending a little with the thumbs.
    const pad = ramp(rig.time, CAR_PLACE, CAR_PLACE + 0.35) * (1 - ramp(rig.time, 5.1, 5.4));
    if (pad < 0.05) return;
    const m = midHands(rig, 0, -0.6);
    ctx.save();
    ctx.globalAlpha *= pad;
    ctx.strokeStyle = "#3a3e4a";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(m.x + 2.4, m.y - 1);
    ctx.quadraticCurveTo(m.x + 2.8, m.y - 5, m.x + 3.4 + (rig.state as CarView).steer, m.y - 7.4);
    ctx.stroke();
    ctx.fillStyle = "#3a3e4a";
    ctx.beginPath();
    ctx.roundRect(m.x - 4, m.y - 1.8, 8, 4, 1.4);
    ctx.fill();
    ctx.fillStyle = "#ef4632";
    ctx.beginPath();
    ctx.arc(m.x + 2, m.y, 0.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#dfe3ea";
    ctx.beginPath();
    ctx.arc(m.x - 2 + (rig.state as CarView).steer * 0.5, m.y, 0.8, 0, TAU);
    ctx.fill();
    ctx.restore();
    rig.grip(ctx, 0, 1.8 * pad);
    rig.grip(ctx, 1, 1.8 * pad);
  },
});
/** On the palm and the shelf: three quarter view, wheels down. */
export function drawCarStill(ctx: Ctx) {
  paintCarShelf(ctx);
}

// ---------------------------------------------------------------------------------------------
// Wind: the desk fan runs on a motor, the pinwheel on breath
// ---------------------------------------------------------------------------------------------

export type Wind = { spin: Spin; push: Spring; top: number };
const fan = toy<Wind>({
  ms: 5_000,
  front: false,
  make: () => ({ spin: spinState(), push: spring(0), top: 24 }),
  onPress: (rig, s) => {
    // Off, low, high, higher: every press while it runs turns it up.
    s.top = 20 + Math.min(4, rig.combo.step) * 9;
    s.push.v -= 9;
    click(rig.loud, 0.4);
    burst(rig.loud, 260, 1.4, 0.05, { to: 620, q: 0.6 });
  },
  step: (rig, s) => {
    stepSpin(s.spin, rig.playing && !rig.reduced, s.top, 0.35, 0.8, 5, rig.dt);
    stepSpring(s.push, 0, 160, 11, rig.dt);
  },
  pose: (rig) => {
    const on = rig.on.x;
    carry(rig, 11, 2.4);
    rig.put(1, 12, -1.5 + noise1(rig.time * 9, 3) * 0.3, on);
    rig.look(14, -8, on * 0.5);
  },
  draw: (ctx, rig, s) => {
    const p = onPalm(rig, 5.2);
    // The motor's kick, and a buzz in the hand that grows with the speed.
    const buzz = s.spin.speed > 1 ? Math.sin(rig.now * 0.09) * 0.012 * s.spin.speed * 0.05 : 0;
    const rot = s.push.x * 0.3 + buzz + rig.swing.x * 0.6;
    if (s.spin.speed < 0.02) {
      stamp(ctx, "desk-fan", (c) => paintFan(c), p.x, p.y, SIZE, rot);
      return;
    }
    live(ctx, p.x, p.y, SIZE, rot, () => {
      paintFan(ctx, s.spin.angle, true);
      // Fast blades leave a disc behind them.
      const blur = Math.min(1, s.spin.speed / 40);
      ctx.fillStyle = `rgba(150,215,245,${0.35 * blur})`;
      ctx.beginPath();
      ctx.arc(0, -2, 7.4, 0, TAU);
      ctx.fill();
    });
    rig.grip(ctx, 1, 1.9);
  },
});

const pinwheel = toy<Wind>({
  ms: 1_700,
  front: false,
  make: () => ({ spin: spinState(), push: spring(0), top: 0 }),
  onPress: (rig) => burst(rig.loud, 900, 0.45, 0.09, { to: 420, q: 0.5, delay: 0.26 }),
  step: (rig, s) => {
    // A breath in, a breath out: the puff pushes the sails, then they run down on their own.
    const puff = !rig.reduced && rig.since > 0.26 && rig.since < 0.7 ? 1 : 0;
    s.spin.speed = Math.min(44, s.spin.speed + puff * 80 * rig.dt);
    const walked = Math.min(8, Math.abs(rig.vx.x) * 0.06);
    if (s.spin.speed < walked) s.spin.speed = walked;
    stepSpin(s.spin, false, 0, 1, 0.55, 1.6, rig.dt);
  },
  pose: (rig) => {
    const on = rig.on.x;
    carry(rig, 11, 2);
    rig.put(1, 9.5, -4, on);
    const t = rig.since;
    const inhale = hump(t, 0, 0.22, 0.26, 0.4) * on;
    const blow = hump(t, 0.26, 0.36, 0.62, 0.9) * on;
    rig.look(14, -14, on);
    rig.crouch = blow * 0.8 - inhale * 0.7;
    rig.maskDown = hump(t, 0, 0.2, 0.75, 1.05) * on;
    rig.lookX += rig.dir * (blow * 1.8 - inhale * 0.8);
  },
  draw: (ctx, rig, s) => {
    const x = rig.R.x + rig.dir * 0.2;
    const y = rig.R.y - 5.4;
    live(ctx, x, y, SIZE * 1.1, rig.swing.x * 0.7, () => pack("pinwheel")(ctx, 0.0264 + s.spin.angle / (TAU * 12)));
    rig.grip(ctx, 1);
    const t = rig.since;
    if (t > 0.28 && t < 0.8 && rig.on.x > 0.2) {
      ctx.strokeStyle = `rgba(225,240,250,${0.8 * (1 - ramp(t, 0.55, 0.8))})`;
      ctx.lineWidth = 0.6;
      ctx.lineCap = "round";
      const from = rig.dir * 4;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        const k = ((t - 0.28) * 4 + i * 0.3 + 1) % 1;
        const px = mix(from, x, k);
        ctx.moveTo(px, -12 + (y + 12) * k + i * 1.6);
        ctx.lineTo(px + rig.dir * 2.4, -12 + (y + 12) * Math.min(1, k + 0.2) + i * 1.8);
      }
      ctx.stroke();
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Paper: the pad and the plane
// ---------------------------------------------------------------------------------------------

const DOODLE_S = 3.4;
const pad = toy<{ ink: number; heard: number }>({
  ms: 4_000,
  make: () => ({ ink: 1, heard: 0 }),
  step: (rig, s) => {
    s.ink = rig.playing && !rig.reduced ? Math.min(1, Math.max(0, (rig.since - 0.3) / DOODLE_S)) : 1;
    const beat = Math.floor(rig.since * 5);
    if (rig.on.x > 0.8 && s.ink < 1 && beat !== s.heard) burst(rig.loud, 3800, 0.09, 0.025, { q: 1.5 });
    s.heard = beat;
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    carry(rig, 10.4, 3);
    rig.put(0, -5.6, 2.6, on);
    const [x, y] = doodleAt(s.ink);
    // The writing hand follows the line; done, it lifts off to look at the result.
    const done = ramp(rig.since, DOODLE_S + 0.3, DOODLE_S + 0.5);
    rig.put(1, 2.8 + x * 0.62 + done * 4, -0.2 + y * 0.5 - done * 2.4, on);
    rig.look(0, 10, on);
    rig.tilt += Math.sin(rig.time * 1.7) * 0.04 * on;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 3.6);
    if (on < 0.02) {
      stamp(ctx, "sketch-pad", paintPad, p.x, p.y, SIZE, rig.swing.x);
      return;
    }
    const x = mix(p.x, rig.L.x + (rig.toe === 0 ? 5.4 : rig.dir * 4), on);
    const y = mix(p.y, rig.L.y - 2.6, on);
    live(ctx, x, y, SIZE * (1 + 0.25 * on), -0.09 * (1 - on * 0.4) + rig.swing.x, () => paintPadSheet(ctx, s.ink));
    rig.grip(ctx, 0);
    const [ix, iy] = doodleAt(s.ink);
    const k = (SIZE * 1.25) / 24;
    const lift = ramp(rig.since, DOODLE_S + 0.3, DOODLE_S + 0.5) * 3 + (1 - on) * 2;
    // The pencil's point is on the line; the hand holds it from above.
    live(ctx, x + ix * k + 2.1, y + iy * k - 3 - lift, SIZE, 0.6, () => paintPencil(ctx));
    rig.grip(ctx, 1);
  },
});

/** world-items.ts hands over what throws a plane into the room (see `bindItemFx`). */
const paintPlaneRight = (ctx: Ctx) => paintDart(ctx, -0.36, 0.06, -0.3, 0.7, 0.52);
const paintPlaneLeft = (ctx: Ctx) => paintDart(ctx, Math.PI + 0.36, 0.06, 0.3, 0.7, 0.52);
export const planeThrow: { go: ((rig: Rig) => void) | null } = { go: null };
const plane = toy<{ gone: boolean }>({
  ms: 1_900,
  gap: 500,
  front: false,
  make: () => ({ gone: false }),
  onPress: (rig, s) => {
    s.gone = rig.reduced;
    if (rig.reduced) planeThrow.go?.(rig);
  },
  step: (rig, s) => {
    if (!s.gone && rig.press && rig.since >= PLANE_RELEASE) {
      s.gone = true;
      planeThrow.go?.(rig);
      whoosh(rig.loud, 0.35, 0.1);
    }
  },
  pose: (rig) => {
    carry(rig);
    if (rig.reduced || rig.since > 1.9) return;
    const t = rig.since;
    // Back over the shoulder, a snap forward, the arm follows through; then the next one is folded.
    const back = hump(t, 0, 0.2, 0.22, 0.31);
    const through = hump(t, 0.23, 0.32, 0.42, 0.75);
    const fold = hump(t, 0.75, 1, 1.45, 1.75);
    if (rig.toe === 0) {
      rig.put(1, 13.6, -11.5, back);
      rig.put(1, rig.back ? 6 : 5, rig.back ? -12 : 6.5, through);
    } else {
      rig.put(1, -22, -9, back);
      rig.put(1, 19, -3, through);
    }
    rig.put(0, -9, -3, back);
    rig.turn = rig.dir * (0.1 * through - 0.09 * back);
    rig.crouch = 1.4 * back;
    const press = Math.sin(t * 22) * 0.5;
    rig.put(0, -2.4 - press, 2, fold);
    rig.put(1, 2.4 + press, 2, fold);
    rig.look(0, 8, fold);
  },
  draw: (ctx, rig) => {
    const t = rig.reduced ? 9 : rig.since;
    if (t >= PLANE_RELEASE && t < 1.1) return;
    const p = onPalm(rig, 2.6);
    const m = midHands(rig, 0, -2.6);
    const grow = t > 1 && t < 9 ? ramp(t, 1.1, 1.45) : 1;
    const k = t < 9 && t > 1 ? 1 - ramp(t, 1.45, 1.75) : 0;
    const aim = t < PLANE_RELEASE ? -0.5 * ramp(t, 0, 0.2) : 0;
    // Pinched by the keel, nose out the way they face.
    const right = rig.dir === 1;
    stamp(
      ctx,
      right ? "paper-plane:right" : "paper-plane:left",
      right ? paintPlaneRight : paintPlaneLeft,
      mix(p.x + rig.dir * 0.8, m.x, k),
      mix(p.y, m.y, k),
      SIZE * 1.15,
      rig.dir * aim + rig.swing.x,
      grow,
      0.3 + 0.7 * grow,
    );
    rig.grip(ctx, 1, 1.8);
  },
});

// ---------------------------------------------------------------------------------------------
// Shaken: the globe, the maracas, the lava lamp
// ---------------------------------------------------------------------------------------------

/** The shake shared by all three: how hard (0..1), and where in the swing. */
type Shake = { force: number; phase: number };
const stepShake = (rig: Rig, s: Shake, rate: number, hold: number): boolean => {
  const target = !rig.reduced && rig.since < hold ? 1 : 0;
  s.force += (target - s.force) * (1 - Math.exp(-rig.dt / (target ? 0.07 : 0.16)));
  const before = Math.floor(s.phase / Math.PI);
  s.phase += rate * rig.dt * (0.35 + 0.65 * s.force);
  return Math.floor(s.phase / Math.PI) !== before && s.force > 0.35;
};

const FLAKES = 20;
const globe = toy<Shake & { p: Float32Array }>({
  ms: 3_600,
  chain: 1_600,
  make: () => {
    const p = new Float32Array(FLAKES * 4);
    for (let i = 0; i < FLAKES; i++) {
      p[i * 4] = Math.sin(i * 2.4) * (2 + (i % 5) * 1.1);
      p[i * 4 + 1] = 3.4 - (i % 3) * 0.3;
    }
    return { force: 0, phase: 0, p };
  },
  step: (rig, s) => {
    if (stepShake(rig, s, 27, 0.75)) burst(rig.loud, 5200, 0.05, 0.03, { q: 0.7 });
    // Real flakes in water: thrown by the shake, dragged, sinking, kept inside the glass.
    const ax = Math.sin(s.phase) * s.force * 420;
    const ay = Math.cos(s.phase * 1.3) * s.force * 260 - s.force * 90;
    const dt = Math.min(0.04, rig.dt);
    const drag = Math.exp(-2.6 * dt);
    for (let i = 0; i < FLAKES; i++) {
      const o = i * 4;
      const own = 0.7 + chance(`flake${i}`) * 0.6;
      s.p[o + 2] = (s.p[o + 2]! + (ax * own + Math.sin(rig.now * 0.002 + i) * 3) * dt) * drag;
      s.p[o + 3] = (s.p[o + 3]! + (ay * own + 9 * own) * dt) * drag;
      let x = s.p[o]! + s.p[o + 2]! * dt;
      let y = s.p[o + 1]! + s.p[o + 3]! * dt;
      const r = Math.hypot(x, y + 1.4);
      if (r > 7.4) {
        x *= 7.4 / r;
        y = (y + 1.4) * (7.4 / r) - 1.4;
        s.p[o + 2]! *= -0.3;
        s.p[o + 3]! *= -0.3;
      }
      const snow = 3.8 - Math.abs(x) * 0.12;
      if (y > snow) {
        y = snow;
        s.p[o + 2] = s.p[o + 3] = 0;
      }
      s.p[o] = x;
      s.p[o + 1] = y;
    }
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const x = Math.sin(s.phase) * 2.6 * s.force;
    const y = Math.cos(s.phase * 1.3) * 1.2 * s.force;
    // Shaken low, then held up to watch it settle.
    const watch = ramp(rig.since, 0.8, 1.2);
    carry(rig);
    rig.put(0, -4.8 + x, 3.6 + y - watch * 1.8, on);
    rig.put(1, 4.8 + x, 3.6 + y - watch * 1.8, on);
    rig.look(x * 2, 4 - watch * 6, on);
    rig.crouch = 0.7 * s.force;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5.4);
    const m = midHands(rig, 0, -3.4);
    const x = mix(p.x, m.x, on);
    const y = mix(p.y, m.y, on);
    const size = SIZE * (1 + 0.28 * on);
    stamp(ctx, "snow-globe:bare", (c) => paintSnowGlobe(c, true), x, y, size, Math.sin(s.phase) * 0.12 * s.force);
    const k = size / 24;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    for (let i = 0; i < FLAKES; i++) {
      const fx = x + s.p[i * 4]! * k;
      const fy = y + s.p[i * 4 + 1]! * k;
      const r = (i % 3 ? 0.6 : 0.85) * k;
      ctx.moveTo(fx + r, fy);
      ctx.arc(fx, fy, r, 0, TAU);
    }
    ctx.fill();
    if (on > 0.3) {
      rig.grip(ctx, 0, 2 * on);
      rig.grip(ctx, 1, 2 * on);
    }
  },
});

const maracas = toy<Shake>({
  ms: 1_500,
  make: () => ({ force: 0, phase: 0 }),
  step: (rig, s) => {
    const rate = 15 + Math.min(6, rig.combo.step) * 1.4;
    if (stepShake(rig, s, rate, 1.1)) {
      const strong = Math.floor(s.phase / Math.PI) % 4 === 0;
      burst(rig.loud, strong ? 5200 : 6600, 0.055, strong ? 0.2 : 0.12, { q: 1.2 });
    }
  },
  pose: (rig, s) => {
    // One in each hand, one up while the other is down; the whole body keeps the beat.
    const on = rig.on.x;
    const w = Math.sin(s.phase);
    rig.put(0, -11.2, 3.4);
    carry(rig, 11.2, 3.4);
    rig.put(0, -10 - w, -1.4 - w * 3.2, on);
    rig.put(1, 10 - w, -1.4 + w * 3.2, on);
    const half = Math.sin(s.phase / 2);
    rig.crouch = (0.8 + 0.8 * Math.abs(half)) * s.force;
    rig.turn = half * 0.07 * s.force;
    rig.look(half * 16, -10, on);
    if (!rig.walking)
      rig.kick =
        Math.max(0, Math.sin(s.phase / 2)) * 0.9 * s.force - Math.max(0, -Math.sin(s.phase / 2)) * 0.9 * s.force;
  },
  draw: (ctx, rig, s) => {
    const w = Math.cos(s.phase) * 0.45 * s.force;
    for (const slot of [0, 1] as const) {
      const p = slot === 0 ? rig.L : rig.R;
      const side = slot === 0 ? -1 : 1;
      const rot = side * (0.18 + 0.12 * rig.on.x) + (slot === 0 ? -w : w) + rig.swing.x;
      const size = SIZE * 1.05;
      // Turned about the fist round the handle.
      const reach = 5.6 * (size / 24);
      stamp(
        ctx,
        `maraca${slot}`,
        (c) => paintMaraca(c, side),
        p.x + Math.sin(rot) * reach,
        p.y - Math.cos(rot) * reach,
        size,
        rot,
      );
      rig.grip(ctx, slot);
    }
  },
});

const lava = toy<Shake & { heat: number }>({
  ms: 3_800,
  chain: 1_800,
  make: () => ({ force: 0, phase: 0, heat: 0 }),
  step: (rig, s) => {
    stepShake(rig, s, 17, 0.5);
    s.heat += rig.dt * (rig.reduced ? 0 : 0.12 + 3.2 * Math.exp(-rig.since / 1.3) * (rig.press ? 1 : 0));
  },
  onPress: (rig) => {
    for (let i = 0; i < 4; i++)
      tone(rig.loud, 150 + i * 40, 0.14, { to: 260 + i * 60, vol: 0.09, delay: 0.1 + i * 0.16 });
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const x = Math.sin(s.phase) * 2 * s.force;
    carry(rig, 11, 3.6);
    rig.put(0, -3.8 + x, 4.6, on);
    rig.put(1, 3.8 + x, 1, on);
    rig.look(x, 2, on);
    rig.tilt += Math.sin(rig.time * 2.2) * 0.05 * on;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5.6);
    const m = midHands(rig, 0, -3);
    live(
      ctx,
      mix(p.x, m.x, on),
      mix(p.y, m.y, on),
      SIZE * (1.05 + 0.25 * on),
      Math.sin(s.phase) * 0.14 * s.force + rig.swing.x,
      () => pack("lava-lamp")(ctx, s.heat / 10 + 0.001),
    );
    if (on > 0.3) {
      rig.grip(ctx, 0, 2 * on);
      rig.grip(ctx, 1, 2 * on);
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Things that spin: the fidget spinner, the top, the coin, the music box
// ---------------------------------------------------------------------------------------------

const spinner = toy<{ spin: Spin; lean: Spring }>({
  ms: 2_600,
  make: () => ({ spin: spinState(), lean: spring(0) }),
  onPress: (rig, s) => {
    s.spin.speed = Math.min(72, s.spin.speed + 26);
    s.lean.v += 5;
    burst(rig.loud, 2600, 0.05, 0.08, { q: 2 });
    burst(rig.loud, 700 + s.spin.speed * 14, 1.2, 0.035, { to: 500, q: 5 });
  },
  step: (rig, s) => {
    stepSpin(s.spin, false, 0, 1, 0.16, 2.2, rig.dt);
    stepSpring(s.lean, 0, 90, 6, rig.dt);
  },
  pose: (rig) => {
    const on = rig.on.x;
    const t = rig.since;
    carry(rig);
    rig.put(1, 5.4, 1.4, on);
    // The other hand flicks: a finger back, across, and away.
    const flick = hump(t, 0, 0.07, 0.2, 0.42);
    rig.put(0, mix(-7, 1.2, ramp(t, 0.02, 0.12)), mix(-1, -4.4, ramp(t, 0.02, 0.12)), flick * on);
    rig.look(5, 4, on * 0.8);
  },
  draw: (ctx, rig, s) => {
    const p = onPalm(rig, 5);
    // A spinning rotor holds itself up and nods slowly, like any gyroscope.
    const w = s.spin.speed;
    const nod = Math.sin(rig.now / 260) * 0.09 * Math.min(1, w / 30);
    ctx.fillStyle = `rgba(255,240,190,${Math.min(0.25, w * 0.004)})`;
    live(
      ctx,
      p.x,
      p.y,
      SIZE * 1.05,
      nod + s.lean.x * 0.4 + rig.swing.x,
      () => paintSpinner(ctx, rig.dir * s.spin.angle, Math.min(1, w / 34)),
      1,
      1 - Math.abs(nod),
    );
    ctx.fillStyle = rig.skin;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 0.2, 1.1, 0, TAU);
    ctx.fill();
  },
});

/** Seconds: wound and thrown, then free on the floor until it runs down. */
const TOP_THROW = 0.34;
/** And from the hand to the floor. */
const TOP_FALL = 0.18;
type TopState = {
  spin: Spin;
  x: number;
  y: number;
  out: boolean;
  lean: Spring;
  back: Spring;
  /** Which way it leans, walking round (the precession). */
  turn: number;
  /** The tilt it was picked up at, and how open its face was. */
  fell: number;
  open: number;
};
/** The top standing on its tip at the origin, spinning. */
function drawTop(ctx: Ctx, angle: number, blur: number, open: number): void {
  const k = SIZE / 24;
  stamp(ctx, "spinning-top:body", paintTopBody, 0, -TOP_TIP * k, SIZE);
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(0, -TOP_TIP);
  paintTopFace(ctx, angle, blur, open);
  ctx.restore();
  stamp(ctx, "spinning-top:peg", paintTopPeg, 0, -TOP_TIP * k, SIZE);
}
const top = toy<TopState>({
  ms: 5_200,
  chain: 4_600,
  make: () => ({
    spin: spinState(),
    x: 0,
    y: 0,
    out: false,
    lean: spring(0),
    back: spring(0),
    turn: 0,
    fell: 0,
    open: TOP_OPEN,
  }),
  onPress: (rig, s) => {
    // Already on the floor: a lash with the string whips it up again.
    if (s.out && rig.combo.step > 1) {
      s.spin.speed = Math.min(62, s.spin.speed + 20);
      s.lean.v += 5 * (chance(rig.press!.key) < 0.5 ? -1 : 1);
      burst(rig.loud, 3000, 0.06, 0.2, { to: 900 });
    } else s.out = false;
    whoosh(rig.loud, 0.3, 0.08);
  },
  step: (rig, s) => {
    if (!s.out && rig.playing && !rig.reduced && rig.time >= TOP_THROW && rig.time < 1) {
      s.out = true;
      s.x = rig.x + rig.dir * 17;
      s.y = rig.y + 15;
      s.spin.speed = 44;
      s.lean.x = 0.5;
      s.turn = 0;
      thud(rig.loud, 0.6);
      burst(rig.loud, 380, 2.4, 0.03, { q: 6 });
    }
    if (s.out && !rig.playing) {
      s.out = false;
      s.fell = s.lean.x * Math.cos(s.turn);
      s.back.x = 1;
      s.back.v = 0;
    }
    stepSpin(s.spin, false, 0, 1, 0.1, 6.4, rig.dt);
    // Slow tops lean out and wobble wide before they fall over.
    const tired = 1 - ramp(s.spin.speed, 3, 24);
    stepSpring(s.lean, s.out ? 0.05 + tired * 0.75 : 0, 60, 7, rig.dt);
    // The slower it spins, the faster that lean walks round.
    s.turn += rig.dt * (3.6 + 5.4 * (1 - Math.min(1, s.spin.speed / 40)));
    smoothDamp(s.back, 0, 0.16, rig.dt);
    if (s.out && !rig.reduced) {
      s.x += Math.cos(rig.now * 0.0011) * 3 * rig.dt * Math.min(1, s.spin.speed / 20);
      s.y += Math.sin(rig.now * 0.0014) * 1.5 * rig.dt * Math.min(1, s.spin.speed / 20);
    }
  },
  pose: (rig, s) => {
    carry(rig);
    if (rig.reduced) return;
    const t = rig.time;
    const thrown = rig.playing ? hump(t, 0, 0.16, TOP_THROW + 0.12, 0.8) : 0;
    const back = ramp(t, 0.2, TOP_THROW);
    // String pulled back across the body, the top let go toward the floor.
    rig.put(1, mix(4, 13, back), mix(-4, 7, back), thrown);
    rig.put(0, mix(-2, -11, back), mix(-3, 0, back), thrown);
    rig.crouch = 2.6 * hump(t, 0.16, TOP_THROW, 0.45, 0.8) * (rig.playing ? 1 : 0);
    // The lash, whenever pressed again.
    const lash = rig.combo.step > 1 ? hump(rig.since, 0, 0.12, 0.16, 0.45) : 0;
    rig.put(1, mix(13, 6, ramp(rig.since, 0.08, 0.2)), mix(-9, 6, ramp(rig.since, 0.08, 0.2)), lash);
    if (s.out) rig.look(s.x - rig.x, 14, rig.on.x);
    const pick = s.back.x > 0.02 ? s.back.x : 0;
    rig.put(1, 12, 9, pick);
    rig.crouch += 2.4 * pick;
  },
  draw: (ctx, rig, s) => {
    const tip = (TOP_TIP * SIZE) / 24;
    if (!s.out) {
      // Picked up: a little arc from where it fell over into the palm.
      const p = onPalm(rig, 0.2);
      const k = ramp(s.back.x, 0, 1);
      ctx.translate(mix(p.x, s.x - rig.x, k), mix(p.y, s.y - rig.y + rig.lift, k) - Math.sin(k * Math.PI) * 5);
      ctx.rotate(rig.swing.x + k * s.fell);
      drawTop(ctx, s.spin.angle, 0, mix(TOP_OPEN, s.open, k));
      return;
    }
    // Out of the hand, down onto its tip, two quick hops, then it stands.
    const f = rig.time - TOP_THROW;
    const fall = Math.min(1, f / TOP_FALL);
    const hop = f > TOP_FALL ? 2.6 * Math.exp((TOP_FALL - f) * 8) * Math.abs(Math.sin((f - TOP_FALL) * 17)) : 0;
    const x = mix(rig.R.x, s.x - rig.x, fall);
    const floor = s.y - rig.y + rig.lift;
    const y = mix(rig.R.y + tip, floor, fall * fall) - hop;
    // It stands on its point and leans round it, now to the side, now to and from us.
    const lean = s.lean.x * Math.cos(s.turn);
    const speed = s.spin.speed;
    if (rig.combo.step > 1 && rig.since < 0.4) {
      const k = ramp(rig.since, 0.05, 0.18);
      const loose = ramp(rig.since, 0.18, 0.4);
      cord(
        ctx,
        rig.R.x,
        rig.R.y,
        mix(rig.R.x, x, k * (1 - loose)),
        mix(rig.R.y, y - 4, k * (1 - loose)) + loose * 6,
        5,
        "#f1ede2",
        0.7,
      );
    }
    floorShadow(ctx, x + 0.6 + Math.sin(lean) * tip * 0.5, floor, 4.2, floor - y);
    if (speed > 12 && fall === 1) {
      // Rings of air low round the tip.
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.45, (speed - 12) / 60)})`;
      ctx.lineWidth = 0.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      const a = s.spin.angle * 0.3;
      ctx.ellipse(x, floor, 6.4, 2.3, 0, a, a + 1.7);
      ctx.moveTo(x + Math.cos(a + 3.4) * 5, floor + Math.sin(a + 3.4) * 1.8);
      ctx.ellipse(x, floor, 5, 1.8, 0, a + 3.4, a + 4.6);
      ctx.stroke();
    }
    ctx.translate(x, y);
    ctx.rotate(lean);
    s.open = Math.max(0.1, Math.min(0.72, TOP_OPEN + s.lean.x * Math.sin(s.turn) * 0.42));
    drawTop(ctx, s.spin.angle, ramp(speed, 5, 26), s.open);
  },
});

const COIN_UP = 0.16;
const COIN_AIR = 0.78;
const COIN_SIZE = SIZE * 0.86;
/** Held a little open to the light. */
const COIN_REST = 0.55;
const paintTails = (ctx: Ctx) => paintCoinFace(ctx, true);
const paintHeads = (ctx: Ctx) => paintCoinFace(ctx, false);
const stampedFace = (ctx: Ctx, tails: boolean) =>
  stamp(ctx, tails ? "lucky-coin:tails" : "lucky-coin:heads", tails ? paintTails : paintHeads, 0, 0, 24);
/** The side the line over their head names (`lines` in the contract: heads first, picked by the same seed). */
export const coinTails = (key: string): boolean => chance(key) >= 0.5;
function drawCoin(ctx: Ctx, x: number, y: number, angle: number, flat = 1): void {
  const k = COIN_SIZE / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k * flat);
  paintCoin(ctx, angle, stampedFace);
  ctx.restore();
}
const coin = toy<{ caught: boolean }>({
  ms: 1_900,
  chain: 0,
  gap: 600,
  make: () => ({ caught: true }),
  onPress: (rig, s) => {
    s.caught = false;
    tone(rig.loud, 2800, 0.5, { to: 2700, vol: 0.06, delay: COIN_UP });
  },
  step: (rig, s) => {
    const t = rig.since - COIN_UP;
    if (!s.caught && t >= COIN_AIR) {
      s.caught = true;
      thud(rig.loud, 0.7);
    }
  },
  pose: (rig) => {
    carry(rig);
    if (rig.reduced) return;
    const t = rig.since;
    const on = rig.on.x;
    const dip = hump(t, 0, 0.09, 0.1, COIN_UP);
    const flick = hump(t, 0.1, COIN_UP, 0.24, 0.5);
    const slap = hump(t, COIN_UP + COIN_AIR - 0.12, COIN_UP + COIN_AIR, 1.35, 1.7);
    rig.put(1, 8, 2, on);
    rig.put(1, 8, 5, dip);
    rig.put(1, 8.4, -3.4, flick);
    // Caught on the back of the other hand, covered, and shown.
    const lid = ramp(t, 1.12, 1.3);
    rig.put(0, 0.6, 2.8, slap);
    rig.put(1, 1.4 + lid * 7, 1 - lid * 2, slap);
    const k = Math.min(1, Math.max(0, (t - COIN_UP) / COIN_AIR));
    rig.look(7, t < COIN_UP + COIN_AIR ? 2 - 4 * 30 * k * (1 - k) : 6, on);
    rig.crouch = dip * 1.2 + slap * 0.6;
  },
  draw: (ctx, rig) => {
    const t = rig.reduced ? 9 : rig.since;
    const u = (t - COIN_UP) / COIN_AIR;
    const landed = TAU * 4 + (rig.press && coinTails(rig.press.key) ? Math.PI : 0) + 0.45;
    if (u > 0 && u < 1) {
      const x = mix(rig.R.x + rig.dir * 5 * Math.sin(u * Math.PI), rig.px(1), u * u);
      const y = -1 - 4 * 27 * u * (1 - u) + 3 * u;
      // Four whole turns off the thumb, and half a one more for tails.
      drawCoin(ctx, x, y, mix(COIN_REST, landed, u));
      return;
    }
    const p = onPalm(rig, 3.6);
    if (u >= 1 && t < 1.7) {
      // On the back of the left hand, under the right one until it lifts; then rolled back into the palm.
      const back = ramp(t, 1.4, 1.7);
      const home = TAU * 5 + COIN_REST;
      const hop = Math.sin(back * Math.PI) * 3;
      drawCoin(
        ctx,
        mix(rig.L.x, p.x, back),
        mix(rig.L.y - 2, p.y, back) - hop,
        mix(landed, home, back),
        mix(0.72, 1, back),
      );
      if (t < 1.3) rig.grip(ctx, 1, 2.6);
      return;
    }
    drawCoin(ctx, p.x, p.y, COIN_REST + rig.swing.x);
    rig.grip(ctx, 1, 1.6);
  },
});

const musicBox = toy<{ turn: number; speed: number; wound: number; note: number; at: number; notes: Motes }>({
  ms: 2_800,
  chain: 3_200,
  make: () => ({ turn: 0, speed: 0, wound: 0, note: 0, at: 0, notes: new Motes(8) }),
  onPress: (rig, s) => {
    // Each press winds the spring; the tune goes on from where it stopped.
    s.wound = Math.min(24, s.wound + 7);
    for (let i = 0; i < 5; i++) burst(rig.loud, 2600, 0.02, 0.09, { q: 3, delay: i * 0.09 });
  },
  step: (rig, s) => {
    const go = s.wound > 0 && rig.since > 0.5 && !rig.reduced;
    s.speed += ((go ? 2.4 + Math.min(1.6, s.wound * 0.12) : 0) - s.speed) * (1 - Math.exp(-rig.dt / 0.3));
    s.turn += s.speed * rig.dt;
    s.notes.step(rig.dt, -10, 0.4, 24);
    if (!go) return;
    s.at -= rig.dt * (0.6 + s.speed * 0.22);
    if (s.at > 0) return;
    s.at = 0.24;
    s.wound -= 1;
    const step = TUNE[s.note % TUNE.length]!;
    s.note++;
    pluck(rig.loud, noteOf(step, 784), 0.9, 0.07);
    const n = s.notes.add();
    n.x = rig.x + rig.dir * (13 + step * 0.6);
    n.y = rig.y - rig.lift - 6;
    n.vx = rig.dir * (s.note % 2 ? 9 : 3);
    n.vy = -14;
    n.life = 1.3;
    n.a = s.note;
    n.r = 1;
  },
  pose: (rig) => {
    const on = rig.on.x;
    carry(rig);
    rig.put(0, -4.4, 4.6, on);
    rig.put(1, 4.6, 4.6, on);
    // The crank is on its right side: the hand goes round with it while winding.
    const wind = hump(rig.since, 0.02, 0.12, 0.45, 0.6);
    const a = rig.since * 22;
    rig.put(1, 8.4 + Math.cos(a) * 1.3, 0.4 + Math.sin(a) * 1.8, wind);
    rig.look(0, 5, on);
    rig.tilt += Math.sin(rig.time * 3.2) * 0.06 * on;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5);
    const x = mix(p.x, rig.L.x + rig.dir * 4.6, on);
    const y = mix(p.y, rig.L.y - 5, on);
    live(ctx, x, y, SIZE * (1 + 0.2 * on), rig.swing.x * (1 - on), () =>
      pack("music-box")(ctx, s.turn / (TAU * 3) + 0.0001),
    );
    rig.grip(ctx, 0, 2 * on);
    if (on > 0.4) rig.grip(ctx, 1, 1.9);
    drawNotes(ctx, rig, s.notes);
  },
});
/** An original little figure on the five-note scale. */
const TUNE = [4, 2, 3, 0, 2, 4, 5, 4, 3, 2, 0, 1, 2, 5, 4, 2] as const;
const NOTE_COLOURS = ["#f04e8f", "#3cb2e6", "#f8b738", "#3fae62"];
/** Little quavers floating up. */
export function drawNotes(ctx: Ctx, rig: Rig, notes: Motes): void {
  for (let i = 0; i < notes.count; i++) {
    const n = notes.list[i]!;
    const x = n.x - rig.x;
    const y = n.y - rig.y + rig.lift;
    const alpha = Math.min(1, n.age * 8, (n.life - n.age) * 3);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ctx.strokeStyle = NOTE_COLOURS[Math.floor(n.a) % 4]!;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.5, 1.1, -0.4, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 1.3, y - 0.3);
    ctx.lineTo(x + 1.3, y - 5);
    ctx.quadraticCurveTo(x + 3.4, y - 4.2, x + 3, y - 2.2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// The yo-yo: throw and sleep, round the world, walk the dog
// ---------------------------------------------------------------------------------------------

/** Wound up, it lies against the palm, a little above the hand. */
const YOYO_HELD = -2.6;
const yoyo = toy<{ x: Spring; y: Spring; spin: Spin; down: boolean; caught: boolean }>({
  ms: 1_750,
  make: () => ({ x: spring(0), y: spring(YOYO_HELD), spin: spinState(), down: false, caught: true }),
  onPress: (rig, s) => {
    s.down = s.y.x > 7 || Math.abs(s.x.x) > 7;
    s.caught = false;
    s.spin.speed = 60;
    whoosh(rig.loud, 0.25, 0.07);
    burst(rig.loud, 1200, 0.9, 0.02, { q: 8 });
  },
  step: (rig, s) => {
    const t = s.down ? rig.since + 0.26 : rig.since;
    const on = rig.playing && !rig.reduced && t < 1.75;
    const full = Math.max(8, rig.floor - rig.R.y - 3.4);
    let x = 0;
    let y = YOYO_HELD;
    if (on) {
      const trick = (rig.combo.step - 1) % 3;
      const drop = easeInCubic(ramp(t, 0.1, 0.27));
      const home = easeInCubic((t - 1.32) / 0.2);
      const len = mix(YOYO_HELD, Math.min(full, 17), drop) * (1 - home) + YOYO_HELD * home;
      // The end of the string: it dips, bounces up off the knot, and hangs there asleep.
      const asleep = Math.max(0, t - 0.27);
      const bounce = 2.4 * Math.exp(-asleep * 9) * Math.abs(Math.sin(asleep * 19));
      if (trick === 1) {
        // Round the world: one full circle on a taut string.
        const a = TAU * ramp(t, 0.27, 1.12);
        x = Math.sin(a) * len;
        y = Math.cos(a) * len;
      } else if (trick === 2) {
        // Walk the dog: along the floor and back.
        const out = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.27) / 0.98)));
        x = out * 17;
        y = mix(YOYO_HELD, full, drop) * (1 - home) + YOYO_HELD * home;
      } else {
        y = len - bounce;
        x = Math.sin(asleep * 5.2) * 1.3 * Math.exp(-asleep * 0.7) * (1 - home) * drop;
      }
    }
    // The string is the spring: quick enough to stay taut, soft enough to flow between tricks.
    stepSpring(s.x, x, 900, 46, rig.dt);
    stepSpring(s.y, y, 900, 46, rig.dt);
    s.y.x = Math.min(s.y.x, full);
    if (rig.reduced) {
      s.x.x = 0;
      s.y.x = YOYO_HELD;
    }
    stepSpin(s.spin, false, 0, 1, 0.25, on ? 4 : 80, rig.dt);
    if (!s.caught && t > 1.54) {
      s.caught = true;
      thud(rig.loud, 0.5);
    }
  },
  pose: (rig, s) => {
    carry(rig, 11.4, 1);
    if (rig.reduced || !rig.press) return;
    const t = s.down ? rig.since + 0.26 : rig.since;
    const up = hump(t, 0, 0.09, 0.1, 0.24);
    const snap = hump(t, 0.12, 0.24, 0.3, 0.6);
    const tug = hump(t, 1.22, 1.32, 1.34, 1.5);
    const on = rig.on.x;
    rig.put(1, 12.4, -7, up);
    rig.put(1, 12.6, 3.4, snap);
    const trick = (rig.combo.step - 1) % 3;
    if (trick === 1) rig.put(1, 12.4 + s.x.x * 0.07, -1 + s.y.x * 0.07, on * 0.8);
    rig.put(1, 12, -2.6, tug);
    rig.crouch = 1.3 * snap;
    rig.look(12 + s.x.x, s.y.x - 4, on * 0.9);
  },
  draw: (ctx, rig, s) => {
    const hx = rig.R.x;
    const hy = rig.R.y;
    const x = hx + rig.dir * s.x.x + Math.sin(rig.swing.x) * -s.y.x;
    const y = hy + s.y.x + (s.caught ? 0.4 : 0);
    const far = Math.hypot(s.x.x, s.y.x);
    if (far > 3.4) floorShadow(ctx, x, rig.floor, 3.6, rig.floor - y);
    // From the finger to the axle: straight while it pulls, bowed while it falls or climbs.
    const pull = Math.abs(s.y.v) + Math.abs(s.x.v) * 0.3;
    const slack = far > 3.4 ? Math.min(2.4, pull * 0.012) * Math.sin(rig.now / 45) : 0;
    ctx.strokeStyle = "#f6f3ea";
    ctx.lineWidth = 0.55;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hx, hy - 0.8);
    ctx.quadraticCurveTo((hx + x) / 2 + slack + (far < 3.4 ? rig.dir * 5 : 0), (hy + y) / 2, x + 0.3, y - 2.4);
    ctx.stroke();
    // Wound up it lies on the open palm.
    if (far < 3.4) rig.grip(ctx, 1, 2.2);
    const size = SIZE * 0.8;
    stamp(ctx, "yo-yo:bare", paintYoyoBare, x, y, size);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    paintYoyoPrint(ctx, s.spin.angle, ramp(s.spin.speed, 6, 30));
    ctx.restore();
    // The loop round the finger.
    if (far > 3.4) {
      rig.grip(ctx, 1, 1.9);
      ctx.beginPath();
      ctx.ellipse(hx, hy - 0.2, 1.1, 0.5, 0, 0, Math.PI);
      ctx.stroke();
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Fliers: the crane, the drone and the kite leave the hand and come back to it
// ---------------------------------------------------------------------------------------------

/** Where something flying is, from its owner's feet, and whether it sits at home. */
type Flyer = { x: Spring; y: Spring; docked: boolean; beat: number };
const flyer = (): Flyer => ({ x: spring(0), y: spring(0), docked: true, beat: 0 });
/** Chases (tx, ty) while playing, else home (hx, hy), and locks on once it is there. */
function fly(rig: Rig, f: Flyer, tx: number, ty: number, hx: number, hy: number, time: number): void {
  if (rig.playing && !rig.reduced) {
    if (f.docked) {
      f.x.x = hx;
      f.y.x = hy;
      f.x.v = f.y.v = 0;
      f.docked = false;
    }
    // Held back by the air as its owner walks on.
    smoothDamp(f.x, tx - rig.vx.x * 0.1, time, rig.dt);
    smoothDamp(f.y, ty - rig.vy.x * 0.07, time, rig.dt);
    return;
  }
  if (!f.docked) {
    smoothDamp(f.x, hx, time * 0.8, rig.dt);
    smoothDamp(f.y, hy, time * 0.8, rig.dt);
    if (Math.hypot(f.x.x - hx, f.y.x - hy) < 0.9 || rig.reduced) f.docked = true;
  }
  if (f.docked) {
    f.x.x = hx;
    f.y.x = hy;
    f.x.v = f.y.v = 0;
  }
}

const crane = toy<Flyer>({
  ms: 3_800,
  make: flyer,
  onPress: (rig) => {
    for (let i = 0; i < 5; i++) burst(rig.loud, 1500, 0.05, 0.05, { delay: 0.2 + i * 0.13, q: 0.6 });
  },
  step: (rig, f) => {
    const home = onPalm(rig, 5.4);
    const t = rig.time;
    const a = t * 2.1;
    fly(rig, f, rig.dir * (Math.sin(a) * 26 + 4), -36 + Math.sin(a * 2) * 6, home.x, home.y, 0.32);
    // It works hardest climbing, glides coming down.
    f.beat += rig.dt * (f.docked ? (rig.walking ? 3 : 1.2) : 13 + Math.max(-6, Math.min(12, -f.y.v * 0.12)));
  },
  pose: (rig, f) => {
    const on = rig.on.x;
    carry(rig);
    const launch = hump(rig.time, 0, 0.16, 0.3, 0.7) * on;
    rig.put(1, 11, 6, hump(rig.time, 0, 0.1, 0.12, 0.2) * on);
    rig.put(1, 12, -8, launch);
    rig.put(1, 11.5, 0, on * 0.5);
    rig.look(f.x.x, f.y.x, on);
  },
  draw: (ctx, rig, f) => {
    if (!f.docked) floorShadow(ctx, f.x.x, rig.floor, 5, rig.floor - f.y.x);
    const lively = f.docked ? 0.25 : 1;
    const bank = f.docked ? rig.swing.x : Math.max(-0.45, Math.min(0.45, f.x.v * 0.008));
    const side = f.docked || Math.abs(f.x.v) < 6 ? rig.dir : Math.sign(f.x.v);
    live(
      ctx,
      f.x.x,
      f.y.x + Math.sin(f.beat) * 0.8 * lively,
      SIZE * (f.docked ? 1 : 1.12),
      bank,
      () => paintCrane(ctx, Math.sin(f.beat) * lively),
      side,
    );
  },
});

const drone = toy<Flyer & { rotor: Spin; flip: number }>({
  ms: 5_200,
  make: () => ({ ...flyer(), rotor: spinState(), flip: 0 }),
  onPress: (rig, f) => {
    // Pressed in the air: a flip.
    if (!f.docked && rig.combo.step > 1) f.flip = 1;
    tone(rig.loud, 190, 1.6, { to: 330, type: "sawtooth", vol: 0.018 });
    tone(rig.loud, 1300, 0.07, { type: "square", vol: 0.03 });
  },
  step: (rig, f) => {
    const home = onPalm(rig, 5.4);
    const t = rig.time;
    const up = ramp(t, 0.35, 1.1);
    const a = t * 2.4;
    fly(rig, f, rig.dir * mix(12, Math.cos(a) * 32, up), mix(-3, -38 - Math.sin(a) * 7, up), home.x, home.y, 0.26);
    stepSpin(f.rotor, !f.docked, 70, 0.18, 1.5, 12, rig.dt);
    f.flip = Math.max(0, f.flip - rig.dt / 0.6);
    if (f.docked) f.flip = 0;
  },
  pose: (rig, f) => {
    const on = rig.on.x;
    carry(rig);
    rig.put(1, 11.5, 0.5, on);
    // Up on the toes as it lifts off, hand out again when it comes home.
    rig.bodyLift = 0;
    rig.crouch = 1.2 * hump(rig.time, 0.1, 0.3, 0.35, 0.6) * on;
    rig.look(f.x.x, f.y.x, on);
  },
  draw: (ctx, rig, f) => {
    if (!f.docked) floorShadow(ctx, f.x.x, rig.floor, 5, rig.floor - f.y.x);
    const bank = f.docked ? rig.swing.x : Math.max(-0.5, Math.min(0.5, f.x.v * 0.006));
    const flip = rig.dir * TAU * (1 - f.flip) * (f.flip > 0 ? 1 : 0);
    const eased = f.flip > 0 ? flip * ramp(1 - f.flip, 0, 0.9) : 0;
    const hum = f.docked ? 0 : Math.sin(rig.now / 90) * 0.4;
    live(ctx, f.x.x, f.y.x + hum, SIZE * (f.docked ? 1 : 1.18), bank + eased, () =>
      paintDrone(ctx, f.rotor.angle, Math.floor(rig.now / 420) % 2 === 0),
    );
  },
});

const kite = toy<Flyer & { wind: number; tug: Spring }>({
  ms: 6_500,
  front: false,
  make: () => ({ ...flyer(), wind: 0, tug: spring(0) }),
  onPress: (rig, f) => {
    f.tug.v -= 34;
    whoosh(rig.loud, 0.5, 0.06);
  },
  hold: (rig, f) => {
    f.docked = false;
    f.x.x = rig.dir * 30;
    f.y.x = -58;
  },
  step: (rig, f) => {
    if (rig.reduced && rig.playing) return;
    const home = onPalm(rig, 6);
    // Each tug on the line dips it, then takes it a little higher.
    f.wind += rig.dt;
    stepSpring(f.tug, 0, 26, 4, rig.dt);
    const high = 46 + Math.min(4, rig.combo.step) * 9;
    const gx = noise1(f.wind * 0.9, 5) * 11 + Math.sin(f.wind * 1.9) * 5;
    const gy = noise1(f.wind * 0.8, 9) * 7;
    fly(rig, f, rig.dir * (27 + gx - f.tug.x * 1.6), -high + gy - f.tug.x * 3, home.x, home.y, 0.55);
  },
  pose: (rig, f) => {
    const on = rig.on.x;
    carry(rig, 11, 2.6);
    // The line hand up and out, giving and taking; the other holds the reel.
    const pull = hump(rig.since, 0, 0.12, 0.2, 0.6);
    rig.put(1, 10 + noise1(f.wind * 2, 2) - pull * 4, -4.4 + noise1(f.wind * 2.3, 4) + pull * 5, on);
    rig.put(0, 3.6, 3 + pull, on);
    rig.look(f.x.x, f.y.x, on);
    rig.turn = -rig.dir * 0.035 * on * (1 + pull);
  },
  draw: (ctx, rig, f) => {
    const flying = !f.docked;
    const line = flying && (rig.on.x > 0.2 || Math.hypot(f.x.x - rig.R.x, f.y.x - rig.R.y) > 14);
    if (flying) {
      floorShadow(ctx, f.x.x, rig.floor, 6, rig.floor - f.y.x);
    }
    if (line) {
      cord(ctx, rig.R.x, rig.R.y, f.x.x, f.y.x + 2, 5 - Math.min(5, Math.abs(f.tug.x)), "#fbf8ee", 0.5);
      // The reel in the other hand.
      cord(ctx, rig.L.x, rig.L.y, rig.R.x, rig.R.y, 2, "#fbf8ee", 0.5);
      ctx.fillStyle = "#b9803f";
      ctx.beginPath();
      ctx.roundRect(rig.L.x - 1.6, rig.L.y - 2.6, 3.2, 5.2, 1);
      ctx.fill();
      rig.grip(ctx, 0, 1.9);
      rig.grip(ctx, 1, 1.9);
    }
    const lean = flying ? Math.max(-0.6, Math.min(0.6, f.x.v * 0.012 + rig.dir * 0.18)) : rig.swing.x;
    const size = flying ? mix(SIZE, SIZE * 1.9, ramp(-f.y.x, 4, 40)) : SIZE;
    live(ctx, f.x.x, f.y.x, size, lean, () => paintKite(ctx, flying ? f.wind * 7 : 0));
  },
});

// ---------------------------------------------------------------------------------------------
// Bubbles
// ---------------------------------------------------------------------------------------------

const BLOW = 0.42;
const wand = toy<{ bubbles: Motes; left: number; next: number }>({
  ms: 2_600,
  front: false,
  make: () => ({ bubbles: new Motes(26), left: 0, next: 0 }),
  onPress: (rig, s) => {
    // Dipped, lifted, blown. Keep going and the breath gets longer.
    s.left = Math.min(14, 7 + rig.combo.step);
    s.next = 0;
    burst(rig.loud, 700, 0.7, 0.05, { to: 420, q: 0.5, delay: BLOW });
  },
  step: (rig, s) => {
    s.bubbles.step(rig.dt, -9, 0.9, 26);
    if (s.left <= 0 || rig.reduced || rig.since < BLOW) return;
    s.next -= rig.dt;
    if (s.next > 0) return;
    const i = s.left--;
    const key = `${rig.press!.key}:${i}`;
    s.next = 0.06 + chance(`${key}t`) * 0.05;
    const b = s.bubbles.add();
    const big = rig.combo.step % 3 === 0 && i === 4;
    b.x = rig.x + rig.R.x + rig.dir * 1.4;
    b.y = rig.y - rig.lift + rig.R.y - 6.5;
    b.vx = rig.dir * (26 + chance(`${key}x`) * 34) + rig.vx.x;
    b.vy = -4 - chance(`${key}y`) * 20;
    b.life = big ? 3.6 : 1.5 + chance(`${key}l`) * 1.6;
    b.r = big ? 6.5 : 1.6 + chance(`${key}r`) * 2.6;
    b.a = chance(`${key}a`) * 6;
    tone(rig.loud, 700 + chance(key) * 700, 0.05, { to: 1500, vol: 0.02, delay: b.life });
  },
  pose: (rig) => {
    const on = rig.on.x;
    const t = rig.since;
    rig.put(0, -10.4, 3.6);
    carry(rig, 11, 2.4);
    // Into the bottle, out, up to the lips.
    const dip = hump(t, 0, 0.14, 0.22, 0.34) * on;
    const blow = hump(t, 0.24, BLOW, 1.15, 1.6) * on;
    rig.put(1, -6, -2.4, dip);
    rig.put(0, -7, 2.4, on);
    rig.put(1, 9.4, -3.6, blow);
    const breath = hump(t, BLOW - 0.04, BLOW + 0.1, 1, 1.25) * on;
    rig.look(12, -13, blow);
    rig.lookX += rig.dir * (breath * 1.3 - hump(t, 0.2, 0.36, 0.38, 0.46) * 0.9);
    rig.crouch = breath * 0.7;
    rig.maskDown = hump(t, 0.14, 0.38, 1.2, 1.5) * on;
  },
  draw: (ctx, rig, s) => {
    stamp(ctx, "bubble-bottle", paintBubbleBottle, rig.L.x, rig.L.y - 2, SIZE * 0.95, rig.swing.x * 0.5);
    rig.grip(ctx, 0);
    const dip = hump(rig.since, 0, 0.14, 0.22, 0.34) * rig.on.x;
    // Tipped in toward the bottle, down, and back up the same way.
    const tip = rig.dir * (0.12 * (1 - dip) - dip * Math.PI) + rig.swing.x * 0.6;
    const reach = 3.2;
    stamp(
      ctx,
      "bubble-wand:stick",
      paintWand,
      rig.R.x + Math.sin(tip) * reach,
      rig.R.y - Math.cos(tip) * reach,
      SIZE,
      tip,
    );
    rig.grip(ctx, 1, 1.9);
    // The next one swelling in the ring.
    if (s.left > 0 && rig.since > BLOW - 0.1 && rig.on.x > 0.3)
      paintBubble(ctx, rig.R.x + rig.dir * 0.8, rig.R.y - 6.6, 1.1 + Math.max(0, 0.1 - s.next) * 10);
    for (let i = 0; i < s.bubbles.count; i++) {
      const b = s.bubbles.list[i]!;
      const x = b.x - rig.x;
      const y = b.y - rig.y + rig.lift;
      const left = b.life - b.age;
      const wob = Math.sin(b.age * 7 + b.a) * 0.07 * Math.exp(-b.age);
      if (left < 0.12) {
        // Gone: a ring of droplets.
        const k = 1 - left / 0.12;
        ctx.fillStyle = `rgba(200,235,255,${1 - k})`;
        for (let d = 0; d < 6; d++) {
          const a = (d / 6) * TAU + b.a;
          ctx.fillRect(
            x + Math.cos(a) * b.r * (1 + k * 0.8) - 0.3,
            y + Math.sin(a) * b.r * (1 + k * 0.8) - 0.3,
            0.7,
            0.7,
          );
        }
        continue;
      }
      const r = b.r * easeOutCubic(Math.min(1, b.age * 5 + 0.3));
      live(ctx, x, y, 24, 0, () => paintBubble(ctx, 0, 0, r), 1 + wob, 1 - wob);
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Fortunes: the 8-ball and the crystal ball
// ---------------------------------------------------------------------------------------------

const SHAKE_S = 0.8;
const eightBall = toy<Shake & { face: Spring }>({
  ms: 3_000,
  chain: 0,
  gap: 600,
  make: () => ({ force: 0, phase: 0, face: spring(0) }),
  step: (rig, s) => {
    if (stepShake(rig, s, 23, SHAKE_S - 0.15)) burst(rig.loud, 420, 0.07, 0.09, { q: 0.8 });
    // Turned over to its window, and back when it is put away.
    const show = rig.press && rig.since > SHAKE_S && rig.since < 2.9 && !rig.reduced ? 1 : 0;
    smoothDamp(s.face, show, 0.16, rig.dt);
  },
  onPress: (rig) => pluck(rig.loud, 330, 1.2, 0.05),
  pose: (rig, s) => {
    const on = rig.on.x;
    const x = Math.sin(s.phase) * 1.6 * s.force;
    const y = Math.cos(s.phase) * 2.4 * s.force;
    carry(rig);
    rig.put(0, -5.2 + x, 1.6 + y, on);
    rig.put(1, 5.2 + x, 1.6 + y, on);
    rig.crouch = 0.8 * s.force;
    rig.look(0, 8 - s.face.x * 2, on);
    rig.lookY += s.face.x * 0.8;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5.2);
    const m = midHands(rig, 0, -1.4);
    const f = s.face.x;
    // Rolls over: the face it shows narrows, swaps at the edge, widens.
    const wide = Math.max(0.12, Math.abs(1 - 2 * f));
    stamp(ctx, "ball:back", paintBlank, mix(p.x, m.x, on), mix(p.y, m.y, on), SIZE * (1 + 0.2 * on));
    live(
      ctx,
      mix(p.x, m.x, on),
      mix(p.y, m.y, on) + (f - 0.5) * (1 - wide) * 3,
      SIZE * (1 + 0.2 * on),
      Math.sin(s.phase) * 0.2 * s.force,
      () => {
        ctx.beginPath();
        ctx.arc(0, 0, 9.8, 0, TAU);
        ctx.clip();
        paintEightBall(ctx, f > 0.5);
      },
      1,
      wide,
    );
    if (on > 0.3) {
      rig.grip(ctx, 0, 2.1 * on);
      rig.grip(ctx, 1, 2.1 * on);
    }
  },
});
function paintBlank(ctx: Ctx) {
  ctx.fillStyle = "#2c303c";
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, TAU);
  ctx.fill();
}

const crystal = toy<{ swirl: number; glow: Spring }>({
  ms: 3_600,
  chain: 0,
  gap: 600,
  make: () => ({ swirl: 0, glow: spring(0) }),
  onPress: (rig) => {
    for (let i = 0; i < 4; i++) pluck(rig.loud, noteOf(i * 2, 520), 1.1, 0.035);
  },
  step: (rig, s) => {
    const lit = rig.playing && !rig.reduced ? ramp(rig.since, 0.2, 1.1) * (1 - ramp(rig.since, 2.8, 3.5)) : 0;
    smoothDamp(s.glow, lit, 0.12, rig.dt);
    s.swirl += rig.dt * (0.4 + s.glow.x * 5) * (rig.reduced ? 0 : 1);
  },
  pose: (rig) => {
    // It floats between two hands that circle it.
    const on = rig.on.x;
    const a = rig.time * 3.4;
    carry(rig);
    rig.put(0, -8 + Math.cos(a) * 1.5, -1 + Math.sin(a) * 2.6, on);
    rig.put(1, 8 - Math.cos(a) * 1.5, -1 - Math.sin(a) * 2.6, on);
    rig.look(Math.sin(a * 0.5) * 6, 4, on);
    rig.crouch = on * 1.1;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5.6);
    const m = midHands(rig, 0, 0);
    const x = mix(p.x, rig.toe === 0 ? 0 : m.x, on);
    const y = mix(p.y, -0.6 + rig.bob + Math.sin(rig.now / 420) * 0.8, on);
    if (s.glow.x > 0.02) {
      ctx.fillStyle = `rgba(196,160,255,${0.22 * s.glow.x})`;
      ctx.beginPath();
      ctx.arc(x, y - 1, 9.5 + Math.sin(rig.now / 180) * 0.6, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y - 1, 7.4, 0, TAU);
      ctx.fill();
    }
    live(ctx, x, y, SIZE * (1 + 0.22 * on), rig.swing.x * (1 - on), () =>
      pack("crystal-ball")(ctx, s.swirl / (TAU * 2) + 0.0001),
    );
  },
});

// ---------------------------------------------------------------------------------------------
// Company: the pocket pet, the wind-up robot, the dragon egg
// ---------------------------------------------------------------------------------------------

function heart(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r);
  ctx.fill();
}
const pocketPet = toy<{ hop: Spring; hearts: Motes }>({
  ms: 2_000,
  make: () => ({ hop: spring(0), hearts: new Motes(12) }),
  onPress: (rig, s) => {
    s.hop.v -= 42;
    const n = Math.min(4, rig.combo.step);
    for (let i = 0; i < n; i++) {
      const h = s.hearts.add();
      // Up past the ears, not over the face.
      const side = i % 2 ? -1 : 1;
      h.x = rig.x + side * (11 + i);
      h.y = rig.y - rig.lift - 4;
      h.vx = side * 7;
      h.vy = -24 - i * 3;
      h.life = 1.2;
      h.a = i + chance(`${rig.press!.key}${i}`) * 5;
      h.r = 1.5;
    }
    tone(rig.loud, 880, 0.07, { type: "square", vol: 0.03 });
    tone(rig.loud, 1175 * 2 ** ((rig.combo.step % 5) / 12), 0.09, { type: "square", vol: 0.03, delay: 0.09 });
  },
  step: (rig, s) => {
    stepSpring(s.hop, 0, 260, 9, rig.dt);
    if (s.hop.x > 0.5) s.hop.x = 0.5;
    s.hearts.step(rig.dt, 0, 1.1, 40);
  },
  pose: (rig) => {
    const on = rig.on.x;
    const t = rig.since;
    carry(rig);
    // Held low in one hand, a finger of the other strokes it.
    rig.put(0, -3, 3.6, on);
    const pet = hump(t, 0, 0.1, 0.6, 0.9);
    rig.put(1, 3.6 + Math.sin(t * 15) * 1.6 * pet, 2.8 - pet * 4.2 + Math.abs(Math.sin(t * 15)) * 1.2 * pet, on);
    rig.look(0, 9, on);
    rig.tilt += 0.07 * Math.sin(t * 5) * pet * on;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5.2);
    const x = mix(p.x, rig.L.x + rig.dir * 2.6, on);
    const y = mix(p.y, rig.L.y - 4.2, on);
    const idle = rig.reduced ? 0 : Math.max(0, Math.sin(rig.now / 420)) * -0.7;
    live(ctx, x, y, SIZE * (1 + 0.2 * on), rig.swing.x * (1 - on), () =>
      paintPocketPet(ctx, s.hop.x * 0.9 + idle, on > 0.3),
    );
    if (on > 0.3) {
      rig.grip(ctx, 0, 2 * on);
      rig.grip(ctx, 1, 1.8 * on);
    }
    ctx.fillStyle = "#ff5f8f";
    for (let i = 0; i < s.hearts.count; i++) {
      const h = s.hearts.list[i]!;
      ctx.globalAlpha = Math.min(1, (h.life - h.age) * 3);
      heart(ctx, h.x - rig.x, h.y - rig.y + rig.lift, h.r * easeOutCubic(Math.min(1, h.age * 6)));
    }
    ctx.globalAlpha = 1;
  },
});

const robot = toy<{ wound: number; gait: number; pace: number }>({
  ms: 4_200,
  chain: 3_600,
  make: () => ({ wound: 0, gait: 0, pace: 0 }),
  onPress: (rig, s) => {
    s.wound = Math.min(7, s.wound + 2.6);
    for (let i = 0; i < 6; i++) burst(rig.loud, 1900 + i * 90, 0.025, 0.11, { q: 4, delay: i * 0.07 });
  },
  step: (rig, s) => {
    const go = s.wound > 0 && rig.since > 0.55 && !rig.reduced;
    s.pace += ((go ? Math.min(1, 0.4 + s.wound * 0.3) : 0) - s.pace) * (1 - Math.exp(-rig.dt / 0.14));
    if (go) s.wound -= rig.dt;
    const before = Math.floor(s.gait / Math.PI);
    s.gait += rig.dt * 11 * s.pace;
    if (Math.floor(s.gait / Math.PI) !== before && s.pace > 0.2) click(rig.loud, 0.35);
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const wind = hump(rig.since, 0, 0.1, 0.48, 0.62);
    const a = rig.since * 20;
    carry(rig);
    rig.put(0, -5.4, 5, on);
    rig.put(1, 5.4, 5, on);
    rig.put(1, 7.4 + Math.cos(a) * 0.8, 0.4 + Math.sin(a) * 1.7, wind);
    rig.look(Math.sin(s.gait / 2) * 4, 7, on);
    rig.tilt += Math.sin(s.gait) * 0.03 * s.pace;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5.6);
    const m = midHands(rig, 0, 0);
    // It waddles from foot to foot across both palms, and turns round at the end.
    const march = Math.sin(s.gait / 5) * 3.2;
    const x = mix(p.x, rig.toe === 0 ? march : m.x, on);
    const y = mix(p.y, 5 + rig.bob - 5.6, on);
    const rock = Math.sin(s.gait) * 0.16 * s.pace;
    ctx.save();
    ctx.translate(x, y + 5.6);
    ctx.rotate(rock + rig.swing.x * (1 - on));
    ctx.translate(0, -5.6 - Math.abs(Math.sin(s.gait)) * 0.8 * s.pace);
    live(ctx, 0, 0, SIZE * (1 + 0.1 * on), 0, () =>
      pack("toy-robot")(ctx, s.pace > 0.05 ? 0.0001 + Math.floor(rig.now / 200) * 0.25 : 0),
    );
    ctx.restore();
    if (on > 0.4 && rig.since < 0.6) rig.grip(ctx, 1, 1.7);
  },
});

const egg = toy<{ rock: Spring; warm: number; kicks: number }>({
  ms: 2_600,
  make: () => ({ rock: spring(0), warm: 0, kicks: 0 }),
  onPress: (_, s) => {
    s.kicks = 3;
  },
  step: (rig, s) => {
    s.warm +=
      ((rig.playing && !rig.reduced ? Math.min(1, 0.45 + rig.combo.step * 0.14) : 0) - s.warm) *
      (1 - Math.exp(-rig.dt / 0.4));
    // Something inside kicks: three knocks, each a new rock of the shell.
    if (s.kicks > 0 && rig.since > 0.5 + (3 - s.kicks) * 0.42) {
      s.rock.v += (s.kicks % 2 ? 1 : -1) * (3 + Math.min(4, rig.combo.step));
      s.kicks--;
      thud(rig.loud, 0.7);
      burst(rig.loud, 2400, 0.03, 0.08, { q: 3 });
    }
    stepSpring(s.rock, 0, 150, 5, rig.dt);
  },
  pose: (rig, s) => {
    const on = rig.on.x;
    const rub = Math.sin(rig.since * 9) * (1 - ramp(rig.since, 0.4, 0.9));
    carry(rig);
    rig.put(0, -5.6, 2.6 + rub * 1.6, on);
    rig.put(1, 5.6, 2.6 - rub * 1.6, on);
    rig.look(s.rock.x * 12, 6, on);
    rig.crouch = 0.9 * on;
    rig.bodyLift = Math.max(0, -s.rock.x) * 2;
  },
  draw: (ctx, rig, s) => {
    const on = rig.on.x;
    const p = onPalm(rig, 5.4);
    const m = midHands(rig, 0, -2);
    const x = mix(p.x, m.x, on);
    const y = mix(p.y, m.y, on);
    if (s.warm > 0.03) {
      ctx.fillStyle = `rgba(251,146,60,${0.2 * s.warm})`;
      const r = 8 + Math.sin(rig.now / 240) * 0.7;
      ctx.beginPath();
      ctx.arc(x, y, r + 2.4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y + 5);
    ctx.rotate(s.rock.x + rig.swing.x * (1 - on));
    stamp(ctx, "dragon-egg", (c) => pack("dragon-egg")(c, 0), 0, -5, SIZE * (1 + 0.25 * on));
    ctx.restore();
    if (on > 0.3) {
      rig.grip(ctx, 0, 2.2 * on);
      rig.grip(ctx, 1, 2.2 * on);
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Desk basketball
// ---------------------------------------------------------------------------------------------

const hoop = toy<{ net: Spring; heard: number; roll: number }>({
  ms: 2_200,
  chain: 3_600,
  gap: 600,
  make: () => ({ net: spring(0), heard: 9, roll: 0 }),
  onPress: (_, s) => {
    s.heard = 0;
  },
  step: (rig, s) => {
    const t = rig.since - HOOP_RELEASE;
    stepSpring(s.net, 0, 240, 7, rig.dt);
    s.roll += rig.dt * (t > 0 && t < 1.6 ? 9 : 0);
    if (s.heard > 2 || rig.reduced) return;
    if (s.heard === 0 && t > HOOP_FLIGHT) {
      s.heard = 1;
      if (hoopScores(rig.press!.key)) {
        s.net.v = 26;
        burst(rig.loud, 2600, 0.25, 0.12, { to: 900, q: 0.6 });
      } else {
        tone(rig.loud, 310, 0.3, { type: "triangle", vol: 0.12 });
        s.net.v = 7;
      }
    } else if (s.heard === 1 && t > HOOP_FLIGHT + 0.42) {
      s.heard = 3;
      thud(rig.loud, 0.9);
    }
  },
  pose: (rig) => {
    // Side on, the hoop goes out in front, clear of the face.
    rig.put(0, rig.toe === 0 ? -11 : 13, 0);
    carry(rig, 11, 3.4);
    const t = rig.since;
    if (rig.reduced || t > 2.2) return;
    const on = rig.on.x;
    rig.put(0, rig.toe === 0 ? -11.4 : 14, -4.5, on);
    // Knees, up through the arm, a wrist left hanging over.
    const wind = hump(t, 0, 0.14, 0.16, 0.26);
    const shot = hump(t, 0.12, HOOP_RELEASE, 0.62, 0.95);
    rig.put(1, 8, 6, wind);
    rig.put(1, 8.6, -11.6 + ramp(t, HOOP_RELEASE, HOOP_RELEASE + 0.16) * 2, shot);
    rig.crouch = 2.8 * wind;
    rig.bodyLift = 3.2 * hump(t, 0.18, 0.3, 0.32, 0.5);
    const land = t - HOOP_RELEASE - HOOP_FLIGHT;
    rig.look(land < 0.1 ? -6 : 4, land < 0.1 ? -24 : 14, on);
    if (land > 0.05 && hoopScores(rig.press?.key ?? "")) {
      // A little fist pump for a swish.
      rig.put(1, 11.5, -6 + Math.sin(t * 16) * 1.4, hump(land, 0.05, 0.2, 0.45, 0.65));
    }
  },
  draw: (ctx, rig, s) => {
    const size = SIZE * 1.5;
    const k = size / 24;
    const hx = rig.L.x + (rig.toe === 0 ? -1.6 : rig.dir * 4.6);
    const hy = rig.L.y - 7.4;
    const rim = { x: hx + 2.4 * k, y: hy - 3.6 * k };
    const hang = { x: rig.R.x, y: rig.R.y - 3.4 };
    const t = rig.reduced ? 9 : rig.since - HOOP_RELEASE;
    let x = hang.x;
    let y = hang.y;
    let behind = false;
    if (t > 0 && t < 1.75) {
      const score = hoopScores(rig.press?.key ?? "");
      const from = { x: rig.px(8.6), y: -15 };
      if (t < HOOP_FLIGHT) {
        const u = t / HOOP_FLIGHT;
        x = mix(from.x, rim.x + (score ? 0 : 2.6), u);
        y = mix(from.y, rim.y - (score ? 0 : 2.4), u) - 4 * 15 * u * (1 - u);
      } else {
        const f = t - HOOP_FLIGHT;
        const floor = rig.floor - 2.6;
        const drop = 0.42;
        const side = score ? 3 : 11;
        const back = ramp(f, drop + 0.02, 1.15);
        const topY = rim.y - (score ? 0 : 2.4);
        x =
          f < drop
            ? rim.x + (score ? 0 : 2.6) + (side * f) / drop
            : mix(rim.x + side + (score ? 0 : 2.6), hang.x, back);
        if (f < drop) {
          const u = f / drop;
          // A miss kicks up off the rim first; a swish drops through the net, which slows it a touch.
          y = mix(topY, floor, u * u) - (score ? 0 : 4 * 9 * u * (1 - u));
        } else {
          // One bounce off the floor, up into the waiting hand.
          const u = Math.min(1, (f - drop) / (1.15 - drop));
          y = mix(floor, hang.y, u) - 4 * 6 * u * (1 - u);
        }
        behind = score && f < 0.16;
      }
      floorShadow(ctx, x, rig.floor, 2.8, rig.floor - y);
    }
    if (behind) paintBall(ctx, x, y, 2.5, s.roll);
    live(
      ctx,
      hx,
      hy,
      size,
      s.net.x * 0.02 + rig.swing.x * 0.5,
      () => {
        ctx.save();
        paintHoop(ctx, null);
        ctx.restore();
      },
      1 + s.net.x * 0.012,
      1,
    );
    rig.grip(ctx, 0);
    if (!behind) paintBall(ctx, x, y, 2.5, s.roll);
  },
});

// ---------------------------------------------------------------------------------------------

/** Each play's toy; the cube is world-items.ts's own. */
export const MOVES: Partial<Record<ItemPlay, Toy>> = {
  duck: squeeze,
  car,
  fan,
  paper: pad,
  plane,
  snow: globe,
  spin: spinner,
  yoyo,
  kite,
  ball8: eightBall,
  crane,
  bubbles: wand,
  drone,
  pet: pocketPet,
  hoop,
};
/** Items whose play is their own, whatever the catalog's play word says. */
export const OWN_MOVES: Record<string, Toy> = {
  pinwheel,
  maracas,
  "lava-lamp": lava,
  "spinning-top": top,
  "lucky-coin": coin,
  "music-box": musicBox,
  "crystal-ball": crystal,
  "toy-robot": robot,
  "dragon-egg": egg,
};
/** When a play's words are said, seconds in: once the coin is down, the ball has turned, the shot has landed. */
export const WORD_AT: Record<string, number> = {
  "lucky-coin": 1.25,
  "magic-8-ball": SHAKE_S + 0.3,
  "crystal-ball": 1.2,
  "desk-hoop": HOOP_RELEASE + HOOP_FLIGHT,
  "dragon-egg": 0.6,
  "toy-robot": 0.7,
  "rubber-duck": 0.12,
  "walkie-talkie": 0.4,
};
