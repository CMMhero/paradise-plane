/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: profil Plaza di popup orang Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Writable } from "node:stream";
import type { ReactElement, ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const state = vi.hoisted(() => ({
  availability: "available" as string | undefined,
  features: undefined as string[] | undefined,
  swr: { data: undefined as unknown, error: undefined as unknown },
  popover: null as null | ((next: boolean, details: { reason: string }) => void),
}));

vi.mock("@/hooks/use-plaza", () => ({
  usePlazaAvailability: () => ({ availability: state.availability, features: state.features }),
  plazaTokens: { getToken: async () => "t" },
}));
vi.mock("@/hooks/use-plaza-styles", () => ({
  usePlazaStyles: () => ({ border: "none", name_style: "plain", card_style: "steel", background: "none" }),
}));
vi.mock("@/hooks/use-plaza-card", () => ({
  usePlazaCard: () => ({ card: { handle: "ana" }, isLoading: false, isAvailable: true }),
}));
vi.mock("swr", () => ({ default: () => state.swr }));
vi.mock("@plane/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@plane/utils", () => ({
  cn: (...c: unknown[]) => c.filter(Boolean).join(" "),
  getFileURL: (u: string) => u,
}));
vi.mock("@plane/propel/button", () => ({ getButtonStyling: () => "btn" }));
vi.mock("mobx-react", () => ({ observer: <T,>(c: T) => c }));
vi.mock("next/navigation", () => ({ useParams: () => ({ workspaceSlug: "ws" }) }));
vi.mock("@plane/ui", () => ({ Avatar: ({ name }: { name?: string }) => <img alt={name} /> }));
// The real dialog portals to <body>, which a server render leaves empty; the stub renders in place.
vi.mock("@plane/propel/dialog", () => ({
  Dialog: Object.assign(({ children }: { children: ReactNode }) => <>{children}</>, {
    Panel: ({ children, width }: { children: ReactNode; width: string }) => (
      <div data-sheet-width={width}>{children}</div>
    ),
    Title: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  }),
  EDialogWidth: { SM: "sm", XXXL: "3xl" },
}));
vi.mock("@plane/propel/member-profile-card", () => ({
  MemberProfilePopover: ({
    card,
    children,
    onOpenChange,
  }: {
    card: ReactNode;
    children: ReactNode;
    onOpenChange: (next: boolean, details: { reason: string }) => void;
  }) => {
    state.popover = onOpenChange;
    return (
      <>
        {children}
        <section>{card}</section>
      </>
    );
  },
  MemberProfileHeader: ({ fullName }: { fullName: ReactNode }) => <header>{fullName}</header>,
  MemberProfileBadge: ({ children }: { children: ReactNode }) => <em>{children}</em>,
}));
vi.mock("@/components/chat/titik-kehadiran", () => ({
  DenganKehadiran: ({ children }: { children: ReactNode }) => <>{children}</>,
  StatusKehadiranTeks: () => null,
}));
vi.mock("@/components/plaza/plaza-cosmetics", () => ({
  PlazaAvatarBorder: ({ children }: { children: ReactNode }) => <>{children}</>,
  PlazaName: ({ children }: { children: ReactNode }) => <>{children}</>,
  PlazaCardSurface: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/store/use-member", () => ({
  useMember: () => ({ getUserDetails: (id: string) => ({ id, display_name: "ana", first_name: "Ana" }) }),
}));
vi.mock("@/hooks/store/user", () => ({ useUser: () => ({ data: { id: "me" } }) }));
vi.mock("@/hooks/use-paradise-module", () => ({ useParadiseModules: () => ({ isModuleEnabled: () => false }) }));
vi.mock("@/components/member-profile/use-member-profile", () => ({ useMemberProfile: () => ({ profile: null }) }));
vi.mock("@/components/member-profile/member-profile-details", () => ({
  MemberProfileDetails: ({ onOpenProfile }: { onOpenProfile?: () => void }) => (
    <p>{onOpenProfile ? "details:opens-plaza" : "details:links"}</p>
  ),
  MemberProfileActionsRow: () => <nav>space-actions</nav>,
}));
// Plaza's own pieces are Plaza's to test; here only what Space puts around them matters.
vi.mock("@plaza/ui/root", () => ({ PlazaRoot: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@plaza/ui/profile-card", () => ({
  ProfileCard: ({ view, actions }: { view: { name: string }; actions: ReactNode }) => (
    <article data-plaza-card={view.name}>{actions}</article>
  ),
}));
vi.mock("@plaza/ui/profile-showcase", () => ({ ProfileShowcase: () => <aside>showcase</aside> }));
vi.mock("@plaza/ui/profiles-api", () => ({ fetchProfile: async () => ({}) }));

import { MemberProfileTrigger } from "@/components/member-profile/member-profile-trigger";
import { MemberProfileSheet } from "@/components/member-profile/member-profile-sheet";
import { pickMemberProfileMode, resolvePopoverChange } from "@/components/member-profile/profile-mode";
import PlazaProfileView from "@/components/plaza/plaza-profile-view";

const inRouter = (el: ReactElement) => <MemoryRouter>{el}</MemoryRouter>;

/** Renders on the server and waits for every lazy chunk, like a client that finished loading. */
const renderLoaded = (el: ReactElement) =>
  new Promise<string>((resolve, reject) => {
    let html = "";
    const sink = new Writable({
      write(chunk, _enc, done) {
        html += chunk.toString();
        done();
      },
    });
    sink.on("finish", () => resolve(html));
    const stream = renderToPipeableStream(inRouter(el), {
      onAllReady: () => stream.pipe(sink),
      onShellError: reject,
    });
  });

beforeEach(() => {
  state.availability = "available";
  state.features = undefined;
  state.swr = { data: undefined, error: undefined };
  state.popover = null;
});

describe("pickMemberProfileMode", () => {
  it("opens Plaza's profile when Plaza is open to the viewer and Profiles is on", () => {
    expect(pickMemberProfileMode("available", undefined)).toBe("plaza");
    expect(pickMemberProfileMode("available", ["profiles"])).toBe("plaza");
  });

  it("falls back to the Space card otherwise", () => {
    expect(pickMemberProfileMode("available", ["arena", "lobby"])).toBe("card");
    expect(pickMemberProfileMode("available", [])).toBe("card");
    expect(pickMemberProfileMode("not_configured", undefined)).toBe("card");
    expect(pickMemberProfileMode("no_access", undefined)).toBe("card");
    // Still asking: never make a click wait for Plaza.
    expect(pickMemberProfileMode(undefined, undefined)).toBe("card");
  });
});

describe("resolvePopoverChange", () => {
  it("opens the full profile on a press with Plaza on, card open or not", () => {
    expect(resolvePopoverChange("plaza", false, true, "trigger-press")).toBe("sheet");
    expect(resolvePopoverChange("plaza", true, false, "trigger-press")).toBe("sheet");
  });

  it("keeps the Space card behaviour with Plaza off", () => {
    expect(resolvePopoverChange("card", false, true, "trigger-press")).toBe("set");
    expect(resolvePopoverChange("card", true, false, "trigger-press")).toBe("keep");
  });

  it("lets Escape and outside presses close the hover card either way", () => {
    expect(resolvePopoverChange("plaza", true, false, "escape-key")).toBe("set");
    expect(resolvePopoverChange("plaza", true, false, "outside-press")).toBe("set");
  });
});

describe("MemberProfileTrigger", () => {
  it("with Plaza on, the hover card's header and View profile open the full profile", () => {
    const html = renderToStaticMarkup(
      <MemberProfileTrigger userId="u1" openOnHover>
        @ana
      </MemberProfileTrigger>
    );
    expect(html).toContain('<button type="button" tabindex="-1"');
    expect(html).toContain("details:opens-plaza");
  });

  it("with Plaza off, the card is the plain Space card with its page links", () => {
    state.availability = "not_configured";
    const html = renderToStaticMarkup(<MemberProfileTrigger userId="u1">@ana</MemberProfileTrigger>);
    expect(html).not.toContain('tabindex="-1"');
    expect(html).toContain("details:links");
  });
});

const sheet = () => (
  <MemberProfileSheet workspaceSlug="ws" userId="u1" name="ana" onClose={() => {}} fallback={<p>compact-card</p>} />
);

describe("MemberProfileSheet", () => {
  it("shows a skeleton while Plaza's chunk loads, with the Space actions already in the footer", () => {
    const html = renderToStaticMarkup(inRouter(sheet()));
    expect(html).toContain('data-sheet-width="3xl"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("space-actions");
    expect(html).not.toContain("compact-card");
  });

  it("renders Plaza's profile card once loaded, linking to the Plaza profile page inside Space", async () => {
    state.swr = { data: { name: "Ana", hold: null }, error: undefined };
    const html = await renderLoaded(sheet());
    expect(html).toContain('data-plaza-card="Ana"');
    expect(html).toContain('href="/ws/plaza/profile/ana"');
    expect(html).toContain("showcase");
    expect(html).toContain("space-actions");
  });
});

const view = () =>
  renderToStaticMarkup(
    <PlazaProfileView
      workspaceSlug="ws"
      features={undefined}
      userId="u1"
      headerActions={<a href="/x">full</a>}
      loading={<p>loading</p>}
      onUnavailable={() => {}}
    />
  );

describe("PlazaProfileView", () => {
  it("shows the loading state until the profile arrives", () => {
    expect(view()).toContain("loading");
  });

  it("never renders a half profile when the request fails (the dialog falls back)", () => {
    state.swr = { data: undefined, error: new Error("404") };
    const html = view();
    expect(html).toContain("loading");
    expect(html).not.toContain("data-plaza-card");
  });

  it("hides the showcase of a profile on hold", () => {
    state.swr = { data: { name: "Ana", hold: { reason: "x" } }, error: undefined };
    const html = view();
    expect(html).toContain('data-plaza-card="Ana"');
    expect(html).not.toContain("showcase");
  });
});
