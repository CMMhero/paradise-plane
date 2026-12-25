import type { RoomObject } from "@plaza/contracts";
import { arc, between, up, type Body, type Ctx, type Point } from "./act-body";
import { registerActs, roll, type Act, type Cue, type Playing } from "./act";
import {
  box,
  drawBook,
  drawBoxed,
  drawCoin,
  drawHandset,
  drawPad,
  drawPen,
  drawPinch,
  drawPlaster,
  drawPour,
  drawRemote,
  drawSheet,
  drawWateringCan,
  line,
  oval,
  place,
} from "./act-art";
import { brush } from "./act-food";
import { burst, click, pluck, squeak, thud, tone } from "./item-sound";
import { anchor, type AnchorName } from "./prop-anchors";

/**
 * What people do with the things in the rooms, one act per kind of thing. touch.ts walks them up to the prop and
 * starts it; the hands go to the prop's named points (prop-anchors.ts). Small builders below make the common
 * ones (press, look, trace, write), so a new prop is a line in `THINGS`.
 */

const A: Point = { x: 0, y: 0 };
const B: Point = { x: 0, y: 0 };
const P: Point = { x: 0, y: 0 };
const spot = (a: Playing, name: AnchorName, out: Point = A): Point => (a.object ? anchor(a.object, name, out) : out);

const clickAt = (at: number, hard = 0.5): Cue => [at, (loud) => click(loud, hard)];
const rustle = (at: number, freq = 2_400): Cue => [at, (loud) => burst(loud, freq, 0.12, 0.05, { q: 0.7 })];
const knock = (at: number, hard = 0.6): Cue => [at, (loud) => thud(loud, hard)];

/** A finger out, in, and back: `times` pushes. The eyes stay on it, then go to `after`. */
function press({ times = 1, name = "hand" as AnchorName, after = null as AnchorName | null } = {}): Act {
  const last = 330 + (times - 1) * 260;
  return {
    ms: last + (after ? 1_000 : 420),
    still: 330,
    again: 180,
    body(b, t, a) {
      const p = spot(a, name);
      let push = 0;
      for (let i = 0; i < times; i++) {
        const at = 330 + i * 260;
        push = Math.max(push, between(t, at - 70, at, at + 40, at + 150));
      }
      const k = between(t, 0, 250, last + 120, last + 380);
      // Drawn back a little before it goes in.
      P.x = p.x;
      P.y = p.y + 3.4 - 3.4 * push;
      b.at(P, k);
      b.lean(0.02 * push * b.dir);
      b.lookAt(p, k);
      if (after) b.lookAt(spot(a, after, B), between(t, last + 160, last + 380, last + 800, last + 1_000));
    },
    cues: Array.from({ length: times }, (_, i) => clickAt(330 + i * 260, 0.45)),
  };
}
/** Standing back to look: hands behind, a lean in, a hand to the chin, a nod. */
function admire(name: AnchorName = "look", ms = 2_600): Act {
  return {
    ms,
    still: 1_200,
    body(b, t, a) {
      const p = spot(a, name);
      b.lookAt(p, between(t, 0, 260, ms - 300, ms));
      const near = between(t, 200, 700, 1_300, 1_700);
      b.crouch(1.6 * near);
      b.nod(-0.4 * near);
      const chin = between(t, 1_000, 1_350, ms - 500, ms - 150);
      b.hand(2.6, b.headY + 10.6, chin);
      b.off(1.6, 5, chin);
      b.tilt(0.05 * chin * b.dir);
      b.nod(0.8 * between(t, ms - 760, ms - 640, ms - 600, ms - 450));
      if (t > ms - 800) b.mood = "happy";
    },
  };
}
/** A finger along the lines of a board, from one point to another, row by row. */
function trace(ms = 2_300, rows = 2): Act {
  return {
    ms,
    still: ms * 0.5,
    again: 260,
    body(b, t, a) {
      const p = spot(a, "from", A);
      const q = spot(a, "to", B);
      const u = Math.min(0.999, Math.max(0, (t - 280) / (ms - 640))) * rows;
      const row = Math.floor(u);
      const across = u - row;
      // Quickly back at the end of a row, like eyes on a page.
      const e = across < 0.82 ? across / 0.82 : 1 - (across - 0.82) / 0.18;
      P.x = p.x + (q.x - p.x) * e;
      P.y = p.y + (q.y - p.y) * (rows > 1 ? row / (rows - 1) : 0);
      const k = between(t, 0, 260, ms - 340, ms);
      b.at(P, k);
      b.lookAt(P, k);
      b.nod(0.7 * between(t, ms - 300, ms - 220, ms - 200, ms - 60));
    },
  };
}
/** A few strokes with a pen on something in front of them. */
function write(ms = 2_100, colour = "#2f6fd0"): Act {
  return {
    ms,
    still: ms * 0.5,
    again: 260,
    body(b, t, a) {
      const p = spot(a, "hand");
      const k = between(t, 0, 260, ms - 340, ms);
      const s = b.reduced ? 0 : t;
      // Words: quick small loops that move along, a lift between them.
      const word = Math.floor(s / 430);
      P.x = p.x - 5 + ((s / 240) % 9) + Math.sin(s / 34) * 0.9;
      P.y = p.y + Math.sin(s / 27) * 0.8 - (s % 430 > 370 ? 1.6 : 0) + (word % 2);
      b.at(P, k);
      b.lookAt(p, k);
      b.tilt(0.05 * k * b.dir);
    },
    draw(c, b, t) {
      if (b.held > 0.4 && t < ms)
        place(c, { x: b.H.x + b.dir * 0.8, y: b.H.y - 2 }, b.dir * 0.2, () => drawPen(c, colour));
    },
    cues: [rustle(500, 3_600), rustle(980, 3_800), rustle(1_450, 3_600)],
  };
}
/** Both hands on keys, quick small taps, the eyes on the screen above. */
const type: Act = {
  side: 0,
  ms: 2_300,
  still: 900,
  again: 260,
  body(b, t, a) {
    const p = spot(a, "hand");
    const k = between(t, 0, 260, 1_950, 2_300);
    for (const slot of [0, 1] as const) {
      const s = t / 62 + slot * 1.9;
      P.x = p.x + (slot ? 5 : -5) + Math.sin(s * 0.47) * 2.4;
      P.y = p.y + Math.max(0, Math.sin(s)) * 1.3;
      b.at(P, k, slot);
    }
    A.x = p.x;
    A.y = p.y - 24;
    b.lookAt(A, k);
    b.nod(0.8 * between(t, 1_900, 1_980, 2_000, 2_150));
  },
  cues: Array.from({ length: 9 }, (_, i) => clickAt(300 + i * 170 + (i % 3) * 30, 0.2)),
};
/** A book or an album off its shelf, opened, two pages turned, shut and back. */
function read(cover: string, ms = 5_200, pages = 2): Act {
  return {
    ms,
    still: 1_800,
    again: 900,
    body(b, t, a) {
      const p = spot(a, "take");
      const home = Math.max(between(t, 0, 300, 360, 640), between(t, ms - 700, ms - 380, ms - 300, ms));
      b.at(p, home);
      b.lookAt(p, home);
      if (t > 560 && t < ms - 560) {
        b.face = "down";
        const k = between(t, 480, 800, ms - 900, ms - 620);
        b.both(0, 1.4, 5.6, k);
        // The eyes go along the lines; the page turns with the working hand.
        b.look(Math.sin(t / 420) * 3, 7, k);
        const u = pageAt(t, ms, pages);
        if (u > 0) b.hand(5.6 - u * 10, 0.6 - Math.sin(u * Math.PI) * 3.4, k);
        if (t > ms - 1_700) b.mood = "happy";
      }
    },
    draw(c, b, t) {
      if (t < 420 || t > ms - 340) return;
      const open = between(t, 700, 980, ms - 1_060, ms - 760);
      const x = open > 0.4 ? (b.L.x + b.R.x) / 2 : b.H.x;
      const y = (open > 0.4 ? (b.L.y + b.R.y) / 2 : b.H.y) - 1.4;
      if (open > 0.4)
        place(c, { x, y }, 0, () => (c.scale(0.4 + 0.6 * open, 1), drawBook(c, cover, pageAt(t, ms, pages))));
      else box(c, x - 3.4, y - 5, 6.8, 9.4, 0.9, cover);
    },
    cues: [
      rustle(320, 1_600),
      ...Array.from({ length: pages }, (_, i) => rustle(pageStart(i, ms, pages) + 160)),
      knock(ms - 320, 0.4),
    ],
  };
}
const pageStart = (i: number, ms: number, pages: number) => 1_300 + (i * (ms - 2_600)) / Math.max(1, pages);
/** How far the page being turned is over, 0 for none. */
function pageAt(t: number, ms: number, pages: number): number {
  for (let i = 0; i < pages; i++) {
    const at = pageStart(i, ms, pages);
    if (t >= at && t < at + 460) return up(t, at, at + 460);
  }
  return 0;
}
/** A pinch of feed let go over the water or the tray, twice, with a look after it. */
function feed(colour: string, down: number, reach = true): Act {
  return {
    ms: 2_300,
    still: 560,
    again: 200,
    body(b, t, a) {
      const p = spot(a, reach ? "hand" : "look");
      const k = between(t, 0, 260, 1_420, 1_720);
      const shake = Math.sin(t / 48) * 1.2 * between(t, 400, 480, 1_300, 1_400);
      if (reach) {
        P.x = p.x + shake;
        P.y = p.y - 3 - Math.abs(shake) * 0.4;
        b.at(P, k);
      } else {
        // Thrown underarm: back, and through.
        const go = Math.max(up(t, 420, 620) * (1 - up(t, 760, 960)), up(t, 1_020, 1_200) * (1 - up(t, 1_320, 1_520)));
        b.hand(8 + 5 * go, 5 - 7 * go, k);
        b.crouch(1.4 * k * (1 - go));
        b.sway(0.05 * go * b.dir);
      }
      const look = spot(a, "look", B);
      b.lookAt(look, between(t, 0, 200, 2_000, 2_300));
      b.crouch(1.4 * between(t, 1_500, 1_800, 2_050, 2_300));
      if (t > 1_350) b.mood = "happy";
    },
    draw(c, b, t) {
      for (const at of reach ? [440, 760, 1_060] : [600, 1_190]) drawPinch(c, b.H, b.dir, down, t - at, colour);
    },
    cues: [rustle(460, 3_400), rustle(800, 3_600)],
  };
}
/** Something small picked up, shaken or turned before the eyes, and put back. */
function handle(
  paint: ((c: Ctx, t: number, a: Playing) => void) | null,
  move: (b: Body, t: number, k: number) => void,
  ms = 2_200,
  cues: readonly Cue[] = [],
): Act {
  return {
    ms,
    still: ms * 0.45,
    again: 420,
    cues,
    body(b, t, a) {
      const p = spot(a, "hand");
      const home = Math.max(between(t, 0, 260, 340, 560), between(t, ms - 560, ms - 260, ms - 200, ms));
      b.at(p, home);
      b.lookAt(p, home);
      const k = between(t, 380, 700, ms - 720, ms - 420);
      if (k > 0) {
        b.face = "down";
        b.eyes(k, 4);
        b.look(6, -6, k);
        move(b, t - 700, k);
      }
    },
    draw(c, b, t, a) {
      if (!paint || t < 320 || t > ms - 240) return;
      place(c, { x: b.H.x, y: b.H.y - 3 }, 0, () => paint(c, t, a));
    },
  };
}

const watering: Act = {
  side: 27,
  ms: 2_700,
  still: 1_300,
  again: 500,
  body(b, t, a) {
    const p = spot(a, "pour");
    const side = p.x >= b.px ? 1 : -1;
    const k = between(t, 120, 460, 2_250, 2_600);
    P.x = p.x - side * 12;
    P.y = p.y - 11 - 2 * between(t, 700, 900, 2_000, 2_200);
    b.at(P, k);
    b.off(4, 3, 0.7 * k);
    b.lookAt(p, k);
    b.lean(0.04 * side * between(t, 600, 900, 2_000, 2_300));
    if (t > 1_500) b.mood = "happy";
  },
  draw(c, b, t, a) {
    if (b.held < 0.25) return;
    const p = spot(a, "pour");
    const side = p.x >= b.px ? 1 : -1;
    const tip = 0.6 * between(t, 700, 900, 2_000, 2_200);
    c.save();
    c.translate(b.H.x + side * 3.6, b.H.y - 0.6);
    c.scale(side, 1);
    drawWateringCan(c, tip);
    c.restore();
    if (tip > 0.45 && !b.reduced)
      drawPour(c, { x: b.H.x + side * 11, y: b.H.y + 2.6 }, Math.max(4, p.y - b.py - b.H.y + 2), b.now);
  },
  cues: [[860, (loud) => burst(loud, 2_600, 1.1, 0.045, { q: 0.6 })]],
};

/** The desk phone: off its cradle, to the ear, a listen, a word, a nod, back. */
const phone: Act = {
  ms: 4_600,
  still: 1_600,
  again: 900,
  body(b, t, a) {
    const p = spot(a, "hand");
    b.at(p, Math.max(between(t, 0, 260, 320, 560), between(t, 3_900, 4_180, 4_260, 4_600)));
    b.lookAt(p, between(t, 0, 200, 340, 560));
    const k = between(t, 420, 820, 3_600, 3_980);
    if (k > 0) b.face = "down";
    if (b.toe === 0) b.hand(11.4, b.headY + 5.6, k);
    else b.hand(4, b.headY + 5.4, k);
    b.tilt(0.1 * k * b.dir);
    b.off(3.4, 2.4, between(t, 1_500, 1_800, 3_100, 3_400));
    // "Yes... yes. Got it."
    b.nod(0.8 * Math.max(between(t, 1_500, 1_580, 1_600, 1_740), between(t, 2_500, 2_580, 2_600, 2_740)));
    if ((t > 1_900 && t < 2_350) || (t > 2_800 && t < 3_300)) b.mood = Math.sin(t / 62) > -0.2 ? "munch" : null;
    if (t > 3_300) b.mood = "happy";
  },
  draw(c, b, t) {
    if (t < 300 || t > 4_220) return;
    const k = between(t, 420, 820, 3_600, 3_980);
    place(c, { x: b.H.x + b.dir * 0.6, y: b.H.y - 1 }, -b.dir * 0.18 * k, () => (c.scale(b.dir, 1), drawHandset(c)));
  },
  cues: [
    clickAt(320, 0.6),
    [900, (loud) => (tone(loud, 425, 0.32, { vol: 0.03 }), tone(loud, 425, 0.32, { vol: 0.03, delay: 0.5 }))],
    clickAt(4_220, 0.7),
  ],
};

/** The printer: a press, a wait on one leg, the page caught as it drops, read and kept. */
const PAGE_AT = 3_650;
const printing: Act = {
  ms: 6_600,
  still: PAGE_AT + 700,
  again: 200,
  body(b, t, a) {
    const p = spot(a, "press");
    b.at(p, between(t, 0, 250, 420, 700));
    P.x = p.x;
    P.y = p.y;
    const take = spot(a, "take", B);
    b.lookAt(take, between(t, 500, 800, PAGE_AT + 200, PAGE_AT + 420));
    // Waiting: the weight goes from leg to leg, fingers drum on the lid.
    const wait = between(t, 800, 1_100, PAGE_AT - 500, PAGE_AT - 250);
    b.lean(0.035 * Math.sin(t / 420) * wait);
    b.off(2.6, 4.6, wait * 0.7);
    b.at(take, between(t, PAGE_AT - 420, PAGE_AT - 80, PAGE_AT + 60, PAGE_AT + 380));
    b.crouch(1.4 * between(t, PAGE_AT - 420, PAGE_AT - 100, PAGE_AT + 60, PAGE_AT + 300));
    const readIt = between(t, PAGE_AT + 160, PAGE_AT + 520, 5_900, 6_350);
    if (readIt > 0) {
      b.face = "down";
      b.both(0, 0.4, 4.4, readIt);
      b.look(Math.sin(t / 260) * 3, 6, readIt);
      b.nod(0.8 * between(t, 5_500, 5_590, 5_620, 5_760));
      if (t > 5_300) b.mood = "happy";
    }
  },
  draw(c, b, t) {
    if (t < PAGE_AT - 40 || t > 6_350) return;
    const k = between(t, PAGE_AT + 160, PAGE_AT + 520, 5_900, 6_350);
    const gone = up(t, 5_950, 6_300);
    c.globalAlpha = 1 - gone;
    place(
      c,
      { x: k > 0.5 ? (b.L.x + b.R.x) / 2 : b.H.x, y: b.H.y + 1 },
      k > 0.5 ? 0 : -0.3 * b.dir,
      () => drawSheet(c, 9, 11),
      1 - 0.4 * gone,
    );
    c.globalAlpha = 1;
  },
  cues: [clickAt(330, 0.5), rustle(PAGE_AT, 2_600), rustle(5_950, 2_200)],
};

/** Hands under the nozzle, a pump, and rubbed all over: palms, backs, wrists; a shake to dry. */
const sanitize: Act = {
  ms: 3_000,
  still: 1_300,
  again: 200,
  body(b, t, a) {
    const p = spot(a, "hand");
    P.x = p.x;
    P.y = p.y + 3 - 2 * between(t, 260, 330, 360, 460);
    b.at(P, between(t, 0, 220, 480, 720));
    b.lookAt(p, between(t, 0, 200, 480, 700));
    const k = between(t, 560, 820, 2_300, 2_520);
    if (k > 0) {
      b.face = "down";
      const s = t / 70;
      // Three passes: palms together, one over the other, then the wrists.
      const pass = t < 1_350 ? 0 : t < 1_850 ? 1 : 2;
      b.hand(1.6 + Math.sin(s) * 1.5, (pass === 1 ? -1.4 : 0) + Math.cos(s) * 0.9, k);
      b.off(1.6 - Math.sin(s) * 1.5, (pass === 1 ? 1.4 : pass === 2 ? 2.4 : 0) - Math.cos(s) * 0.9, k);
      b.look(0, 7, k);
    }
    const dry = between(t, 2_420, 2_560, 2_820, 3_000);
    b.both(0, 1.5 + Math.abs(Math.sin(t / 45)) * 2.4, 7.4, dry);
    if (t > 2_400) b.mood = "happy";
  },
  cues: [
    [330, (loud) => burst(loud, 1_500, 0.09, 0.09, { to: 700, q: 1.2 })],
    [800, (loud) => burst(loud, 2_500, 1.2, 0.03, { q: 0.5 })],
  ],
};

const plaster: Act = {
  ms: 2_800,
  still: 1_300,
  body(b, t, a) {
    b.at(spot(a, "hand"), between(t, 0, 240, 330, 480));
    b.at(spot(a, "take"), between(t, 400, 620, 700, 900));
    b.lookAt(spot(a, "take"), between(t, 0, 200, 700, 900));
    const peel = between(t, 800, 1_050, 1_350, 1_520);
    if (t > 800) b.face = "down";
    b.both(0, 0.6, 2.4 + 1.4 * up(t, 1_100, 1_300), peel);
    b.look(0, 6, peel);
    // On the forehead, pressed twice; a small "ow".
    const on = between(t, 1_420, 1_760, 2_150, 2_450);
    b.hand(b.toe === 0 ? 4 : 5, b.headY - 5 + Math.abs(Math.sin(t / 90)) * 0.8, on);
    b.tilt(-0.05 * on * b.dir);
    if (t > 1_650 && t < 1_900) b.mood = "sad";
    if (t > 2_050) b.mood = "happy";
  },
  draw(c, b, t) {
    if (t < 620 || t > 1_760) return;
    const x = t > 900 && t < 1_450 ? (b.L.x + b.R.x) / 2 : b.H.x;
    place(c, { x, y: b.H.y - 1 }, 0.2, () => drawPlaster(c));
  },
  cues: [clickAt(240, 0.4), rustle(1_120, 3_000)],
};

/** The front desk's bell: a flat hand, twice, then a wave to whoever looks up. */
const bell: Act = {
  ms: 2_500,
  still: 330,
  again: 160,
  body(b, t, a) {
    const p = spot(a, "hand");
    const hit = Math.max(between(t, 260, 320, 330, 440), between(t, 520, 580, 590, 720));
    P.x = p.x;
    P.y = p.y - 5 + 5 * hit;
    b.at(P, between(t, 0, 220, 640, 880));
    b.lookAt(p, between(t, 0, 200, 600, 800));
    const wave = between(t, 1_050, 1_300, 2_100, 2_400);
    b.hand(11.4 + Math.sin(t / 105) * 2.4, -13, wave);
    b.nod(0.8 * between(t, 900, 980, 1_000, 1_150));
    if (t > 900) b.mood = "happy";
  },
  cues: [
    [320, (loud) => pluck(loud, 1_760, 0.9, 0.09)],
    [580, (loud) => pluck(loud, 1_760, 0.9, 0.09)],
  ],
};

const mail: Act = {
  ms: 4_300,
  still: 1_900,
  body(b, t, a) {
    const p = spot(a, "take");
    b.at(p, Math.max(between(t, 0, 260, 520, 780), between(t, 3_500, 3_800, 3_900, 4_250)));
    b.lookAt(p, between(t, 0, 200, 500, 760));
    b.crouch(1.2 * between(t, 260, 420, 500, 700));
    const k = between(t, 640, 960, 3_250, 3_600);
    if (k > 0) {
      b.face = "down";
      b.both(0, 0.2, 4.2, k);
      b.look(Math.sin(t / 240) * 3.4, 6, k);
      // Something in it: eyebrows, then a smile.
      if (t > 1_900 && t < 2_400) b.mood = "surprised";
      if (t > 2_400) b.mood = "enjoy";
      b.hop(1.2 * between(t, 1_900, 1_980, 2_000, 2_140));
    }
  },
  draw(c, b, t) {
    if (t < 480 || t > 3_860) return;
    const k = between(t, 640, 960, 3_250, 3_600);
    place(c, { x: k > 0.5 ? (b.L.x + b.R.x) / 2 : b.H.x, y: b.H.y + 0.6 }, 0, () => drawSheet(c, 8, 9.4));
  },
  cues: [clickAt(300, 0.4), rustle(620), rustle(3_300), clickAt(3_900, 0.5)],
};

/** A coin from the pocket, held up, dropped in the slot; an ear to it. */
const coin: Act = {
  ms: 2_400,
  still: 900,
  again: 300,
  body(b, t, a) {
    b.hand(8.4, 8.6, between(t, 0, 160, 220, 380));
    const p = spot(a, "slot");
    P.x = p.x;
    P.y = p.y - 7 + 2 * up(t, 760, 860);
    b.at(P, between(t, 260, 620, 960, 1_200));
    b.lookAt(p, between(t, 260, 500, 1_100, 1_300));
    const listen = between(t, 1_150, 1_450, 1_900, 2_250);
    b.crouch(2.6 * listen);
    b.tilt(0.14 * listen * b.dir);
    if (t > 1_500) b.mood = "enjoy";
  },
  draw(c, b, t, a) {
    if (t < 240 || t > 1_180) return;
    if (t < 880) return place(c, { x: b.H.x, y: b.H.y - 2 }, 0, () => drawCoin(c, t / 90));
    const p = spot(a, "slot");
    const u = (t - 880) / 260;
    if (u < 1) place(c, { x: p.x - b.px, y: p.y - b.py - 6 + 7 * u * u }, 0, () => drawCoin(c, t / 60));
  },
  cues: [
    [
      1_100,
      (loud) => (click(loud, 0.7), tone(loud, 2_400, 0.25, { to: 2_300, type: "triangle", vol: 0.04, delay: 0.05 })),
    ],
  ],
};

/** A swipe that sends the globe round, a finger that stops it, and a look at where. */
const globe: Act = {
  ms: 2_600,
  still: 1_900,
  again: 240,
  body(b, t, a) {
    const u = up(t, 260, 480);
    arc(P, spot(a, "from", A), spot(a, "to", B), u, 2);
    b.at(P, between(t, 0, 220, 520, 760));
    b.sway(0.04 * between(t, 260, 420, 480, 700) * b.dir);
    const stop = spot(a, "hand");
    b.at(stop, between(t, 1_500, 1_750, 2_150, 2_450));
    b.lookAt(stop, between(t, 0, 200, 2_200, 2_500));
    b.crouch(1.4 * between(t, 1_600, 1_850, 2_150, 2_400));
    if (t > 1_800) b.mood = "surprised";
  },
  cues: [[300, (loud) => burst(loud, 600, 0.9, 0.03, { to: 300, q: 0.8 })], clickAt(1_760, 0.3)],
};

/** The mirror: a look, a hand through the hair on each side, the collar, a turn of the head, a smile. */
const primp: Act = {
  ms: 3_600,
  still: 700,
  walks: false,
  body(b, t) {
    const h = b.headY;
    const one = between(t, 200, 520, 900, 1_150);
    const two = between(t, 1_050, 1_350, 1_700, 1_950);
    b.hand(9.4, h - 7.5 + Math.sin(t / 80) * 1.5, one);
    b.off(9.4, h - 7.5 - Math.sin(t / 80) * 1.5, two);
    b.tilt(0.07 * (one - two) * -b.dir);
    const collar = between(t, 1_900, 2_150, 2_500, 2_750);
    b.both(0, h + 14.4, 3.2 + Math.abs(Math.sin(t / 110)) * 0.8, collar);
    b.lean(0.03 * Math.sin(t / 380) * between(t, 2_700, 2_900, 3_300, 3_600));
    b.nod(-0.8 * between(t, 2_800, 2_950, 3_250, 3_500));
    if (t > 2_700) b.mood = "enjoy";
  },
};
/** Down to the shoes: a knee bent, a heel, the other one, a stamp. */
const shoes: Act = {
  ms: 2_300,
  still: 700,
  body(b, t) {
    const k = between(t, 0, 320, 1_500, 1_850);
    b.crouch(5.2 * k);
    const s = Math.sin(t / 95);
    b.hand(3.6, 14 + s, k);
    b.off(3.6, 14 - s, k);
    b.look(0, 12, k);
    b.hop(1.8 * between(t, 1_850, 1_920, 1_930, 2_060));
    if (t > 1_850) b.mood = "happy";
  },
  cues: [rustle(400, 1_400), rustle(900, 1_400), knock(2_060, 0.5)],
};

const radioKnob: Act = {
  ms: 2_600,
  still: 600,
  again: 240,
  body(b, t, a) {
    const p = spot(a, "knob");
    const k = between(t, 0, 240, 1_050, 1_320);
    const twist = Math.sin(t / 150);
    P.x = p.x + Math.cos(twist * 1.4) * 1.5;
    P.y = p.y + Math.sin(twist * 1.4) * 1.5;
    b.at(P, k);
    b.tilt(0.08 * k * b.dir);
    groove(b, t, between(t, 1_200, 1_450, 2_300, 2_600));
  },
  cues: [[280, (loud) => burst(loud, 1_800, 0.5, 0.04, { to: 2_600, q: 1.6 })], clickAt(1_050, 0.3)],
};
/** Moving to music, on the beat: knees, shoulders, a nod. */
export function groove(b: Body, t: number, k: number) {
  if (k <= 0) return;
  const w = (t / 480) * Math.PI * 2;
  b.crouch((0.9 + 0.9 * Math.sin(w * 2)) * k);
  b.lean(0.045 * Math.sin(w) * k);
  b.nod(0.5 * Math.sin(w * 2) * k);
  b.hand(9.4 + Math.sin(w) * 1.4, 1 - Math.abs(Math.sin(w)) * 2.2, k * 0.9);
  b.off(9.4 - Math.sin(w) * 1.4, 1 - Math.abs(Math.cos(w)) * 2.2, k * 0.9);
  b.mood = "enjoy";
}

const remote: Act = {
  ms: 1_900,
  still: 900,
  again: 520,
  body(b, t, a) {
    const p = spot(a, "hand");
    b.at(p, between(t, 0, 200, 260, 440));
    const k = between(t, 320, 600, 1_350, 1_700);
    const jab = between(t, 820, 890, 900, 1_020);
    b.hand(b.toe === 0 ? 8 : 9, -6 - 2 * jab, k);
    b.nod(-0.7 * k);
    b.off(2, 5, 0.4 * k);
  },
  draw(c, b, t) {
    if (t < 240 || t > 1_760) return;
    place(c, { x: b.H.x, y: b.H.y - 2 }, 0.1 * b.dir, () => drawRemote(c));
  },
  cues: [clickAt(860, 0.4)],
};
const driver: Act = {
  ms: 5_600,
  still: 1_400,
  again: 700,
  body(b, t, a) {
    const k = between(t, 0, 320, 5_100, 5_500);
    const steer = Math.sin(t / 520) * between(t, 500, 900, 4_600, 5_000);
    b.both(steer * 0.8, 1.6, 4.4, k);
    // Leaning into the bends as if in the seat.
    b.lean(0.07 * steer);
    b.tilt(0.05 * steer);
    b.lookAt(spot(a, "look"), k);
    if (t > 4_700) b.mood = "laugh";
  },
  draw(c, b, t) {
    if (b.held < 0.3) return;
    place(c, { x: (b.L.x + b.R.x) / 2, y: (b.L.y + b.R.y) / 2 - 1.4 }, Math.sin(t / 520) * 0.12, () => drawPad(c));
  },
};
/** A squeeze with both hands at the water's edge. */
const duck: Act = {
  stay: true,
  ms: 1_500,
  still: 420,
  again: 220,
  body(b, t, a) {
    const p = spot(a, "hand");
    const k = between(t, 0, 260, 820, 1_150);
    const q = between(t, 330, 400, 460, 640);
    // From the bank it swims out of reach: both hands squeeze toward it, no longer than an arm.
    const near = Math.min(1, 19 / Math.max(1, Math.hypot(p.x - b.px, p.y - b.py)));
    for (const slot of [0, 1] as const) {
      P.x = b.px + (p.x - b.px) * near + (slot ? 1 : -1) * (4.4 - 1.8 * q);
      P.y = b.py + (p.y - b.py) * near;
      b.at(P, k, slot);
    }
    b.crouch(3.2 * k);
    b.lookAt(p, k);
    if (t > 420) b.mood = "laugh";
    b.hop(1.6 * between(t, 460, 530, 540, 680));
  },
  cues: [[400, (loud) => squeak(loud * 0.4, 1)]],
};
/** Crouched, a finger out... it winks: back on the heels. */
const gnome: Act = {
  ms: 2_600,
  still: 800,
  body(b, t, a) {
    const p = spot(a, "hand");
    const k = between(t, 0, 380, 1_050, 1_200);
    b.crouch(4.4 * between(t, 0, 380, 1_050, 1_350));
    b.at(p, between(t, 320, 620, 960, 1_120));
    b.lookAt(p, k);
    const jump = between(t, 1_060, 1_150, 1_250, 1_420);
    b.hop(5 * jump);
    b.both(0, -5, 9.6, between(t, 1_060, 1_180, 1_600, 1_900));
    if (t > 1_060 && t < 1_800) b.mood = "surprised";
    if (t >= 1_800) b.mood = "laugh";
    b.lean(-0.06 * between(t, 1_060, 1_200, 1_700, 2_000) * b.dir);
  },
};
/** A hand over the eyes against the light, looking up at it. */
const skyward: Act = {
  ms: 2_300,
  still: 1_000,
  body(b, t, a) {
    const k = between(t, 0, 320, 1_800, 2_200);
    b.hand(5.4, b.headY - 5.4, k);
    b.nod(-1.6 * k);
    b.lookAt(spot(a, "look"), k * 0.6);
    b.nod(-0.8 * k);
    b.off(6.2, 7.4, 0.6 * k);
    b.nod(0.9 * between(t, 1_650, 1_740, 1_760, 1_900));
  },
};
/** Palms to the warmth of the lamp. */
const warmth: Act = {
  side: 0,
  ms: 3_000,
  still: 1_300,
  body(b, t, a) {
    const p = spot(a, "hand");
    const k = between(t, 0, 340, 2_500, 2_900);
    for (const slot of [0, 1] as const) {
      P.x = p.x + (slot ? 1 : -1) * (6.4 + Math.sin(t / 420) * 1);
      P.y = p.y + Math.cos(t / 420 + slot) * 1.4;
      b.at(P, k, slot);
    }
    b.lookAt(spot(a, "look"), k);
    b.tilt(0.06 * Math.sin(t / 620) * k);
    if (t > 700) b.mood = "enjoy";
  },
};
/** The wheel of the mobile shelves: both hands round it, the whole back in it. */
const crank: Act = {
  side: 0,
  ms: 2_400,
  still: 700,
  again: 260,
  body(b, t, a) {
    const p = spot(a, "hand");
    const k = between(t, 0, 260, 2_000, 2_360);
    const w = t / 170;
    for (const slot of [0, 1] as const) {
      const at = w + slot * Math.PI;
      P.x = p.x + Math.cos(at) * 7;
      P.y = p.y + Math.sin(at) * 5;
      b.at(P, k, slot);
    }
    b.lean(0.06 * Math.sin(w) * k);
    b.crouch((1.6 + Math.sin(w) * 1.2) * k);
    if (t > 1_700) b.mood = "happy";
  },
};
/** A box off the rack, weighed, its label read, pushed home. */
const stock: Act = {
  side: 0,
  ms: 3_600,
  still: 1_500,
  body(b, t, a) {
    const p = spot(a, "take");
    const at = Math.max(between(t, 0, 300, 420, 760), between(t, 2_700, 3_000, 3_120, 3_600));
    for (const slot of [0, 1] as const) {
      P.x = p.x + (slot ? 5 : -5);
      P.y = p.y + 2;
      b.at(P, at, slot);
    }
    const k = between(t, 520, 900, 2_500, 2_860);
    if (t > 820 && t < 2_720) b.face = "down";
    b.both(0, 2.6 + 0.9 * Math.abs(Math.sin((t - 900) / 190)) * between(t, 900, 1_000, 1_250, 1_400), 6, k);
    b.crouch(1.5 * between(t, 400, 620, 800, 1_100));
    b.look(Math.sin(t / 230) * 2, 6, k);
    b.nod(0.8 * between(t, 2_200, 2_280, 2_300, 2_440));
  },
  draw(c, b, t) {
    if (t < 380 || t > 3_140) return;
    place(c, { x: (b.L.x + b.R.x) / 2, y: (b.L.y + b.R.y) / 2 - 2.4 }, 0, () => drawBoxed(c));
  },
  cues: [knock(420, 0.5), knock(1_050, 0.3), knock(3_100, 0.7)],
};
/** Waiting for the lift: a press, the eyes on the number, a foot that taps. */
const callLift: Act = {
  ms: 2_600,
  still: 330,
  again: 1_000,
  body(b, t, a) {
    const p = spot(a, "hand");
    b.at(p, between(t, 0, 240, 420, 700));
    b.lookAt(p, between(t, 0, 180, 400, 600));
    const wait = between(t, 700, 950, 2_300, 2_600);
    b.lookAt(spot(a, "look", B), wait);
    b.lean(0.03 * Math.sin(t / 330) * wait);
    b.both(0, 6.4, 3, wait * 0.8);
  },
  cues: [clickAt(320, 0.5)],
};
/** Hello to whoever is watching. */
const smileForIt: Act = {
  ms: 2_200,
  still: 800,
  body(b, t, a) {
    b.lookAt(spot(a, "look"), between(t, 0, 200, 1_900, 2_200));
    const k = between(t, 200, 460, 1_700, 2_050);
    b.hand(11 + Math.sin(t / 100) * 2.6, -12.4, k);
    b.nod(-0.8 * k);
    b.mood = "happy";
  },
};
/** The time: up at the clock, down at the wrist, up again; it agrees. */
const checkTime: Act = {
  ms: 2_500,
  still: 1_250,
  body(b, t, a) {
    const p = spot(a, "look");
    b.lookAt(p, Math.max(between(t, 0, 220, 620, 820), between(t, 1_700, 1_880, 2_200, 2_500)));
    const k = between(t, 640, 940, 1_600, 1_880);
    b.off(-1.4, -1, k);
    b.hand(5.4, 1.4, 0.6 * k);
    b.look(-3, 5, k);
    b.nod(0.8 * between(t, 2_000, 2_080, 2_100, 2_240));
  },
  draw(c, b, t) {
    if (between(t, 640, 940, 1_600, 1_880) < 0.4) return;
    oval(c, b.O.x, b.O.y + 1.6, 1.7, 1.4, "#2b3038");
    oval(c, b.O.x, b.O.y + 1.5, 1.1, 0.9, "#dff3fb");
  },
};
/** Quiet, a hand on the heart, the head bowed a little. */
const respect: Act = {
  ms: 2_800,
  still: 1_300,
  body(b, t) {
    const k = between(t, 0, 420, 2_200, 2_700);
    b.hand(1.6, 0.6, k);
    b.nod(1.1 * between(t, 500, 900, 1_700, 2_100));
    if (k > 0.8) b.shut = t > 800 && t < 1_800;
  },
};
/** The lid up with both hands, a peek in, delight. */
const openBox: Act = {
  side: 0,
  ms: 2_300,
  still: 1_000,
  again: 500,
  body(b, t, a) {
    const p = spot(a, "lid");
    const lift = up(t, 420, 760);
    const k = between(t, 0, 280, 1_250, 1_600);
    for (const slot of [0, 1] as const) {
      P.x = p.x + (slot ? 1 : -1) * (8 + 2 * lift);
      P.y = p.y + 3 - 8 * lift;
      b.at(P, k, slot);
    }
    b.lookAt(spot(a, "look"), between(t, 200, 500, 1_600, 1_900));
    b.crouch(2 * between(t, 600, 900, 1_350, 1_650));
    if (t > 850 && t < 1_350) b.mood = "surprised";
    if (t >= 1_350) b.mood = "enjoy";
  },
  cues: [knock(430, 0.3), rustle(760, 1_800)],
};
/** Tugging the blind's cord down, hand under hand. */
const cord: Act = {
  side: 0,
  ms: 1_700,
  still: 700,
  body(b, t, a) {
    const p = spot(a, "hand", A);
    const q = spot(a, "to", B);
    const half = (t - 260) / 520;
    for (const slot of [0, 1] as const) {
      const u = Math.max(0, Math.min(1, half - slot * 0.9 + 0.05));
      arc(P, p, q, u, 0);
      b.at(P, between(t, slot * 420, slot * 420 + 240, 820 + slot * 380, 1_120 + slot * 380), slot);
    }
    b.crouch(1.8 * between(t, 400, 700, 1_050, 1_300));
    b.lookAt(p, between(t, 0, 200, 900, 1_200));
  },
};
/** A fan: switch it, then the wind in the face. */
const breeze: Act = {
  ...press(),
  ms: 2_200,
  body(b, t, a) {
    press().body(b, t, a);
    const k = between(t, 760, 1_050, 1_800, 2_150);
    b.nod(-1 * k);
    b.both(0, 4, 11 + Math.sin(t / 60) * 0.8, 0.8 * k);
    if (k > 0.6) b.shut = true;
    if (k > 0.2) b.mood = "enjoy";
  },
};
const click5: Act = {
  ms: 2_300,
  still: 500,
  again: 260,
  body(b, t, a) {
    // Pull the end ball out, let go, watch it with the head.
    const p = spot(a, "hand");
    P.x = p.x - 7 * up(t, 260, 460);
    P.y = p.y - 3 * up(t, 260, 460);
    b.at(P, between(t, 0, 230, 500, 720));
    const k = between(t, 640, 800, 1_900, 2_250);
    b.lookAt(p, between(t, 0, 200, 600, 700));
    b.look(Math.sin(t / 200) * 14, 2, k);
  },
};
/** Knuckles on the glass, a face close to it. */
const tapGlass: Act = {
  ms: 1_900,
  still: 500,
  again: 260,
  body(b, t, a) {
    const p = spot(a, "look");
    const rap = Math.max(between(t, 330, 370, 380, 460), between(t, 520, 560, 570, 660));
    P.x = p.x;
    P.y = p.y + 2.6 - 2.6 * rap;
    b.at(P, between(t, 0, 240, 700, 960));
    b.crouch(2 * between(t, 200, 500, 1_500, 1_800));
    b.lookAt(p, between(t, 0, 200, 1_550, 1_850));
    if (t > 900) b.mood = "happy";
  },
  cues: [knock(370, 0.4), knock(560, 0.4)],
};
/** A swing behind the ear, then through: darts and planes. */
const throwing: Act = {
  ms: 900,
  still: 200,
  again: 60,
  body(b, t, a) {
    const k = between(t, 0, 130, 620, 880);
    const go = up(t, 210, 330);
    b.hand(12.4 - 2 * go, -9 - 9 * Math.sin(go * Math.PI * 0.8) + 2 * go, k);
    b.off(8, -1 + 4 * go, 0.7 * k);
    b.sway((-0.05 + 0.13 * go) * k * b.dir);
    b.lean((-0.02 + 0.06 * go) * k * b.dir);
    if (a.object) b.lookAt(spot(a, "look"), k);
  },
};
/** From the fridge: the door with a tug, a lean into the light, an apple; polished, bitten to the core. */
const fridge: Act = {
  ms: 9_600,
  still: 3_600,
  body(b, t, a) {
    const p = spot(a, "hand");
    P.x = p.x - 8 * up(t, 300, 620) * 1;
    P.y = p.y;
    b.at(P, between(t, 0, 260, 620, 860));
    b.lean(-0.05 * between(t, 260, 380, 460, 640));
    b.at(spot(a, "take", B), between(t, 800, 1_100, 1_350, 1_650));
    b.lookAt(spot(a, "take", B), between(t, 500, 800, 1_350, 1_600));
    b.crouch(1.6 * between(t, 700, 1_000, 1_350, 1_600));
    if (t < 1_600) return;
    b.face = "down";
    const hold = between(t, 1_500, 1_800, 8_300, 8_600);
    b.hand(7.8, 1.4, hold);
    // Rubbed on the sleeve.
    b.off(5 + Math.sin(t / 60) * 1.4, 0.6, between(t, 1_800, 1_980, 2_500, 2_700));
    b.bare(between(t, 2_300, 2_700, 8_200, 8_700));
    for (let n = 0; n < 4; n++) {
      const ms = t - 2_700 - n * 1_400;
      if (ms < 0 || ms > 1_400) continue;
      const lift = between(ms, 0, 280, 420, 700);
      b.mouth(lift, 2.6);
      if (ms > 200 && ms < 380) b.mood = "munch";
      if (ms >= 380) b.mood = Math.sin(ms / 58) > -0.2 ? "chew" : "munch";
      b.nod(0.25 * Math.sin(ms / 58));
    }
    brush(b, t, 8_500, 9_400);
    if (t > 8_400) b.mood = "enjoy";
  },
  draw(c, b, t, a) {
    if (t < 1_150 || t > 8_560) return;
    const eaten = Math.max(0, Math.min(1, (t - 2_700 - 300) / 5_600));
    const green = roll(a, 4) < 0.5;
    place(c, { x: b.H.x, y: b.H.y - 2.4 }, 0, () => {
      const flesh = "#fbf1d2";
      oval(c, 0, 0, 3.5 * (1 - 0.6 * eaten), 3.3, eaten > 0.08 ? flesh : green ? "#6fae3c" : "#c8323a");
      if (eaten > 0.08) {
        oval(c, 0, -2.2, 3, 1.3, green ? "#86c651" : "#e2545a");
        oval(c, 0, 2.3, 2.8, 1.1, green ? "#6fae3c" : "#c8323a");
      } else oval(c, -1, -1, 1.3, 1, green ? "#a6dc72" : "#ee8286");
      line(c, 0.7, "#6b4423", 0, -3, 0.6, -4.8);
    });
  },
  cues: [
    knock(320, 0.5),
    knock(1_640, 0.6),
    ...[0, 1, 2, 3].map((n): Cue => [2_700 + n * 1_400 + 330, (loud) => burst(loud, 1_900, 0.08, 0.12, { q: 0.8 })]),
  ],
};

const snowGlobe = handle(
  (c, t) => {
    oval(c, 0, -2, 4.4, 4.4, "rgba(196,226,240,0.92)");
    box(c, -3.4, 1.4, 6.8, 2.6, 0.9, "#7a4c30");
    c.fillStyle = "#ffffff";
    for (let i = 0; i < 6; i++)
      c.fillRect(Math.sin(i * 2.3 + t / 240) * 3, -2 + Math.cos(i * 1.7 + t / 310) * 3, 0.8, 0.8);
    box(c, -1.2, -2, 2.4, 3, 0.3, "#c8323a");
  },
  (b, t, k) => {
    const s = between(t, 0, 80, 520, 640);
    b.hand(8 + Math.sin(t / 38) * 2 * s, -6, k * s);
    if (t > 600) b.mood = "enjoy";
  },
  2_800,
  [[760, (loud) => burst(loud, 2_800, 0.4, 0.04, { q: 0.8 })]],
);
const spinner = handle(null, (b, t) => {
  b.off(5, -5, between(t, 0, 100, 140, 300));
  if (t > 300) b.mood = "happy";
}); // prettier-ignore
const cube = handle(
  (c, t) => {
    c.rotate(Math.sin(t / 130) * 0.2);
    for (let i = 0; i < 9; i++)
      box(
        c,
        -3.6 + (i % 3) * 2.4,
        -4.6 + Math.floor(i / 3) * 2.4,
        2.1,
        2.1,
        0.4,
        ["#c8323a", "#2f7fd0", "#f0c33a", "#46a05a", "#ef8f22"][(i * 2 + Math.floor(t / 300)) % 5]!,
      );
  },
  (b, t, k) => {
    b.both(0, -3, 3.6 + Math.sin(t / 70) * 0.8, k);
    b.look(0, 2, k);
  },
  1_900,
  [clickAt(760, 0.3), clickAt(980, 0.3)],
);

const sheet = handle(
  (c) => drawSheet(c, 8, 9.4),
  (b, t, k) => {
    b.both(0, -1, 4, k);
    b.look(Math.sin(t / 240) * 3, 5, k);
  },
  2_000,
  [rustle(330)],
);

/** Which act each thing has, by `kind:bind` or kind. */
export const THINGS: Readonly<Record<string, string>> = {};
const things: Record<string, [string, Act]> = {
  "toggle:lights": ["touch:switch", press()],
  "toggle:blinds": ["touch:cord", cord],
  "toggle:fan": ["touch:fan", breeze],
  umbrella: ["touch:crank", crank],
  aquarium: ["touch:fish", feed("#e8a23a", 10)],
  "prop:fishtank": ["touch:fish", feed("#e8a23a", 10)],
  "prop:pondfeed": ["touch:pond", feed("#c98f4a", 26, false)],
  "prop:feeder": ["touch:feeder", feed("#d9b25e", 6)],
  "prop:deskphone": ["touch:phone", phone],
  "prop:stickypad": ["touch:note", write(1_900, "#e07a2f")],
  "prop:sanitizer": ["touch:gel", sanitize],
  "prop:sanitizerstand": ["touch:gel", sanitize],
  "prop:firstaid": ["touch:plaster", plaster],
  "prop:printer": ["touch:print", printing],
  "prop:reception": ["touch:bell", bell],
  "prop:directory": ["touch:board", trace(2_300, 3)],
  "prop:cashier": ["touch:bell", bell],
  "prop:gokiosk": ["touch:board", trace(2_300, 3)],
  "prop:levelchart": ["touch:board", trace(2_300, 3)],
  "prop:saplab": ["touch:board", trace(2_300, 3)],
  "prop:displaytablet": ["touch:board", trace(2_300, 3)],
  "prop:staffwall": ["touch:admire", admire()],
  "prop:seasonposter": ["touch:admire", admire()],
  "prop:trophyshelf": ["touch:admire", admire()],
  "prop:tips": ["touch:board", trace(2_300, 3)],
  "prop:prayertimes": ["touch:board", trace(2_300, 3)],
  "prop:golfcard": ["touch:board", trace(2_300, 3)],
  "prop:wallcalendar": ["touch:board", trace(2_300, 3)],
  "prop:calendar": ["touch:flip", press({ times: 2 })],
  "prop:mailbox": ["touch:mail", mail],
  "prop:inbox": ["touch:mail", mail],
  "prop:paperstack": ["touch:paper", sheet],
  "prop:painting": ["touch:admire", admire()],
  "prop:vitrine": ["touch:admire", admire()],
  // Bent down to him a little while he talks.
  "prop:mascot-pipo": ["touch:admire", admire()],
  "prop:fern": ["touch:water", watering],
  "prop:planter": ["touch:water", watering],
  "prop:miniplant": ["touch:water", watering],
  "prop:jukebox": ["touch:tune", { ...radioKnob }],
  "prop:radio": ["touch:tune", radioKnob],
  "prop:rubik": ["touch:cube", cube],
  "prop:rccar": ["touch:drive", driver],
  "prop:remote": ["touch:remote", remote],
  "prop:piggy": ["touch:coin", coin],
  "prop:globe": ["touch:globe", globe],
  "prop:book": ["touch:read", read("#9a3f46")],
  bookshelf: ["touch:read", read("#9a3f46")],
  "prop:albumshelf": ["touch:album", read("#c8323a", 4_600)],
  "prop:quranshelf": ["touch:quran", read("#1f6b4c", 6_400, 2)],
  "prop:laptop": ["touch:type", type],
  terminal: ["touch:type", type],
  sharescreen: ["touch:type", type],
  "prop:duck": ["touch:duck", duck],
  "prop:gnome": ["touch:gnome", gnome],
  "prop:vane": ["touch:sky", skyward],
  "prop:newton": ["touch:balls", click5],
  "prop:spinner": ["touch:spin", spinner],
  "prop:lavalamp": ["touch:lamp", warmth],
  "prop:snowglobe": ["touch:snow", snowGlobe],
  "prop:packbox": ["touch:open", openBox],
  "prop:cabinet": ["touch:open", openBox],
  "prop:mirror": ["touch:mirror", primp],
  "prop:vanity": ["touch:mirror", primp],
  "prop:shoerack": ["touch:shoes", shoes],
  "prop:shoerack-small": ["touch:shoes", shoes],
  "prop:kiblat": ["touch:respect", respect],
  "prop:server-rack": ["touch:tap", tapGlass],
  "prop:compactor": ["touch:crank", crank],
  "prop:dartboard": ["touch:throw", throwing],
  "prop:planes": ["touch:throw", throwing],
  "prop:candyjar": ["touch:candy", { ...press({ name: "take" }), next: "eat:candy" }],
  "prop:fridge": ["touch:fridge", fridge],
  "prop:photobooth": ["touch:press", press({ after: "look" })],
  "prop:minigolf": ["touch:press", press()],
  screen: ["touch:board", trace(2_300, 3)],
  doodle: ["touch:draw", write(2_400, "#e07a2f")],
  shelf: ["touch:stock", stock],
  lift: ["touch:lift", callLift],
  clock: ["touch:time", checkTime],
  camera: ["touch:camera", smileForIt],
  tv: ["touch:remote2", remote],
  meetingscreen: ["touch:remote2", remote],
  meetingpodium: ["touch:type", type],
};
for (const key in things) {
  const [id, act] = things[key]!;
  registerActs({ [id]: act });
  (THINGS as Record<string, string>)[key] = id;
}
/** An act for a kind of thing that lives in a file of its own (act-restroom.ts). */
export function addThing(key: string, id: string, act: Act) {
  registerActs({ [id]: act });
  (THINGS as Record<string, string>)[key] = id;
}
/** The act for `o`, or null when it has none of its own. */
export const actOf = (o: Pick<RoomObject, "kind" | "bind">): string | null =>
  THINGS[`${o.kind}:${o.bind}`] ?? THINGS[o.kind] ?? null;
