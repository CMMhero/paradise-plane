import {
  EVERYTHING_CONTEXT,
  rulesOpen,
  type CollectionMe,
  type EquippedStyles,
  type UnlockContext,
  type UnlockRule,
} from "@plaza/contracts";
import { useSyncExternalStore } from "react";

/*
 * God-mode simulation ("sandbox") for Plaza admins: preview and wear everything, pretend any
 * level, achievement or card count, open unlimited God Packs. Purely in the browser: nothing here
 * ever calls the API, and `reset()` (or a reload) puts everything back. Components check
 * `sim.active` and, while it is on, read `sim.context(real)` and `sim.equipped` instead of the
 * server's, and skip every write.
 *
 * A module-level store, so the Collection hub and the avatar customiser (inside the lobby) share
 * one switch without a provider in the app frame.
 */

export type SimState = {
  active: boolean;
  /** Everything open, whatever the numbers below say. */
  unlockAll: boolean;
  /** Pretend peak level; null keeps the real one. */
  level: number | null;
  /** Pretend different cards owned; null keeps the real count. */
  cardsOwned: number | null;
  /** Pretend best season rank (1 = champion; also counts as a trophy at 1 to 3); null keeps the real one. */
  seasonRank: number | null;
  /** Achievement codes pretended held, on top of the real ones. */
  badges: readonly string[];
  /** What the simulation wears; unset kinds wear the real pick. */
  equipped: Partial<EquippedStyles>;
};

const INITIAL: SimState = {
  active: false,
  unlockAll: true,
  level: null,
  cardsOwned: null,
  seasonRank: null,
  badges: [],
  equipped: {},
};

let state: SimState = INITIAL;
const listeners = new Set<() => void>();

function set(next: Partial<SimState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export const simStore = {
  get: () => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  setActive: (active: boolean) => set(active ? { active } : { ...INITIAL }),
  update: (next: Partial<Omit<SimState, "active">>) => set(next),
  equip: (next: Partial<EquippedStyles>) => set({ equipped: { ...state.equipped, ...next } }),
  /** Everything back to the real state, simulation off. */
  reset: () => set({ ...INITIAL }),
};

/** The server's context block as an `UnlockContext`. */
export function realContext(me: Pick<CollectionMe, "context">): UnlockContext {
  return {
    level: me.context.level,
    badges: me.context.badges,
    cardsOwned: me.context.cards_owned,
    trophyPlace: me.context.trophy_place,
    seasonRank: me.context.season_rank,
    seasons: me.context.seasons as UnlockContext["seasons"],
  };
}

/** The context the simulation judges with, on top of the real one. */
export function simContext(real: UnlockContext, sim: SimState = state): UnlockContext {
  if (!sim.active) return real;
  if (sim.unlockAll) return EVERYTHING_CONTEXT;
  const badges = new Set([...(Array.isArray(real.badges) ? real.badges : [...(real.badges ?? [])]), ...sim.badges]);
  return {
    ...real,
    level: sim.level ?? real.level,
    cardsOwned: sim.cardsOwned ?? real.cardsOwned,
    seasonRank: sim.seasonRank ?? real.seasonRank,
    trophyPlace: sim.seasonRank !== null && sim.seasonRank <= 3 ? sim.seasonRank : real.trophyPlace,
    badges,
  };
}

export function useCollectionSim() {
  const sim = useSyncExternalStore(simStore.subscribe, simStore.get, simStore.get);
  return {
    ...sim,
    store: simStore,
    /** Whether `rules` pass, in the simulation when it is on, else for `real`. */
    open: (rules: readonly UnlockRule[], real: UnlockContext) => rulesOpen(rules, simContext(real, sim)),
    context: (real: UnlockContext) => simContext(real, sim),
    /** What is worn: the simulation's picks over the real ones. */
    wearing: (real: EquippedStyles): EquippedStyles => (sim.active ? { ...real, ...sim.equipped } : real),
  };
}
