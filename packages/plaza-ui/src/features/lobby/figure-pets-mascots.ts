import type { MascotId } from "@plaza/contracts";
import type { Coat } from "./figure-pets-coats";
import { mount, setBack, setEyes, setMount, type PetArt, type PetPose } from "./figure-pets-kit";
import { spring2, waddle } from "./figure-pets-draw";
import { botHead, drawBot, type BotColours, type BotPose, type BotProp } from "./mascot-art";
import { clamp, clamp01, lerp } from "./procedural";

/** Pipo, Flo and Flavo as companions: what a pet's pose means to a Pipe-Bot, and what its screen says about it. */

/** Side on, its head is this far off facing us: the screen stays in view. */
const TURN = 0.64;
const HALF = Math.PI / 2;

const colours = new WeakMap<Coat, BotColours>();
const coloursOf = (co: Coat): BotColours => {
  let out = colours.get(co);
  if (!out) colours.set(co, (out = { steel: co.body, cloth: co.belly, deep: co.dark, light: co.accent }));
  return out;
};

const bot: BotPose = {
  who: "pipo",
  t: 0,
  yaw: 0,
  f: 1,
  e: 0,
  feet: [],
  bob: 0,
  lean: 0,
  tilt: 0,
  sit: 0,
  upL: 0,
  upR: 0,
  swing: 0,
  prop: null,
  hold: 0,
  face: "eyes",
  k: 0,
  look: 0,
  shut: 0,
  talk: 0,
};

/** What each turns to when it has a moment: something to read, something to fix, something to drink. */
const READS: Record<MascotId, BotProp> = { pipo: "clip", flo: "book", flavo: "clip" };
const FIXES: Record<MascotId, BotProp> = { pipo: "clip", flo: "clip", flavo: "wrench" };

function facing(p: PetPose) {
  bot.face = "eyes";
  bot.k = 0;
  bot.prop = null;
  bot.hold = 0;
  bot.talk = 0;
  const who = bot.who;
  if (p.nap > 0.5) {
    bot.face = "closed";
  } else if (p.pat > 0.3) {
    bot.face = "wink";
    bot.prop = "thumb";
    bot.hold = p.pat;
  } else if (p.shake > 0.2) {
    bot.face = "dizzy";
  } else if (p.stretch > 0.25) {
    // Up and stretching: charged.
    bot.face = "full";
    bot.k = clamp01(p.stretch * 1.2);
  } else if (p.yawn > 0.2) {
    bot.face = "low";
  } else if (p.wag > 0.75 && p.walk < 0.15) {
    // Pleased: it beams, then down come the shades.
    const turn = p.t ? (p.t / 3_200 + p.seed * 0.37) % 1 : 0;
    bot.face = p.hop > 0.05 || turn < 0.55 ? "happy" : "shades";
    bot.k = clamp01((turn - 0.55) * 4);
    bot.upL = Math.max(bot.upL, p.hop);
  } else if (p.scratch > 0.2) {
    bot.face = "think";
  } else if (p.groom > 0.2) {
    bot.face = "loading";
    bot.k = p.t ? (p.t / 2_600) % 1 : 0.6;
    bot.prop = FIXES[who];
    bot.hold = p.groom;
  } else if (p.sniff > 0.2) {
    bot.face = "think";
    bot.prop = READS[who];
    bot.hold = p.sniff;
  } else if (p.lie > 0.4) {
    bot.face = "calm";
    bot.prop = "mug";
    bot.hold = p.lie;
  } else if (p.walk > 0.4 && p.run > 0.6) bot.face = "firm";
  else if (p.hop > 0.3) bot.face = "wow";
}

const mascot = (who: MascotId): PetArt => ({
  width: 5.4,
  draw(c, p, co) {
    const down = Math.max(p.sit * 0.9, p.lie, p.nap);
    bot.who = who;
    bot.t = p.t;
    bot.f = p.f;
    bot.e = p.e;
    bot.feet = p.feet;
    const way = p.head;
    bot.yaw = way >= 0 ? TURN * (1 - way / HALF) : TURN + (Math.PI - TURN) * Math.min(1, -way / HALF);
    bot.bob = -spring2(p) * 0.9 - p.breath * 0.08 - p.hop * 0.5 - p.stretch * 0.7;
    bot.sit = down;
    bot.lean =
      waddle(p) * 0.09 +
      (p.tip * 0.13 + p.drag * 0.05 + p.run * p.walk * 0.08) * p.f +
      p.shake * Math.sin(p.t / 40) * 0.06;
    // The head is heavy: it rocks after the body, nods off, tips to think.
    bot.tilt =
      -waddle(p) * 0.06 -
      p.bounce * 0.02 +
      p.nap * 0.17 * lerp(0.6, 1, p.f) +
      p.scratch * 0.13 +
      p.look * 0.07 +
      p.sniff * 0.08 +
      (p.t && p.wag > 0.75 && p.walk < 0.15 ? Math.sin(p.t / 210) * 0.07 : 0) +
      (p.shake > 0.2 ? Math.sin(p.t / 190) * 0.1 : 0);
    bot.swing = Math.sin(p.phase) * p.walk * (0.7 + p.run * 0.5);
    bot.upL = Math.max(p.stretch, 0);
    bot.upR = Math.max(p.stretch, p.scratch * 0.86, p.hop * 0.9);
    bot.look = clamp(p.look + p.sniff * -0.4, -1, 1);
    bot.shut = p.shut;
    facing(p);
    drawBot(c, bot, coloursOf(co));
    const { x, y, rot, ex, gap, faces } = botHead;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    // A hat goes on the helmet's crown, a collar under the tee.
    setMount(x + sin * 5.4, y - cos * 5.4, 5.6, rot, x * 0.4, y + 5.2, 3.4, bot.lean);
    setBack(-2.7 * p.f, y + 7.6, 3.3, -1.1 * p.f);
    setEyes(x + ex * cos, y + 0.4 + ex * sin, gap);
    mount.er = 1.7;
    mount.front = faces;
    return mount;
  },
});

export const MASCOT_PETS = { pipo: mascot("pipo"), flo: mascot("flo"), flavo: mascot("flavo") };
