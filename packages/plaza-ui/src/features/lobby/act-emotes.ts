import type { LobbyEmote } from "@plaza/contracts";
import { between, chew, up, type Body, type Ctx, type Point } from "./act-body";
import { registerActRule, registerActs, type Act, type Who } from "./act";
import { drawLunch, drawSpoon, oval, place } from "./act-art";
import { drawCup } from "./drink-art";
import { emoteSip } from "./act-food";
import { groove } from "./act-things";
import { EMOTE_MS } from "./lobby-state";

/**
 * The thirty emotes, played with the whole body. Each starts with a small wind-up, lands on its pose and
 * settles; the glyph over the head stays. They run while walking too (arms and head), and on a chair.
 */

const MS = EMOTE_MS;
/** In quickly, held, out softly: the shape most of them have. */
const pose = (t: number, a = 0, b = 220): number => between(t, a, b, MS - 360, MS - 40);
const M: Point = { x: 0, y: 0 };

type Moves = (b: Body, t: number) => void;
const MOVES: Record<LobbyEmote, Moves> = {
  "thumbs-up"(b, t) {
    const k = pose(t, 40, 260);
    b.crouch(1.2 * between(t, 0, 90, 110, 260));
    b.hand(12, -7.4 - 1.6 * between(t, 260, 340, 360, 520), k);
    b.nod(0.8 * (between(t, 420, 500, 520, 660) + between(t, 800, 880, 900, 1_040)));
  },
  heart(b, t) {
    // From the chest, pushed out twice, like a beat.
    const k = pose(t, 60, 340);
    const pump = Math.max(between(t, 420, 500, 520, 660), between(t, 760, 840, 860, 1_000));
    b.both(0, -2.4 - 2 * pump, 2 + 2.6 * pump, k);
    b.crouch(0.8 * pump);
    b.nod(0.5 * pump);
    b.lean(0.05 * Math.sin(t / 260) * k);
  },
  laugh(b, t) {
    const k = pose(t);
    const ha = Math.abs(Math.sin(t / 88)) * k;
    b.hand(3.4, 4.6, k);
    b.off(3.4, 5, k);
    b.nod(-1.4 * k + 0.9 * ha);
    b.crouch(1.7 * ha);
    b.lean(-0.05 * k + 0.02 * Math.sin(t / 88));
  },
  clap(b, t) {
    const k = pose(t, 0, 160);
    const open = 0.5 + 0.5 * Math.cos((t / 210) * Math.PI * 2);
    b.both(0, -3.4 - 1.2 * (1 - open), 1 + 4.2 * open, k);
    b.nod(-0.4 * k);
    b.hop(1.1 * (1 - open) * k);
  },
  party(b, t) {
    const k = pose(t);
    const w = Math.sin(t / 118);
    b.both(w * 2, b.headY - 9 - 1.6 * Math.abs(w), 13, k);
    b.hop(4.2 * Math.abs(w) * k);
    b.crouch(1.2 * between(t, 0, 90, 100, 220));
    b.lean(0.05 * w * k);
  },
  ok(b, t) {
    const k = pose(t, 20, 260);
    b.hand(12.4, -6.4, k);
    b.tilt(0.08 * k * b.dir);
    b.nod(0.7 * between(t, 460, 540, 560, 720));
  },
  thinking(b, t) {
    const k = pose(t, 0, 300);
    b.hand(2.4, b.headY + 10.4 + Math.sin(t / 150) * 0.5, k);
    b.off(1.4, 5.2, k);
    b.tilt(0.09 * Math.sin(t / 520) * k);
    b.nod(-1 * k);
    b.look(-7, -14, 0.6 * k);
  },
  shrug(b, t) {
    const k = pose(t, 60, 300);
    b.both(0, -2.6 - 1.3 * between(t, 300, 420, 900, 1_100), 11.6, k);
    b.crouch(0.8 * between(t, 0, 80, 100, 220));
    b.nod(0.9 * k);
    b.tilt(0.1 * k * b.dir);
  },
  surprised(b, t) {
    const jump = between(t, 60, 170, 190, 360);
    b.crouch(1.6 * between(t, 0, 50, 60, 130));
    b.hop(6 * jump);
    b.both(0, b.headY + 5.5, 8.8, pose(t, 80, 240));
    b.lean(-0.06 * pose(t, 80, 260) * b.dir);
  },
  cry(b, t) {
    const k = pose(t, 0, 320);
    const s = Math.sin(t / 74);
    b.hand(3.6 + s * 0.7, b.headY + 1.6, k);
    b.off(3.6 - s * 0.7, b.headY + 1.6, k * between(t, 0, 200, 900, 1_100));
    b.nod(1.5 * k);
    b.crouch((1.2 + 0.5 * Math.abs(s)) * k);
  },
  angry(b, t) {
    const k = pose(t, 0, 200);
    b.both(0, 5.6, 9.4, k);
    // Two stamps.
    const stamp = Math.max(between(t, 260, 340, 350, 420), between(t, 700, 780, 790, 860));
    b.hop(2.6 * stamp);
    b.nod(1 * k);
    b.sway(0.025 * Math.sin(t / 34) * k);
  },
  sleepy(b, t) {
    // A yawn behind the hand, a stretch, and the head sinks.
    const yawn = between(t, 120, 420, 900, 1_150);
    b.hand(3.2, b.headY + 7, yawn);
    b.nod(-1.2 * yawn + 1.7 * between(t, 1_150, 1_500, MS - 260, MS));
    b.off(13, b.headY - 6, between(t, 300, 620, 900, 1_150));
    if (yawn > 0.5) b.mood = "munch";
    if (t > 200) b.shut = true;
    b.lean(0.05 * between(t, 1_150, 1_500, MS - 260, MS) * b.dir);
  },
  wave(b, t) {
    const k = pose(t, 20, 240);
    b.hand(14.4 + 3 * Math.sin((t - 200) / 98), -15, k);
    b.lean(-0.04 * k * b.dir);
    b.tilt(0.07 * k * b.dir);
    b.hop(1.2 * between(t, 180, 260, 280, 420));
  },
  "high-five"(b, t) {
    const go = between(t, 260, 380, 460, 700);
    b.hand(12 + 2.4 * go, -11 - 3 * go, pose(t, 0, 240));
    b.sway(0.08 * go * b.dir);
    b.crouch(1.4 * between(t, 60, 200, 230, 330));
    b.hop(3 * go);
  },
  bow(b, t) {
    const k = between(t, 80, 460, 1_050, 1_550);
    b.both(0, 4.8, 2, pose(t, 0, 260));
    b.nod(4.4 * k);
    b.crouch(1.5 * k);
    if (k > 0.4) b.shut = true;
  },
  salute(b, t) {
    const snap = up(t, 60, 230) * (1 - up(t, 1_250, 1_430));
    b.hand(5.6, b.headY - 5.2, snap);
    b.hop(1 * between(t, 180, 240, 250, 340));
    b.nod(-0.5 * snap);
  },
  cheer(b, t) {
    const k = pose(t, 90, 260);
    b.crouch(2.6 * between(t, 0, 110, 120, 220));
    const w = Math.abs(Math.sin((t - 120) / 130));
    b.hop(5 * w * between(t, 120, 200, 1_200, 1_500));
    b.both(0, b.headY - 13 - w * 1.4, 13, k);
    b.nod(-1 * k);
  },
  dance(b, t) {
    const k = pose(t);
    const w = (t / 460) * Math.PI * 2;
    b.lean(0.08 * Math.sin(w) * k);
    b.crouch((1.2 + 1.2 * Math.sin(w * 2)) * k);
    b.hand(9 + 3 * Math.sin(w), -4 - 7 * Math.max(0, Math.sin(w)), k);
    b.off(9 - 3 * Math.sin(w), -4 - 7 * Math.max(0, -Math.sin(w)), k);
    b.tilt(0.08 * Math.sin(w + 0.6) * k);
  },
  thanks(b, t) {
    const k = pose(t, 0, 240);
    b.both(0, -1.4, 0.9, k);
    b.nod(2.2 * between(t, 320, 560, 900, 1_200));
    if (t > 380 && t < 1_000) b.shut = true;
  },
  focus(b, t) {
    const k = pose(t, 0, 260);
    // Blinkers: flat hands beside the eyes, then fists: ready.
    const narrow = between(t, 60, 320, 1_000, 1_220);
    b.both(0, b.headY + 0.5, 8.8 - 1.6 * up(t, 360, 520), narrow);
    b.both(0, -1.6, 6.4, k * up(t, 1_150, 1_350));
    b.nod(0.7 * k);
    b.crouch(1 * between(t, 1_250, 1_340, 1_360, 1_520));
  },
  idea(b, t) {
    const pop = up(t, 260, 380);
    b.hand(2.4, b.headY + 10.4, between(t, 0, 160, 220, 340));
    b.hand(13, b.headY - 10 - 1.4 * between(t, 380, 460, 480, 640), pop * (1 - up(t, MS - 360, MS - 40)));
    b.hop(4 * between(t, 270, 370, 390, 560));
    b.nod(-1.2 * pop * (1 - up(t, MS - 360, MS - 40)));
  },
  coffee: (b, t) => emoteSip(b, t, MS),
  break(b, t) {
    emoteSip(b, t, MS);
    b.lean(-0.05 * pose(t));
  },
  lunch(b, t) {
    const k = pose(t, 0, 240);
    b.off(4.4, 2.2, k);
    b.hand(2.4, 1, between(t, 60, 260, 380, 520));
    b.mouth(between(t, 420, 700, 860, 1_120), 4.2);
    b.hand(8, 1.4, between(t, 960, 1_200, MS - 320, MS - 40));
    b.bare(between(t, 120, 380, MS - 320, MS - 60));
    if (t > 600 && t < 830) b.mood = "munch";
    chew(b, t, 850, 1_720);
  },
  done(b, t) {
    // Dust off the hands, a fist in the air.
    const s = Math.sin(t / 56);
    const dust = between(t, 0, 160, 620, 760);
    b.hand(2 + s, 0.6 + s, dust);
    b.off(2 - s, 0.6 - s, dust);
    const fist = between(t, 760, 940, MS - 420, MS - 40);
    b.hand(13, b.headY - 8.6, fist);
    b.crouch(1.6 * between(t, 640, 740, 750, 860));
    b.hop(3.4 * between(t, 820, 920, 940, 1_110));
  },
  brb(b, t) {
    const k = pose(t, 0, 240);
    // One moment: a finger up, and a thumb over the shoulder.
    b.hand(9, b.headY + 1, k * (1 - up(t, 900, 1_100)));
    b.hand(12.4 + 1.4 * Math.sin(t / 90), -5, k * up(t, 900, 1_100));
    b.lean(0.06 * up(t, 900, 1_150) * k * b.dir);
    b.nod(0.8 * between(t, 420, 500, 520, 680));
  },
  music(b, t) {
    groove(b, t, pose(t));
  },
  sparkle(b, t) {
    // A slow flourish: one arm sweeps up and round.
    const k = pose(t, 0, 200);
    const w = up(t, 100, 1_100) * Math.PI;
    b.hand(11.6 * Math.cos(w * 0.5) + 1, 2 - 20 * Math.sin(w * 0.86), k);
    b.off(10, 3, k * 0.8);
    b.lean(-0.07 * Math.sin(w) * k * b.dir);
    b.nod(-0.8 * Math.sin(w));
  },
  rocket(b, t) {
    const load = between(t, 0, 420, 440, 540);
    const go = between(t, 460, 620, 820, 1_150);
    b.crouch(4.4 * load);
    b.sway(0.02 * Math.sin(t / 22) * load);
    b.hop(9 * go);
    b.both(0, b.headY - 17, 12, up(t, 440, 600) * (1 - up(t, 1_250, 1_600)));
    b.both(0, 3, 6, load);
  },
  ghost(b, t) {
    const k = pose(t, 0, 320);
    const w = Math.sin(t / 210);
    b.hand(13, -8 + w * 1.6, k);
    b.off(13, -8 - w * 1.6, k);
    b.hop((2.4 + w * 1.4) * k);
    b.lean(0.07 * Math.sin(t / 330) * k);
  },
  fire(b, t) {
    // Fanning it: too hot.
    const k = pose(t, 0, 220);
    b.hand(6.4 + 2.2 * Math.sin(t / 46), b.headY + 6, k);
    b.off(6, 5, k * 0.7);
    b.nod(-0.8 * k);
    b.crouch(0.8 * Math.abs(Math.sin(t / 130)) * k);
  },
};

const mug = (c: Ctx, b: Body, t: number) => {
  const k = between(t, 60, 240, MS - 300, MS - 80);
  if (k < 0.05) return;
  const lift = between(t, 260, 620, 1_150, 1_480);
  place(
    c,
    { x: b.H.x, y: b.H.y + 2.4 },
    -b.dir * 0.6 * lift,
    () => drawCup(c, "cappuccino", 1 - 0.5 * up(t, 700, 1_100)),
    k,
  );
};
const DRAWS: Partial<Record<LobbyEmote, NonNullable<Act["draw"]>>> = {
  coffee: mug,
  break: mug,
  lunch(c, b, t) {
    const k = between(t, 60, 240, MS - 300, MS - 80);
    if (k < 0.05) return;
    place(c, { x: b.O.x + b.dir * 4, y: b.O.y - 2.4 }, 0, () => drawLunch(c, t < 700 ? 1 : 0.7, 0), k);
    place(
      c,
      b.H,
      -b.dir * 0.5 * between(t, 420, 700, 860, 1_120),
      () => drawSpoon(c, between(t, 300, 380, 760, 820)),
      k,
    );
  },
  cry(c, b, t) {
    if (b.back || b.reduced) return;
    b.mouthAt(M);
    for (const s of [-1, 1]) {
      const u = (((t / 520 + (s > 0 ? 0.5 : 0)) % 1) + 1) % 1;
      oval(c, M.x + s * (b.toe === 0 ? 5 : 2.4), M.y - 5 + u * 11, 0.9, 1.3, `rgba(120,196,240,${(1 - u).toFixed(2)})`);
    }
  },
};

const acts: Record<string, Act> = {};
for (const id in MOVES) {
  const emote = id as LobbyEmote;
  acts[`emote:${id}`] = { ms: MS, walks: true, still: 700, body: MOVES[emote], draw: DRAWS[emote] };
}
registerActs(acts);

/** An emote showing on `who`, set by lobby-draw.ts each frame from the entry (the person's own state has none). */
type Shown = { emote: LobbyEmote; age: number } | null;
let shown: Shown = null;
export const showEmote = (next: Shown) => {
  shown = next;
};
registerActRule(10, ({ now }: Who) =>
  shown ? { id: `emote:${shown.emote}`, at: now - shown.age, seed: shown.emote } : null,
);
