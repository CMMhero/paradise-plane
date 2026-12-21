import {
  DEFAULT_AVATAR,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EARS,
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
  avatarUnlocksFor,
  lockedPicks,
  type AvatarUnlocks,
} from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

const saveAvatar = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const refreshMe = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("./use-lobby-session", () => ({ lobbySession: () => ({ saveAvatar, refreshMe }) }));

const putAutosave = vi.hoisted(() => vi.fn((_body: unknown) => Promise.resolve()));
const putEquip = vi.hoisted(() => vi.fn((body: object) => Promise.resolve(body)));
const createPreset = vi.hoisted(() => vi.fn((_body: unknown) => Promise.resolve({})));
const remote = vi.hoisted(() => ({
  me: {
    equipped: { border: "none", name_style: "plain", card_style: "plain", background: "plain" },
    context: { level: 1, cards_owned: 0, trophy_place: null, season_rank: null, badges: [], seasons: [] },
    border: [],
    name_style: [],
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
    HTMLInputElement: window.HTMLInputElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLButtonElement: window.HTMLButtonElement,
    KeyboardEvent: window.KeyboardEvent,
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
  for (const name of ["navigator", "Event", "MouseEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function render(avatar = DEFAULT_AVATAR, unlocks?: AvatarUnlocks) {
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
        <AvatarCustomiser avatar={avatar} initials="CM" photoUrl="https://space.test/me.png" unlocks={unlocks} />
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
  const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 750)));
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
  expect(tabs).toEqual(["Looks", "Body", "Face", "Hair", "Clothes", "Wear", "Pet & aura", "Styles"]);
  const expected: Record<string, string[]> = {
    Looks: ["Autosaved last look", "Saved looks (0/8)", "Outfits", "Recently used"],
    Body: ["Colour", "Skin tone", "Head", "Ears"],
    Face: ["Face"],
    Hair: ["Style", "Hair colour"],
    Clothes: ["Top", "Top colour", "Pants", "Pants colour", "Shoes", "Shoe colour"],
    Wear: ["Hat", "Glasses", "Extra"],
    "Pet & aura": ["Pet", "Aura"],
    Styles: ["Preview", "Avatar border", "Name style"],
  };
  for (const [tab, want] of Object.entries(expected)) {
    await openTab(tab);
    expect(legends(host)).toEqual(want);
  }
  await unmount();
}, 60_000);

test("all eight tabs sit in one wrapping grid, never a scroller that hides the last ones", async () => {
  const { host, openTab, unmount } = await render();
  const list = host.querySelector('[role="tablist"]')!;
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  expect(tabs).toHaveLength(8);
  expect(list.className).toMatch(/\bgrid\b/);
  expect(list.className).toMatch(/\bgrid-cols-4\b/);
  expect(list.className).not.toMatch(/overflow-x-auto/);
  await openTab("Pet & aura");
  expect(tabs[6]!.getAttribute("aria-selected")).toBe("true");
  await unmount();
}, 60_000);

test("the drawn face shows its part choosers, other faces do not; animal heads hide the ear picker", async () => {
  const drawn = await render({ ...DEFAULT_AVATAR, face: "drawn" });
  await drawn.openTab("Face");
  expect(legends(drawn.host)).toEqual([
    "Face",
    "Eyes",
    "Eye colour",
    "Eyebrows",
    "Nose",
    "Mouth",
    "Face extras",
    "Facial hair",
  ]);
  await drawn.unmount();
  const plain = await render({ ...DEFAULT_AVATAR, shape: "cat" });
  await plain.openTab("Face");
  expect(legends(plain.host)).toEqual(["Face"]);
  await plain.openTab("Body");
  expect(legends(plain.host)).not.toContain("Ears");
  await plain.unmount();
}, 60_000);

test("rapid picks send one PUT after the pause, and the first save keeps the old look in the autosave slot", async () => {
  saveAvatar.mockClear();
  putAutosave.mockClear();
  remote.role = "member";
  const order: string[] = [];
  putAutosave.mockImplementationOnce(() => (order.push("slot"), Promise.resolve()));
  saveAvatar.mockImplementationOnce(() => (order.push("look"), Promise.resolve()));
  const { host, openTab, choose, flush, unmount } = await render();
  await openTab("Wear");
  await choose("Hat", "Crown");
  await choose("Glasses", "Shades");
  await choose("Hat", "Cap");
  expect(saveAvatar).not.toHaveBeenCalled();
  expect(host.querySelector('[role="status"]')!.textContent).toBe("Saving…");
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
  expect(host.querySelector('[role="status"]')!.textContent).toBe("Saved");

  // A second round in the same session does not touch the slot again.
  await choose("Hat", "Crown");
  await flush();
  expect(saveAvatar).toHaveBeenCalledTimes(2);
  expect(putAutosave).toHaveBeenCalledTimes(1);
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
  expect(buttonOf(host, "Step back").disabled).toBe(true);
  await unmount();
}, 60_000);

test("the admin simulation previews anything and sends nothing", async () => {
  const { simStore } = await import("../../lib/collection-sim");
  saveAvatar.mockClear();
  putAutosave.mockClear();
  putEquip.mockClear();
  createPreset.mockClear();
  remote.role = "admin";
  simStore.setActive(true);
  const { host, openTab, choose, flush, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
  expect(host.textContent).toContain("Simulation, nothing is saved");
  await openTab("Wear");
  // Crown is locked at level 1, but the simulation opens everything.
  expect(tileOf(host, "Hat", "Crown").hasAttribute("data-locked")).toBe(false);
  await choose("Hat", "Crown");
  expect((tileOf(host, "Hat", "Crown").querySelector("input") as HTMLInputElement).checked).toBe(true);
  await openTab("Styles");
  const gold = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Titanium ring"))!;
  const { act } = await import("react");
  await act(async () => (gold as unknown as HTMLButtonElement).click());
  await flush();
  await unmount();
  expect(saveAvatar).not.toHaveBeenCalled();
  expect(putAutosave).not.toHaveBeenCalled();
  expect(putEquip).not.toHaveBeenCalled();
  expect(createPreset).not.toHaveBeenCalled();
  simStore.reset();
  remote.role = "member";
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
  const { host, flush, unmount } = await render({ ...DEFAULT_AVATAR, hat: "crown" });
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
  expect(crown.textContent).toContain("Unlocks at level 22, or with the Juara Harian badge");
  const input = crown.querySelector("input")!;
  expect(input.getAttribute("aria-disabled")).toBe("true");
  expect(input.disabled).toBe(false);
  const { act } = await import("react");
  await act(async () => input.click());
  await flush();
  expect(saveAvatar).not.toHaveBeenCalled();
  expect(host.querySelector('[role="status"]')!.textContent).toBe(
    "Crown hat is locked. Unlocks at level 22, or with the Juara Harian badge.",
  );
  const round = tileOf(host, "Glasses", "Round");
  expect(round.hasAttribute("data-locked")).toBe(false);
  await act(async () => round.querySelector("input")!.click());
  await flush();
  expect(saveAvatar).toHaveBeenLastCalledWith({ ...DEFAULT_AVATAR, glasses: "round" });
  await unmount();
}, 60_000);

test("a custom hair hue is shut below level 7; outfit hues are open", async () => {
  const { host, openTab, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
  await openTab("Hair");
  expect(host.textContent).toContain("Custom from level 7");
  const sliders = [...host.querySelectorAll('[role="slider"]')];
  expect(sliders[0]!.getAttribute("aria-label")).toBe("Hair colour: custom hue");
  expect(sliders[0]!.closest("[data-disabled]")).not.toBeNull();
  await openTab("Clothes");
  expect(host.textContent).not.toContain("Custom from level");
  await unmount();
}, 60_000);

test("a locked part already worn is kept, and Show unlocked only hides the rest", async () => {
  const { host, openTab, unmount } = await render({ ...DEFAULT_AVATAR, hat: "crown" }, LEVEL_ONE);
  await openTab("Wear");
  const crown = tileOf(host, "Hat", "Crown");
  expect(crown.hasAttribute("data-locked")).toBe(false);
  expect(crown.textContent).toContain("Kept from before");
  expect(tileOf(host, "Hat", "Wizard").hasAttribute("data-locked")).toBe(true);
  const toggle = [...host.querySelectorAll('[role="switch"]')][0] as unknown as HTMLButtonElement;
  const { act } = await import("react");
  await act(async () => toggle.click());
  const hats = [...tileOf(host, "Hat", "Crown").parentElement!.querySelectorAll("label")].map((l) =>
    l.textContent?.trim(),
  );
  expect(hats.some((text) => text?.startsWith("Wizard"))).toBe(false);
  expect(hats.some((text) => text?.startsWith("Crown"))).toBe(true);
  await unmount();
}, 60_000);

test("Randomise picks only unlocked parts", async () => {
  saveAvatar.mockClear();
  const { host, flush, unmount } = await render(DEFAULT_AVATAR, LEVEL_ONE);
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
  for (const value of ["cap", "beanie", "cap", "a", "b", "c", "d", "e", "f", "g"])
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
  expect(thumbKey(a, "head", 44, 2, "CM", null)).toBe(thumbKey({ ...a, shoes: "boots" }, "head", 44, 2, "CM", null));
  expect(thumbKey(a, "head", 44, 2, "CM", null)).not.toBe(thumbKey({ ...a, hat: "cap" }, "head", 44, 2, "CM", null));
  expect(thumbKey(a, "legs", 44, 2, "CM", null)).not.toBe(
    thumbKey({ ...a, shoes: "boots" }, "legs", 44, 2, "CM", null),
  );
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
  expect(unlockToastText(21, 22)).toBe("Crown hat");
  expect(unlockToastText(1, 3)).toMatch(/ and \d+ more$/);
});
