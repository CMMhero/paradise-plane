import {
  DEFAULT_PROFILE_BLOCKS,
  DEFAULT_PROFILE_THEME,
  type OwnProfile,
  type ProfileBlockData,
  type ProfileView,
} from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  forAudience,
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
