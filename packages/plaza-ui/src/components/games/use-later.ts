import { useCallback, useEffect, useRef } from "react";

/** `setTimeout` that never outlives the page: what still waits is dropped when the component leaves. */
export function useLater(): (run: () => void, ms: number) => void {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.splice(0).forEach(clearTimeout), []);
  return useCallback((run, ms) => void timers.current.push(setTimeout(run, ms)), []);
}
