import {
  bento,
  bentoHoles,
  DEFAULT_PROFILE_BLOCKS,
  DEFAULT_PROFILE_THEME,
  ProfileSettings,
  type ProfileBlock,
  type OwnProfile,
  type ProfileBlockData,
  type ProfileView,
} from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  arrangeCards,
  dropIndex,
  isArranged,
  sizeOf,
  forAudience,
  hiddenCards,
  moveCard,
  nudgeCard,
  resizeCard,
  setCardShown,
  shownCards,
  identityFacts,
  initialDraft,
  isBlank,
  previewOf,
  resetDraft,
  settingsOf,
  suggestedHeadline,
} from "./profile-draft";

const data: ProfileBlockData[] = [
  { key: "achievements", pinned: [], held: [] },
  { key: "streak", current: 3, best: 9 },
  { key: "xp", season: "2026-12", season_xp: 40, flange_class: 150 },
  { key: "heatmap", today: "2026-12-17", days: [] },
  { key: "links" },
  { key: "department", division: { name: "Operasional", emoji: "🏭" }, departments: ["Logistik"] },
  { key: "email", address: "rina@paradise.test" },
];

const view = (overrides: Partial<ProfileView> = {}): ProfileView => ({
  sub: "u-rina",
  avatar_url: "https://space.test/a.png",
  level: "supervisor",
  slug: "rina",
  name: "Rina Wulandari",
  headline: "",
  bio: "",
  links: [],
  accent: "merah",
  layout: "card",
  theme: DEFAULT_PROFILE_THEME,
  cover_url: null,
  link_icons: {},
  is_self: true,
  is_public: false,
  public_url: null,
  hold: null,
  blocks: data.map((block) => ({
    ...block,
    on: DEFAULT_PROFILE_BLOCKS.find((other) => other.key === block.key)!.on,
  })),
  ...overrides,
});

const own = (overrides: Partial<OwnProfile> = {}): OwnProfile => ({
  sub: "u-rina",
  name: "Rina Wulandari",
  display_name: "rina",
  slug: "rina",
  is_public: false,
  public_chosen: false,
  public_url: null,
  share_url: null,
  hold: null,
  headline: "",
  bio: "",
  links: [],
  accent: "merah",
  layout: "card",
  blocks: DEFAULT_PROFILE_BLOCKS.map((block) => ({ ...block })),
  indexable: false,
  theme: DEFAULT_PROFILE_THEME,
  ...overrides,
});

describe("auto-fill", () => {
  test("the suggested headline is the level and the first department", () => {
    expect(suggestedHeadline(view())).toBe("Supervisor, Logistik");
  });

  test("it falls back to the division, then to the level alone, then to nothing", () => {
    const noDepartment = view({
      blocks: view().blocks.map((block) => (block.key === "department" ? { ...block, departments: [] } : block)),
    });
    expect(suggestedHeadline(noDepartment)).toBe("Supervisor, Operasional");
    expect(suggestedHeadline(view({ level: null, blocks: [] }))).toBe("");
    expect(suggestedHeadline(view({ blocks: [] }))).toBe("Supervisor");
  });

  test("a page nobody wrote yet opens with the suggestion; a written page opens as saved", () => {
    expect(isBlank(settingsOf(own()))).toBe(true);
    expect(initialDraft(own(), view()).headline).toBe("Supervisor, Logistik");
    expect(initialDraft(own({ bio: "Hello" }), view()).headline).toBe("");
    expect(initialDraft(own({ headline: "Mine" }), view()).headline).toBe("Mine");
  });

  test("reset puts back the suggestion and the default switches, and keeps the person's own text", () => {
    const draft = {
      ...settingsOf(own({ bio: "Hello", headline: "Mine" })),
      blocks: DEFAULT_PROFILE_BLOCKS.map((block) => ({ ...block, on: true })),
    };
    const reset = resetDraft(draft, view());
    expect(reset.headline).toBe("Supervisor, Logistik");
    expect(reset.bio).toBe("Hello");
    expect(reset.blocks).toEqual(DEFAULT_PROFILE_BLOCKS);
    expect(reset.blocks).not.toBe(DEFAULT_PROFILE_BLOCKS);
  });

  test("identity facts list division, departments and email", () => {
    expect(identityFacts(view())).toEqual(["🏭 Operasional", "Logistik", "rina@paradise.test"]);
  });
});

describe("draft to preview", () => {
  const draft = () => ({
    ...settingsOf(own()),
    headline: "  Live headline  ",
    bio: "Bio",
    accent: "hijau" as const,
    layout: "bold" as const,
    links: [
      { label: "Company", url: "https://paradiseperkasa.com" },
      { label: "", url: "https://" },
    ],
  });

  test("text, look and links come from the draft; half-typed links stay out", () => {
    const preview = previewOf(view(), draft(), own());
    expect(preview).toMatchObject({ headline: "Live headline", bio: "Bio", accent: "hijau", layout: "bold" });
    expect(preview.links).toEqual([{ label: "Company", url: "https://paradiseperkasa.com" }]);
  });

  test("name, photo and live block data stay from Space", () => {
    const preview = previewOf(view(), draft(), own());
    expect(preview.name).toBe("Rina Wulandari");
    expect(preview.avatar_url).toBe("https://space.test/a.png");
    expect(preview.blocks.find((block) => block.key === "streak")).toMatchObject({ current: 3, best: 9 });
  });

  test("block order and switches come from the draft", () => {
    const blocks = [
      { key: "email" as const, on: true },
      ...DEFAULT_PROFILE_BLOCKS.filter((block) => block.key !== "email"),
    ];
    const preview = previewOf(view(), { ...draft(), blocks }, own());
    expect(preview.blocks.map((block) => [block.key, block.on])[0]).toEqual(["email", true]);
    expect(preview.blocks).toHaveLength(7);
  });

  test("theme and card widths come from the draft", () => {
    const theme = { banner: { kind: "gradient", preset: "laut" }, hue: null, card: "tinted" } as const;
    const blocks = DEFAULT_PROFILE_BLOCKS.map((block) => (block.key === "achievements" ? { ...block, w: 4 } : block));
    const preview = previewOf(view(), { ...draft(), theme, blocks }, own());
    expect(preview.theme).toEqual(theme);
    expect(preview.blocks.find((block) => block.key === "achievements")).toMatchObject({ w: 4 });
  });
});

describe("privacy in the preview", () => {
  test("links switched off leave the public preview entirely", () => {
    const withLinks = view({ links: [{ label: "Company", url: "https://paradiseperkasa.com/" }] });
    const blocks = DEFAULT_PROFILE_BLOCKS.map((block) => (block.key === "links" ? { ...block, on: false } : block));
    const shown = forAudience(
      previewOf(withLinks, { ...settingsOf(own()), links: withLinks.links, blocks }, own()),
      "public",
    );
    expect(shown.links).toEqual([]);
  });

  const preview = (emailOn: boolean) =>
    previewOf(
      view(),
      {
        ...settingsOf(own()),
        blocks: DEFAULT_PROFILE_BLOCKS.map((block) => (block.key === "email" ? { ...block, on: emailOn } : block)),
      },
      own(),
    );

  test("colleagues see every block, the email included", () => {
    const shown = forAudience(preview(false), "colleagues");
    expect(shown.blocks.map((block) => block.key)).toContain("email");
    expect(shown.avatar_url).not.toBeNull();
  });

  test("the public preview never shows the email unless the block is switched on", () => {
    const off = forAudience(preview(false), "public");
    expect(off.blocks.map((block) => block.key)).not.toContain("email");
    expect(JSON.stringify(off)).not.toContain("rina@paradise.test");
    const on = forAudience(preview(true), "public");
    expect(on.blocks.map((block) => block.key)).toContain("email");
  });

  test("the public preview drops division until opted in, and never shows the photo or level", () => {
    const shown = forAudience(preview(false), "public");
    expect(shown.blocks.map((block) => block.key)).toEqual(["streak", "xp", "achievements", "links"]);
    expect(shown.avatar_url).toBeNull();
    expect(shown.level).toBeNull();
  });
});

describe("arranging the bento", () => {
  const blocks = (): ProfileBlock[] => DEFAULT_PROFILE_BLOCKS.map((block) => ({ ...block }));
  const keys = (list: readonly ProfileBlock[]) => list.map((block) => block.key);
  const tiles = (list: readonly ProfileBlock[]) => keys(shownCards(list));

  test("the tiles are the card blocks switched on; the tray holds the cards switched off", () => {
    expect(tiles(blocks())).toEqual([
      "streak",
      "xp",
      "level",
      "cards_owned",
      "achievements",
      "collection",
      "cards",
      "trophies",
      "recent",
      "seasons",
      "about",
      "links",
    ]);
    expect(keys(hiddenCards(blocks()))).toEqual(["heatmap"]);
  });

  test("a move reorders the tiles and leaves header blocks and hidden cards in their slots", () => {
    const moved = moveCard(blocks(), "links", 0);
    expect(tiles(moved).slice(0, 3)).toEqual(["links", "streak", "xp"]);
    expect(keys(moved)[0]).toBe("avatar");
    expect(keys(moved).indexOf("heatmap")).toBe(keys(blocks()).indexOf("heatmap"));
    expect(keys(moved).slice(-2)).toEqual(["department", "email"]);
    expect(moved).toHaveLength(DEFAULT_PROFILE_BLOCKS.length);
  });

  test("moves clamp to the ends, and a move onto itself changes nothing", () => {
    expect(tiles(moveCard(blocks(), "streak", -5))[0]).toBe("streak");
    expect(tiles(moveCard(blocks(), "streak", 99)).at(-1)).toBe("streak");
    expect(moveCard(blocks(), "xp", 1)).toEqual(blocks());
    expect(moveCard(blocks(), "heatmap", 0)).toEqual(blocks());
  });

  test("nudges step one place earlier or later", () => {
    expect(tiles(nudgeCard(blocks(), "xp", -1)).slice(0, 2)).toEqual(["xp", "streak"]);
    expect(tiles(nudgeCard(blocks(), "xp", 1)).slice(0, 3)).toEqual(["streak", "level", "xp"]);
    expect(nudgeCard(blocks(), "streak", -1)).toEqual(blocks());
  });

  test("a drop before or after a tile lands where the line showed", () => {
    // Dragging the first tile: before the third puts it second, after the third puts it third.
    expect(dropIndex(0, 2, "before")).toBe(1);
    expect(dropIndex(0, 2, "after")).toBe(2);
    // Dragging the fourth back: before the first is first, after the first is second.
    expect(dropIndex(3, 0, "before")).toBe(0);
    expect(dropIndex(3, 0, "after")).toBe(1);
    // Right beside itself is no move.
    expect(dropIndex(2, 1, "after")).toBe(2);
    expect(dropIndex(2, 3, "before")).toBe(2);
  });

  test("a resize snaps into the card's SECTION_SPANS range", () => {
    expect(resizeCard(blocks(), "achievements", 4).find((b) => b.key === "achievements")?.w).toBe(4);
    expect(resizeCard(blocks(), "achievements", 9).find((b) => b.key === "achievements")?.w).toBe(4);
    // The card showcase is never narrower than two columns.
    expect(resizeCard(blocks(), "cards", 1).find((b) => b.key === "cards")?.w).toBe(2);
  });

  test("a resize can set the height too, snapped into the card's row range; leaving it out keeps it", () => {
    const tall = resizeCard(blocks(), "links", 4, 3).find((b) => b.key === "links");
    expect(tall).toEqual({ key: "links", on: true, w: 4, h: 3 });
    expect(resizeCard(blocks(), "streak", 1, 4).find((b) => b.key === "streak")?.h).toBe(2);
    expect(resizeCard(blocks(), "cards", 4, 1).find((b) => b.key === "cards")?.h).toBe(2);
    expect(resizeCard(blocks(), "links", 2).find((b) => b.key === "links")).not.toHaveProperty("h");
  });

  test("auto arrange fills every row of the page, keeps the order and touches only shown cards", () => {
    let list = resizeCard(blocks(), "streak", 3, 1);
    list = setCardShown(list, "about", false);
    expect(isArranged(list)).toBe(false);
    const arranged = arrangeCards(list);
    expect(tiles(arranged)).toEqual(tiles(list));
    expect(keys(arranged)).toEqual(keys(list));
    expect(arranged.find((b) => b.key === "about")).toEqual(list.find((b) => b.key === "about"));
    expect(arranged.find((b) => b.key === "avatar")).toEqual({ key: "avatar", on: true });
    const cells = bento(
      shownCards(arranged).map((block) => ({ key: block.key, ...sizeOf(block) })),
      4,
    );
    expect(bentoHoles(cells, 4)).toEqual([]);
    expect(isArranged(arranged)).toBe(true);
    // Arranging twice changes nothing more; the result is stored settings that parse.
    expect(arrangeCards(arranged)).toEqual(arranged);
    expect(ProfileSettings.safeParse({ ...settingsOf(own()), blocks: arranged }).success).toBe(true);
  });

  test("auto arrange around a pinned card keeps that card's size", () => {
    const list = resizeCard(blocks(), "streak", 3, 2);
    const arranged = arrangeCards(list, "streak");
    expect(sizeOf(shownCards(arranged)[0]!)).toEqual({ w: 3, h: 2 });
  });

  test("an arranged page writes no size a card already had", () => {
    const list = blocks();
    const arranged = arrangeCards(list);
    for (const block of arranged) {
      const before = list.find((b) => b.key === block.key)!;
      if (block.w !== undefined) expect(sizeOf(block as never)).not.toEqual(sizeOf(before as never));
    }
  });

  test("hiding keeps the slot; adding from the tray puts the card after the last tile", () => {
    const hidden = setCardShown(blocks(), "xp", false);
    expect(keys(hidden)).toEqual(keys(blocks()));
    expect(tiles(hidden)).not.toContain("xp");
    expect(keys(hiddenCards(hidden))).toEqual(["xp", "heatmap"]);
    const added = setCardShown(hidden, "heatmap", true);
    expect(tiles(added).at(-1)).toBe("heatmap");
    expect(keys(added).slice(-3)).toEqual(["heatmap", "department", "email"]);
  });

  test("what the arranger makes still parses as stored settings, and older pages without widths stay valid", () => {
    let list = blocks();
    list = moveCard(list, "links", 0);
    list = resizeCard(list, "links", 2);
    list = setCardShown(list, "seasons", false);
    const parsed = ProfileSettings.safeParse({ ...settingsOf(own()), blocks: list });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.blocks.find((block) => block.key === "links")).toEqual({ key: "links", on: true, w: 2 });
    expect(parsed.data?.blocks.find((block) => block.key === "streak")).toEqual({ key: "streak", on: true });
  });
});
