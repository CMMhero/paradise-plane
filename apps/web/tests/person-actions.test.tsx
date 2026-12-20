/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: aksi orang (profil Plaza + DM)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";

const state = vi.hoisted(() => ({
  me: "me",
  chat: true,
  plaza: { card: null as { handle: string | null } | null, isLoading: false, isAvailable: true },
}));

vi.mock("@plane/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@plane/propel/button", () => ({ getButtonStyling: () => "btn" }));
vi.mock("@plane/utils", () => ({ cn: (...c: unknown[]) => c.filter(Boolean).join(" ") }));
vi.mock("mobx-react", () => ({ observer: <T,>(c: T) => c }));
vi.mock("@/hooks/store/user", () => ({ useUser: () => ({ data: { id: state.me } }) }));
vi.mock("@/hooks/use-paradise-module", () => ({ useParadiseModules: () => ({ isModuleEnabled: () => state.chat }) }));
vi.mock("@/hooks/use-plaza-card", () => ({ usePlazaCard: () => state.plaza }));

import { dmPath, PersonActions, PersonActionsView } from "@/components/plaza/person-actions";

const render = (el: React.ReactElement) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>);
const reset = () => {
  state.me = "me";
  state.chat = true;
  state.plaza = { card: { handle: "ana" }, isLoading: false, isAvailable: true };
};
const actions = (props: { userId?: string; isActive?: boolean } = {}) =>
  render(<PersonActions workspaceSlug="ws" userId={props.userId ?? "u1"} isActive={props.isActive} />);

describe("PersonActionsView", () => {
  it("renders both links, and nothing when neither applies", () => {
    const html = render(<PersonActionsView messagePath="/ws/chat?dengan=u1" profilePath="/ws/plaza/profile/ana" />);
    expect(html).toContain('href="/ws/chat?dengan=u1"');
    expect(html).toContain('href="/ws/plaza/profile/ana"');
    expect(render(<PersonActionsView messagePath={null} profilePath={null} />)).toBe("");
  });
});

describe("PersonActions", () => {
  it("links Message to the chat DM and View profile to the Plaza handle", () => {
    reset();
    const html = actions();
    expect(html).toContain(`href="${dmPath("ws", "u1")}"`);
    expect(html).toContain('href="/ws/plaza/profile/ana"');
  });

  it("falls back to the user id while the Plaza card loads", () => {
    reset();
    state.plaza = { card: null, isLoading: true, isAvailable: true };
    expect(actions()).toContain('href="/ws/plaza/profile/u1"');
  });

  it("hides Message for yourself, deactivated accounts and with Chat off", () => {
    reset();
    expect(actions({ userId: "me" })).not.toContain("profil_ui.send_message");
    expect(actions({ isActive: false })).not.toContain("profil_ui.send_message");
    state.chat = false;
    expect(actions()).not.toContain("profil_ui.send_message");
  });

  it("hides View profile when Plaza is off or does not know the person", () => {
    reset();
    state.plaza = { card: null, isLoading: false, isAvailable: false };
    expect(actions()).not.toContain("plaza.card.view_profile");
    state.plaza = { card: null, isLoading: false, isAvailable: true };
    expect(actions()).not.toContain("plaza.card.view_profile");
  });
});
