import { SHOWCASE_MAX, type ShowcaseItem, type ShowcaseRef } from "@plaza/contracts";
import { ApiError } from "../../features/common/http";
import { useSaveShowcase, useShowcase } from "../../features/lobby/showcase-api";

const same = (a: ShowcaseRef, b: ShowcaseRef) => a.kind === b.kind && a.ref === b.ref;
const refOf = ({ kind, ref }: ShowcaseItem): ShowcaseRef => ({ kind, ref });

/** What to tell the person when a showcase change did not save. */
export function pinErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409 || error.code === "not_owned") return "That one is no longer yours.";
    if (error.status === 429) return "Too many changes. Wait a moment and try again.";
  }
  return "Could not update your showcase. Try again.";
}

/** The pins after adding `ref` (ignored when full) or removing it when pinned. */
export function toggled(pins: readonly ShowcaseRef[], ref: ShowcaseRef, max = SHOWCASE_MAX): ShowcaseRef[] {
  if (pins.some((pin) => same(pin, ref))) return pins.filter((pin) => !same(pin, ref));
  return pins.length >= max ? [...pins] : [...pins, ref];
}

/** The pins with the one at `index` moved by `delta` places (clamped); unchanged when it cannot move. */
export function moved<T>(pins: readonly T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (index < 0 || index >= pins.length || to < 0 || to >= pins.length) return [...pins];
  const next = [...pins];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item!);
  return next;
}

export type ShowcasePins = ReturnType<typeof useShowcasePins>;

/** The viewer's showcase for the Collection: what is pinned, and add, remove and reorder (each one saves at once). */
export function useShowcasePins() {
  const mine = useShowcase();
  const save = useSaveShowcase();
  const items = mine.data?.items ?? [];
  const refs = items.map(refOf);
  return {
    items,
    loaded: mine.data !== undefined,
    max: SHOWCASE_MAX,
    full: refs.length >= SHOWCASE_MAX,
    has: (ref: ShowcaseRef) => refs.some((pin) => same(pin, ref)),
    toggle: (ref: ShowcaseRef) => save.mutate(toggled(refs, ref)),
    remove: (ref: ShowcaseRef) => save.mutate(refs.filter((pin) => !same(pin, ref))),
    move: (index: number, delta: number) => save.mutate(moved(refs, index, delta)),
    pending: save.isPending,
    error: save.isError ? pinErrorMessage(save.error) : null,
  };
}
