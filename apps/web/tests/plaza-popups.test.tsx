/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gaya Collection Plaza di popup orang
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Writable } from "node:stream";
import type { ReactElement, ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PLAZA_DEFAULT_STYLES, type TPlazaStyles } from "@/lib/plaza-styles";

const state = vi.hoisted(() => ({
  styles: {} as Record<string, TPlazaStyles>,
}));

vi.mock("@/hooks/use-plaza-styles", () => ({
  usePlazaStyles: (sub: string | null | undefined) => (sub && state.styles[sub]) || PLAZA_DEFAULT_STYLES,
}));
// The vendored cosmetics are Plaza's to test; here only what Space wraps around them matters.
vi.mock("@plaza/ui/cosmetics", () => ({
  ProfileFrame: ({
    cardStyle,
    background,
    children,
  }: {
    cardStyle: string;
    background: string;
    children: ReactNode;
  }) => (
    <div data-frame={cardStyle} data-bg={background}>
      {children}
    </div>
  ),
  AvatarBorder: ({ border, children }: { border: string; children: ReactNode }) => (
    <span data-border={border}>{children}</span>
  ),
  StyledName: ({ nameStyle, children }: { nameStyle: string; children: ReactNode }) => (
    <span data-name-style={nameStyle}>{children}</span>
  ),
}));

vi.mock("@plane/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@plane/utils", () => ({
  cn: (...c: unknown[]) => c.filter(Boolean).join(" "),
  getFileURL: (u: string) => u,
}));
vi.mock("mobx-react", () => ({ observer: <T,>(c: T) => c }));
vi.mock("next/navigation", () => ({ useParams: () => ({ workspaceSlug: "ws" }) }));
vi.mock("@plane/ui", () => ({ Avatar: ({ name }: { name?: string }) => <img alt={name} /> }));
vi.mock("@plane/propel/avatar", () => ({ Avatar: ({ name }: { name?: string }) => <img alt={name} /> }));
vi.mock("@plane/propel/button", () => ({
  Button: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
}));
// The real popover portals its panel to <body>; the stub renders what it would put inside.
vi.mock("@plane/propel/member-profile-card", () => ({
  MemberProfilePopover: ({
    card,
    frame,
    children,
  }: {
    card: ReactNode;
    frame?: (body: ReactNode) => ReactNode;
    children: ReactNode;
  }) => (
    <>
      {children}
      <section data-panel={frame ? "framed" : "plain"}>{frame ? frame(card) : card}</section>
    </>
  ),
  MemberProfileHeader: ({ avatar, fullName }: { avatar: ReactNode; fullName: ReactNode }) => (
    <header>
      {avatar}
      {fullName}
    </header>
  ),
  MemberProfileBadge: ({ children }: { children: ReactNode }) => <em>{children}</em>,
}));
vi.mock("@/components/chat/titik-kehadiran", () => ({
  DenganKehadiran: ({ children }: { children: ReactNode }) => <>{children}</>,
  StatusKehadiranTeks: () => null,
}));
vi.mock("@/hooks/store/use-member", () => ({
  useMember: () => ({
    getUserDetails: (id: string) => ({ id, display_name: "ana", first_name: "Ana", last_name: "Lee" }),
  }),
}));
vi.mock("@/hooks/store/user", () => ({ useUser: () => ({ data: { id: "me" } }) }));
vi.mock("@/hooks/use-paradise-module", () => ({ useParadiseModules: () => ({ isModuleEnabled: () => false }) }));
vi.mock("@/components/member-profile/use-member-profile", () => ({ useMemberProfile: () => ({ profile: null }) }));
vi.mock("@/components/member-profile/member-profile-details", () => ({
  MemberProfileDetails: () => <p>details</p>,
}));
// Plaza off here: the full Plaza profile dialog has its own tests (member-profile-plaza.test.tsx).
vi.mock("@/components/member-profile/profile-mode", () => ({
  useMemberProfileMode: () => "card",
  resolvePopoverChange: () => "set",
}));
vi.mock("@/components/member-profile/member-profile-sheet", () => ({
  MemberProfileSheet: () => null,
  loadPlazaProfileView: () => Promise.resolve(),
}));

import { PlazaCardSurface } from "@/components/plaza/plaza-cosmetics";
import { MemberProfileTrigger } from "@/components/member-profile/member-profile-trigger";
import { PanggilanMasuk } from "@/app/(all)/[workspaceSlug]/(projects)/chat/panggilan-masuk";

const FANCY: TPlazaStyles = {
  border: "legendary",
  name_style: "gold",
  card_style: "steel",
  background: "dots",
  title: "none",
  chat_bubble: "classic",
  chat_color: null,
};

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
    const stream = renderToPipeableStream(el, {
      onAllReady: () => stream.pipe(sink),
      onShellError: reject,
    });
  });

const countOf = (html: string, needle: string) => html.split(needle).length - 1;

beforeEach(() => {
  state.styles = {};
});

describe("PlazaCardSurface", () => {
  it("is just the body for the default look", () => {
    const html = renderToStaticMarkup(
      <PlazaCardSurface userId="u1" bodyClassName="body">
        hi
      </PlazaCardSurface>
    );
    expect(html).toBe('<div class="body">hi</div>');
  });

  it("shows the plain body while the cosmetics chunk loads", () => {
    state.styles.u1 = FANCY;
    const html = renderToStaticMarkup(
      <PlazaCardSurface userId="u1" bodyClassName="body">
        hi
      </PlazaCardSurface>
    );
    expect(html).toContain('<div class="body">hi</div>');
    expect(html).not.toContain("data-frame");
  });

  it("wraps the whole body in the person's frame and background once loaded", async () => {
    state.styles.u1 = FANCY;
    const html = await renderLoaded(
      <PlazaCardSurface userId="u1" bodyClassName="body" surfaceClassName="bg-layer-3">
        hi
      </PlazaCardSurface>
    );
    expect(html).toContain('data-frame="steel"');
    expect(html).toContain('data-bg="dots"');
    expect(html).toMatch(/class="rounded-xl bg-layer-3 body">hi</);
  });

  it("frames a background-only or frame-only style too", async () => {
    state.styles.u1 = { ...PLAZA_DEFAULT_STYLES, background: "sea" };
    expect(
      await renderLoaded(
        <PlazaCardSurface userId="u1" bodyClassName="body">
          hi
        </PlazaCardSurface>
      )
    ).toContain('data-bg="sea"');
  });
});

describe("MemberProfileTrigger card (chat, mentions, comments, ...)", () => {
  it("keeps the old card for the default look", async () => {
    const html = await renderLoaded(<MemberProfileTrigger userId="u1">ana</MemberProfileTrigger>);
    expect(html).toContain('data-panel="framed"');
    expect(html).toContain('<div class="flex w-72 max-w-full flex-col gap-3 p-4">');
    expect(html).not.toContain("data-frame");
    expect(html).not.toContain("data-border");
  });

  it("frames the WHOLE card once, with the ring and the styled name in the header", async () => {
    state.styles.u1 = FANCY;
    const html = await renderLoaded(<MemberProfileTrigger userId="u1">ana</MemberProfileTrigger>);
    // One frame around header + details, not a second one around the header.
    expect(countOf(html, "data-frame=")).toBe(1);
    const framed = html.slice(html.indexOf("data-frame="));
    expect(framed).toContain("<header>");
    expect(framed).toContain("details");
    expect(html).toContain('data-border="legendary"');
    expect(html).toContain('data-name-style="gold"');
    // The name stays readable text, so the style is never the only way to tell who it is.
    expect(html).toContain("Ana Lee");
  });
});

const ring = () => (
  <PanggilanMasuk userId="u1" nama="ana" video={false} onAngkat={() => {}} onTolak={() => {}} onSembunyi={() => {}} />
);

describe("PanggilanMasuk (incoming call card)", () => {
  it("looks as before for the default look and keeps the dialog's names", () => {
    const html = renderToStaticMarkup(ring());
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('id="panggilan-masuk-nama"');
    expect(html).toContain('<div class="flex flex-col gap-3 p-4">');
    expect(html).not.toContain("data-frame");
  });

  it("uses the caller's frame, ring and name style", async () => {
    state.styles.u1 = FANCY;
    const html = await renderLoaded(ring());
    expect(html).toContain('data-frame="steel"');
    expect(html).toContain('data-border="legendary"');
    expect(html).toContain('data-name-style="gold"');
    expect(html).toContain('id="panggilan-masuk-nama"');
    expect(html).toContain("chat_ui.call_ring.accept");
  });
});
