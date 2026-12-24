/**
 * How wide the canvas's own pixels are while its card changes width. Setting a canvas's size throws
 * its pixels away, so a panel sliding open keeps the wide canvas and lets the card clip it (the
 * camera centres in the card every frame), and the size is set once the card stands still. Growing
 * goes to the width the card ends at straight away, so there is never an empty edge.
 */

/** The card has stood still this long: the canvas takes its exact width. */
export const STILL_MS = 140;
/** A drag of the panel's edge grows the canvas by a little at a time: some to spare saves a resize per move. */
const SPARE = 96;
const SMALL_STEP = 64;

/** `store` now, the card's width as shown (`card`) and where it is going (`target`, 0 when it is not told). */
export function storeWidth(store: number, card: number, target: number, stillMs: number): number {
  const need = Math.max(card, target);
  if (store === 0) return need;
  if (need > store) return need - store < SMALL_STEP ? need + SPARE : need;
  return stillMs >= STILL_MS && card === need ? card : store;
}
