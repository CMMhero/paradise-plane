/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: isi menu "More"
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { Keyboard, RefreshCw } from "lucide-react";
import { MoreMenuList } from "@/components/navigation/more-menu-list";
import type { TNavDestination } from "@/components/navigation/use-nav-destinations";

vi.mock("@plane/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
  }),
}));
vi.mock("@plane/utils", () => ({ cn: (...c: unknown[]) => c.filter(Boolean).join(" ") }));

const destination = (key: string, label: string, href: string): TNavDestination => ({
  key,
  label,
  href,
  icon: () => <svg data-icon={key} />,
  isActive: () => false,
});

const render = (favorites: TNavDestination[]) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <MoreMenuList
        favorites={favorites}
        actions={[
          { key: "refresh", label: "Refresh content", icon: RefreshCw, onSelect: () => {}, busy: true },
          { key: "shortcuts", label: "Keyboard shortcuts", icon: Keyboard, onSelect: () => {} },
        ]}
        onClose={() => {}}
        renderBadge={(key) => (key === "chat" ? <span data-badge="chat">3</span> : null)}
      />
    </MemoryRouter>
  );

describe("MoreMenuList", () => {
  it("renders favorite menus first, with links, stars and badges, then the tools", () => {
    const html = render([
      destination("plaza:/games", "Games", "/ws/plaza/games/"),
      destination("chat", "Chat", "/ws/chat/"),
    ]);
    expect(html).toContain("nav_menu.favorites_title");
    expect(html).toContain('href="/ws/plaza/games/"');
    expect(html).toContain('href="/ws/chat/"');
    expect(html).toContain('data-badge="chat"');
    // Each row carries its own star toggle (this render has no stored favorites, so unpressed).
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("nav_menu.add_favorite {&quot;name&quot;:&quot;Games&quot;}");
    expect(html.indexOf("Games")).toBeLessThan(html.indexOf("Refresh content"));
    expect(html).toContain("Keyboard shortcuts");
    expect(html).toContain('aria-busy="true"');
  });

  it("shows the empty hint when nothing is starred", () => {
    const html = render([]);
    expect(html).toContain("nav_menu.favorites_empty");
    expect(html).not.toContain('<ul class="flex flex-col">');
  });
});
