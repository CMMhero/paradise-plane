import { useSyncExternalStore } from "react";
import type { InteractTarget } from "./interact-targets";

/**
 * What you can act on and which one is selected (interact-targets.ts), held outside React. The
 * canvas frame loop writes it every frame with `publish`, which tells subscribers only when the
 * selected id or the list of ids and labels changed, never per frame. The prompt reads it with
 * `useInteractTargets`; the page's E and Tab read `get()` on demand.
 */

export type InteractSnapshot = { targets: readonly InteractTarget[]; selectedId: string | null };

type Point = { x: number; y: number };

/** The lower middle of your own figure (or the bed under it), and half its width, in room units. */
export type Foot = { x: number; y: number; half: number };

/** What the prompt needs each frame to follow the room as the camera moves: read lazily, never stored in React. */
export type InteractView = {
  /** Room units to stage CSS pixels. */
  project: (p: Point) => Point;
  /** The camera's CSS pixels per room unit. */
  scale: number;
  /** Your feet while you stand, in room units. */
  self: Point | null;
  /** Where the hint for what is about you goes, whatever you are doing (`footOf` in interact-prompt.tsx). */
  foot?: Foot | null;
  /** Everyone as drawn (you too), feet in room units, for hints that keep off faces and name tags. */
  people?: readonly { sub: string; pos: Point }[];
  you?: string | null;
  /** Someone is on your back: your own name tag hangs under your feet. */
  carrying?: boolean;
  /** The room's seats, in room units: the prompt keeps off them, a click on a chair must reach it. */
  seats?: readonly Point[];
  stage: { width: number; height: number };
};

export type InteractStore = {
  /** The snapshot React renders: its identity changes only when `publish` returns true. */
  get: () => InteractSnapshot;
  /** The latest list, positions included (they move every frame), for E, Tab and taps. */
  latest: () => InteractSnapshot;
  selected: () => InteractTarget | null;
  /** Writes this frame's list and choice. Returns true when subscribers were told. */
  publish: (targets: readonly InteractTarget[], selectedId: string | null) => boolean;
  /** Holds a target against hysteresis (Tab, a tap) until you walk off `at`; null releases it. */
  pin: (id: string | null, at?: Point | null) => void;
  pinned: () => { id: string; at: Point | null } | null;
  /** What the mouse is on, written by the canvas each frame: its prompt stays awake. */
  hovered: () => string | null;
  setHovered: (id: string | null) => void;
  /** What E is being held down on (interact-hold.ts): E stays with it whatever comes near. */
  held: () => string | null;
  setHeld: (id: string | null) => void;
  subscribe: (listener: () => void) => () => void;
  /** The canvas supplies where things are on screen right now. */
  setView: (read: (() => InteractView | null) | null) => void;
  view: () => InteractView | null;
  /** The canvas supplies the walk-up-and-pat for a pet by id (it owns the pet layer). */
  setPatter: (pat: ((petId: string) => void) | null) => void;
  patPet: (petId: string) => void;
  /** The prompt faded away unused: the canvas drops the target ring with it. */
  dormant: () => boolean;
  setDormant: (value: boolean) => void;
};

const keyOf = (targets: readonly InteractTarget[], selectedId: string | null) =>
  `${selectedId ?? ""}|${targets.map((target) => `${target.id}=${target.label}`).join(";")}`;
/** The per-frame check: same choice and the same ids and labels as `key` was built from, without building a string. */
const same = (a: InteractSnapshot, targets: readonly InteractTarget[], selectedId: string | null) =>
  a.selectedId === selectedId &&
  a.targets.length === targets.length &&
  a.targets.every((t, i) => t.id === targets[i]!.id && t.label === targets[i]!.label);

const EMPTY: InteractSnapshot = { targets: [], selectedId: null };

export function createInteractStore(): InteractStore {
  let snapshot = EMPTY;
  let fresh = EMPTY;
  let key = keyOf([], null);
  let pinned: { id: string; at: Point | null } | null = null;
  let readView: (() => InteractView | null) | null = null;
  let patter: ((petId: string) => void) | null = null;
  let dormant = false;
  let hovered: string | null = null;
  let held: string | null = null;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    get: () => snapshot,
    latest: () => fresh,
    selected: () => fresh.targets.find((target) => target.id === fresh.selectedId) ?? null,
    publish: (targets, selectedId) => {
      // `key` always describes `fresh`, so an unchanged list needs no string (this runs every frame).
      if (same(fresh, targets, selectedId)) {
        fresh = { targets, selectedId };
        return false;
      }
      const next = keyOf(targets, selectedId);
      fresh = { targets, selectedId };
      // Positions move every frame but nothing a subscriber renders changed: keep the old snapshot, quietly.
      if (next === key) return false;
      key = next;
      snapshot = targets.length === 0 ? EMPTY : { targets, selectedId };
      emit();
      return true;
    },
    pin: (id, at = null) => {
      pinned = id ? { id, at } : null;
      if (id && fresh.selectedId !== id && fresh.targets.some((target) => target.id === id)) {
        // Show it at once; the next frame keeps it because it is pinned.
        key = keyOf(fresh.targets, id);
        fresh = snapshot = { targets: fresh.targets, selectedId: id };
        emit();
      }
    },
    pinned: () => pinned,
    hovered: () => hovered,
    setHovered: (id) => {
      // Moving on to something else is a newer choice than Tab's.
      if (id !== null && id !== hovered) pinned = null;
      hovered = id;
    },
    held: () => held,
    setHeld: (id) => {
      held = id;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setView: (read) => {
      readView = read;
    },
    view: () => readView?.() ?? null,
    setPatter: (pat) => {
      patter = pat;
    },
    patPet: (petId) => patter?.(petId),
    dormant: () => dormant,
    setDormant: (value) => {
      dormant = value;
    },
  };
}

/** The targets and selection for React; re-renders only when `publish` tells it something changed. */
export function useInteractTargets(store: InteractStore): InteractSnapshot {
  return useSyncExternalStore(store.subscribe, store.get, () => EMPTY);
}
