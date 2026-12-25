import type { LobbyDeedId, LobbyFeatId, LobbySecretId } from "@plaza/contracts";
import { beat, between, up, type Body } from "./act-body";
import { registerActs, roll, startAct, type Act, type Cue, type Playing } from "./act";
import { box, drawBurst, drawCoin, line, oval, place } from "./act-art";
import { pluck } from "./item-sound";
import { onFound, playFrame } from "./world-play";

/**
 * The little performance of whoever finds a secret, one that fits it. Only the finder's own screen plays the
 * one below: everyone else gets a plain "something good happened" (`found:joy`), from an event that says who
 * and when but never what (contracts `LobbyActEvent`), so a secret still hidden stays hidden.
 */

const GOLD = ["#ffd45e", "#fff2b8", "#f5a623"] as const;
const PINK = ["#ff9ec4", "#ffd1e3", "#f0609a"] as const;
const SKY = ["#8fd3f2", "#ffffff", "#5fb6ec"] as const;
const LEAF = ["#8ccf6a", "#d8f0a8", "#4f9f4a"] as const;

const chime: readonly Cue[] = [523, 659, 784, 1_047].map((f, i): Cue => [
  180 + i * 95,
  (loud) => pluck(loud, f, 0.6, 0.06),
]);
type Moves = (b: Body, t: number, a: Playing) => void;
const MS = 2_600;
const performance = (body: Moves, colours: readonly string[] = GOLD, extra?: Act["draw"], ms = MS): Act => ({
  ms,
  still: 700,
  body(b, t, a) {
    b.face = "down";
    body(b, t, a);
  },
  draw(c, b, t, a) {
    extra?.(c, b, t, a);
    if (!b.reduced && !b.lite && colours.length > 0) drawBurst(c, b.headY, (t - 260) / 900, colours);
  },
  cues: chime,
});

/** Fists up, a jump, a second one. */
const joy: Moves = (b, t, a) => {
  const kind = Math.floor(roll(a, 5) * 3);
  const k = between(t, 120, 320, 1_900, 2_400);
  b.crouch(3 * between(t, 0, 130, 150, 260));
  if (kind === 0) {
    const w = Math.max(between(t, 200, 330, 350, 520), between(t, 620, 740, 760, 920));
    b.hop(9 * w);
    b.both(0, b.headY - 13, 13, k);
  } else if (kind === 1) {
    b.hop(7 * between(t, 200, 330, 350, 520));
    b.hand(13, b.headY - 11 + 6 * between(t, 640, 740, 760, 900), k);
    b.off(5, 1.6, k);
    b.lean(-0.05 * k * b.dir);
  } else {
    b.hop(5 * Math.abs(Math.sin((t - 180) / 150)) * between(t, 180, 260, 1_100, 1_300));
    b.both(0, -3 - Math.abs(Math.sin(t / 105)) * 2, 1 + 4 * beat(t, 210), k);
  }
  b.mood = t < 1_500 ? "laugh" : "enjoy";
};
const gasp = (b: Body, t: number, to = 700) => {
  const k = between(t, 0, 160, to, to + 260);
  b.both(0, b.headY + 5.5, 8.6, k);
  b.hop(3.4 * between(t, 60, 160, 180, 320));
  if (t < to + 120) b.mood = "surprised";
};

const EGGS: Partial<Record<LobbySecretId | LobbyFeatId | LobbyDeedId, Act>> = {
  // The machine blinks: blow on the fingers, crack them.
  "arcade-combo": performance((b, t) => {
    const k = between(t, 0, 200, 1_000, 1_250);
    b.both(0, -3 + Math.sin(t / 40) * 0.8, 1.6 + 1.6 * beat(t, 400), k);
    b.nod(-0.6 * k);
    b.both(0, b.headY - 13, 13, between(t, 1_200, 1_400, 2_100, 2_500));
    b.hop(7 * between(t, 1_200, 1_340, 1_360, 1_540));
    b.mood = t < 1_100 ? "happy" : "laugh";
  }),
  "secret-shelf": performance((b, t) => {
    gasp(b, t, 900);
    b.lean(-0.07 * between(t, 100, 300, 900, 1_200));
    b.hand(4, b.headY + 7.6, between(t, 1_150, 1_400, 2_100, 2_450)); // "shh"
    if (t > 1_200) b.mood = "enjoy";
  }),
  "golden-cup": performance(
    (b, t) => {
      // The cup held high like a trophy.
      b.crouch(2 * between(t, 0, 130, 150, 260));
      b.hand(13, b.headY - 12 - 1.4 * Math.abs(Math.sin(t / 200)), between(t, 160, 420, 2_000, 2_450));
      b.off(8.4, 4.6, between(t, 160, 420, 2_000, 2_450));
      b.nod(-1.2 * between(t, 200, 420, 2_000, 2_400));
      b.lean(0.05 * Math.sin(t / 260));
      b.mood = "laugh";
    },
    GOLD,
    (c, b, t) => {
      if (t < 200 || t > 2_300) return;
      place(c, { x: b.H.x, y: b.H.y - 3 }, 0, () => {
        line(c, 1.1, "#c98f1e", -3.6, -3, -5.4, -1.4, -3, 0.4);
        line(c, 1.1, "#c98f1e", 3.6, -3, 5.4, -1.4, 3, 0.4);
        box(c, -3.6, -4.4, 7.2, 6, 2.6, "#f0bf26");
        box(c, -2.6, -3.6, 1.2, 3.6, 0.6, "#fff2b8");
        box(c, -1, 1.4, 2, 2.4, 0.4, "#c98f1e");
        box(c, -2.6, 3.4, 5.2, 1.3, 0.5, "#8a5a2b");
      });
    },
  ),
  "rubber-duck": performance((b, t) => {
    // Flapping like one.
    const k = between(t, 80, 260, 1_900, 2_300);
    const w = Math.sin(t / 95);
    b.both(0, 1 - 2.4 * Math.abs(w), 11 + w, k);
    b.lean(0.09 * Math.sin(t / 190) * k);
    b.crouch(2 * k);
    b.mood = "laugh";
  }, SKY),
  konami: performance((b, t) => {
    // Up, up, down, down, left, right, left, right: with the arms, sharp as a robot.
    const step = Math.floor(t / 210);
    const k = between(t, 0, 120, 2_050, 2_400);
    const y = step < 2 ? -13 : step < 4 ? 8 : 0;
    b.both(0, step < 2 ? b.headY + y : y, step < 4 ? 8 : 12, k);
    b.lean((step === 4 || step === 6 ? -0.09 : step === 5 || step === 7 ? 0.09 : 0) * k);
    b.crouch(step === 2 || step === 3 ? 3 : 0);
    b.hop(step > 8 ? 7 * between(t, 1_900, 2_020, 2_040, 2_200) : 0);
    b.mood = "happy";
  }),
  "piggy-full": performance(
    (b, t) => {
      const k = between(t, 0, 200, 2_000, 2_400);
      b.hand(8 + Math.sin(t / 70) * 1.4, -7, k);
      b.off(8 - Math.sin(t / 70) * 1.4, -7, k);
      b.crouch(1.2 * beat(t, 300) * k);
      b.mood = "laugh";
    },
    GOLD,
    (c, b, t) => {
      if (b.reduced) return;
      for (let i = 0; i < 5; i++) {
        const u = (t - 200 - i * 170) / 700;
        if (u > 0 && u < 1)
          place(c, { x: (i - 2) * 6, y: b.headY - 8 - 60 * u * (1 - u) + 26 * u }, 0, () => drawCoin(c, t / 60 + i));
      }
    },
  ),
  "purring-cat": performance((b, t) => {
    // Melting: hands to the cheeks, very quietly.
    const k = between(t, 0, 420, 2_000, 2_450);
    b.both(0, b.headY + 6.6, 7.2, k);
    b.tilt(0.12 * Math.sin(t / 420) * k);
    b.crouch(1.6 * k);
    b.mood = "enjoy";
  }, PINK),
  "garden-gnome": performance((b, t) => {
    // A pointed hat drawn over the head, and a tip of it.
    const k = between(t, 100, 380, 1_100, 1_400);
    b.both(0, b.headY - 11 - 7 * up(t, 300, 800), 13 - 8 * up(t, 300, 800), k);
    b.hand(6, b.headY - 8, between(t, 1_300, 1_500, 1_900, 2_300));
    b.nod(1.6 * between(t, 1_450, 1_600, 1_750, 2_000));
    b.mood = "laugh";
  }, LEAF),
  "true-north": performance((b, t) => {
    // Turning like the vane, then an arm that points true.
    b.lean(0.09 * Math.sin(t / 150) * between(t, 0, 150, 1_000, 1_200));
    b.both(0, -4, 12, between(t, 0, 200, 950, 1_150));
    b.hand(5, b.headY - 17, between(t, 1_050, 1_250, 2_100, 2_450));
    b.nod(-1.4 * between(t, 1_100, 1_300, 2_100, 2_400));
    b.mood = "happy";
  }, SKY),
  "plant-whisperer": performance((b, t) => {
    // A hand cupped to the ear: it answers.
    const k = between(t, 0, 300, 1_100, 1_400);
    b.hand(8.6, b.headY + 3, k);
    b.lean(0.09 * k * b.dir);
    b.tilt(0.12 * k * b.dir);
    b.both(0, 0.6, 2, between(t, 1_300, 1_550, 2_100, 2_450));
    b.mood = t < 1_200 ? "surprised" : "enjoy";
  }, LEAF),
  "pet-pals": performance((b, t) => {
    b.crouch(4.4 * between(t, 0, 260, 1_200, 1_500));
    b.both(0, 6, 9.6 + Math.sin(t / 80), between(t, 100, 360, 1_200, 1_500));
    b.both(0, -1, 3, between(t, 1_350, 1_600, 2_100, 2_450));
    b.mood = "laugh";
  }, PINK),
  "hidden-message": performance((b, t) => {
    // Rubbing the eyes, a second look, then: aha.
    const rub = between(t, 0, 200, 720, 920);
    b.hand(3.6 + Math.sin(t / 60), b.headY + 1.4, rub);
    b.off(3.6 - Math.sin(t / 60), b.headY + 1.4, rub);
    b.crouch(2 * between(t, 800, 1_000, 1_250, 1_450));
    b.hand(13, b.headY - 10, between(t, 1_350, 1_500, 2_100, 2_450));
    b.hop(4 * between(t, 1_360, 1_460, 1_480, 1_640));
    b.mood = t < 1_300 ? "surprised" : "laugh";
  }),
  bullseye: performance((b, t) => {
    // Cool: a slow blow on the fingertip, then it cracks.
    b.hand(5, b.headY + 5, between(t, 0, 240, 850, 1_050));
    b.lean(-0.05 * between(t, 0, 260, 900, 1_100) * b.dir);
    b.both(0, b.headY - 12, 13, between(t, 1_050, 1_220, 2_050, 2_450));
    b.hop(8 * between(t, 1_060, 1_190, 1_210, 1_380));
    b.mood = t < 1_000 ? "happy" : "laugh";
  }),
  "make-a-wish": performance((b, t) => {
    const k = between(t, 0, 300, 1_700, 2_000);
    b.both(0, -2.4, 0.9, k);
    b.nod(1.1 * k);
    b.shut = t > 200 && t < 1_700;
    b.nod(-1.6 * between(t, 1_800, 2_000, 2_300, 2_600));
    b.mood = "enjoy";
  }, SKY),
  "feed-fish": performance((b, t) => {
    // A fish: cheeks in, hands for fins.
    const k = between(t, 80, 300, 1_900, 2_300);
    b.both(0, b.headY + 7 + Math.sin(t / 80) * 1.6, 11, k);
    b.lean(0.07 * Math.sin(t / 170) * k);
    b.mood = Math.sin(t / 90) > 0 ? "munch" : "happy";
  }, SKY),
  "feed-birds": performance((b, t) => {
    // Arms out for wings.
    const k = between(t, 80, 300, 1_900, 2_300);
    const w = Math.sin(t / 120);
    b.both(0, -4 - 5 * w, 13, k);
    b.hop(3 * Math.max(0, w) * k);
    b.mood = "laugh";
  }, LEAF),
  "full-bloom": performance((b, t) => {
    // Curled small, growing, opening.
    const grow = up(t, 500, 1_250);
    b.crouch(5.4 * between(t, 0, 260, 500, 1_250));
    b.both(0, 5 + (b.headY - 18) * grow, 1.6 + 9 * up(t, 1_050, 1_450), between(t, 0, 250, 2_050, 2_450));
    b.nod(1.6 * (1 - grow) * up(t, 0, 200) - 1 * grow * (1 - up(t, 2_100, 2_400)));
    b.shut = t < 900;
    b.mood = "enjoy";
  }, LEAF),
  "long-flight": performance((b, t) => {
    // Arms out, banking.
    const k = between(t, 60, 280, 1_950, 2_350);
    const w = Math.sin(t / 260);
    b.hand(13, -3 - 5 * w, k);
    b.off(13, -3 + 5 * w, k);
    b.lean(0.1 * w * k);
    b.mood = "laugh";
  }, SKY),
  "play-keys": performance((b, t) => {
    // A bow to the hall.
    b.hand(1.6, 1, between(t, 60, 300, 1_600, 1_900));
    b.off(9, 6, between(t, 60, 300, 1_600, 1_900));
    b.nod(4.6 * between(t, 260, 620, 1_100, 1_550));
    b.crouch(1.6 * between(t, 260, 620, 1_100, 1_550));
    b.hand(5, b.headY + 5, between(t, 1_750, 1_900, 1_980, 2_150));
    b.hand(12, -7, between(t, 2_000, 2_150, 2_300, 2_550));
    b.mood = "enjoy";
  }, PINK),
  "snake-charmer": performance((b, t) => {
    const k = between(t, 0, 200, 1_950, 2_350);
    const w = t / 150;
    b.both(0, -5, 1, k);
    b.lean(0.1 * Math.sin(w) * k);
    b.tilt(0.12 * Math.sin(w - 0.8) * k);
    b.crouch((1.4 + 1.2 * Math.sin(w * 2)) * k);
    b.mood = "happy";
  }, LEAF),
  "watch-party": performance((b, t) => {
    const k = between(t, 0, 160, 1_900, 2_300);
    b.both(0, -3 - Math.abs(Math.sin(t / 100)), 1 + 4 * beat(t, 200), k);
    b.nod(-0.6 * k);
    b.mood = "laugh";
  }),
  "storm-proof": performance((b, t) => {
    // Shoulders in, a shiver, then a shake like a wet dog.
    const cold = between(t, 0, 200, 1_000, 1_200);
    b.hand(-3, -1, cold);
    b.off(-3, -0.4, cold);
    b.sway(0.02 * Math.sin(t / 20) * cold);
    b.nod(0.9 * cold);
    const shake = between(t, 1_150, 1_250, 1_600, 1_750);
    b.sway(0.08 * Math.sin(t / 28) * shake);
    b.both(0, 3, 11, shake);
    b.mood = t < 1_100 ? "sad" : "laugh";
  }, SKY),
  clockwork: performance((b, t) => {
    // Arms like the hands of a clock, tick by tick.
    const k = between(t, 0, 140, 2_050, 2_400);
    const tick = Math.floor(t / 230) * (Math.PI / 4);
    b.hand(Math.sin(tick) * 13 * b.dir, -3 - Math.cos(tick) * 13, k);
    b.off(3, 6, k);
    b.tilt((Math.floor(t / 230) % 2 ? 0.08 : -0.08) * k);
    b.mood = "happy";
  }),
  "typing-test": performance((b, t) => {
    b.both(0, 1 + Math.abs(Math.sin(t / 40)) * 2, 4, between(t, 0, 120, 800, 1_000));
    b.both(0, b.headY - 11, 13, between(t, 1_000, 1_160, 2_050, 2_450));
    b.hop(6 * between(t, 1_000, 1_130, 1_150, 1_320));
    b.mood = "laugh";
  }),
  "server-check": performance((b, t) => {
    b.hand(5.6, b.headY - 5.2, between(t, 80, 260, 1_100, 1_300));
    b.hand(9.6, -7.6, between(t, 1_300, 1_500, 2_100, 2_450));
    b.nod(0.8 * between(t, 1_500, 1_580, 1_600, 1_750));
    b.mood = "happy";
  }, SKY),
  "crank-archive": performance((b, t) => {
    // Dust: a sneeze that comes from the toes.
    const load = between(t, 100, 700, 820, 880);
    b.nod(-2 * load);
    b.hand(3, b.headY + 5, between(t, 350, 650, 1_150, 1_400));
    b.crouch(3 * between(t, 840, 900, 980, 1_250));
    b.nod(3.4 * between(t, 840, 900, 960, 1_250));
    if (t < 820) b.mood = "munch";
    b.shut = t > 420 && t < 1_100;
    if (t > 1_500) b.mood = "laugh";
  }),
  "find-receptionist": performance((b, t) => {
    b.hand(14 + 2.8 * Math.sin(t / 98), -13.6, between(t, 0, 220, 1_500, 1_800));
    b.nod(2 * between(t, 1_600, 1_800, 1_950, 2_250));
    b.mood = "happy";
  }, PINK),
  // Deeds.
  "plant-ten": performance((b, t) => {
    b.both(0, b.headY - 8, 13, between(t, 60, 300, 2_000, 2_400));
    b.lean(0.06 * Math.sin(t / 330));
    b.mood = "enjoy";
  }, LEAF),
  "tv-cheat": performance((b, t) => {
    const k = between(t, 0, 160, 2_050, 2_400);
    b.both(0, -2 + Math.sin(t / 34) * 1, 4, k * (1 - up(t, 1_000, 1_150)));
    b.both(0, b.headY - 13, 13, k * up(t, 1_050, 1_250));
    b.hop(7 * between(t, 1_080, 1_210, 1_230, 1_400));
    b.mood = "laugh";
  }),
  "hidden-crack": performance((b, t) => {
    gasp(b, t, 800);
    b.lookAt({ x: b.px + 60, y: b.py }, between(t, 950, 1_100, 1_250, 1_400));
    b.lookAt({ x: b.px - 60, y: b.py }, between(t, 1_420, 1_560, 1_720, 1_860));
    b.hand(4, b.headY + 7.6, between(t, 1_850, 2_000, 2_250, 2_500));
    if (t > 1_900) b.mood = "enjoy";
  }),
  "golden-duck": performance((b, t) => {
    gasp(b, t, 600);
    const k = between(t, 800, 1_000, 2_050, 2_400);
    b.both(0, 1 - 2.4 * Math.abs(Math.sin(t / 95)), 11, k);
    b.hop(4 * Math.abs(Math.sin(t / 130)) * k);
    if (t > 800) b.mood = "laugh";
  }),
  "desk-note": performance((b, t) => {
    b.both(0, 0.4, 3.6, between(t, 0, 240, 1_000, 1_250));
    b.look(Math.sin(t / 220) * 3, 6, between(t, 0, 200, 1_000, 1_200));
    b.hand(1.6, 0.8, between(t, 1_200, 1_450, 2_100, 2_450));
    b.mood = t < 1_100 ? "happy" : "enjoy";
  }, PINK),
  "time-1717": performance((b, t) => {
    // Home time: a long stretch, bag on the shoulder, a wave.
    const k = between(t, 0, 420, 1_050, 1_350);
    b.both(0, b.headY - 15, 6 + 4 * up(t, 500, 1_000), k);
    b.nod(-1.4 * k);
    b.shut = t > 300 && t < 1_000;
    b.hand(14 + 2.6 * Math.sin(t / 98), -12, between(t, 1_350, 1_550, 2_150, 2_500));
    b.mood = "enjoy";
  }),
  "cat-keyboard": performance((b, t) => {
    b.both(0, b.headY + 1, 8.8, between(t, 0, 200, 900, 1_150));
    b.nod(1.2 * between(t, 300, 450, 480, 650));
    b.both(0, -2, 11.6, between(t, 1_100, 1_320, 2_000, 2_400));
    b.tilt(0.1 * between(t, 1_150, 1_350, 2_000, 2_300));
    b.mood = "laugh";
  }, PINK),
  "fountain-jump": performance((b, t) => {
    const shake = between(t, 100, 220, 900, 1_100);
    b.sway(0.08 * Math.sin(t / 28) * shake);
    b.both(0, 4, 11, shake);
    b.hop(8 * between(t, 1_150, 1_290, 1_310, 1_480));
    b.both(0, b.headY - 13, 13, between(t, 1_150, 1_330, 2_050, 2_400));
    b.mood = "laugh";
  }, SKY),
  "rack-order": performance((b, t) => {
    // Ticking them off on the fingers: one, two, three... all six.
    const k = between(t, 0, 180, 1_350, 1_550);
    b.off(4, -1, k);
    b.hand(1.6, -1.6 + 1.4 * beat(t, 220), k);
    b.nod(0.5 * beat(t, 220) * k);
    b.hand(9.6, -7.6, between(t, 1_550, 1_750, 2_150, 2_500));
    b.mood = "happy";
  }),
  "firefly-dusk": performance(
    (b, t) => {
      // Something small in cupped hands, let go.
      b.both(0, -2.4 - 9 * up(t, 1_300, 1_800), 1.2 + 6 * up(t, 1_350, 1_800), between(t, 0, 300, 2_050, 2_450));
      b.look(0, 4 - 22 * up(t, 1_350, 1_800), 1);
      b.mood = "enjoy";
    },
    GOLD,
    (c, _b, t) => {
      const rise = up(t, 1_350, 2_500);
      const g = 0.55 + 0.45 * Math.sin(t / 130);
      c.globalAlpha = 0.35 * g;
      oval(c, Math.sin(t / 260) * 3 * rise, -4 - 34 * rise, 4, 4, "#f7ef8a");
      c.globalAlpha = 1;
      oval(c, Math.sin(t / 260) * 3 * rise, -4 - 34 * rise, 1, 1, "#fffbd0");
    },
  ),
  "lost-sock": performance(
    (b, t) => {
      // Held at arm's length, the nose pinched.
      const k = between(t, 80, 340, 1_900, 2_300);
      b.hand(13, -6, k);
      b.off(1.4, b.headY + 3.4, k * up(t, 300, 520));
      b.lean(-0.07 * k * b.dir);
      b.mood = t < 1_500 ? "sad" : "laugh";
    },
    PINK,
    (c, b, t) => {
      if (t < 160 || t > 2_200) return;
      place(c, { x: b.H.x, y: b.H.y }, 0.12 * Math.sin(t / 160), () => {
        line(c, 3.1, "#e96a6e", 0, 0, 0, 6, 3, 7.6);
        line(c, 1, "#ffffff", -1.4, 1.6, 1.4, 1.6);
      });
    },
  ),
  "mailbox-knock": performance((b, t) => {
    gasp(b, t, 500);
    b.hand(8, b.headY + 3, between(t, 700, 900, 1_500, 1_750));
    b.lean(0.08 * between(t, 700, 950, 1_500, 1_750) * b.dir);
    if (t > 1_500) b.mood = "laugh";
  }),
  "globe-spin": performance((b, t) => {
    // Dizzy.
    const k = between(t, 0, 200, 1_900, 2_400);
    b.lean(0.09 * Math.sin(t / 210) * k);
    b.tilt(0.14 * Math.sin(t / 210 + 1) * k);
    b.hand(5, b.headY - 3, k * 0.9);
    b.mood = "surprised";
  }, SKY),
  "vending-kick": performance((b, t) => {
    b.hop(2 * between(t, 60, 130, 140, 240));
    b.both(0, 5, 9.4, between(t, 0, 160, 700, 900));
    b.both(0, b.headY - 12, 13, between(t, 850, 1_020, 2_000, 2_400));
    b.hop(7 * between(t, 860, 990, 1_010, 1_180));
    b.mood = "laugh";
  }),
  "musholla-calm": performance((b, t) => {
    const k = between(t, 0, 600, 2_000, 2_500);
    b.hand(1.6, 0.6, k);
    b.nod(0.9 * k);
    b.shut = t > 500 && t < 2_000;
    b.mood = "enjoy";
  }, []),
  "plane-look": performance((b, t) => {
    b.hand(5.4, b.headY - 5.4, between(t, 0, 260, 1_000, 1_250));
    b.nod(-2 * between(t, 0, 260, 2_000, 2_400));
    b.hand(14 + 3 * Math.sin(t / 98), b.headY - 14, between(t, 1_100, 1_320, 2_050, 2_450));
    b.mood = "laugh";
  }, SKY),
};

registerActs({ "found:joy": performance(joy) });
for (const id in EGGS) registerActs({ [`found:${id}`]: EGGS[id as keyof typeof EGGS]! });
export const eggActs = (): string[] => Object.keys(EGGS);

/** You found `id` just now: your own performance, or the plain joy when it has none. */
export function performFind(id: string, now: number) {
  const you = playFrame()?.you;
  if (!you) return;
  const more = { seed: String(now), room: playFrame()?.room ?? null };
  if (!startAct(you, `found:${id}`, now, more)) startAct(you, "found:joy", now, more);
}
onFound(performFind);
