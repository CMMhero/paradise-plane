import { useEffect, useRef, useState } from "react";

/**
 * Which of a board's results is being shown right now, or null when all lie still. The results of `day` that were
 * there from the start (a reload) are old news; each one more is revealed for `ms`, then `onSettled` runs. Until then the
 * page holds back whatever would give the result away.
 */
export function useReveal(
  day: string | undefined,
  count: number,
  ms: number,
  onSettled: (index: number) => void,
): number | null {
  const [shown, setShown] = useState<{ day: string; count: number } | null>(null);
  if (day !== undefined && shown?.day !== day) setShown({ day, count });
  const revealing = day !== undefined && shown?.day === day && count > shown.count ? count - 1 : null;

  const settled = useRef(onSettled);
  useEffect(() => {
    settled.current = onSettled;
  });
  useEffect(() => {
    if (revealing === null || day === undefined) return;
    const timer = setTimeout(() => {
      setShown({ day, count: revealing + 1 });
      settled.current(revealing);
    }, ms);
    return () => clearTimeout(timer);
  }, [revealing, day, ms]);
  return revealing;
}
