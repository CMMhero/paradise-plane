import {
  DEFAULT_AVATAR,
  LOBBY_ARRIVALS,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHAT_BUBBLES,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EARS,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_FACE_MASKS,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PET_COATS,
  LOBBY_PET_EXTRAS,
  LOBBY_PET_SIZES,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyAvatar,
  LobbyShape,
  randomLook,
  seededRandom,
  avatarUnlocksFor,
  lockedPicks,
  type AvatarUnlocks,
} from "@plaza/contracts";
import { Window } from "happy-dom";
import { HOVER_MS, LEAVE_MS } from "./hover-preview";
import { COLOR_NAMES } from "./avatar-parts";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

const saveAvatar = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const refreshMe = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("./use-lobby-session", () => ({ lobbySession: () => ({ saveAvatar, refreshMe }) }));

const putAutosave = vi.hoisted(() => vi.fn((_body: unknown) => Promise.resolve()));
const putEquip = vi.hoisted(() => vi.fn((body: object) => Promise.resolve(body)));
const createPreset = vi.hoisted(() => vi.fn((_body: unknown) => Promise.resolve({})));
const remote = vi.hoisted(() => ({
  me: {
    equipped: { border: "none", name_style: "plain", card_style: "plain", background: "plain", title: "none" },
    context: { level: 1, cards_owned: 0, trophy_place: null, season_rank: null, badges: [], seasons: [] },
    cosmetics: [],
    border: [],
    name_style: [],
    card_style: [],
    background: [],
    achievements: [],
  },
  presets: { presets: [], autosave: null } as { presets: unknown[]; autosave: unknown },
  role: "admin",
}));
vi.mock("../../lib/collection-api", async (original) => ({
  ...(await original<typeof import("../../lib/collection-api")>()),
  putAutosave,
  putEquip,
  createPreset,
  useCollectionMe: () => ({ data: remote.me }),
  usePresets: () => ({ data: remote.presets }),
}));
vi.mock("../../hooks/use-me", () => ({ useMe: () => ({ data: { role: remote.role, name: "Chris" } }) }));

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    HTMLInputElement: window.HTMLInputElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLButtonElement: window.HTMLButtonElement,
    KeyboardEvent: window.KeyboardEvent,
    SVGElement: window.SVGElement,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    DocumentFragment: window.DocumentFragment,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.assign(window, { matchMedia: () => ({ matches: false }) });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function render(avatar = DEFAULT_AVATAR, unlocks?: AvatarUnlocks, props: { onClose?: () => void } = {}) {
  const [{ act }, { createRoot }, { AvatarCustomiser }, { QueryClient, QueryClientProvider }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./avatar-customiser"),
    import("@tanstack/react-query"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <AvatarCustomiser avatar={avatar} photoUrl="https://space.test/me.png" unlocks={unlocks} {...props} />
      </QueryClientProvider>,
    ),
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
  /** Presses Save and lets the requests settle. */
  const flush = () =>
    act(async () => {
      buttonOf(host, "Save").click();
      await new Promise<void>((resolve) => setTimeout(resolve, 20));
    });
  return { host, openTab, choose, flush, unmount: () => act(async () => root.unmount()) };
}

const legends = (host: HTMLElement) => [...host.querySelectorAll("legend")].map((l) => l.textContent);
const buttonOf = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as unknown as HTMLButtonElement;
async function press(host: HTMLElement, text: string) {
  const { act } = await import("react");
  await act(async () => buttonOf(host, text).click());
}

test("every tab renders its choosers", async () => {
  const { host, openTab, unmount } = await render();
  const tabs = [...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
  expect(tabs).toEqual(["Looks", "Body", "Face", "Hair", "Clothes", "Wear", "Pet", "Talk", "Styles"]);
  const expected: Record<string, string[]> = {
    Looks: ["Your look before", "Saved looks (0/8)", "Outfits", "Recently used"],
    Body: ["Color", "Skin tone", "Head", "Ears"],
    Face: ["Eyes", "Eye color", "Eyebrows", "Nose", "Mouth", "Face extras", "Facial hair"],
    Hair: ["Style", "Hair color"],
    Clothes: ["Top", "Top color", "Pants", "Pants color", "Shoes", "Shoe color"],
    Wear: ["Hat", "Glasses", "Face mask", "Extra", "Aura"],
    Pet: ["Pet"],
    Talk: ["Chat bubble", "Arrive"],
    Styles: ["Preview", "Avatar border", "Name style", "Title", "Plaza theme"],
  };
  for (const [tab, want] of Object.entries(expected)) {
    await openTab(tab);
    expect(legends(host)).toEqual(want);
  }
  await unmount();
}, 60_000);

test("the Styles tab picks a Plaza theme for this browser only", async () => {
  const { currentLobbyTheme, setLobbyTheme } = await import("./lobby-theme");
  const { host, openTab, unmount } = await render();
  await openTab("Styles");
  const tile = (id: string) => host.querySelector(`[data-theme-id="${id}"]`) as unknown as HTMLButtonElement;
  expect(tile("classic").getAttribute("aria-pressed")).toBe("true");
  await press(host, "Sakura");
  expect(currentLobbyTheme()).toBe("sakura");
  expect(tile("sakura").getAttribute("aria-pressed")).toBe("true");
  expect(host.textContent).toContain("Matching profile background: Sakura");
  const { act } = await import("react");
  await act(async () => setLobbyTheme("classic"));
  await unmount();
}, 60_000);

test("the preview and the save bar stay outside the scrolling parts, in every category", async () => {
  const { host, openTab, unmount } = await render();
  for (const tab of ["Looks", "Clothes", "Pet", "Talk", "Styles"]) {
    await openTab(tab);
    const parts = host.querySelector("[data-look-parts]")!;
    expect(host.querySelectorAll("[data-look-stage]"), tab).toHaveLength(1);
    expect(parts.querySelector("[data-look-stage]"), tab).toBeNull();
    expect(parts.contains(buttonOf(host, "Save")), tab).toBe(false);
    expect(parts.querySelector('[role="tablist"]'), tab).toBeNull();
  }
  await unmount();
}, 60_000);

test("the lobby's settings are not part of the look", async () => {
  const { host, unmount } = await render();
  expect([...host.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).not.toContain("Settings");
  await unmount();
}, 60_000);

test("every face is drawn: no face type to pick, the parts are there at once; animal heads hide the ear picker", async () => {
  saveAvatar.mockClear();
  const { host, openTab, flush, unmount } = await render({ ...DEFAULT_AVATAR, shape: "cat" });
  await openTab("Face");
  expect(legends(host)).not.toContain("Face");
  expect(host.textContent).not.toContain("Initials");
  expect(legends(host)).toContain("Eyes");
  const mouth = [...host.querySelectorAll('input[name="lobby-mouth"]')].find(
    (input) => !(input as unknown as HTMLInputElement).checked && input.getAttribute("aria-disabled") !== "true",
  ) as unknown as HTMLInputElement;
  const { act } = await import("react");
  await act(async () => mouth.click());
  await flush();
  expect((saveAvatar.mock.lastCall as unknown as [LobbyAvatar])[0].face).toBe("drawn");
  await openTab("Body");
  expect(legends(host)).not.toContain("Ears");
  await unmount();
}, 60_000);

test("nothing is worn until Save, and the first save keeps the old look in the slot", async () => {
  saveAvatar.mockClear();
  putAutosave.mockClear();
  remote.role = "member";
  const order: string[] = [];
  putAutosave.mockImplementationOnce(() => (order.push("slot"), Promise.resolve()));
  saveAvatar.mockImplementationOnce(() => (order.push("look"), Promise.resolve()));
  const { host, openTab, choose, flush, unmount } = await render();
  expect(buttonOf(host, "Save").disabled).toBe(true);
  await openTab("Wear");
  await choose("Hat", "Crown");
  await choose("Glasses", "Shades");
  await choose("Hat", "Cap");
  expect(saveAvatar).not.toHaveBeenCalled();
  expect(host.querySelector('[role="status"]')!.textContent).toBe("Not saved yet.");
  await flush();
  expect(saveAvatar).toHaveBeenCalledTimes(1);
  expect(saveAvatar).toHaveBeenCalledWith({ ...DEFAULT_AVATAR, hat: "cap", glasses: "shades" });
  expect(putAutosave).toHaveBeenCalledTimes(1);
  expect(putAutosave).toHaveBeenCalledWith({
    look: DEFAULT_AVATAR,
    border: "none",
    name_style: "plain",
    card_style: "plain",
  });
  expect(order).toEqual(["slot", "look"]);
  expect(host.querySelector('[role="status"]')!.textContent).toContain("Saved");
  expect(buttonOf(host, "Save").disabled).toBe(true);

  // A second save in the same session does not touch the slot again.
  await choose("Hat", "Crown");
  await flush();
  expect(saveAvatar).toHaveBeenCalledTimes(2);
  expect(putAutosave).toHaveBeenCalledTimes(1);
  await unmount();
  expect(saveAvatar).toHaveBeenCalledTimes(2);
}, 60_000);

test("closing with changes has something to ask about; saving through the guard clears it", async () => {
  const { lookHasUnsavedChanges, saveLook } = await import("./look-guard");
  saveAvatar.mockClear();
  const { openTab, choose, unmount } = await render();
  expect(lookHasUnsavedChanges()).toBe(false);
  await openTab("Wear");
  await choose("Hat", "Cap");
  expect(lookHasUnsavedChanges()).toBe(true);
  const { act } = await import("react");
  await act(async () => expect(await saveLook()).toBe(true));
  expect(saveAvatar).toHaveBeenCalledTimes(1);
  expect(lookHasUnsavedChanges()).toBe(false);
  await choose("Hat", "Crown");
  await unmount();
  // Gone with its editor: nothing left to ask, and nothing sent behind your back.
  expect(lookHasUnsavedChanges()).toBe(false);
  expect(saveAvatar).toHaveBeenCalledTimes(1);
}, 60_000);

test("undo, redo, compare and cancel", async () => {
  const { host, openTab, choose, unmount } = await render();
  const named = (label: string) => host.querySelector(`button[aria-label="${label}"]`) as unknown as HTMLButtonElement;
  const worn = () => (tileOf(host, "Hat", "Cap").querySelector("input") as HTMLInputElement).checked;
  const { act } = await import("react");
  const tap = (label: string) => act(async () => named(label).click());
  await openTab("Wear");
  expect(named("Undo").disabled).toBe(true);
  expect(named("Compare with your saved look").disabled).toBe(true);
  await choose("Hat", "Cap");
  await tap("Undo");
  expect(worn()).toBe(false);
  await tap("Redo");
  expect(worn()).toBe(true);
  await tap("Compare with your saved look");
  expect(host.querySelector("[data-look-stage]")!.textContent).toContain("Your saved look");
  // Comparing only looks: the draft is still there.
  expect(worn()).toBe(true);
  await press(host, "Cancel");
  expect(worn()).toBe(false);
  expect(buttonOf(host, "Save").disabled).toBe(true);
  // Cancelled by mistake: undo has it.
  await tap("Undo");
  expect(worn()).toBe(true);
  await unmount();
}, 60_000);

test("full screen keeps the draft both ways", async () => {
  const { host, openTab, choose, unmount } = await render();
  await openTab("Wear");
  await choose("Hat", "Cap");
  await press(host, "Full screen");
  const studio = document.querySelector("[data-look-studio]") as unknown as HTMLElement;
  expect(studio.textContent).toContain("Look studio");
  expect((tileOf(studio, "Hat", "Cap").querySelector("input") as HTMLInputElement).checked).toBe(true);
  const { act } = await import("react");
  await act(async () =>
    (studio.querySelector('button[aria-label="Leave full screen"]') as unknown as HTMLElement).click(),
  );
  expect(document.querySelector("[data-look-studio]")).toBeNull();
  expect((tileOf(host, "Hat", "Cap").querySelector("input") as HTMLInputElement).checked).toBe(true);
  await unmount();
}, 60_000);

test("a refused save puts the last saved look back and says why", async () => {
  saveAvatar.mockClear();
  saveAvatar.mockImplementationOnce(() => Promise.reject(new Error("403")));
  const { host, openTab, choose, flush, unmount } = await render();
  await openTab("Wear");
  await choose("Hat", "Cap");
  await flush();
  expect(host.querySelector('[role="status"]')!.textContent).toContain("went back to your last saved look");
  expect(refreshMe).toHaveBeenCalled();
  expect(
    (tileOf(host, "Hat", "None").querySelector("input") as HTMLInputElement).checked ||
      (tileOf(host, "Hat", "No hat").querySelector("input") as HTMLInputElement).checked,
  ).toBe(true);
  await unmount();
}, 60_000);

test("Ctrl+Z steps back the last pick", async () => {
  const { host, openTab, choose, unmount } = await render();
  await openTab("Wear");
  await choose("Hat", "Cap");
  const { act } = await import("react");
  await act(async () => {
    host
      .querySelector("section")!
      .dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }) as unknown as Event,
      );
  });
  expect((host.querySelector('button[aria-label="Undo"]') as unknown as HTMLButtonElement).disabled).toBe(true);
  await unmount();
}, 60_000);

test("saving a preset past the limit shows the full message; a taken name shows its own", async () => {
  const { CollectionApiError } = await import("../../lib/collection-api");
  createPreset.mockClear();
  createPreset.mockImplementationOnce(() => Promise.reject(new CollectionApiError(409, "full", null)));
  createPreset.mockImplementationOnce(() => Promise.reject(new CollectionApiError(409, "name_taken", null)));
  remote.role = "member";
  const { host, openTab, unmount } = await render();
  await openTab("Looks");
  const input = host.querySelector('input[aria-label="Name for the new saved look"]') as unknown as HTMLInputElement;
  const { act } = await import("react");
  await act(async () => {
    // oxlint-disable-next-line typescript/unbound-method -- the prototype setter, called on the input, is how React sees a typed value
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, "Office");
    input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
  });
  await press(host, "Save look");
  expect(createPreset).toHaveBeenCalledWith(expect.objectContaining({ name: "Office", border: "none" }));
  expect(host.querySelector('[role="alert"]')!.textContent).toContain("8 saved looks");
  await press(host, "Save look");
  expect(host.querySelector('[role="alert"]')!.textContent).toContain("already have a saved look with that name");
  await unmount();
}, 60_000);

test("Plain look resets to the default avatar and Randomise makes a valid look", async () => {
  saveAvatar.mockClear();
  const { host, openTab, flush, unmount } = await render({ ...DEFAULT_AVATAR, hat: "crown" });
  await openTab("Looks");
  await press(host, "Plain look");
  await flush();
  expect(saveAvatar).toHaveBeenLastCalledWith(DEFAULT_AVATAR);
  await press(host, "Randomise");
  await flush();
  const [saved] = saveAvatar.mock.lastCall as unknown as [unknown];
  expect(LobbyAvatar.safeParse(saved).success).toBe(true);
  await unmount();
}, 60_000);

test("search finds parts across every tab by name", async () => {
  const { host, unmount } = await render({ ...DEFAULT_AVATAR, face: "drawn" });
  const input = host.querySelector('input[type="search"]') as unknown as HTMLInputElement;
  const { act } = await import("react");
  const type = async (text: string) =>
    act(async () => {
      // oxlint-disable-next-line typescript/unbound-method -- the prototype setter, called on the input, is how React sees a typed value
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, text);
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    });
  await type("hijab");
  expect(legends(host)).toEqual(["Hat"]);
  await type("bob");
  expect(legends(host)).toEqual(["Style"]);
  await type("zzzz");
  expect(host.textContent).toContain("Nothing matches");
  await unmount();
}, 60_000);

test("the old mask extra opens in the mask slot, saves nothing by itself, and comes off there", async () => {
  saveAvatar.mockClear();
  const { host, openTab, choose, flush, unmount } = await render({ ...DEFAULT_AVATAR, extra: "mask" });
  await openTab("Wear");
  expect(legends(host)).toEqual(["Hat", "Glasses", "Face mask", "Mask color", "Extra", "Aura"]);
  await flush();
  expect(saveAvatar).not.toHaveBeenCalled();
  await choose("Face mask", "None");
  await flush();
  expect(saveAvatar).toHaveBeenLastCalledWith(DEFAULT_AVATAR);
  await unmount();
}, 60_000);

test("every choice has a human label", async () => {
  const { PARTS, COLOR_NAMES, SKIN_NAMES, HAIR_COLOR_NAMES } = await import("./avatar-parts");
  const lists = {
    shape: LobbyShape.options,
    ears: LOBBY_EARS,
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
    chat_bubble: LOBBY_CHAT_BUBBLES,
    arrival: LOBBY_ARRIVALS,
    face_mask: LOBBY_FACE_MASKS,
    pet_coat: LOBBY_PET_COATS,
    pet_extra: LOBBY_PET_EXTRAS,
    pet_size: LOBBY_PET_SIZES,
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
    const look = randomLook(seededRandom(`t${i}`));
    expect(LobbyAvatar.parse(look)).toEqual(look);
  }
  expect(LobbyAvatar.safeParse(randomLook(Math.random)).success).toBe(true);
});

/** A level-1 account: 0 XP, no season, no badges. */
const LEVEL_ONE = avatarUnlocksFor(0, 1, {}, (code) => (code === "juara-harian" ? "Juara Harian" : code));

const tileOf = (host: HTMLElement, legend: string, label: string) => {
  const set = [...host.querySelectorAll("fieldset")].find((f) => f.querySelector("legend")?.textContent === legend)!;
  return [...set.querySelectorAll("label")].find((l) => l.textContent?.includes(label))!;
};

test("locked parts show a lock and their level, explain themselves and do not change the draft", async () => {
  saveAvatar.mockClear();
  const { host, openTab, flush, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
  expect(host.textContent).toContain("Level 1");
  await openTab("Wear");
  const crown = tileOf(host, "Hat", "Crown");
  expect(crown.hasAttribute("data-locked")).toBe(true);
  expect(crown.textContent).toContain("Lv 22");
  expect(crown.textContent).toContain("To unlock: Level 22, or achievement: Juara Harian, or 160 coins");
  const input = crown.querySelector("input")!;
  expect(input.getAttribute("aria-disabled")).toBe("true");
  expect(input.disabled).toBe(false);
  const { act } = await import("react");
  await act(async () => input.click());
  expect(buttonOf(host, "Save").disabled).toBe(true);
  expect(host.querySelector('[role="status"]')!.textContent).toBe(
    "Crown hat is locked. To unlock: Level 22, or achievement: Juara Harian, or 160 coins.",
  );
  const round = tileOf(host, "Glasses", "Round");
  expect(round.hasAttribute("data-locked")).toBe(false);
  await act(async () => round.querySelector("input")!.click());
  await flush();
  expect(saveAvatar).toHaveBeenLastCalledWith({ ...DEFAULT_AVATAR, glasses: "round" });
  await unmount();
}, 60_000);

test("any hair, eye and outfit hue is open from the start", async () => {
  const { host, openTab, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
  for (const [tab, label] of [
    ["Hair", "Hair color: custom hue"],
    ["Face", "Eye color: custom hue"],
    ["Clothes", "Top color: custom hue"],
  ] as const) {
    await openTab(tab);
    expect(host.textContent).not.toContain("Custom from level");
    const slider = [...host.querySelectorAll('[role="slider"]')].find((el) => el.getAttribute("aria-label") === label)!;
    expect(slider.closest("[data-disabled]")).toBeNull();
  }
  await unmount();
}, 60_000);

test("a locked part already worn is kept", async () => {
  const { host, openTab, unmount } = await render({ ...DEFAULT_AVATAR, hat: "crown" }, LEVEL_ONE);
  await openTab("Wear");
  const crown = tileOf(host, "Hat", "Crown");
  expect(crown.hasAttribute("data-locked")).toBe(false);
  expect(crown.textContent).toContain("Kept from before");
  expect(tileOf(host, "Hat", "Wizard").hasAttribute("data-locked")).toBe(true);
  await unmount();
}, 60_000);

test("Randomise picks only unlocked parts", async () => {
  saveAvatar.mockClear();
  const { host, openTab, flush, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
  await openTab("Looks");
  for (let i = 0; i < 12; i++) {
    saveAvatar.mockClear();
    await press(host, "Randomise");
    await flush();
    const [saved] = saveAvatar.mock.lastCall as unknown as [LobbyAvatar];
    expect(lockedPicks(saved, DEFAULT_AVATAR, { level: 1 })).toEqual([]);
  }
  await unmount();
}, 60_000);

test("presets apply clothes over the face, leaving out what is locked", async () => {
  const { applyPreset, LOOK_PRESETS, openFor } = await import("./avatar-looks");
  const me = { ...DEFAULT_AVATAR, face: "drawn" as const, hair: "bob" as const, skin: LOBBY_SKINS[3] };
  for (const preset of LOOK_PRESETS) {
    const all = applyPreset(me, preset, () => true);
    expect(LobbyAvatar.safeParse(all.look).success, preset.id).toBe(true);
    expect(all.look.hair).toBe("bob");
    expect(all.look.skin).toBe(LOBBY_SKINS[3]);
  }
  const grad = LOOK_PRESETS.find((p) => p.id === "graduate")!;
  const { look, skipped } = applyPreset(me, grad, openFor({ level: 1 }));
  // Suit (level 9), cap (12) and medal (18) stay shut at level 1; the trousers and shoes still apply.
  expect(skipped).toEqual(expect.arrayContaining(["outfit", "hat", "extra"]));
  expect(look.hat).toBe("none");
  expect(look.outfit).toBe("tee");
  expect(look.pants).toBe("trousers");
});

test("recently used keeps the newest eight, without repeats; hue maths round-trips", async () => {
  const { pushRecent, hueHex, hexHue } = await import("./avatar-customiser");
  let list: { field: "hat"; value: string }[] = [];
  for (const value of ["cap", "hijab", "cap", "a", "b", "c", "d", "e", "f", "g"])
    list = pushRecent(list, { field: "hat", value }) as typeof list;
  expect(list).toHaveLength(8);
  expect(list[0]!.value).toBe("g");
  expect(list.filter((r) => r.value === "cap")).toHaveLength(1);
  for (const hue of [0, 45, 120, 200, 300]) {
    const hex = hueHex(hue, 0.6, 0.5);
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(Math.abs(hexHue(hex) - hue)).toBeLessThanOrEqual(2);
  }
});

test("thumbnail keys only change with what the framing shows; the cache drops the oldest", async () => {
  const { thumbKey, Lru } = await import("./avatar-thumbs");
  const a = { ...DEFAULT_AVATAR, face: "drawn" as const };
  expect(thumbKey(a, "head", 44, 2)).toBe(thumbKey({ ...a, shoes: "boots" }, "head", 44, 2));
  expect(thumbKey(a, "head", 44, 2)).not.toBe(thumbKey({ ...a, hat: "cap" }, "head", 44, 2));
  expect(thumbKey(a, "portrait", 44, 2)).not.toBe(thumbKey({ ...a, outfit: "suit" }, "portrait", 44, 2));
  expect(thumbKey(a, "legs", 44, 2)).not.toBe(thumbKey({ ...a, shoes: "boots" }, "legs", 44, 2));
  const lru = new Lru<number>(2);
  lru.set("a", 1);
  lru.set("b", 2);
  lru.get("a");
  lru.set("c", 3);
  expect(lru.keys()).toEqual(["a", "c"]);
});

test("the unlock toast names what a level opened, once", async () => {
  const { unlockToastText } = await import("./unlock-toaster");
  expect(unlockToastText(1, 1)).toBeNull();
  expect(unlockToastText(5, 4)).toBeNull();
  expect(unlockToastText(21, 22)).toBe("Neon jacket outfit, Crown hat, Cloud steps shoes");
  expect(unlockToastText(1, 3)).toMatch(/ and \d+ more$/);
});

/** The mouse over an element, or off it, the way React hears it. */
async function pointer(target: Element, type: "pointerover" | "pointerout", pointerType = "mouse") {
  const { act } = await import("react");
  await act(async () => {
    const event = new window.MouseEvent(type, { bubbles: true }) as unknown as Event;
    Object.defineProperty(event, "pointerType", { value: pointerType });
    target.dispatchEvent(event);
  });
}
const wait = async (ms: number) => {
  const { act } = await import("react");
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
};
const note = (host: HTMLElement) => host.querySelector("[data-stage-note]")?.textContent ?? null;
const line = (host: HTMLElement) => host.querySelector('[role="status"]')!.textContent;

test("the mouse over a choice tries it on: no draft, no undo, no save; leaving brings the draft back", async () => {
  saveAvatar.mockClear();
  const { host, openTab, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
  const steps: [string, string, string][] = [
    ["Hair", "Style", "Bob"],
    ["Clothes", "Top", "Hoodie"],
    ["Body", "Color", COLOR_NAMES[LOBBY_COLORS[4]!]],
    ["Pet", "Pet", "Cat"],
    ["Wear", "Aura", "Ripples"],
    ["Talk", "Arrive", "Poof"],
  ];
  for (const [tab, legend, label] of steps) {
    await openTab(tab);
    const tile = tileOf(host, legend, label);
    await pointer(tile, "pointerover");
    await wait(HOVER_MS + 40);
    expect(note(host), label).toMatch(/^Preview/);
    expect(line(host), label).toContain(`Previewing ${label.split(" ")[0]}`);
    expect(buttonOf(host, "Save").disabled, label).toBe(true);
    expect((host.querySelector('[aria-label="Undo"]') as unknown as HTMLButtonElement).disabled).toBe(true);
    await pointer(tile, "pointerout");
    await wait(LEAVE_MS + 40);
    expect(note(host), label).toBeNull();
  }
  expect(saveAvatar).not.toHaveBeenCalled();
  await unmount();
}, 60_000);

test("from one tile to the next the draft never shows between; a quick pass shows nothing; a new tab clears it", async () => {
  const { host, openTab, unmount } = await render();
  await openTab("Hair");
  // The clock is ours, or a busy machine is over a tile longer than the test means to be.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const pass = async (ms: number) => (await import("react")).act(async () => vi.advanceTimersByTime(ms));
  const [bob, bun] = [tileOf(host, "Style", "Bob"), tileOf(host, "Style", "Bun")];
  await pointer(bob, "pointerover");
  await pointer(bob, "pointerout");
  await pointer(bun, "pointerover");
  // Still under way: nothing drawn yet for either.
  expect(note(host)).toBeNull();
  await pass(HOVER_MS + 40);
  expect(line(host)).toContain("Bun");
  await pointer(bun, "pointerout");
  await pointer(bob, "pointerover");
  expect(line(host)).toContain("Bun");
  await pass(HOVER_MS + 40);
  expect(line(host)).toContain("Bob");
  await openTab("Body");
  expect(note(host)).toBeNull();
  vi.useRealTimers();
  await unmount();
}, 60_000);

test("a click keeps exactly what the hover showed; a finger never previews; a locked one says so", async () => {
  const { host, openTab, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
  const { act } = await import("react");
  await openTab("Wear");
  const crown = tileOf(host, "Hat", "Crown");
  await pointer(crown, "pointerover", "touch");
  await wait(HOVER_MS + 40);
  expect(note(host)).toBeNull();
  await pointer(crown, "pointerover");
  await wait(HOVER_MS + 40);
  expect(note(host)).toBe("Preview, still locked");
  expect(line(host)).toContain("To unlock: Level 22");
  const hijab = tileOf(host, "Hat", "Hijab");
  await pointer(hijab, "pointerover");
  await wait(HOVER_MS + 40);
  expect(note(host)).toBe("Preview");
  await act(async () => hijab.querySelector("input")!.click());
  expect(note(host)).toBeNull();
  expect(hijab.querySelector("input")!.checked).toBe(true);
  expect(line(host)).toBe("Not saved yet.");
  await unmount();
}, 60_000);

test("a tile tells its name, rarity and how to get it; a finger reads it under the stage", async () => {
  const unlocks = {
    level: 4,
    xp: 10,
    next_level_xp: 20,
    locked: [
      {
        field: "hat",
        value: "crown",
        level: 22,
        seasons: [],
        badge: null,
        pack: null,
        price: 50,
        requirement: "Level 22, or 50 coins",
      },
    ],
  } as unknown as AvatarUnlocks;
  const { host, openTab, unmount } = await render(DEFAULT_AVATAR, unlocks);
  const { act } = await import("react");
  await openTab("Wear");
  const point = (el: Element, type: string, pointerType: string) =>
    act(async () => {
      const event = new window.MouseEvent(type, { bubbles: true });
      Object.defineProperty(event, "pointerType", { value: pointerType });
      el.dispatchEvent(event as unknown as Event);
    });
  const tip = () => document.querySelector("[data-item-tip]")?.textContent;
  await point(host.querySelector('[data-tip="hat:crown"]')!, "pointerover", "mouse");
  expect(tip()).toContain("Crown hat");
  expect(tip()).toContain("To unlock: Level 22, or 50 coins.");
  const cap = host.querySelector('[data-tip="hat:cap"]')!;
  await point(cap, "pointerover", "mouse");
  expect(tip()).toContain("Yours.");
  await point(cap, "pointerdown", "touch");
  expect(tip()).toBeUndefined();
  await act(async () => cap.querySelector("input")!.click());
  expect([...host.querySelectorAll('[role="status"]')].at(-1)!.textContent).toContain("Yours. Not saved yet.");
  await unmount();
}, 60_000);
