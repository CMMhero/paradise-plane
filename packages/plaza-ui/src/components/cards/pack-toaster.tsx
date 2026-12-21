import { Toast } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useCardsMe } from "../../lib/cards-api";
import { usePlazaLocation } from "../../plaza-context";
import { Button } from "../ui/button";

const STORED = "plaza.cards-packs-seen";

const read = (): number | null => {
  try {
    const value = localStorage.getItem(STORED);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
};
const write = (count: number) => {
  try {
    localStorage.setItem(STORED, String(count));
  } catch {
    /* private mode: the toast still shows once per page load */
  }
};

/** Whether the pack count went up since the last look. The first look (`seen === null`) only sets the mark. */
export const gainedPacks = (seen: number | null, now: number) => seen !== null && Number.isFinite(seen) && now > seen;

/**
 * "Level up! You got a pack" when the viewer's unopened packs grow. It shares the `["cards","me"]`
 * query (polled every minute and on focus). The mark follows the count down as well, so opening
 * packs never makes the next gain look smaller. Mount once at the root of Plaza.
 */
export function PackToaster() {
  const { href } = usePlazaLocation();
  const me = useCardsMe();
  const seen = useRef<number | null>(read());
  const [open, setOpen] = useState(false);

  const count = me.data?.packs.length;
  useEffect(() => {
    if (count === undefined) return;
    const gained = gainedPacks(seen.current, count);
    seen.current = count;
    write(count);
    if (gained) setOpen(true);
  }, [count]);

  return (
    <Toast.Provider swipeDirection="right" duration={10_000}>
      <Toast.Root
        open={open}
        onOpenChange={setOpen}
        className="flex items-center gap-3 rounded-xl bg-surface-1 p-4 text-primary shadow-overlay-100"
      >
        <div className="flex flex-col gap-0.5">
          <Toast.Title className="text-14 font-semibold text-accent-primary">Level up! You got a pack</Toast.Title>
          <Toast.Description className="text-14 text-secondary">
            {count === 1 ? "1 pack is waiting." : `${count ?? 0} packs are waiting.`}
          </Toast.Description>
        </div>
        <Toast.Action altText="Open the pack" asChild>
          <Button asChild size="sm">
            <Link to={href("/collection/open")} onClick={() => setOpen(false)}>
              Open it
            </Link>
          </Button>
        </Toast.Action>
      </Toast.Root>
      <Toast.Viewport className="fixed right-0 bottom-40 z-50 flex w-full max-w-sm flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none" />
    </Toast.Provider>
  );
}
