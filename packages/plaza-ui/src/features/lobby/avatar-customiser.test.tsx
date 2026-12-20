import {
  DEFAULT_AVATAR,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyAvatar,
  LobbyShape,
  randomLook,
  seededRandom,
} from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

const saveAvatar = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("./use-lobby-session", () => ({ lobbySession: () => ({ saveAvatar }) }));

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.assign(window, { matchMedia: () => ({ matches: false }) });
  for (const name of ["navigator", "Event", "MouseEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function render(avatar = DEFAULT_AVATAR) {
  const [{ act }, { createRoot }, { AvatarCustomiser }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./avatar-customiser"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(<AvatarCustomiser avatar={avatar} initials="CM" photoUrl="https://space.test/me.png" />),
  );
  const openTab = async (name: string) => {
    const tab = [...host.querySelectorAll('[role="tab"]')].find((el) => el.textContent === name)!;
    await act(async () => {
      tab.dispatchEvent(new window.MouseEvent("mousedown", { button: 0, bubbles: true }) as unknown as Event);
    });
  };
  /** Click the radio whose label reads `label` inside the fieldset named by `legend`. */
  const choose = async (legend: string, label: string) => {
    const set = [...host.querySelectorAll("fieldset")].find((f) => f.querySelector("legend")?.textContent === legend)!;
    const input = [...set.querySelectorAll("label")]
      .find((l) => l.textContent?.trim() === label)!
      .querySelector("input") as HTMLInputElement;
    await act(async () => input.click());
  };
  const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 450)));
  return { host, openTab, choose, flush, unmount: () => act(() => root.unmount()) };
}

const legends = (host: HTMLElement) => [...host.querySelectorAll("legend")].map((l) => l.textContent);

test("every tab renders its choosers", async () => {
  const { host, openTab, unmount } = await render();
  const tabs = [...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
  expect(tabs).toEqual(["Body", "Face", "Hair", "Outfit", "Wear", "Pet"]);
  const expected: Record<string, string[]> = {
    Body: ["Colour", "Skin tone", "Head"],
    Face: ["Face"],
    Hair: ["Style", "Hair colour"],
    Outfit: ["Style", "Outfit colour", "Pants", "Pants colour", "Shoes", "Shoe colour"],
    Wear: ["Hat", "Glasses", "Extra"],
    Pet: ["Pet", "Aura"],
  };
  for (const [tab, want] of Object.entries(expected)) {
    await openTab(tab);
    expect(legends(host)).toEqual(want);
  }
  await unmount();
}, 60_000);

test("the drawn face shows its part choosers, other faces do not", async () => {
  const drawn = await render({ ...DEFAULT_AVATAR, face: "drawn" });
  await drawn.openTab("Face");
  expect(legends(drawn.host)).toEqual(["Face", "Eyes", "Eyebrows", "Nose", "Mouth", "Cheeks", "Facial hair"]);
  await drawn.unmount();
  const plain = await render();
  await plain.openTab("Face");
  expect(legends(plain.host)).toEqual(["Face"]);
  await plain.unmount();
}, 60_000);

test("a pick saves once after the debounce, with that field changed", async () => {
  saveAvatar.mockClear();
  const { openTab, choose, flush, unmount } = await render();
  await openTab("Wear");
  await choose("Hat", "Crown");
  await choose("Glasses", "Shades");
  expect(saveAvatar).not.toHaveBeenCalled();
  await flush();
  expect(saveAvatar).toHaveBeenCalledTimes(1);
  expect(saveAvatar).toHaveBeenCalledWith({ ...DEFAULT_AVATAR, hat: "crown", glasses: "shades" });

  saveAvatar.mockClear();
  await openTab("Outfit");
  await choose("Pants", "Jeans");
  await choose("Pants colour", "Style default");
  await choose("Shoe colour", "Coral");
  await flush();
  expect(saveAvatar).toHaveBeenLastCalledWith(
    expect.objectContaining({ hat: "crown", pants: "jeans", pants_color: null, shoes_color: "#e5533d" }),
  );

  saveAvatar.mockClear();
  await openTab("Body");
  await choose("Skin tone", "Warm");
  await flush();
  expect(saveAvatar).toHaveBeenLastCalledWith(expect.objectContaining({ skin: "#e8b88a" }));
  await unmount();
}, 60_000);

test("Plain look resets to the default avatar and Randomise saves a valid look", async () => {
  saveAvatar.mockClear();
  const { host, flush, unmount } = await render({ ...DEFAULT_AVATAR, hat: "crown" });
  const button = (text: string) =>
    [...host.querySelectorAll("button")].find((b) => b.textContent === text) as unknown as HTMLButtonElement;
  const { act } = await import("react");
  await act(async () => button("Plain look").click());
  await flush();
  expect(saveAvatar).toHaveBeenLastCalledWith(DEFAULT_AVATAR);
  await act(async () => button("Randomise").click());
  await flush();
  const [saved] = saveAvatar.mock.lastCall as unknown as [unknown];
  expect(LobbyAvatar.safeParse(saved).success).toBe(true);
  await unmount();
}, 60_000);

test("every choice has a human label", async () => {
  const { PARTS, COLOR_NAMES, SKIN_NAMES, HAIR_COLOR_NAMES } = await import("./avatar-parts");
  const lists = {
    shape: LobbyShape.options,
    hair: LOBBY_HAIR_STYLES,
    eyes: LOBBY_EYES,
    brows: LOBBY_BROWS,
    nose: LOBBY_NOSES,
    mouth: LOBBY_MOUTHS,
    cheeks: LOBBY_CHEEKS,
    beard: LOBBY_BEARDS,
    outfit: LOBBY_OUTFITS,
    pants: LOBBY_PANTS,
    shoes: LOBBY_SHOES,
    hat: LOBBY_HATS,
    glasses: LOBBY_GLASSES,
    extra: LOBBY_EXTRAS,
    pet: LOBBY_PETS,
    aura: LOBBY_AURAS,
  } as const;
  expect(Object.keys(PARTS).sort()).toEqual(Object.keys(lists).sort());
  for (const [field, values] of Object.entries(lists)) {
    const labels = PARTS[field as keyof typeof PARTS] as Record<string, string>;
    expect(Object.keys(labels).sort(), field).toEqual([...values].sort());
    for (const label of Object.values(labels)) expect(label.trim()).not.toBe("");
  }
  for (const [names, values] of [
    [COLOR_NAMES, LOBBY_COLORS],
    [SKIN_NAMES, LOBBY_SKINS],
    [HAIR_COLOR_NAMES, LOBBY_HAIR_COLORS],
  ] as const) {
    expect(Object.keys(names).sort()).toEqual([...values].sort());
    expect(new Set(Object.values(names)).size).toBe(values.length);
  }
});

test("randomLook is always accepted by the avatar schema", () => {
  for (let i = 0; i < 300; i++) {
    const photo = i % 2 === 0;
    const look = randomLook(seededRandom(`t${i}`), photo);
    expect(LobbyAvatar.parse(look)).toEqual(look);
    if (!photo) expect(look.face).not.toBe("photo");
  }
  expect(LobbyAvatar.safeParse(randomLook(Math.random, true)).success).toBe(true);
});
