import type { CardDef, Finish, InventoryItemDef } from "@plaza/contracts";
import { cardFaces, CARD_RATIO, FACE_W, drawCardSheen, sheenOf, type Side } from "./held-card-art";
import { hump, mix, ramp, type Ctx, type Rig, toy } from "./item-rig";
import { easeOutBack } from "./procedural";

/**
 * A Paradise TCG card in the hand (contracts lobby-held-card.ts), on the item rig (item-rig.ts) so it
 * sways with the walk and takes the figure's hand like any item. It is not an inventory item: the
 * stand-in `CARD_ITEM` only gives the rig something to be made from, and `world-items.ts` picks this
 * toy for it. Which card it is comes from presence (`HeldCardState`, set every frame by `itemFrame`).
 *
 * Seen from the front the face shows; from the side the card is turned a little toward whoever looks
 * (about half as wide); from behind they see its back. "Show card" lifts it large over the head for
 * `CARD_SHOW_MS`: knees dip, the arm goes up, the card pops to full size and rests there, then comes down.
 */

export const HELD_CARD_ID = "held-card";
/** The rig's stand-in item. `play` is never read for it: `toyOf` picks the card toy by id. */
export const CARD_ITEM: InventoryItemDef = {
  id: HELD_CARD_ID,
  name: "Card",
  emoji: "🃏",
  rarity: "rare",
  play: "paper",
  blurb: "A card from your book.",
  rules: [],
};

export const CARD_SHOW_MS = 2_400;
/** A card in the hand, and held up, in room units tall. */
export const HAND_H = 15.5;
export const SHOWN_H = 38;
/** How wide a card looks from the side, against the front. */
export const SIDE_SQUEEZE = 0.58;

export type HeldCardState = { card: CardDef | null; finish: Finish; phase: number };

/** A steady 0..1 per person (their shimmer starts at its own moment, so two foils in a room do not flash together). */
export function phaseOf(sub: string): number {
  let h = 2166136261;
  for (let i = 0; i < sub.length; i++) h = Math.imul(h ^ sub.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** 0..1 how far the card is held up, `ms` after it was shown: up fast, rests, down gently. Everything under reduced motion. */
export function shownLevel(ms: number, reduced: boolean): number {
  if (ms < 0 || ms > CARD_SHOW_MS) return 0;
  if (reduced) return 1;
  const t = ms / 1000;
  return ramp(t, 0.12, 0.5) * (1 - ramp(t, CARD_SHOW_MS / 1000 - 0.45, CARD_SHOW_MS / 1000));
}

/** The pop at the top: overshoots a little past full size and settles. */
export function shownPop(ms: number, reduced: boolean): number {
  if (reduced) return 1;
  return easeOutBack(Math.min(1, Math.max(0, (ms / 1000 - 0.2) / 0.4)), 2.2);
}

/** Which side of the card the viewer sees, and how wide it looks: the back from behind, a turned face from the side. */
export function viewOf(back: boolean, toe: -1 | 0 | 1): { side: Side; squeeze: number } {
  if (back) return { side: "back", squeeze: 1 };
  return { side: "front", squeeze: toe === 0 ? 1 : SIDE_SQUEEZE };
}

const up = (rig: Rig) => shownLevel(rig.now - rig.shownAt, rig.reduced);

export const cardToy = toy<HeldCardState>({
  ms: 0,
  make: () => ({ card: null, finish: "standard", phase: 0 }),
  pose: (rig) => {
    // One hand holds it out in front, as an item is held.
    rig.put(1, 11, 3.4);
    const k = up(rig);
    if (k <= 0) return;
    const t = (rig.now - rig.shownAt) / 1000;
    const wave = rig.reduced ? 0 : Math.sin(t * 5.5) * 0.6;
    // The arm goes straight up beside the head, the knees dipping first.
    rig.put(1, (rig.toe === 0 ? 13 : 8) + wave, -27, k);
    rig.crouch = Math.max(rig.crouch, 1.8 * hump(t, 0, 0.1, 0.12, 0.26));
    rig.bodyLift += 2.4 * hump(t, 0.22, 0.34, 0.36, 0.52);
    rig.look(16, -34, k);
  },
  draw: (ctx, rig, s) => {
    const card = s.card;
    if (!card) return;
    const ms = rig.now - rig.shownAt;
    const k = up(rig);
    const pop = shownPop(ms, rig.reduced);
    const h = mix(HAND_H, SHOWN_H * (0.9 + 0.1 * pop), k);
    const w = h * CARD_RATIO;
    const { side, squeeze } = viewOf(rig.back, rig.toe);
    const idle = rig.reduced ? 0 : Math.sin(rig.now / 820 + s.phase * 6.28) * 0.035 * (1 - k);
    const turn = rig.reduced ? 0 : Math.sin((ms / 1000) * 2.4) * 0.05 * k;
    // On the palm in the hand; centred over the raised hand, its foot at the fingers, when held up.
    const x = mix(rig.R.x + rig.dir * 0.2, rig.R.x + rig.dir * 2, k);
    const y = mix(rig.R.y - h * 0.44, rig.R.y - h * 0.5 + 1.5, k);
    ctx.save();
    ctx.translate(x, y + h * 0.5);
    ctx.rotate(rig.swing.x * (1 - k) * 1.2 + idle * rig.dir + turn);
    ctx.translate(0, -h * 0.5);
    if (squeeze !== 1) ctx.scale(squeeze, 1);
    const m = ctx.getTransform?.();
    const times = Math.min(4, Math.max(1, Math.ceil((w * (m ? Math.hypot(m.c, m.d) : 1)) / FACE_W)));
    const face = cardFaces.face(card, s.finish, side, Date.now(), times);
    if (face) ctx.drawImage(face, -w / 2, -h / 2, w, h);
    else plain(ctx, w, h);
    if (side === "front") {
      const sheen = sheenOf(s.finish, rig.now, rig.reduced, s.phase);
      if (sheen) drawCardSheen(ctx, sheen, w, h);
    }
    ctx.restore();
    // Fingers over the foot of the card.
    if (!rig.back) rig.grip(ctx, 1, k > 0.1 ? 2.3 : 2.1);
  },
});

/** Where no canvas can paint the face: a plain card the colour of the paper. */
function plain(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = "#e9e3d0";
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, w * 0.085);
  ctx.fill();
}
