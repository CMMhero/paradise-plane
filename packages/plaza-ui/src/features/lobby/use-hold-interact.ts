import { useEffect, useMemo, useRef } from "react";
import { learnHint } from "./interact-hints";
import { HOLD_TICK_MS, holdRule, holdStep, renewDue, type HoldState } from "./interact-hold";
import type { InteractStore } from "./interact-store";
import type { InteractTarget } from "./interact-targets";
import { itemDue } from "./world-items";

type Goes = {
  /** The target can be used from here right now. */
  there: (target: InteractTarget) => boolean;
  /** Walking up to it. */
  coming: (target: InteractTarget) => boolean;
  /** When your set on a machine runs out, by this browser's clock; null when none is on. */
  until: (target: InteractTarget) => number | null;
  /** One more move of it. */
  again: (target: InteractTarget) => void;
};

/**
 * E held down (interact-hold.ts holds the rules): after the press itself, the next move follows as the
 * last one ends, on the same target, until E is let go, the target is gone or the window loses the keys.
 * The move that is on is never cut short: letting go only means that no other follows.
 */
export function useHoldInteract(store: InteractStore, goes: Goes) {
  const live = useRef(goes);
  live.current = goes;
  const hold = useMemo(() => {
    let on: { state: HoldState; target: InteractTarget } | null = null;
    let timer = 0;
    const release = () => {
      on = null;
      window.clearInterval(timer);
      store.setHeld(null);
    };
    const tick = () => {
      if (!on || document.hidden) return release();
      const { state, target } = on;
      const now = Date.now();
      const step = holdStep(state, now, {
        there: live.current.there(target),
        coming: live.current.coming(target),
        due: state.rule === "renew" ? renewDue(live.current.until(target), state.last, now) : itemDue(now),
      });
      if (step === "stop") return release();
      if (step === "wait") return;
      state.last = now;
      learnHint("hold");
      live.current.again(target);
    };
    return {
      /** E went down on `target`. Call it before doing the thing, so `used` is heard. */
      press(target: InteractTarget) {
        release();
        const rule = holdRule(target);
        if (rule === "once") return;
        const now = Date.now();
        on = { state: { id: target.id, rule, since: now, last: target.kind === "item" ? now : null }, target };
        store.setHeld(target.id);
        timer = window.setInterval(tick, HOLD_TICK_MS);
      },
      /** The object with this id was just used, at once or on arrival. */
      used(object: string) {
        if (on?.target.kind === "object" && on.target.object.id === object) on.state.last = Date.now();
      },
      /** The server refused a use. True when it was only a renewal that came too early: it is asked again. */
      refused(object: string, reason: string): boolean {
        if (on?.target.kind !== "object" || on.target.object.id !== object) return false;
        if (reason === "cooldown" && on.state.rule === "renew") return true;
        release();
        return false;
      },
      release,
    };
  }, [store]);
  useEffect(() => hold.release, [hold]);
  return hold;
}
