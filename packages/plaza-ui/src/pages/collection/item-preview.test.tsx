import { SERIES_1 } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { ItemPreview, showcaseSubject, splitLook, type PreviewSubject } from "./item-preview";
import { moved, pinErrorMessage, toggled } from "./use-showcase-pins";
import { achievementDetail, coverDetail, styleDetail, topTier, trophyDetail } from "./detail-data";
import { ApiError } from "../../features/common/http";

const html = (subject: PreviewSubject, extra: { locked?: boolean; size?: "chip" | "tile" | "large" } = {}) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ItemPreview subject={subject} name="Ana Test" {...extra} />
    </QueryClientProvider>,
  );

describe("ItemPreview draws the real thing for each kind", () => {
  test("border: the ring around the person's face", () => {
    const out = html({ kind: "border", id: "flame" });
    expect(out).toContain("pz-border--flame");
    expect(out).toContain("AT");
  });
  test("name style: the person's name written in it", () => {
    expect(html({ kind: "name_style", id: "neon" })).toMatch(/pz-name--neon[^>]*>Ana Test</);
  });
  test("card style and background: a mini profile card in the frame or on the backdrop", () => {
    expect(html({ kind: "card_style", id: "frame" })).toContain("pz-card--frame");
    expect(html({ kind: "background", id: "dots" })).toContain("pz-bg--dots");
  });
  test("look part: a cached figure still (a canvas), with its zoom, and a bad id is a placeholder", () => {
    expect(html({ kind: "look", id: "hat:crown" })).toContain("<canvas");
    expect(html({ kind: "look", id: "broken" })).not.toContain("<canvas");
  });
  test("cover, medal and trophy", () => {
    expect(html({ kind: "cover", id: "leather" })).toContain('data-cover="leather"');
    expect(html({ kind: "medal", emoji: "⏰", tone: "80" })).toContain("⏰");
    expect(html({ kind: "trophy", tone: "gold" })).toContain("gold cup");
  });
  test("card: the real card face for a known pinned ref, the plain plate for an unknown or retired id", () => {
    const card = SERIES_1[0]!;
    const real = html({ kind: "card", emoji: "🃏", id: `${card.id}:holo` }, { size: "chip" });
    expect(real).toContain(`data-card-thumb="${card.id}"`);
    expect(real).toContain("tcg-ed-holo");
    const gone = html({ kind: "card", emoji: "🃏", id: "S0-404:foil" }, { size: "chip" });
    expect(gone).not.toContain("data-card-thumb");
    expect(gone).toContain("🃏");
  });
  test("locked: dimmed, grey, with a lock, but still drawn", () => {
    const out = html({ kind: "border", id: "flame" }, { locked: true });
    expect(out).toContain('data-locked="true"');
    expect(out).toContain("grayscale");
    expect(out).toContain('aria-label="Locked"');
    expect(out).toContain("pz-border--flame");
    expect(html({ kind: "border", id: "flame" })).not.toContain("grayscale");
  });
  test("sizes: a chip is a fixed square, large is taller than a tile", () => {
    expect(html({ kind: "cover", id: "bara" }, { size: "chip" })).toContain("size-16");
    expect(html({ kind: "cover", id: "bara" }, { size: "large" })).toContain("h-48");
    expect(html({ kind: "cover", id: "bara" })).toContain("h-24");
  });
});

describe("helpers", () => {
  test("splitLook", () => {
    expect(splitLook("hat:crown")).toEqual({ field: "hat", value: "crown" });
    expect(splitLook("hair_color:#aabbcc")).toEqual({ field: "hair_color", value: "#aabbcc" });
    expect(splitLook("hat")).toBeNull();
  });
  test("showcaseSubject maps every pinned kind to a preview", () => {
    const base = { emoji: "🏆", tone: "gold" };
    expect(showcaseSubject({ ...base, kind: "border", art: "flame" })).toEqual({ kind: "border", id: "flame" });
    expect(showcaseSubject({ ...base, kind: "look", art: "hat:crown" })).toEqual({ kind: "look", id: "hat:crown" });
    expect(showcaseSubject({ ...base, kind: "cover", art: "gold" })).toEqual({ kind: "cover", id: "gold" });
    expect(showcaseSubject({ ...base, kind: "trophy", art: null })).toEqual({ kind: "trophy", tone: "gold" });
    expect(showcaseSubject({ ...base, kind: "card", art: "S1-001", ref: "S1-001:foil", finish: "foil" })).toEqual({
      kind: "card",
      emoji: "🏆",
      id: "S1-001:foil",
      finish: "foil",
    });
    expect(showcaseSubject({ ...base, kind: "achievement", art: null })).toEqual({
      kind: "medal",
      emoji: "🏆",
      tone: "160",
    });
  });
  test("toggled adds, removes and stops at the cap; moved reorders inside the bounds", () => {
    const a = { kind: "card", ref: "a" } as const;
    const b = { kind: "badge", ref: "b" } as const;
    const c = { kind: "trophy", ref: "c" } as const;
    const d = { kind: "look", ref: "d" } as const;
    expect(toggled([a], b)).toEqual([a, b]);
    expect(toggled([a, b], a)).toEqual([b]);
    expect(toggled([a, b, c], d, 3)).toEqual([a, b, c]);
    expect(toggled([a, b, c], d)).toEqual([a, b, c, d]);
    expect(moved([a, b, c], 0, 1)).toEqual([b, a, c]);
    expect(moved([a, b, c], 2, 1)).toEqual([a, b, c]);
    expect(moved([a, b, c], 0, -1)).toEqual([a, b, c]);
  });
  test("pin errors", () => {
    expect(pinErrorMessage(new ApiError(409, "not_owned"))).toContain("no longer yours");
    expect(pinErrorMessage(new ApiError(429, null))).toContain("Too many");
    expect(pinErrorMessage(new Error("x"))).toContain("Could not update");
  });
});

describe("detail data", () => {
  const tiers = (a: boolean, b: boolean, c: boolean) =>
    ([40, 80, 160] as const).map((tier, i) => ({
      tier,
      threshold: tier / 4,
      awarded_at: [a, b, c][i] ? "2026-01-01T00:00:00+00:00" : null,
      held_by: 0.1,
    }));
  const base = {
    code: "x",
    group: "work" as const,
    name: "Secret thing",
    emoji: "🔒",
    description: "A hint",
    unit: "items",
    value: 3,
  };
  test("an achievement's show-off ref is its best earned tier; none earned means no ref", () => {
    const earned = { ...base, tiers: tiers(true, true, false), hidden: false };
    expect(topTier(earned)).toBe(80);
    expect(achievementDetail(earned).show).toEqual({ kind: "achievement", ref: "x:80" });
    expect(achievementDetail({ ...earned, tiers: tiers(false, false, false) }).show).toBeNull();
  });
  test("a secret achievement stays secret until earned", () => {
    const locked = achievementDetail({ ...base, tiers: tiers(false, false, false), hidden: true });
    expect(locked.title).toBe("Secret achievement");
    expect(locked.more).toEqual([]);
  });
  test("style, cover and trophy details carry their showcase refs", () => {
    const item = {
      id: "flame",
      name: "Flame",
      rarity: "legendary" as const,
      owned: true,
      equipped: true,
      rules: [],
      requirement: "Reach level 14",
      seasons: [],
      grandfathered: false,
      animated: true,
    };
    expect(styleDetail("border", item).show).toEqual({ kind: "border", ref: "flame" });
    expect(styleDetail("border", item).badges).toEqual(["Worn", "Animated"]);
    expect(coverDetail({ id: "gold", name: "Gold", unlocked: false, requirement: "Soon" }, false).owned).toBe(false);
    expect(
      trophyDetail({
        season: "2026-Q4",
        kind: "division",
        place: 1,
        score: 10,
        division: null,
        awarded_at: "2026-12-31T00:00:00+00:00",
      }).show,
    ).toEqual({ kind: "trophy", ref: "trophy_division_season:2026-Q4" });
  });
});
