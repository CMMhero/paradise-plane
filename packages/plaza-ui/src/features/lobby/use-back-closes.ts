import { useEffect, useRef } from "react";

/** In `history.state` of the extra entry that lies on top while something is open. */
const MARK = "plazaLayer";

type History = Pick<globalThis.History, "state" | "pushState" | "back">;

const marked = (state: unknown) => typeof state === "object" && state !== null && MARK in state;

/**
 * The browser's (or phone's) Back button closes what is open in the lobby instead of leaving it. While something
 * is open an extra history entry for the same address lies on top; Back takes that one off and closes the top layer.
 * Closing any other way takes the entry off again, so Back never needs a second press.
 *
 * The entry keeps the router's own state and these steps are kept from the router, which has nothing to do for them.
 * Pure wiring around `history`, so the tests can drive it.
 */
export function backCloser(history: History, closeTop: () => boolean, path: () => string) {
  const home = path();
  let open = false;
  /** Our own `history.back()` is on its way. */
  let removing = false;
  const add = () => {
    if (!marked(history.state)) history.pushState({ ...(history.state as object | null), [MARK]: true }, "");
  };
  const remove = () => {
    removing = true;
    history.back();
  };
  return {
    /** Coming back to the page may land on an entry left on top by a link out of a panel: it goes. */
    start() {
      if (!open && marked(history.state)) remove();
    },
    set(next: boolean) {
      if (next === open) return;
      open = next;
      if (removing) return;
      if (open) add();
      // Not when a link took the page elsewhere: its entry is on top then.
      else if (marked(history.state)) remove();
    },
    /** A step through the history: true when it was ours and the router must not see it. */
    popped(state: unknown): boolean {
      // A longer jump (the button held down) to another page: the router's.
      if (path() !== home) {
        removing = false;
        return false;
      }
      if (removing) {
        removing = false;
        if (open) add();
        return true;
      }
      // Forward onto an entry that was closed by Back: the same page, nothing to do.
      if (marked(state)) return true;
      if (!open) return false;
      open = false;
      closeTop();
      return true;
    },
    /** After a step: something may still be open (the next layer, or a question about unsaved changes). */
    settle(stillOpen: boolean) {
      open = stillOpen;
      if (open && !removing) add();
    },
  };
}

/** See `backCloser`. `open` is whether Back should close something; the chat docked beside the room does not count. */
export function useBackCloses(open: boolean, closeTop: () => boolean): void {
  const latest = useRef({ open, closeTop });
  const closer = useRef<ReturnType<typeof backCloser> | null>(null);
  useEffect(() => {
    latest.current = { open, closeTop };
    closer.current?.set(open);
  });
  useEffect(() => {
    const mine = backCloser(
      window.history,
      () => latest.current.closeTop(),
      () => window.location.pathname,
    );
    closer.current = mine;
    mine.set(latest.current.open);
    const onPop = (event: PopStateEvent) => {
      if (!mine.popped(event.state)) return;
      event.stopImmediatePropagation();
      // The layer closes with the next render; look again after it.
      setTimeout(() => closer.current === mine && mine.settle(latest.current.open), 60);
    };
    window.addEventListener("popstate", onPop, { capture: true });
    mine.start();
    return () => {
      closer.current = null;
      window.removeEventListener("popstate", onPop, { capture: true });
    };
  }, []);
}
