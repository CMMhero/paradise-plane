import { useQuery } from "@tanstack/react-query";
import { Toast } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { fetchXpMe, freshXp, newestWritten } from "../lib/xp";

const STORED = "plaza.xp-toast-since";

type Shown = { id: number; xp: number; label: string };

const read = (): string | null => {
  try {
    return localStorage.getItem(STORED);
  } catch {
    return null;
  }
};
const write = (value: string) => {
  try {
    localStorage.setItem(STORED, value);
  } catch {
    /* private mode: the toast still shows once per page load */
  }
};

/**
 * "+N XP" toast when the viewer earns XP. It shares the `["xp", "me"]` query (polled every minute and
 * on focus) and shows rows written since the last one it announced. The first look only sets that
 * mark, so opening Plaza never replays old XP. Backfilled rows (`reason.backfill`) never toast.
 * Mount once at the root of Plaza.
 */
export function XpToaster() {
  const query = useQuery({
    queryKey: ["xp", "me"],
    queryFn: fetchXpMe,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const [queue, setQueue] = useState<Shown[]>([]);
  const since = useRef<string | null | undefined>(undefined);
  const counter = useRef(0);

  useEffect(() => {
    const recent = query.data?.recent;
    if (!recent) return;
    if (since.current === undefined) since.current = read();
    const mark = since.current;
    since.current = newestWritten(recent, mark ?? new Date().toISOString());
    write(since.current);
    if (mark === null) return;
    const fresh = freshXp(recent, mark);
    if (!fresh) return;
    const label = fresh.first.reason.issue_name;
    counter.current += 1;
    const shown = { id: counter.current, xp: fresh.xp, label };
    setQueue((current) => [...current, shown]);
  }, [query.data]);

  return (
    <Toast.Provider swipeDirection="right" duration={6000}>
      {queue.map((item) => (
        <Toast.Root
          key={item.id}
          onOpenChange={(open) => {
            if (!open) setQueue((current) => current.filter((other) => other.id !== item.id));
          }}
          className="flex items-center gap-3 rounded-xl bg-surface-1 p-4 text-primary shadow-overlay-100"
        >
          <div className="flex flex-col gap-0.5">
            <Toast.Title className="text-14 font-semibold text-accent-primary tabular-nums">+{item.xp} XP</Toast.Title>
            <Toast.Description className="max-w-64 truncate text-14 text-secondary">{item.label}</Toast.Description>
          </div>
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed right-0 bottom-24 z-50 flex w-full max-w-sm flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none" />
    </Toast.Provider>
  );
}
