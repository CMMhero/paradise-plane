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

/** Dialogs over a page or over the room that take Back first, newest last. */
const layers: (() => void)[] = [];
type Driver = { path: string; set: () => void; stop: () => void };
/** The lobby's own closer while the room shows: one entry serves its panels and every dialog over them. */
let room: Driver | null = null;
/** On any other page: the closer the open dialogs share. */
let page: Driver | null = null;

/** Runs a `backCloser` on the browser's history. Back closes the newest dialog alone, before what is under it. */
function drive(isOpen: () => boolean, closeUnder: () => boolean): Driver {
  const path = window.location.pathname;
  const mine = backCloser(
    window.history,
    () => {
      const top = layers.at(-1);
      if (!top) return closeUnder();
      top();
      return true;
    },
    () => window.location.pathname,
  );
  let running = true;
  const any = () => layers.length > 0 || isOpen();
  const onPop = (event: PopStateEvent) => {
    if (!mine.popped(event.state)) return;
    event.stopImmediatePropagation();
    // The layer closes with the next render; look again after it.
    setTimeout(() => running && mine.settle(any()), 60);
  };
  mine.set(any());
  window.addEventListener("popstate", onPop, { capture: true });
  mine.start();
  return {
    path,
    set: () => mine.set(any()),
    stop() {
      running = false;
      window.removeEventListener("popstate", onPop, { capture: true });
    },
  };
}

function stopPage() {
  page?.stop();
  page = null;
}

/** See `backCloser`. `open` is whether Back should close something; the chat docked beside the room does not count. */
export function useBackCloses(open: boolean, closeTop: () => boolean): void {
  const latest = useRef({ open, closeTop });
  const closer = useRef<Driver | null>(null);
  useEffect(() => {
    latest.current = { open, closeTop };
    closer.current?.set();
  });
  useEffect(() => {
    // A dialog that opened together with the room has its entry on top already: the room takes it over.
    stopPage();
    const mine = drive(
      () => latest.current.open,
      () => latest.current.closeTop(),
    );
    closer.current = mine;
    room = mine;
    return () => {
      closer.current = null;
      if (room === mine) room = null;
      mine.stop();
    };
  }, []);
}

/** Back closes this dialog, on any page and over the lobby's panels, for as long as it is open. */
export function useBackLayer(open: boolean, close: () => void): void {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const layer = () => latest.current();
    layers.push(layer);
    if (room) room.set();
    else if (page?.path === window.location.pathname) page.set();
    else {
      stopPage();
      page = drive(
        () => false,
        () => false,
      );
    }
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      room?.set();
      page?.set();
      const last = page;
      // Its own step back is still on the way.
      if (last) setTimeout(() => layers.length === 0 && page === last && stopPage(), 300);
    };
  }, [open]);
}
