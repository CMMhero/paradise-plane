import { SHOWCASE_MAX, type ShowcaseItem, type ShowcaseRef } from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../common/http";
import { putShowcase, SHOWCASE_KEY, useSaveShowcase, useShowcase } from "./showcase-api";

/**
 * The showcase as the lobby menu edits it: every pin, move and removal shows at once (a local draft)
 * and saves itself shortly after. The server takes one save per person every 2 s
 * (`SHOWCASE_SAVE_INTERVAL_MS`), so quick taps collapse into one save, and a 429 just waits and
 * tries again. A pick the person no longer owns (409) drops the draft back to what is saved.
 */

/** Wait this long after the last change before saving. */
export const SETTLE_MS = 400;
/** At least this long between two saves (the server's limit is 2 s). */
export const SAVE_GAP_MS = 2100;

export const sameRef = (a: ShowcaseRef, b: ShowcaseRef) => a.kind === b.kind && a.ref === b.ref;
export const sameRefs = (a: readonly ShowcaseRef[], b: readonly ShowcaseRef[]) =>
  a.length === b.length && a.every((ref, i) => sameRef(ref, b[i]!));
export const refOf = ({ kind, ref }: Pick<ShowcaseItem, "kind" | "ref">): ShowcaseRef => ({ kind, ref });
export const refKey = (ref: Pick<ShowcaseRef, "kind" | "ref">) => `${ref.kind}:${ref.ref}`;

/** The pins after adding `ref` (ignored when full) or removing it when pinned. */
export function togglePin(pins: readonly ShowcaseRef[], ref: ShowcaseRef, max = SHOWCASE_MAX): ShowcaseRef[] {
  if (pins.some((pin) => sameRef(pin, ref))) return pins.filter((pin) => !sameRef(pin, ref));
  return pins.length >= max ? [...pins] : [...pins, ref];
}

/** The pins with the one at `index` moved by `delta` places; unchanged when it cannot move. */
export function movePin<T>(pins: readonly T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (index < 0 || index >= pins.length || to < 0 || to >= pins.length) return [...pins];
  const next = [...pins];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item!);
  return next;
}

/** What to tell the person when a save did not go through. */
export function editorErrorMessage(error: unknown): string {
  if (error instanceof ApiError && (error.status === 409 || error.code === "not_owned"))
    return "One of those is no longer yours, so your showcase went back to what was saved.";
  return "Your showcase did not save. Change something to try again.";
}

export type SaveState = "idle" | "waiting" | "saving" | "error";

export function useShowcaseEditor() {
  const client = useQueryClient();
  const mine = useShowcase();
  const save = useSaveShowcase();
  const saved = useMemo(() => (mine.data?.items ?? []).map(refOf), [mine.data]);
  const [draft, setDraft] = useState<ShowcaseRef[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastSave = useRef(0);
  /** The pins on their way to the server, if any. */
  const inflight = useRef<ShowcaseRef[] | null>(null);
  const pins = draft ?? saved;
  const dirty = draft !== null && !sameRefs(draft, saved);

  useEffect(() => {
    if (!dirty || save.isPending || error) return;
    const sent = draft!;
    const wait = Math.max(SETTLE_MS, lastSave.current + SAVE_GAP_MS - Date.now());
    const timer = setTimeout(() => {
      lastSave.current = Date.now();
      inflight.current = sent;
      save.mutate(sent, {
        onSettled: () => {
          inflight.current = null;
        },
        // A change made while this one was on its way stays as the draft and saves next.
        onSuccess: () => setDraft((now) => (now && sameRefs(now, sent) ? null : now)),
        onError: (failed) => {
          // Too soon: the effect runs again once the save settles and waits out the gap.
          if (failed instanceof ApiError && failed.status === 429) return;
          setError(editorErrorMessage(failed));
          if (failed instanceof ApiError && (failed.status === 409 || failed.code === "not_owned")) setDraft(null);
        },
      });
    }, wait);
    return () => clearTimeout(timer);
  }, [draft, dirty, error, save.isPending, save.mutate]);

  // Closing the menu right after a change still saves it.
  const pending = useRef<ShowcaseRef[] | null>(null);
  pending.current = dirty ? draft : null;
  useEffect(
    () => () => {
      const unsaved = pending.current;
      if (unsaved && !(inflight.current && sameRefs(inflight.current, unsaved)))
        void putShowcase(unsaved)
          .then((me) => client.setQueryData(SHOWCASE_KEY, me))
          .catch(() => {});
    },
    [client],
  );

  const change = useCallback(
    (next: (pins: ShowcaseRef[]) => ShowcaseRef[]) => {
      setError(null);
      setDraft((now) => next(now ?? saved));
    },
    [saved],
  );

  const state: SaveState = error ? "error" : save.isPending ? "saving" : dirty ? "waiting" : "idle";
  return {
    pins,
    loaded: mine.data !== undefined,
    loadError: mine.isError,
    /** The saved items, for labels while the candidates load. */
    savedItems: mine.data?.items ?? [],
    full: pins.length >= SHOWCASE_MAX,
    has: (ref: ShowcaseRef) => pins.some((pin) => sameRef(pin, ref)),
    toggle: (ref: ShowcaseRef) => change((now) => togglePin(now, ref)),
    remove: (ref: ShowcaseRef) => change((now) => now.filter((pin) => !sameRef(pin, ref))),
    move: (index: number, delta: number) => change((now) => movePin(now, index, delta)),
    state,
    error,
  };
}

export type ShowcaseEditor = ReturnType<typeof useShowcaseEditor>;
