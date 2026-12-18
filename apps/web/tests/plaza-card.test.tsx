/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu Plaza di kartu profil anggota
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  fetchPlazaCard,
  parsePlazaCard,
  PLAZA_CARD_TTL_MS,
  plazaCardKey,
  plazaCardUrl,
  plazaProfilePath,
  plazaPublicUrl,
  type TPlazaCard,
} from "@/lib/plaza-card";
import { PlazaCardView } from "@/components/member-profile/plaza-card-section";

vi.mock("@plane/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
  }),
}));
// propel and utils resolve to built packages; the view only needs their shape.
vi.mock("@plane/propel/button", () => ({ getButtonStyling: () => "btn" }));
vi.mock("@plane/propel/tooltip", () => ({
  Tooltip: ({ children, tooltipContent }: { children: React.ReactElement; tooltipContent?: string }) => (
    <span data-tooltip={tooltipContent}>{children}</span>
  ),
}));
vi.mock("@plane/utils", () => ({ cn: (...c: unknown[]) => c.filter(Boolean).join(" ") }));
// The section's SWR hook is not under test here; only the presentational view is rendered.
vi.mock("@/hooks/use-plaza-card", () => ({ usePlazaCard: () => ({}) }));

const SUB = "6b1f0c2e-1111-4222-8333-944444444444";

const card = (over: Partial<TPlazaCard> = {}): TPlazaCard => ({
  pinned_badges: [{ code: "streak", tier: 40, emoji: "🔥", name: "Streak" }],
  streak: 5,
  flange_class: 600,
  profile_url: "https://space.example.com/ws/plaza/profile/" + SUB,
  public_url: null,
  handle: null,
  ...over,
});

const respond = (status: number, body: unknown = {}) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("fetchPlazaCard", () => {
  it("calls the public endpoint without credentials and parses the card", async () => {
    const fetchImpl = respond(200, card());
    expect(await fetchPlazaCard(SUB, fetchImpl)).toEqual(card());
    expect(fetchImpl).toHaveBeenCalledWith(
      `/plaza/api/public/users/${SUB}/card`,
      expect.objectContaining({ credentials: "omit" })
    );
  });

  it("answers null for 404, server errors, network failure and malformed bodies", async () => {
    expect(await fetchPlazaCard(SUB, respond(404, { error: "not found" }))).toBeNull();
    expect(await fetchPlazaCard(SUB, respond(500))).toBeNull();
    expect(
      await fetchPlazaCard(SUB, vi.fn(async () => Promise.reject(new TypeError("offline"))) as unknown as typeof fetch)
    ).toBeNull();
    expect(await fetchPlazaCard(SUB, respond(200, { streak: "many" }))).toBeNull();
    expect(
      await fetchPlazaCard(SUB, vi.fn(async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch)
    ).toBeNull();
  });

  it("encodes the sub in the path", () => {
    expect(plazaCardUrl("a/b")).toBe("/plaza/api/public/users/a%2Fb/card");
  });
});

describe("parsePlazaCard", () => {
  it("drops malformed badges but keeps the rest", () => {
    const parsed = parsePlazaCard({ ...card(), pinned_badges: [{ code: "x" }, card().pinned_badges[0], null] });
    expect(parsed?.pinned_badges).toHaveLength(1);
  });

  it("normalises missing links to null", () => {
    const { profile_url, public_url, handle, ...rest } = card();
    expect(parsePlazaCard(rest)).toMatchObject({ profile_url: null, public_url: null, handle: null });
  });
});

describe("plazaCardKey (hide and cache logic)", () => {
  it("requests nothing until Plaza is available to the viewer", () => {
    for (const availability of [undefined, "not_configured", "no_access", "error"] as const) {
      expect(plazaCardKey(availability, SUB)).toBeNull();
    }
  });

  it("requests nothing without a sub, and keys per sub otherwise", () => {
    expect(plazaCardKey("available", undefined)).toBeNull();
    expect(plazaCardKey("available", SUB)).toEqual(["PLAZA_CARD", SUB]);
    expect(plazaCardKey("available", SUB)).toEqual(plazaCardKey("available", SUB));
    expect(plazaCardKey("available", "other")).not.toEqual(plazaCardKey("available", SUB));
  });

  it("caches for the 60 s Plaza itself allows", () => {
    expect(PLAZA_CARD_TTL_MS).toBe(60_000);
  });
});

describe("links", () => {
  it("uses the handle when the page is published, the sub otherwise", () => {
    expect(plazaProfilePath("ws", { handle: "ana" }, SUB)).toBe("/ws/plaza/profile/ana");
    expect(plazaProfilePath("ws", { handle: null }, SUB)).toBe(`/ws/plaza/profile/${SUB}`);
  });

  it("only offers http(s) public pages", () => {
    expect(plazaPublicUrl({ public_url: "https://x.test/@ana" })).toBe("https://x.test/@ana");
    expect(plazaPublicUrl({ public_url: null })).toBeNull();
    expect(plazaPublicUrl({ public_url: "javascript:alert(1)" })).toBeNull();
    expect(plazaPublicUrl({ public_url: "not a url" })).toBeNull();
  });
});

const render = (c: TPlazaCard) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PlazaCardView card={c} workspaceSlug="ws" userId={SUB} />
    </MemoryRouter>
  );

const badge = (n: number) => ({ code: `b${n}`, tier: 40, emoji: `E${n}`, name: `Badge ${n}` });

describe("PlazaCardView", () => {
  it("shows at most three badges, the streak, the class and the profile link", () => {
    const html = render(card({ pinned_badges: [1, 2, 3, 4].map(badge) }));
    expect(html).toContain("E1");
    expect(html).toContain("E3");
    expect(html).not.toContain("E4");
    expect(html).toContain("🔥 5");
    expect(html).toContain("plaza.card.flange_class");
    expect(html).toContain(`href="/ws/plaza/profile/${SUB}"`);
    expect(html).not.toContain("plaza.card.public_page");
  });

  it("adds the public page link and drops a zero streak", () => {
    const html = render(card({ streak: 0, handle: "ana", public_url: "https://x.test/@ana" }));
    expect(html).toContain('href="/ws/plaza/profile/ana"');
    expect(html).toContain('href="https://x.test/@ana"');
    expect(html).not.toContain("🔥 0");
  });
});
