import type { Finish, Rarity } from "../../components/cards/card-model";
import { RARITY_ORDER } from "../../components/cards/card-model";

/** One card of an opened pack, as `POST /api/cards/packs/:id/open` returns it (slot order = reveal order). */
export type Pull = {
  slot: number;
  card_id: string;
  rarity: Rarity;
  finish: Finish;
  serial: number | null;
  editions?: readonly string[];
  is_new: boolean;
};

/** [duration, peak] in ms of the entrance of a rare pull. Taps are ignored until the duration has passed. */
export const ENTRANCE: Partial<Record<Rarity, readonly [number, number]>> = {
  rare: [800, 520],
  epic: [1150, 700],
  legendary: [1900, 1380],
  mythic: [2300, 1650],
  exotic: [2600, 1860],
  class2500: [3000, 2150],
};

/** 0 for a rare, 3 for a mythic, up to 5 for Class 2500; -1 for the commons, which only slide in. */
export const rareLevel = (rarity: Rarity) => RARITY_ORDER.indexOf(rarity) - 2;

export const entranceMs = (rarity: Rarity) => ENTRANCE[rarity]?.[0] ?? 0;

/** Time the dealt stack takes to rise before the top card can be touched. */
export const DEAL_MS = 800;
/** Time the top card takes to fly off after a tap. */
export const LEAVE_MS = 400;

export type PackFlow =
  | { phase: "sealed" }
  | { phase: "ripping" }
  | {
      phase: "reveal";
      cards: readonly Pull[];
      /** The card on top of the stack. */
      index: number;
      /** Taps before this moment (ms, same clock as the events) do nothing: the entrance is still playing. */
      busyUntil: number;
      /** The top card is flying off; `advance` follows after `LEAVE_MS`. */
      leaving: boolean;
    }
  | { phase: "summary"; cards: readonly Pull[] };

export type PackFlowEvent =
  | { type: "rip" }
  | { type: "dealt"; cards: readonly Pull[]; now: number }
  | { type: "tap"; now: number }
  /** The top card turned face up: it stays locked `rest` ms more at most, also when a tap turned it early. */
  | { type: "turned"; now: number; rest: number }
  | { type: "advance"; now: number }
  /** Skip the animation: straight to the summary. */
  | { type: "skip" }
  | { type: "reset" };

export const initialFlow: PackFlow = { phase: "sealed" };

/** Whether a tap at `now` would send the top card away. */
export const canAdvance = (state: PackFlow, now: number) =>
  state.phase === "reveal" && !state.leaving && now >= state.busyUntil;

/**
 * The pack flow as a pure state machine, so the timing rules are testable without a browser.
 * `rip` tears the pack; `dealt` arrives once the open call is back and the wrapper is off, and the
 * first card is locked for the rise plus its own entrance. A `tap` starts the exit of the top
 * card unless it is locked or already leaving; `advance` (after `LEAVE_MS`) shows the next card
 * and locks it for its entrance, or ends in the summary after the last one.
 */
export function packFlowReducer(state: PackFlow, event: PackFlowEvent): PackFlow {
  switch (event.type) {
    case "rip":
      return state.phase === "sealed" ? { phase: "ripping" } : state;
    case "dealt": {
      if (state.phase !== "ripping") return state;
      const first = event.cards[0];
      if (!first) return { phase: "summary", cards: event.cards };
      return {
        phase: "reveal",
        cards: event.cards,
        index: 0,
        busyUntil: event.now + DEAL_MS + entranceMs(first.rarity),
        leaving: false,
      };
    }
    case "tap":
      return canAdvance(state, event.now) && state.phase === "reveal" ? { ...state, leaving: true } : state;
    case "turned":
      return state.phase === "reveal"
        ? { ...state, busyUntil: Math.min(state.busyUntil, event.now + event.rest) }
        : state;
    case "advance": {
      if (state.phase !== "reveal" || !state.leaving) return state;
      const next = state.cards[state.index + 1];
      if (!next) return { phase: "summary", cards: state.cards };
      return {
        ...state,
        index: state.index + 1,
        leaving: false,
        busyUntil: event.now + entranceMs(next.rarity),
      };
    }
    case "skip":
      return state.phase === "reveal" ? { phase: "summary", cards: state.cards } : state;
    case "reset":
      return initialFlow;
  }
}

/**
 * Runs `turn` a beat after the back has really been on screen. On a slow phone the first picture can hold the page for
 * longer than the beat itself; a plain timer would then turn the card before anybody saw its back. Returns the cancel.
 */
export function afterShown(turn: () => void, beat: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      timer = setTimeout(turn, beat);
    });
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

/** A press that moves less than this many pixels is a tap, not a drag. */
export const TAP_SLOP = 8;

/** Whether a press that moved by (dx, dy) counts as a tap. */
export const isTap = (dx: number, dy: number) => Math.hypot(dx, dy) < TAP_SLOP;

/**
 * What a tap on the empty part of the stage does: during the reveal it sends the top card away
 * (the same as tapping the card), on the summary it opens the next pack when one is waiting.
 * Anywhere else, or while the card inspector is open (or has just closed on this very tap), it
 * does nothing, so a stray tap never navigates away.
 */
export function blankTapAction(
  phase: PackFlow["phase"],
  { hasNextPack, inspecting }: { hasNextPack: boolean; inspecting: boolean },
): "advance" | "next-pack" | null {
  if (inspecting) return null;
  if (phase === "reveal") return "advance";
  if (phase === "summary" && hasNextPack) return "next-pack";
  return null;
}
