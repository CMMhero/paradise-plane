import { DEFAULT_AVATAR, type LobbyAvatar } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "FocusEvent", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function mount(node: (React: typeof import("react")) => import("react").ReactNode) {
  const [React, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node(React)));
  return { host, unmount: () => React.act(async () => root.unmount()).then(() => host.remove()) };
}

const SHAPES = ["circle", "cat", "bear", "bunny", "blob"] as const;
const look = (shape: (typeof SHAPES)[number], face: LobbyAvatar["face"]): LobbyAvatar => ({
  ...DEFAULT_AVATAR,
  shape,
  face,
});

test("an avatar swatch keeps its box in the ratio of its viewBox, whatever the size or look", async () => {
  const { AvatarSwatch } = await import("./avatar-swatch");
  const view = await mount(() => (
    <>
      {[16, 28, 36, 112].flatMap((size) =>
        SHAPES.map((shape) => (
          <AvatarSwatch key={`${size}-${shape}`} avatar={look(shape, "drawn")} initials="AB" size={size} />
        )),
      )}
      <AvatarSwatch avatar={look("circle", "photo")} initials="AB" photo="https://space.test/a.png" />
    </>
  ));
  const svgs = [...view.host.querySelectorAll("svg")];
  expect(svgs).toHaveLength(21);
  for (const svg of svgs) {
    const [, , vw, vh] = svg.getAttribute("viewBox")!.split(" ").map(Number);
    const ratio = vw! / vh!;
    const boxRatio = Number(svg.getAttribute("width")) / Number(svg.getAttribute("height"));
    const meet = (svg.getAttribute("preserveAspectRatio") ?? "xMidYMid meet").endsWith("meet");
    // Either the box matches the viewBox, or a square box meets it without stretching.
    expect(Math.abs(boxRatio - ratio) < 0.01 || (meet && boxRatio === 1)).toBe(true);
    expect(svg.getAttribute("class")).toContain("shrink-0");
  }
  // The swatch is square on both sides, so a size x size slot (person face, presence rows) fits it.
  expect(
    svgs.every((svg) => svg.getAttribute("viewBox")!.split(" ")[2] === svg.getAttribute("viewBox")!.split(" ")[3]),
  ).toBe(true);
  await view.unmount();
});

test("avatar images are square, cropped to cover and never shrunk by a flex row", async () => {
  const [{ ProfileFace }, { Thumb }, { AvatarThumb, AvatarPreview }] = await Promise.all([
    import("../profiles/profile-card"),
    import("../radio/thumb"),
    import("./avatar-preview"),
  ]);
  const view = await mount(() => (
    <>
      <ProfileFace name="Ana Budi" url="https://space.test/a.png" colour="#336699" size="lg" />
      <ProfileFace name="Ana Budi" url="https://space.test/a.png" colour="#336699" size="sm" ring />
      <Thumb url="https://space.test/cover.png" className="size-12" />
    </>
  ));
  const imgs = [...view.host.querySelectorAll("img")];
  expect(imgs).toHaveLength(3);
  for (const img of imgs) {
    const cls = img.getAttribute("class") ?? "";
    expect(cls).toMatch(/\bsize-\d+\b/);
    expect(cls).toContain("aspect-square");
    expect(cls).toContain("object-cover");
    expect(cls).toContain("shrink-0");
  }
  await view.unmount();

  const canvases = await mount(() => (
    <>
      <AvatarPreview avatar={DEFAULT_AVATAR} initials="AB" photo={null} size={112} />
      <AvatarThumb avatar={DEFAULT_AVATAR} initials="AB" photo={null} size={44} />
    </>
  ));
  for (const canvas of canvases.host.querySelectorAll("canvas")) {
    const style = (canvas as HTMLElement).style;
    expect(style.width).toBe(style.height);
    expect(canvas.getAttribute("class")).toContain("aspect-square");
    expect(canvas.getAttribute("class")).toContain("shrink-0");
  }
  await canvases.unmount();
});
