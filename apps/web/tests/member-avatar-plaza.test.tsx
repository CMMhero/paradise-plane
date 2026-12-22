/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gaya Collection Plaza di seluruh Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("mobx-react", () => ({ observer: <T,>(c: T) => c }));
vi.mock("@plane/propel/icons", () => ({ MembersPropertyIcon: () => <i /> }));
vi.mock("@plane/utils", () => ({
  cn: (...c: unknown[]) => c.filter(Boolean).join(" "),
  getFileURL: (u: string) => u,
}));
vi.mock("@plane/ui", () => ({
  Avatar: ({ name, size }: { name?: string; size?: unknown }) => <img alt={name} data-size={String(size)} />,
  AvatarGroup: ({ children }: { children: ReactNode }) => <div data-group>{children}</div>,
}));
vi.mock("@/hooks/store/use-member", () => ({
  useMember: () => ({ getUserDetails: (id: string) => (id === "gone" ? undefined : { id, display_name: id }) }),
}));
vi.mock("@/components/member-profile/member-profile-trigger", () => ({
  MemberProfileTrigger: ({ children }: { children: ReactNode }) => <span data-trigger>{children}</span>,
}));
vi.mock("@/components/plaza/plaza-cosmetics", () => ({
  PlazaAvatarBorder: ({ userId, size, children }: { userId: string; size: number; children: ReactNode }) => (
    <span data-ring={userId} data-ring-size={size}>
      {children}
    </span>
  ),
}));

import { ButtonAvatars } from "@/components/dropdowns/member/avatar";

describe("ButtonAvatars", () => {
  it.each([
    ["sm", 16],
    ["md", 20],
    ["base", 24],
    ["lg", 28],
    [36, 36],
  ] as const)("wraps a single avatar of size %s in the person's ring at %ipx", (size, px) => {
    const html = renderToStaticMarkup(<ButtonAvatars showTooltip={false} userIds="u1" size={size} />);
    expect(html).toContain('data-ring="u1"');
    expect(html).toContain(`data-ring-size="${px}"`);
  });

  it("keeps the ring inside the profile trigger and around every avatar of a group", () => {
    const html = renderToStaticMarkup(<ButtonAvatars showTooltip userIds={["u1", "u2", "gone"]} showProfileCard />);
    expect(html).toContain("data-group");
    expect(html).toContain('data-ring="u1"');
    expect(html).toContain('data-ring="u2"');
    expect(html).not.toContain('data-ring="gone"');
    expect(html.indexOf("data-trigger")).toBeLessThan(html.indexOf("data-ring"));
  });
});
