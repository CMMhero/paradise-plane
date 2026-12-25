import { between, chew, toss, up, type Body, type Ctx, type Point } from "./act-body";
import { registerActRule, registerActs, pickOf, roll, type Act, type Cue, type Playing, type Who } from "./act";
import {
  CRUMB,
  drawCan,
  drawCrumbs,
  drawLunch,
  drawScrap,
  drawSnack,
  drawSpoon,
  oval,
  place,
  SNACKS,
  WRAP,
  type Snack,
} from "./act-art";
import { burst, click, thud, tone } from "./item-sound";
import { clamp01 } from "./procedural";
import { binNear } from "./prop-anchors";

/**
 * Eating and drinking. What someone got from a machine is in their hand until it is gone: a snack is opened,
 * bitten smaller, chewed and swallowed, crumbs fall, the wrapper goes in a bin when one is near, and the hands
 * are brushed off. It all follows from the shared status (contracts `LobbyStatus`: what, and until when), so
 * everyone sees the same bite, also someone who comes in at the third. It goes on while they walk or sit.
 */

/** A snack lasts as long as its status (20 s), after the machine has dropped it (2 s). */
const SNACK_MS = 20_000;
const FROM_MACHINE = 1_950;
const EAT_MS = SNACK_MS - FROM_MACHINE;
const OPEN_AT = 350;
const OPEN_MS = 1_150;
const FIRST = 1_750;
const EVERY = 2_650;
const BITES = 5;
/** From here the food is gone. */
const DONE = FIRST + EVERY * BITES;
const THROW = DONE + 900;
const FLY = 620;
const BRUSH = THROW + 420;

/** Which bite `t` is in, and how far into it, ms; -1 outside. */
const biteAt = (t: number): { n: number; ms: number } => {
  if (t < FIRST || t >= DONE) return { n: t < FIRST ? -1 : BITES, ms: 0 };
  const n = Math.floor((t - FIRST) / EVERY);
  return { n, ms: t - FIRST - n * EVERY };
};
const BITE_AT = 470;
/** What is left, 1..0: it goes at the moment of each bite. */
export const snackLeft = (t: number): number => {
  const { n, ms } = biteAt(t);
  if (n < 0) return 1;
  return Math.max(0, 1 - (n + clamp01((ms - BITE_AT) / 70)) / BITES);
};

const CANS = ["#d5323b", "#2d7fd0", "#2f9a61", "#ef8f22"] as const;
const snackOf = (a: Playing): Snack => pickOf(SNACKS, a, 1);

const hold = (b: Body, k = 1) => b.hand(7.8, 1.6, k);
/** Rubbing or clapping the hands clean from `from` to `to`. */
export function brush(b: Body, t: number, from: number, to: number) {
  const k = between(t, from, from + 180, to - 180, to);
  if (k <= 0) return;
  const s = Math.sin((t - from) / 52);
  b.both(0.6 * s, 1.4 - 0.8 * s, 1.9, k);
  b.look(0, 6, k * 0.8);
}

const crinkle: Cue[1] = (loud) => {
  for (let i = 0; i < 4; i++) burst(loud, 3_200 + i * 420, 0.05, 0.07, { q: 1.6, delay: i * 0.07 });
};
const crunch: Cue[1] = (loud) => {
  burst(loud, 1_700, 0.05, 0.1, { q: 0.9 });
  burst(loud, 2_300, 0.04, 0.06, { q: 1.1, delay: 0.07 });
};
const nibble: Cue[1] = (loud) => {
  for (let i = 0; i < 3; i++) burst(loud, 1_100 + i * 120, 0.035, 0.035, { q: 1, delay: i * 0.26 });
};
const sipSound: Cue[1] = (loud) => {
  burst(loud, 900, 0.22, 0.03, { to: 1_500, q: 1.4 });
  tone(loud, 190, 0.09, { to: 130, vol: 0.05, delay: 0.42 });
};
const biteCues: Cue[] = Array.from({ length: BITES }, (_, n): Cue[] => [
  [FIRST + n * EVERY + BITE_AT, crunch],
  [FIRST + n * EVERY + BITE_AT + 260, nibble],
]).flat();

const H: Point = { x: 0, y: 0 };
const M: Point = { x: 0, y: 0 };
const T: Point = { x: 0, y: 0 };
const F: Point = { x: 0, y: 0 };

/** Where a wrapper thrown now goes, in figure space: the nearest bin, or null to pocket it. */
function binAt(b: Body, a: Playing): Point | null {
  const bin = b.reduced || b.walking ? null : binNear(a.room?.id, { x: b.px, y: b.py });
  if (!bin) return null;
  T.x = bin.x - b.px;
  T.y = bin.y - b.py + b.lift;
  return T;
}
/** The end of anything wrapped: crumple, throw (or pocket), brush the hands. */
function tidy(b: Body, t: number, a: Playing) {
  const squeeze = between(t, DONE, DONE + 160, DONE + 640, DONE + 780);
  b.both(0, 1.2 + Math.sin(t / 60) * 0.7, 2.4, squeeze);
  const bin = binAt(b, a);
  if (bin) {
    const k = between(t, DONE + 640, DONE + 820, THROW + 160, THROW + 420);
    const go = up(t, THROW - 140, THROW + 40);
    b.lookAt({ x: bin.x + b.px, y: bin.y + b.py }, between(t, DONE + 600, DONE + 800, THROW + FLY, THROW + FLY + 200));
    const way = bin.x < 0 ? -1 : 1;
    b.hand(9 + 3.5 * way * go * (b.main === 1 ? 1 : -1), -9 - 5 * Math.sin(go * Math.PI), k);
    b.sway(way * 0.05 * (go - 0.5) * k);
    // In: a small fist for it.
    b.hop(1.6 * between(t, THROW + FLY, THROW + FLY + 90, THROW + FLY + 120, THROW + FLY + 260));
  } else b.hand(9.4, 9.5, between(t, DONE + 640, DONE + 860, THROW + 120, THROW + 360));
  brush(b, t, BRUSH, BRUSH + 900);
}
function drawTidy(c: Ctx, b: Body, t: number, a: Playing, wrap: readonly [string, string]) {
  const { x, y } = b.H;
  if (t < THROW) {
    const k = 1 - up(t, DONE + 640, DONE + 1_050) * (binAt(b, a) ? 0 : 1);
    if (k > 0.02) place(c, { x, y: y - 1 }, t / 260, () => drawScrap(c, wrap, k));
    return;
  }
  const bin = binAt(b, a);
  const u = (t - THROW) / FLY;
  if (!bin || u > 1) return;
  F.x = b.dir * 9;
  F.y = -12;
  toss(H, F, bin, u, 13);
  place(c, H, t / 70, () => drawScrap(c, wrap));
}

const snack: Act = {
  ms: EAT_MS,
  walks: true,
  still: FIRST + 60,
  body(b, t, a) {
    if (t >= DONE) return tidy(b, t, a);
    const chips = snackOf(a) === "chips";
    hold(b, up(t, 0, 260));
    const opening = between(t, OPEN_AT, OPEN_AT + 220, OPEN_AT + OPEN_MS, OPEN_AT + OPEN_MS + 200);
    if (opening > 0) {
      // Both hands: a pinch, a tug, a longer tug that gives.
      const tug = Math.sin(clamp01((t - OPEN_AT - 240) / 620) * Math.PI * 2);
      b.both(0, 0.8, 3.4 + Math.max(0, tug) * 1.6, opening);
      b.look(0, 6, opening);
      b.bare(up(t, OPEN_AT + 500, OPEN_AT + OPEN_MS));
    } else if (t > OPEN_AT) b.bare();
    const { n, ms } = biteAt(t);
    if (n < 0) return;
    const lift = between(ms, 60, 400, 560, 940);
    if (chips) {
      // The bag stays in the other hand; the fingers go in and come up with one.
      b.off(4.4, 1.8);
      b.hand(-3.2, -0.6, between(ms, 0, 150, 170, 320));
      b.mouth(lift, 1.6);
    } else b.mouth(lift, 5.4);
    b.nod(-0.5 * lift);
    if (ms > 330 && ms < BITE_AT + 60) b.mood = "munch";
    chew(b, ms, BITE_AT + 60, 2_050);
    if (n === 0 && ms > 2_100) b.mood = "enjoy";
  },
  draw(c, b, t, a) {
    const kind = snackOf(a);
    const left = snackLeft(t);
    if (t >= DONE) return drawTidy(c, b, t, a, WRAP[kind]);
    const { n, ms } = biteAt(t);
    const open = up(t, OPEN_AT + 500, OPEN_AT + OPEN_MS);
    const lift = n < 0 ? 0 : between(ms, 60, 400, 560, 940);
    if (kind === "chips") {
      const bag = t > OPEN_AT + OPEN_MS ? b.O : b.H;
      place(c, { x: bag.x, y: bag.y - 2.4 }, 0, () => drawSnack(c, kind, left, open));
      if (n >= 0 && ms > 200 && ms < BITE_AT + 40) oval(c, b.H.x, b.H.y - 2, 1.9, 1.3, "#f6c844", 0.4);
    } else place(c, { x: b.H.x, y: b.H.y - 2.6 }, -b.dir * (0.12 + 0.46 * lift), () => drawSnack(c, kind, left, open));
    if (n >= 0) drawCrumbs(c, b.mouthAt(M), b.floor, ms - BITE_AT, CRUMB[kind], roll(a, n));
  },
  cues: [
    [OPEN_AT + 240, crinkle],
    [OPEN_AT + 760, crinkle],
    ...biteCues,
    [DONE + 120, crinkle],
    [THROW + FLY, (loud) => click(loud, 0.35)],
    [BRUSH + 150, (loud) => burst(loud, 1_900, 0.5, 0.03, { q: 0.6 })],
  ],
};

/** A can from the lobby's drinks machine: the tab, five pulls, the last with the head right back. */
const can: Act = {
  ms: EAT_MS,
  walks: true,
  still: FIRST + 60,
  body(b, t, a) {
    if (t >= DONE) return tidy(b, t, a);
    hold(b, up(t, 0, 260));
    const tab = between(t, OPEN_AT, OPEN_AT + 200, OPEN_AT + 620, OPEN_AT + 820);
    b.off(5.4, -3.6 - 1.6 * up(t, OPEN_AT + 260, OPEN_AT + 400), tab);
    b.look(5, 3, tab);
    if (t > OPEN_AT) b.bare(up(t, OPEN_AT + 600, OPEN_AT + 1_000));
    const { n, ms } = biteAt(t);
    if (n < 0) return;
    const last = n === BITES - 1;
    const lift = between(ms, 40, 400, last ? 1_500 : 1_050, last ? 1_850 : 1_400);
    b.mouth(lift, 4.6);
    b.nod(-(last ? 1.5 : 0.8) * lift);
    if (lift > 0.9) b.shut = true;
    b.nod(0.5 * between(ms, 1_450, 1_520, 1_540, 1_680));
    if (ms > 1_900 && (n === 0 || last)) b.mood = "enjoy";
  },
  draw(c, b, t, a) {
    const colour = pickOf(CANS, a, 1);
    if (t >= DONE) return drawTidy(c, b, t, a, [colour, "#dfe5ea"]);
    const { n, ms } = biteAt(t);
    const last = n === BITES - 1;
    const lift = n < 0 ? 0 : between(ms, 40, 400, last ? 1_500 : 1_050, last ? 1_850 : 1_400);
    const tip = lift * (0.6 + 0.16 * Math.max(0, n));
    place(c, { x: b.H.x, y: b.H.y - 2 }, -b.dir * tip * (b.toe === 0 ? 0.7 : 0.9), () =>
      drawCan(c, colour, t > OPEN_AT + 320 ? 1 : 0),
    );
  },
  cues: [
    [OPEN_AT + 330, (loud) => (click(loud, 0.8), burst(loud, 4_200, 0.3, 0.08, { to: 2_600, q: 0.7 }))],
    ...Array.from({ length: BITES }, (_, n): Cue => [FIRST + n * EVERY + 420, sipSound]),
    [DONE + 120, (loud) => thud(loud, 0.5)],
    [THROW + FLY, (loud) => click(loud, 0.8)],
  ],
};

/** Lunch, once the microwave beeps: out of it, the lid off, a spoon, seven mouthfuls, the box away. */
const LUNCH_MS = 17_500;
const L_FIRST = 2_300;
const L_EVERY = 1_950;
const L_BITES = 7;
const L_DONE = L_FIRST + L_EVERY * L_BITES;
const spoonful = (t: number) => {
  const n = Math.floor((t - L_FIRST) / L_EVERY);
  return { n, ms: t - L_FIRST - n * L_EVERY };
};
const lunch: Act = {
  ms: LUNCH_MS,
  walks: true,
  still: L_FIRST + 60,
  body(b, t) {
    const away = up(t, L_DONE + 500, L_DONE + 900);
    // Out of the microwave with both hands, a blow on the fingers: it is hot.
    b.both(0, -5, 5, between(t, 0, 200, 420, 760));
    b.off(3.6, 3.2, up(t, 500, 800) * (1 - away));
    if (t < L_FIRST) {
      b.hand(5, 3, up(t, 500, 800) * (1 - up(t, 1_000, 1_150)));
      const blow = between(t, 1_050, 1_200, 1_700, 1_850);
      b.hand(4, -9, blow);
      if (blow > 0.6) b.mood = "munch";
      b.look(-2, 8, 1 - blow);
      b.bare(up(t, 1_800, 2_200));
      return;
    }
    if (t < L_DONE) {
      b.bare();
      const { n, ms } = spoonful(t);
      b.hand(1.5, 1.2, between(ms, 0, 240, 300, 520));
      b.mouth(between(ms, 320, 620, 780, 1_080), 4.2);
      b.hand(8, 1.6, between(ms, 900, 1_150, L_EVERY - 200, L_EVERY));
      b.look(-2, 8, 0.7 * (1 - between(ms, 300, 560, 800, 1_100)));
      if (ms > 520 && ms < 720) b.mood = "munch";
      chew(b, ms, 760, 1_720);
      if (n === 2 && ms > 1_300) b.mood = "enjoy";
      return;
    }
    // All gone: a pat on the belly.
    const pat = between(t, L_DONE + 500, L_DONE + 700, L_DONE + 1_250, L_DONE + 1_500);
    b.hand(2 + Math.sin(t / 90) * 1.6, 7.6, pat);
    b.lean(-0.03 * pat);
    if (pat > 0.3) b.mood = "enjoy";
  },
  draw(c, b, t) {
    const gone = up(t, L_DONE + 350, L_DONE + 750);
    if (gone >= 1) return;
    const left = t < L_FIRST ? 1 : Math.max(0, 1 - (spoonful(t).n + clamp01((spoonful(t).ms - 260) / 80)) / L_BITES);
    const both = t < 760;
    H.x = both ? (b.L.x + b.R.x) / 2 : b.O.x + b.dir * 4;
    H.y = (both ? (b.L.y + b.R.y) / 2 : b.O.y) - 2.4;
    c.globalAlpha = 1 - gone;
    place(c, H, 0, () => drawLunch(c, left, t < 1_900 ? 1 : 0));
    if (t > L_FIRST - 300 && t < L_DONE + 200) {
      const { ms } = t < L_FIRST ? { ms: 0 } : spoonful(t);
      const full = t < L_FIRST ? 0 : between(ms, 260, 320, 640, 700);
      place(c, b.H, -b.dir * 0.5 * between(ms, 320, 620, 780, 1_080), () => drawSpoon(c, full));
    }
    if (t < 5_000 && !b.reduced)
      for (let i = 0; i < 3; i++) {
        const u = (((t / 900 + i / 3) % 1) + 1) % 1;
        c.globalAlpha = 0.34 * Math.sin(u * Math.PI) * (1 - t / 5_000);
        oval(c, H.x - 3 + i * 3 + Math.sin(t / 300 + i) * 1.4, H.y - 4 - u * 10, 1.1 + u, 1.3 + u, "#ffffff");
      }
    c.globalAlpha = 1;
  },
  cues: [
    [120, (loud) => thud(loud, 0.4)],
    [1_900, (loud) => click(loud, 0.4)],
    ...Array.from({ length: L_BITES }, (_, n): Cue => [L_FIRST + n * L_EVERY + 800, nibble]),
    [L_DONE + 400, (loud) => click(loud, 0.4)],
  ],
};

/** A sweet from the jar: pinched, unwrapped with a twist, tossed up and caught in the mouth or just popped in. */
const candy: Act = {
  ms: 4_300,
  still: 900,
  walks: true,
  body(b, t, a) {
    const flick = roll(a, 2) < 0.4;
    b.face = t > 560 ? "down" : null;
    b.both(0, 1, 2.3 + 0.9 * between(t, 900, 1_000, 1_020, 1_180), between(t, 620, 820, 1_200, 1_350));
    b.look(0, 5, between(t, 620, 820, 1_150, 1_300));
    b.bare(up(t, 1_000, 1_350) * (1 - up(t, 3_700, 4_100)));
    if (flick) {
      b.hand(8, -4 - 4 * up(t, 1_420, 1_520), between(t, 1_250, 1_400, 1_560, 1_800));
      b.nod(-1.6 * between(t, 1_450, 1_600, 1_900, 2_000));
      if (t > 1_560 && t < 2_000) b.mood = "munch";
    } else {
      b.mouth(between(t, 1_300, 1_620, 1_760, 2_050), 1);
      if (t > 1_560 && t < 1_800) b.mood = "munch";
    }
    chew(b, t, 2_000, 3_500);
    if (t > 3_560) b.mood = "enjoy";
    b.lean(0.03 * Math.sin((t - 2_000) / 260) * between(t, 2_100, 2_300, 3_300, 3_600));
  },
  draw(c, b, t, a) {
    if (t < 380 || t > 2_000) return;
    const colour = pickOf(["#f0c33a", "#e8584a", "#46c08e", "#63a8f0", "#ea7fb0"], a, 3);
    const flick = roll(a, 2) < 0.4 && t > 1_520;
    if (flick) {
      F.x = b.dir * 8;
      F.y = -10;
      toss(H, F, b.mouthAt(M), (t - 1_520) / 470, 16);
    } else {
      H.x = t > 700 && t < 1_250 ? (b.L.x + b.R.x) / 2 : b.H.x;
      H.y = b.H.y - 1.6;
    }
    if (!flick && t > 1_760) return;
    oval(c, H.x, H.y, 1.8, 1.6, colour);
    oval(c, H.x - 0.5, H.y - 0.5, 0.6, 0.5, "rgba(255,255,255,0.7)");
    if (t < 1_150)
      for (const s of [-1, 1]) {
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(H.x + s * 1.4, H.y);
        c.lineTo(H.x + s * 3.6, H.y - 1.4);
        c.lineTo(H.x + s * 3.6, H.y + 1.4);
        c.fill();
      }
  },
  cues: [
    [120, (loud) => tone(loud, 2_100, 0.05, { type: "triangle", vol: 0.05 })],
    [960, crinkle],
    [2_040, (loud) => click(loud, 0.4)],
    [2_600, nibble],
  ],
};

/** Taking a sip from a mug that is only there for the emote. */
export function emoteSip(b: Body, t: number, ms: number) {
  const k = between(t, 0, 200, ms - 260, ms);
  hold(b, k);
  const lift = between(t, 260, 620, 1_150, 1_480);
  b.mouth(lift, 3.4);
  b.nod(-0.8 * lift);
  if (lift > 0.9) b.shut = true;
  if (t > 1_450) b.mood = "enjoy";
  b.bare(between(t, 60, 320, ms - 320, ms - 60));
}

registerActs({ "eat:snack": snack, "eat:can": can, "eat:lunch": lunch, "eat:candy": candy });

const NONE = { id: "", at: 0, seed: "" };
/** What the shared status says is in their hand. The lobby's machine sells cans, the pantry's snacks. */
export function foodRule({ person, room, now }: Who): typeof NONE | null {
  const { status } = person;
  if (!status) return null;
  if (status.kind === "snack") {
    const until = Date.parse(status.until);
    if (until <= now) return null;
    return { id: room.id === "hallway" ? "eat:can" : "eat:snack", at: until - EAT_MS, seed: status.until };
  }
  if (status.kind === "heating") {
    const done = Date.parse(status.until);
    if (now < done || now > done + LUNCH_MS) return null;
    return { id: "eat:lunch", at: done, seed: status.until };
  }
  return null;
}
registerActRule(20, foodRule);
