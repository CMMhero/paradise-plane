import { SERIES_1 } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { PackItemArt } from "./pack-item-art";
import { ItemPreview, showcaseSubject, splitLook, type PreviewSubject } from "./item-preview";
import {
  achievementDetail,
  achievementSubject,
  coverDetail,
  rewardSubject,
  styleDetail,
  topTier,
  trophyDetail,
} from "./detail-data";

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
  test("gadget: the item's own art, not an emoji", () => {
    expect(html({ kind: "look", id: "gadget:rubber-duck" })).toContain('data-item-art="rubber-duck"');
    expect(html({ kind: "look", id: "gadget:hoverboard" })).toContain('data-item-art="unknown"');
  });
  test("title: on a name plate with the person's name, in every size, locked too, and in a pack", () => {
    for (const size of ["chip", "tile", "large"] as const)
      for (const locked of [false, true]) {
        const out = html({ kind: "look", id: "title:spare-gasket" }, { size, locked });
        expect(out).toContain('data-title-plate="spare-gasket"');
        expect(out).toMatch(/tp-name">Ana Test<.*tp-title">Spare Gasket</);
      }
    const pack = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <PackItemArt itemKey="title:spare-gasket" name="Ana Test" size="large" />
      </QueryClientProvider>,
    );
    expect(pack).toMatch(/tp-name">Ana Test<.*tp-title">Spare Gasket</);
  });
  test("a preview has its own text colour, never the ink of the page around it", () => {
    expect(html({ kind: "name_style", id: "none" })).toMatch(/data-testid="item-preview"[^>]*class="[^"]*text-primary/);
  });
  test("cover, medal and trophy", () => {
    expect(html({ kind: "cover", id: "leather" })).toContain('data-cover="leather"');
    const medal = html({ kind: "medal", code: "tepat-waktu", tone: "80" });
    expect(medal).toContain('data-medal-art="tepat-waktu" data-metal="silver"');
    expect(html({ kind: "medal", code: "tepat-waktu", tone: "80" }, { locked: true })).not.toContain("grayscale");
    expect(html({ kind: "pack", pack: "god" })).toContain('data-kind="god"');
    expect(html({ kind: "item_pack", pack: "gadget" })).toContain('data-kind="gadget"');
    expect(html({ kind: "trophy", tone: "gold" })).toContain("gold cup");
  });
  test("card: the real card face for a known pinned ref, the plain plate for an unknown or retired id", () => {
    const card = SERIES_1[0]!;
    const real = html({ kind: "card", id: `${card.id}:holo` }, { size: "chip" });
    expect(real).toContain(`data-card-thumb="${card.id}"`);
    expect(real).toContain("tcg-ed-holo");
    const gone = html({ kind: "card", id: "S0-404:foil" }, { size: "chip" });
    expect(gone).not.toContain("data-card-thumb");
    expect(gone).toContain("data-card-back");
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
    const base = { tone: "gold" };
    expect(showcaseSubject({ ...base, kind: "border", art: "flame" })).toEqual({ kind: "border", id: "flame" });
    expect(showcaseSubject({ ...base, kind: "look", art: "hat:crown" })).toEqual({ kind: "look", id: "hat:crown" });
    expect(showcaseSubject({ ...base, kind: "cover", art: "gold" })).toEqual({ kind: "cover", id: "gold" });
    expect(showcaseSubject({ ...base, kind: "trophy", art: null })).toEqual({ kind: "trophy", tone: "gold" });
    expect(showcaseSubject({ ...base, kind: "card", art: "S1-001", ref: "S1-001:foil", finish: "foil" })).toEqual({
      kind: "card",
      id: "S1-001:foil",
      finish: "foil",
    });
    expect(showcaseSubject({ ...base, kind: "achievement", art: null, ref: "beres:160" })).toEqual({
      kind: "medal",
      code: "beres",
      tone: "gold",
    });
    expect(showcaseSubject({ ...base, kind: "item", art: "rubber-duck" })).toEqual({
      kind: "look",
      id: "gadget:rubber-duck",
    });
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
  test("an achievement's best tier is the highest earned; none earned is owned false", () => {
    const earned = { ...base, tiers: tiers(true, true, false), hidden: false };
    expect(topTier(earned)).toBe(80);
    expect(achievementDetail(earned).owned).toBe(true);
    expect(achievementDetail({ ...earned, tiers: tiers(false, false, false) }).owned).toBe(false);
  });
  test("the medal: the best tier held, a ring to the next one, and the first tier while nothing is earned", () => {
    const some = { ...base, tiers: tiers(true, false, false), hidden: false };
    expect(achievementSubject(some, "ring")).toMatchObject({ code: "x", tone: "40", progress: 3 / 20 });
    expect(achievementSubject(some)).toMatchObject({ progress: null });
    const none = { ...base, tiers: tiers(false, false, false), hidden: true };
    expect(achievementSubject(none, "ring")).toMatchObject({ tone: "40", secret: true, progress: null });
  });
  test("a season reward is the thing itself", () => {
    expect(rewardSubject({ reward: "pack:premium:1", rank: 2 })).toEqual({ kind: "pack", pack: "premium" });
    expect(rewardSubject({ reward: "items:style:2", rank: 2 })).toEqual({ kind: "item_pack", pack: "style" });
    expect(rewardSubject({ reward: "border:season-podium", rank: 3 })).toEqual({ kind: "border", id: "season-podium" });
    expect(rewardSubject({ reward: "trophy", rank: 3 })).toEqual({ kind: "trophy", tone: "bronze" });
  });
  test("a secret achievement stays secret until earned", () => {
    const locked = achievementDetail({ ...base, tiers: tiers(false, false, false), hidden: true });
    expect(locked.title).toBe("Secret achievement");
    expect(locked.more).toEqual([]);
  });
  test("style, cover and trophy details carry their badges and owned state", () => {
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
      }).owned,
    ).toBe(true);
  });
});
