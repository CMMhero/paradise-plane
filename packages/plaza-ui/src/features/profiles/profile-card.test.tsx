import {
  SERIES_1,
  cardModel,
  cardTextOrder,
  DEFAULT_PROFILE_BLOCKS,
  DEFAULT_PROFILE_THEME,
  type EquippedStyles,
  type ProfileBlockData,
  type ProfileSettings,
  type ProfileView,
} from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { forAudience, previewOf } from "./profile-draft";
import { modelOf, ProfileCard } from "./profile-card";

const AVATAR = "https://space.test/a.png";
const data: ProfileBlockData[] = [
  { key: "avatar", url: AVATAR },
  { key: "achievements", pinned: [], held: [{ code: "w", tier: 40, emoji: "🔧", name: "Welder" }] },
  { key: "streak", current: 3, best: 9 },
  { key: "xp", season: "2026-12", season_xp: 1200, flange_class: 150 },
  { key: "heatmap", today: "2026-12-17", days: [{ date: "2026-12-16", count: 2 }] },
  { key: "links" },
  { key: "department", division: { name: "Operasional", emoji: "🏭" }, departments: ["Logistik", "operasional"] },
  { key: "email", address: "rina@paradise.test" },
];

const view = (overrides: Partial<ProfileView> = {}): ProfileView => ({
  sub: "u-rina",
  avatar_url: AVATAR,
  level: "supervisor",
  slug: "rina",
  name: "Rina Wulandari",
  headline: "Supervisor",
  bio: "Pipes on time.",
  links: [{ label: "Company", url: "https://paradiseperkasa.com/" }],
  accent: "biru",
  layout: "card",
  theme: DEFAULT_PROFILE_THEME,
  cover_url: null,
  link_icons: {},
  is_self: true,
  is_public: true,
  public_url: null,
  hold: null,
  blocks: data.map((block) => ({ ...block, on: true })),
  ...overrides,
});

const textOf = (markup: string) => markup.replace(/<[^>]+>/g, "\n").replace(/&amp;/g, "&");

function expectInOrder(text: string, words: string[]) {
  let at = 0;
  for (const word of words) {
    const found = text.indexOf(word, at);
    expect(found, `"${word}" after offset ${at}`).toBeGreaterThanOrEqual(at);
    at = found + word.length;
  }
}

describe("the card in Space", () => {
  test("shows every word of the shared card model in its order, email under the name", () => {
    const v = view();
    const markup = renderToStaticMarkup(<ProfileCard view={v} />);
    expectInOrder(textOf(markup), cardTextOrder(modelOf(v)));
    const text = textOf(markup);
    expect(text.indexOf("rina@paradise.test")).toBeGreaterThan(text.indexOf("Rina Wulandari"));
  });

  test("division and department show once, in the header; there is no placement or email section", () => {
    const text = textOf(renderToStaticMarkup(<ProfileCard view={view()} />));
    expect(text.split("Operasional")).toHaveLength(2);
    expect(text.split("Logistik")).toHaveLength(2);
    expect(text).not.toContain("Division and department");
    expect(text).not.toContain("Email");
  });

  test("the photo is an img with alt text, size and no-referrer; initials without one", () => {
    const markup = renderToStaticMarkup(<ProfileCard view={view()} />);
    expect(markup).toMatch(/<img [^>]*alt="Photo of Rina Wulandari"/);
    expect(markup).toMatch(/referrerpolicy="no-referrer"/i);
    expect(renderToStaticMarkup(<ProfileCard view={view({ avatar_url: null })} />)).toContain(">RW<");
  });
});

describe("the preview matches the public page's rules", () => {
  const draft: ProfileSettings = {
    headline: "",
    bio: "",
    links: [],
    accent: "biru",
    layout: "card",
    indexable: false,
    theme: DEFAULT_PROFILE_THEME,
    blocks: DEFAULT_PROFILE_BLOCKS.map((block) => ({ ...block })),
  };

  test("public audience: the photo only when its switch is on, email and placement only when on", () => {
    const own = { slug: "rina", is_public: true, public_url: null };
    const off = previewOf(
      view(),
      { ...draft, blocks: DEFAULT_PROFILE_BLOCKS.map((b) => ({ ...b, on: b.key === "achievements" })) },
      own,
    );
    const publicOff = modelOf(forAudience(off, "public"), false);
    expect(publicOff.avatar.url).toBeNull();
    expect(publicOff.email).toBeNull();
    expect(publicOff.placement).toEqual([]);
    const on = previewOf(view(), { ...draft, blocks: DEFAULT_PROFILE_BLOCKS.map((b) => ({ ...b, on: true })) }, own);
    const publicOn = modelOf(forAudience(on, "public"), false);
    expect(publicOn.avatar.url).toBe(AVATAR);
    expect(publicOn.email).toBe("rina@paradise.test");
    expect(publicOn.placement).toEqual(["🏭 Operasional", "Logistik"]);
  });

  test("the same input gives the same model whichever shape it arrives in", () => {
    const v = view();
    const direct = cardModel({
      name: v.name,
      headline: v.headline,
      bio: v.bio,
      links: v.links,
      accent: v.accent,
      layout: v.layout,
      theme: v.theme,
      coverUrl: v.cover_url,
      linkIcons: v.link_icons,
      avatarUrl: v.avatar_url,
      blocks: data,
      showEmpty: true,
    });
    expect(modelOf(v)).toEqual(direct);
  });
});

describe("bento, banner and links in Space", () => {
  test("every card carries its grid place at 4, 2 and 1 columns, from the shared model", () => {
    const markup = renderToStaticMarkup(<ProfileCard view={view()} />);
    for (const section of modelOf(view()).sections)
      expect(markup).toContain(`--c4:${section.place[4].column};--r4:${section.place[4].row}`);
    expect(markup).toContain("@min-[40rem]:grid-cols-4");
  });

  test("a card's stored height becomes a grid-row span; rows grow with their cards and nothing scrolls inside", () => {
    const tall = view({
      blocks: view().blocks.map((block) => (block.key === "links" ? { ...block, w: 4, h: 3 } : block)),
    });
    const markup = renderToStaticMarkup(<ProfileCard view={tall} />);
    expect(markup).toMatch(/--c4:1 \/ span 4;--r4:\d+ \/ span 3;[^"]*--r1:\d+ \/ span 1"/);
    expect(markup).toContain("[grid-auto-rows:minmax(var(--bento-row),auto)]");
    expect(markup).toContain("grid-flow-row-dense");
    const links = markup.slice(markup.indexOf('data-block="links"') - 400, markup.indexOf('data-block="links"'));
    expect(links).not.toContain("overflow-y-auto");
  });

  test("no handle line in the header", () => {
    expect(textOf(renderToStaticMarkup(<ProfileCard view={view()} />))).not.toContain("@rina");
  });

  test("the banner paints the theme; the Space cover shows only when the banner asks for it", () => {
    const cover = "https://space.test/cover.jpg";
    const auto = renderToStaticMarkup(<ProfileCard view={view({ cover_url: cover })} />);
    expect(auto).toContain(`src="${cover}"`);
    const gradient = renderToStaticMarkup(
      <ProfileCard
        view={view({
          cover_url: cover,
          theme: { banner: { kind: "gradient", preset: "hutan" }, hue: null, card: "outlined" },
        })}
      />,
    );
    expect(gradient).not.toContain(cover);
    expect(gradient).toContain("linear-gradient(135deg, #22c55e, #064e3b)");
  });

  test("a social link reads as the account; favicons come only from Plaza's cache, else the generic icon", () => {
    const markup = renderToStaticMarkup(
      <ProfileCard
        view={view({
          links: [
            { label: "Insta", url: "https://instagram.com/rina.w" },
            { label: "Blog", url: "https://blog.example.com/" },
          ],
          link_icons: { "instagram.com": "/plaza/api/public/profiles/icons/instagram.com" },
        })}
      />,
    );
    expect(markup).toContain("@rina.w");
    expect(markup).toContain('aria-label="@rina.w on Instagram"');
    expect(markup).toContain('src="/plaza/api/public/profiles/icons/instagram.com"');
    expect(markup).not.toContain("blog.example.com/favicon");
    expect(markup).toMatch(/rel="noopener noreferrer nofollow ugc"/);
  });
});

describe("the 2.41 layout", () => {
  const many = Array.from({ length: 20 }, (_, i) => ({
    code: `a${i}`,
    tier: 40 as const,
    emoji: "⭐",
    name: `Badge ${i}`,
  }));

  test("the display name is the big styled name, the full name sits under it", () => {
    const text = textOf(renderToStaticMarkup(<ProfileCard view={view({ display_name: "rina" })} />));
    expectInOrder(text, ["rina", "Rina Wulandari", "rina@paradise.test"]);
  });

  test("achievements show nine medals and fold the rest behind a button", () => {
    const v = view({
      blocks: [{ key: "achievements", pinned: [], held: many, total: 80, on: true }],
    });
    const markup = renderToStaticMarkup(<ProfileCard view={v} />);
    expect(markup.match(/data-medal="a\d+"/g)).toHaveLength(9);
    expect(textOf(markup)).toContain("11 more");
    expect(textOf(markup)).toContain("20 of 80 earned");
  });

  test("stat tiles, collection rings, level bar and card art render from their blocks", () => {
    const v = view({
      blocks: [
        { key: "level", level: 12, xp: 1906, level_at: 1716, next_at: 2016, on: true },
        { key: "cards_owned", unique: 4, total: 160, slots: 5, slot_total: 400, on: true },
        {
          key: "collection",
          parts: [{ id: "cards", owned: 4, total: 160 }],
          trophies: 1,
          pet: "Cat",
          on: true,
        },
        {
          key: "cards",
          cards: [{ id: "c1", name: "Elbow", rarity: "rare", finish: "foil", art: "c1.webp" }],
          on: true,
        },
      ],
    });
    const markup = renderToStaticMarkup(<ProfileCard view={v} />);
    expect(markup).toContain('data-testid="profile-level"');
    expect(markup).toContain('aria-label="110 XP to level 13"');
    expect(markup).toContain('aria-label="Cards: 4 of 160"');
    expect(markup).toMatch(/<img [^>]*src="[^"]*\/public\/cards\/art\/c1\.webp\?v=\w+"[^>]*alt="Elbow, rare, foil"/);
    expect(textOf(markup)).toContain("Lobby pet");
  });
});

describe("profile card body", () => {
  test("the gaps between plates take the plate colour, so a card frame is only a rim", () => {
    const html = renderToStaticMarkup(
      <ProfileCard
        view={view()}
        styles={{ border: "none", name_style: "plain", card_style: "blueprint", background: "none", title: "none" }}
      />,
    );
    expect(html).toMatch(
      /class="[^"]*bg-layer-1[^"]*"[^>]*data-testid="profile-body"|data-testid="profile-body"[^>]*class="[^"]*bg-layer-1/,
    );
  });
});

describe("profile card plates", () => {
  test("without a card frame the plates are raised on a tinted tray; with one the gaps match the plates", () => {
    const plain = renderToStaticMarkup(<ProfileCard view={view()} />);
    expect(plain).toMatch(/class="[^"]*pz-profile-tray[^"]*"[^>]*style="--pz-accent:[^"]+"/);
    expect(plain).toContain("data-plate");
    expect(plain).not.toContain('data-framed="true"');
    const framed = renderToStaticMarkup(
      <ProfileCard
        view={view()}
        styles={{ border: "none", name_style: "plain", card_style: "blueprint", background: "none", title: "none" }}
      />,
    );
    expect(framed).toContain('data-framed="true"');
  });
});

describe("a worn background", () => {
  const worn = (card_style: string, background: string) =>
    renderToStaticMarkup(
      <ProfileCard
        view={view()}
        styles={{ border: "none", name_style: "plain", card_style, background, title: "none" } as EquippedStyles}
        after={<section data-plate data-testid="after" />}
      />,
    );

  test("is one layer behind the frame, the body and every plate, and the frame only a line on it", () => {
    const markup = worn("gold", "cyber");
    expect(markup.match(/pz-bg--cyber/g)).toHaveLength(1);
    expect(markup).toContain('class="pz-card pz-card--gold pz-card--line"');
    expect(markup.match(/class="pz-line"/g)).toHaveLength(1);
    expect(markup).toContain('data-stage="true"');
    expect(markup.indexOf("pz-bg--cyber")).toBeLessThan(markup.indexOf("pz-card--gold"));
    expect(markup.indexOf('data-stage="true"')).toBeLessThan(markup.indexOf('data-testid="after"'));
  });

  test("the four mixes: only a worn background opens the gaps, only a frame draws a line", () => {
    const facts = (markup: string) => ({
      stage: markup.includes("data-stage"),
      line: markup.includes("pz-line"),
      frame: markup.includes("pz-card--"),
    });
    expect(facts(worn("default", "none"))).toEqual({ stage: false, line: false, frame: false });
    expect(facts(worn("gold", "none"))).toEqual({ stage: false, line: false, frame: true });
    expect(facts(worn("default", "cyber"))).toEqual({ stage: true, line: false, frame: false });
    expect(facts(worn("gold", "cyber"))).toEqual({ stage: true, line: true, frame: true });
  });
});

describe("the card showcase", () => {
  const real = SERIES_1[0]!;
  const cardsView = (cards: { id: string; name: string; rarity: string; finish: string; art: string }[]) =>
    view({ blocks: [{ key: "cards", cards, owned: 12, total: 585, on: true }] });

  test("a plate with a heading, the count, and the real card faces you can tap to inspect", () => {
    const markup = renderToStaticMarkup(
      <ProfileCard
        view={cardsView([{ id: real.id, name: real.name, rarity: real.rarity, finish: "holo", art: real.art }])}
      />,
    );
    const text = textOf(markup);
    expectInOrder(text, ["Card showcase", "12 of 585 cards", real.name]);
    expect(markup).toMatch(/<section[^>]*data-plate[^>]*data-block="cards"|data-block="cards"/);
    expect(markup).toContain(`data-card-thumb="${real.id}"`);
    expect(markup).toContain("tcg-ed-holo");
    expect(markup).toContain(`data-inspect-card="${real.id}"`);
    expect(text).toContain("· holo");
  });

  test("a card the catalog no longer has shows its art; no cards shows an empty state inside Space", () => {
    const gone = renderToStaticMarkup(
      <ProfileCard
        view={cardsView([{ id: "S0-404", name: "Gone", rarity: "rare", finish: "standard", art: "x.webp" }])}
      />,
    );
    expect(gone).not.toContain("data-card-thumb");
    expect(gone).toMatch(/<img [^>]*alt="Gone, rare"/);
    const none = textOf(renderToStaticMarkup(<ProfileCard view={cardsView([])} />));
    expect(none).toContain("Card showcase");
    expect(none).toContain("No cards to show yet.");
  });

  test("the heatmap plate is the full contribution grid with a legend and the total", () => {
    const markup = renderToStaticMarkup(<ProfileCard view={view()} />);
    expect(markup).toContain('data-testid="heatmap"');
    expect(markup).toContain('data-testid="heatmap-legend"');
    expect(textOf(markup)).toContain("2 items in the last 26 weeks");
    expect(markup).toContain('aria-label="Wed 16 Dec 2026: 2 items finished"');
  });
});

describe("the Wrapped role in the header", () => {
  const role = { year: 2026, persona: "sprinter" as const, why: "One big day." };

  test("its drawn medal, name and year beside the name; nothing without one", () => {
    const markup = renderToStaticMarkup(<ProfileCard view={view({ wrapped: { roles: [role], pending: null } })} />);
    expect(markup).toContain('aria-label="Wrapped role: Sprinter · 2026"');
    expect(markup).toContain('data-medal-art="zap"');
    expect(renderToStaticMarkup(<ProfileCard view={view()} />)).not.toContain("profile-role");
  });

  test("an unwatched Wrapped is a link there and gives nothing away", () => {
    const markup = renderToStaticMarkup(<ProfileCard view={view({ wrapped: { roles: [], pending: 2026 } })} />);
    expect(markup).toContain("Open your Wrapped to see your role");
    expect(markup).toMatch(/<a [^>]*href="[^"]*\/wrapped"/);
  });

  test("the public preview has it only while the owner shares it there", () => {
    const wrapped = { roles: [role], pending: 2027 };
    expect(forAudience(view({ wrapped }), "public").wrapped).toBeUndefined();
    const theme = { ...DEFAULT_PROFILE_THEME, role: "public" as const };
    expect(forAudience(view({ wrapped, theme }), "public").wrapped).toEqual({ roles: [role], pending: null });
  });
});
