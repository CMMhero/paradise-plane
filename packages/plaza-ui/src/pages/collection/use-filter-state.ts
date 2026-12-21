import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { browserStorage, hasAnyParam, readStored, writeStored } from "./filter-state";

export const SEARCH_DEBOUNCE_MS = 150;

export type FilterCodec<F extends { q: string }> = {
  defaults: F;
  keys: readonly string[];
  fromParams: (params: URLSearchParams) => F;
  toSearch: (filter: F, current: URLSearchParams) => URLSearchParams;
  fromStored: (value: unknown) => F;
  /** How many filters are on (drives the reset badge). */
  count: (filter: F) => number;
};

/**
 * One section's filter. `filter` is what the controls show (the search box updates per keystroke); `applied` is
 * what the lists use: the same, with the search text held back 150 ms. The start value is the shared link's query
 * when it has filter params, else the last choice stored for this section. Every applied change is written back to
 * the URL (replace, so Back is not flooded) and to localStorage.
 */
export function useFilterState<F extends { q: string }>(section: string, codec: FilterCodec<F>) {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<F>(() =>
    hasAnyParam(params, codec.keys)
      ? codec.fromParams(params)
      : codec.fromStored(readStored(browserStorage(), section)),
  );
  const [applied, setApplied] = useState<F>(filter);

  useEffect(() => {
    if (Object.is(filter, applied)) return;
    const delay = filter.q === applied.q ? 0 : SEARCH_DEBOUNCE_MS;
    const timer = setTimeout(() => setApplied(filter), delay);
    return () => clearTimeout(timer);
  }, [filter, applied]);

  const paramsRef = useRef(params);
  paramsRef.current = params;
  useEffect(() => {
    const isDefault = codec.count(applied) === 0;
    writeStored(browserStorage(), section, isDefault ? null : applied);
    const next = codec.toSearch(applied, paramsRef.current);
    if (next.toString() !== paramsRef.current.toString()) setParams(next, { replace: true });
    // `codec` is a module constant per section; `setParams` changes with the location, which is what we are writing.
  }, [applied, section]);

  const patch = useCallback((change: Partial<F>) => setFilter((current) => ({ ...current, ...change })), []);
  const reset = useCallback(() => {
    setFilter(codec.defaults);
    setApplied(codec.defaults);
  }, [codec.defaults]);

  return { filter, applied, patch, reset, pending: filter.q !== applied.q, active: codec.count(applied) };
}
