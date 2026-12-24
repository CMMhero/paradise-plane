import { objectKind } from "@plaza/contracts";
import { glyphArt, targetDistance, type GlyphArt, type InteractTarget } from "./interact-targets";

/** One thing the held action button offers. */
export type HoldChoice = {
  id: string;
  label: string;
  emoji: string;
  /** Drawn instead of the emoji (target-glyph.tsx): the item in your hand, or someone's showcase. */
  art?: GlyphArt;
  run: () => void;
};

type Point = { x: number; y: number };

/** At most this many people get a "say hi" of their own, and this many a way into their card. */
const HELLOS = 3;
const CARDS = 2;

/**
 * Everything you can do from here, for the bubble over the action button: what the button itself
 * does first (under the thumb), then `first` (put down, hop off), then the rest nearest first, with
 * people after things. Everyone near gets a hello, the nearest two also "More with" (their card).
 */
export function holdChoices(args: {
  targets: readonly InteractTarget[];
  selectedId: string | null;
  pos: Point | null;
  /** `choice`: what was picked at a machine that offers one (a drink). */
  onActivate: (target: InteractTarget, choice?: string) => void;
  onPerson: (sub: string, name: string) => void;
  /** Ahead of everything: ending a ride. */
  first?: readonly HoldChoice[];
}): HoldChoice[] {
  const { targets, selectedId, pos, onActivate, onPerson, first = [] } = args;
  const far = (target: InteractTarget) => (pos ? targetDistance(target, pos) : target.priority);
  const sorted = [...targets].sort((a, b) =>
    a.id === selectedId ? -1 : b.id === selectedId ? 1 : far(a) - far(b) || (a.id < b.id ? -1 : 1),
  );
  const out: HoldChoice[] = [...first];
  let hellos = 0;
  const people: HoldChoice[] = [];
  for (const target of sorted) {
    if (target.kind === "person" && ++hellos > HELLOS) continue;
    const picks = target.kind === "object" ? objectKind(target.object.kind).choices : undefined;
    if (picks) {
      // Straight to the drink: one row each.
      for (const { id, label, emoji } of picks)
        out.push({ id: `${target.id}:${id}`, label, emoji, run: () => onActivate(target, id) });
      continue;
    }
    out.push({
      id: target.id,
      label: target.label,
      emoji: target.emoji,
      art: glyphArt(target),
      run: () => onActivate(target),
    });
    if (target.kind === "person" && people.length < CARDS) {
      const { sub, name } = target;
      people.push({ id: `more:${sub}`, label: `More with ${name}`, emoji: "💬", run: () => onPerson(sub, name) });
    }
  }
  return [...out, ...people];
}
