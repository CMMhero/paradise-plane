import { cardModel, DEFAULT_PROFILE_THEME } from "@plaza/contracts";
import { Window } from "happy-dom";
import type { ReactNode } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { FITTED, fitPhoto, heldInside, MAX_ZOOM, onPhoto, photoFileName, zoomAt } from "./photo-zoom";

const window = new Window({ url: "https://space.test/profile" });

/** The browser's history as far as Back needs it: happy-dom's own does not answer `back`. */
const entries: unknown[] = [];
let at = 0;
const history = {
  get state() {
    return entries[at];
  },
  pushState(state: unknown) {
    entries.splice(++at, Infinity, state);
  },
  back() {
    at = Math.max(0, at - 1);
    window.dispatchEvent(new window.PopStateEvent("popstate", { state: entries[at] as never }));
  },
};

beforeAll(() => {
  Object.defineProperty(window, "history", { value: history, configurable: true });
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    NodeFilter: window.NodeFilter,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(() => import("./profile-card").then(() => undefined), 60_000);
beforeEach(() => {
  entries.splice(0, Infinity, { idx: 0 }, { idx: 1 });
  at = 1;
});
afterAll(() => window.close());

async function render(ui: ReactNode) {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(ui));
  return {
    act,
    opener: () => host.querySelector<HTMLButtonElement>('button[aria-label="Enlarge photo of Louis Marco"]'),
    viewer: () => document.querySelector<HTMLElement>("[data-testid=photo-viewer]"),
    unmount: () => act(async () => root.unmount()),
  };
}

const header = async (avatarUrl: string | null, photoOpens = true) => {
  const { ProfileHeader } = await import("./profile-card");
  const card = cardModel({
    name: "Louis Marco",
    headline: "",
    bio: "",
    links: [],
    accent: "ungu",
    layout: "card",
    theme: DEFAULT_PROFILE_THEME,
    avatarUrl,
    blocks: [],
    showEmpty: true,
  });
  return <ProfileHeader card={card} photoOpens={photoOpens} />;
};
const PHOTO = "https://space.test/api/assets/v2/static/1/";
const escape = () => new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }) as never;

describe("the header photo", () => {
  test("is a labeled button that opens it large, with a new tab and a download", async () => {
    const page = await render(await header(PHOTO));
    const opener = page.opener()!;
    expect(opener.type).toBe("button");
    expect(opener.className).toContain("focus-visible:ring-3");
    expect(page.viewer()).toBeNull();
    await page.act(async () => opener.click());
    const viewer = page.viewer()!;
    expect(viewer.querySelector("[data-testid=photo-large]")!.getAttribute("src")).toBe(PHOTO);
    const tab = viewer.querySelector('a[aria-label="Open in new tab"]')!;
    expect([tab.getAttribute("href"), tab.getAttribute("target")]).toEqual([PHOTO, "_blank"]);
    for (const label of ["Zoom out", "Zoom in", "Download", "Close"])
      expect(viewer.querySelector(`button[aria-label="${label}"]`)).toBeTruthy();
    await page.act(async () => viewer.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
    expect(page.viewer()).toBeNull();
    await page.unmount();
  });

  test("no photo, or a card that does not open it: no button", async () => {
    for (const ui of [await header(null), await header(PHOTO, false)]) {
      const page = await render(ui);
      expect(page.opener()).toBeNull();
      await page.unmount();
    }
  });

  test("Escape closes only the photo: nothing under it hears the key", async () => {
    const page = await render(await header(PHOTO));
    await page.act(async () => page.opener()!.click());
    const under = vi.fn();
    document.addEventListener("keydown", under, { capture: true });
    await page.act(async () => void page.viewer()!.dispatchEvent(escape()));
    document.removeEventListener("keydown", under, { capture: true });
    expect(page.viewer()).toBeNull();
    expect(under).not.toHaveBeenCalled();
    await page.unmount();
  });

  test("Back closes it and stays on the page; closed another way, no dead entry is left", async () => {
    const page = await render(await header(PHOTO));
    const router = vi.fn();
    window.addEventListener("popstate", router);
    await page.act(async () => page.opener()!.click());
    expect(at).toBe(2);
    await page.act(async () => history.back());
    expect(page.viewer()).toBeNull();
    await new Promise((done) => setTimeout(done, 5));
    expect(at).toBe(1);

    await page.act(async () => page.opener()!.click());
    await page.act(async () => void page.viewer()!.dispatchEvent(escape()));
    await new Promise((done) => setTimeout(done, 5));
    expect(at).toBe(1);
    expect(router).not.toHaveBeenCalled();
    window.removeEventListener("popstate", router);
    await page.unmount();
  });

  test("over an open lobby panel, Back closes the photo first and the panel next", async () => {
    const { useBackCloses } = await import("../lobby/use-back-closes");
    const closePanel = vi.fn(() => true);
    const Room = ({ children }: { children: ReactNode }) => {
      useBackCloses(true, closePanel);
      return children;
    };
    const page = await render(<Room>{await header(PHOTO)}</Room>);
    expect(at).toBe(2);
    await page.act(async () => page.opener()!.click());
    // One entry for both.
    expect(at).toBe(2);
    await page.act(async () => history.back());
    expect(page.viewer()).toBeNull();
    expect(closePanel).not.toHaveBeenCalled();
    await new Promise((done) => setTimeout(done, 90));
    expect(at).toBe(2);
    // Closed with a key, the panel keeps its entry.
    await page.act(async () => page.opener()!.click());
    await page.act(async () => void page.viewer()!.dispatchEvent(escape()));
    await new Promise((done) => setTimeout(done, 5));
    expect(at).toBe(2);
    await page.act(async () => history.back());
    expect(closePanel).toHaveBeenCalledTimes(1);
    await page.unmount();
  });

  test("a dialog that opens together with the panel, and in StrictMode: closed with a button the panel stays", async () => {
    const { StrictMode, useState } = await import("react");
    const { useBackCloses, useBackLayer } = await import("../lobby/use-back-closes");
    const closePanel = vi.fn(() => true);
    const Guide = () => {
      const [open, setOpen] = useState(true);
      useBackLayer(open, () => setOpen(false));
      return open ? <button onClick={() => setOpen(false)}>Got it</button> : <i>closed</i>;
    };
    const Room = () => {
      useBackCloses(true, closePanel);
      return <Guide />;
    };
    const lobby = await render(<Room />);
    expect(at).toBe(2);
    await lobby.act(async () => document.querySelector("button")!.click());
    await new Promise((done) => setTimeout(done, 5));
    expect([at, closePanel.mock.calls.length]).toEqual([2, 0]);
    await lobby.unmount();

    entries.splice(0, Infinity, { idx: 0 }, { idx: 1 });
    at = 1;
    const page = await render(
      <StrictMode>
        <Guide />
      </StrictMode>,
    );
    expect(at).toBe(2);
    await page.act(async () => history.back());
    expect(document.querySelector("i")).not.toBeNull();
    expect(at).toBe(1);
    await page.unmount();
  });
});

describe("the zoom", () => {
  const stage = { width: 1000, height: 600 };

  test("a large photo fits whole, a small one is at most doubled", () => {
    expect(fitPhoto({ width: 2000, height: 3000 }, stage)).toEqual({ width: 400, height: 600 });
    expect(fitPhoto({ width: 96, height: 96 }, stage)).toEqual({ width: 192, height: 192 });
  });

  test("what is under the pointer stays there, and the zoom stops at both ends", () => {
    const point = { x: 120, y: -40 };
    const near = zoomAt(FITTED, 2, point);
    // The same spot of the photo, measured from its middle, before and after.
    expect([(point.x - near.x) / near.zoom, (point.y - near.y) / near.zoom]).toEqual([120, -40]);
    expect(zoomAt(FITTED, 99, point).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(near, 0.1, point).zoom).toBe(1);
  });

  test("it moves only as far as its own edges", () => {
    const fitted = { width: 600, height: 600 };
    expect(heldInside({ zoom: 1, x: 80, y: 80 }, fitted, stage)).toEqual(FITTED);
    expect(heldInside({ zoom: 2, x: 900, y: -900 }, fitted, stage)).toEqual({ zoom: 2, x: 100, y: -300 });
    expect(onPhoto(FITTED, fitted, { x: 299, y: 0 })).toBe(true);
    expect(onPhoto(FITTED, fitted, { x: 301, y: 0 })).toBe(false);
  });

  test("the saved file is named after the person and its kind", () => {
    expect(photoFileName("Louis Marco", "image/png")).toBe("louis-marco.png");
    expect(photoFileName("...", "")).toBe("photo.jpg");
  });
});
