import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://plaza.test/" });

/** An `Image` that settles on the outcome a test picks: Radix's Avatar loads the picture through one. */
let outcome: "load" | "error" = "load";
class FakeImage {
  private listeners = new Map<string, (event: unknown) => void>();
  complete = false;
  naturalWidth = 0;
  referrerPolicy = "";
  crossOrigin: string | null = null;
  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, listener);
  }
  removeEventListener(type: string) {
    this.listeners.delete(type);
  }
  set src(_value: string) {
    queueMicrotask(() => {
      this.complete = true;
      this.naturalWidth = outcome === "load" ? 64 : 0;
      this.listeners.get(outcome)?.({ currentTarget: this });
    });
  }
}

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "FocusEvent", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  Object.defineProperty(globalThis, "Image", { value: FakeImage, configurable: true });
  Object.defineProperty(window, "Image", { value: FakeImage, configurable: true });
});
afterAll(() => window.close());

async function mount(
  node: (m: {
    PersonAvatar: typeof import("./person-avatar").PersonAvatar;
    StatusDot: typeof import("./person-avatar").StatusDot;
  }) => import("react").ReactNode,
) {
  const [React, { createRoot }, mod] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./person-avatar"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node(mod)));
  await React.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return { host, unmount: () => React.act(async () => root.unmount()).then(() => host.remove()) };
}

test("no picture: the initials, never an image", async () => {
  const { host, unmount } = await mount(({ PersonAvatar }) => <PersonAvatar name="Rina Wulandari" url={null} />);
  expect(host.textContent).toBe("RW");
  expect(host.querySelector("img")).toBeNull();
  await unmount();
});

test("a picture that loads shows as an image, lazily", async () => {
  outcome = "load";
  const { host, unmount } = await mount(({ PersonAvatar }) => (
    <PersonAvatar name="Rina Wulandari" url="https://space.test/api/assets/a.png" />
  ));
  const img = host.querySelector("img");
  expect(img?.getAttribute("src")).toBe("https://space.test/api/assets/a.png");
  expect(img?.getAttribute("loading")).toBe("lazy");
  await unmount();
});

test("a picture that fails to load falls back to the initials, no broken image", async () => {
  outcome = "error";
  const { host, unmount } = await mount(({ PersonAvatar }) => (
    <PersonAvatar name="Budi Santoso" url="https://space.test/api/assets/gone.png" />
  ));
  expect(host.querySelector("img")).toBeNull();
  expect(host.textContent).toBe("BS");
  await unmount();
});

test("sizes: named and px, and the dot slot sits beside the face", async () => {
  const { host, unmount } = await mount(({ PersonAvatar, StatusDot }) => (
    <>
      <PersonAvatar name="A" url={null} size="lg" />
      <PersonAvatar name="B" url={null} size={52} dot={<StatusDot status="away" />} />
    </>
  ));
  const faces = [...host.querySelectorAll<HTMLElement>('[data-testid="person-avatar"]')];
  expect(faces.map((face) => face.style.width)).toEqual(["40px", "52px"]);
  expect(host.querySelector('[aria-label="Away"]')).not.toBeNull();
  expect(host.querySelector('[aria-label="Online"]')).toBeNull();
  await unmount();
});

test("no picture, or one that fails: the lobby character's head when the look is known, else initials", async () => {
  const { DEFAULT_AVATAR } = await import("@plaza/contracts");
  await import("../features/lobby/avatar-preview");
  outcome = "error";
  for (const url of [null, "https://space.test/gone.png"]) {
    const drawn = await mount(({ PersonAvatar }) => <PersonAvatar name="Ana Bee" url={url} look={DEFAULT_AVATAR} />);
    expect(drawn.host.querySelector("canvas")).not.toBeNull();
    await drawn.unmount();
    const plain = await mount(({ PersonAvatar }) => <PersonAvatar name="Ana Bee" url={url} />);
    expect(plain.host.querySelector("canvas")).toBeNull();
    expect(plain.host.textContent).toBe("AB");
    await plain.unmount();
  }
  outcome = "load";
  const picture = await mount(({ PersonAvatar }) => (
    <PersonAvatar name="Ana Bee" url="https://space.test/ana.png" look={DEFAULT_AVATAR} />
  ));
  expect(picture.host.querySelector("canvas")).toBeNull();
  expect(picture.host.querySelector("img")).not.toBeNull();
  await picture.unmount();
});
