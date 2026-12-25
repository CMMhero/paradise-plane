import { expect, test, vi } from "vite-plus/test";
import { backCloser } from "./use-back-closes";

/** A browser's history: entries with a state and an address, Back answering through `popped`. */
function browser(paths: string[]) {
  const entries: { path: string; state: unknown }[] = paths.map((path, idx) => ({ path, state: { idx } }));
  let at = entries.length - 1;
  let mine: ReturnType<typeof backCloser> | null = null;
  const router = vi.fn();
  const go = (to: number) => {
    at = Math.max(0, to);
    if (!mine?.popped(entries[at]!.state)) router(entries[at]!.path);
  };
  const history = {
    get state() {
      return entries[at]!.state;
    },
    pushState: (state: unknown) => {
      entries.splice(at + 1, Infinity, { path: entries[at]!.path, state });
      at++;
    },
    back: () => go(at - 1),
  };
  return {
    router,
    entries,
    back: () => go(at - 1),
    jump: (steps: number) => go(at - steps),
    forward: () => go(at + 1),
    link: (path: string) => {
      entries.splice(at + 1, Infinity, { path, state: { idx: 9 } });
      at++;
    },
    here: () => at,
    open: (closeTop: () => boolean) => (mine = backCloser(history, closeTop, () => entries[at]!.path)),
  };
}

test("Back closes the panel and stays; the next Back leaves", () => {
  const b = browser(["/home", "/lobby"]);
  const close = vi.fn(() => true);
  const mine = b.open(close);
  mine.set(true);
  b.back();
  mine.settle(false);
  expect(close).toHaveBeenCalledTimes(1);
  expect(b.router).not.toHaveBeenCalled();
  b.back();
  expect(b.router).toHaveBeenCalledExactlyOnceWith("/home");
});

test("closed with its own button, one Back is enough to leave", () => {
  const b = browser(["/home", "/lobby"]);
  const mine = b.open(() => true);
  mine.set(true);
  mine.set(false);
  expect(b.here()).toBe(1);
  b.back();
  expect(b.router).toHaveBeenCalledExactlyOnceWith("/home");
});

test("two layers, or a question about unsaved changes: one Back each", () => {
  const b = browser(["/home", "/lobby"]);
  const close = vi.fn(() => true);
  const mine = b.open(close);
  mine.set(true);
  b.back();
  mine.settle(true);
  b.back();
  mine.settle(false);
  expect(close).toHaveBeenCalledTimes(2);
  expect(b.router).not.toHaveBeenCalled();
});

test("opened and closed many times leaves no pile of entries, and Forward does nothing", () => {
  const b = browser(["/home", "/lobby"]);
  const mine = b.open(() => true);
  for (let i = 0; i < 5; i++) {
    mine.set(true);
    mine.set(false);
  }
  expect(b.entries.length).toBeLessThanOrEqual(3);
  b.forward();
  expect(b.router).not.toHaveBeenCalled();
});

test("a link out of a panel, then back to the lobby: no dead press is left", () => {
  const b = browser(["/home", "/lobby"]);
  b.open(() => true).set(true);
  b.link("/collection");
  b.back();
  // The lobby mounts again on the entry that lay on top.
  b.open(() => true).start();
  expect(b.here()).toBe(1);
  b.router.mockClear();
  b.back();
  expect(b.router).toHaveBeenCalledExactlyOnceWith("/home");
});

test("a longer jump back goes where the person asked", () => {
  const b = browser(["/home", "/lobby"]);
  const close = vi.fn(() => true);
  b.open(close).set(true);
  b.jump(2);
  expect(b.router).toHaveBeenCalledExactlyOnceWith("/home");
  expect(close).not.toHaveBeenCalled();
});
