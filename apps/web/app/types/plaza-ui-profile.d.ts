/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: profil Plaza di popup orang Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// Vite aliases (vite.config.ts) for the parts of Plaza's profile popup that Space composes in its
// own dialog (core/components/plaza/plaza-profile-view.tsx): Plaza's root providers, the profile
// card, the showcase strip and the profile request. @plaza/ui does not export them, and a
// tsconfig "paths" entry into the vendored source trips TS6307, so they are typed here by hand,
// as app/types/plaza-ui-cosmetics.d.ts does. Keep in step with the vendored files on
// `pnpm plaza:sync`.

declare module "@plaza/ui/root" {
  import type { ReactNode } from "react";
  import type { GetToken } from "@plaza/ui";

  export function PlazaRoot(props: {
    apiBase?: string;
    getToken: GetToken;
    location: { basePath: string; workspaceSlug: string; mode: "app" | "device" };
    features?: readonly string[];
    children: ReactNode;
  }): ReactNode;
}

declare module "@plaza/ui/profile-card" {
  import type { ReactNode } from "react";
  import type { EquippedStyles, ProfileView } from "@plaza/contracts";

  const cardModelBrand: unique symbol;
  /** Opaque: only `modelOf` makes one and only `ProfileHeader` reads it. */
  export type CardModel = { readonly [cardModelBrand]: true };

  export function modelOf(view: ProfileView, showEmpty?: boolean): CardModel;

  /** The hero alone: cover, avatar border, name style, level, bio. No sections. */
  export function ProfileHeader(props: {
    card: CardModel;
    status?: ReactNode;
    actions?: ReactNode;
    styles?: EquippedStyles;
  }): ReactNode;

  export function ProfileCard(props: {
    view: ProfileView;
    status?: ReactNode;
    actions?: ReactNode;
    showEmpty?: boolean;
    styles?: EquippedStyles;
    after?: ReactNode;
  }): ReactNode;
}

declare module "@plaza/ui/profile-showcase" {
  import type { ReactNode } from "react";

  export function ProfileShowcase(props: { sub: string; name: string }): ReactNode;
}

declare module "@plaza/ui/profiles-api" {
  import type { ProfileView } from "@plaza/contracts";

  /** Throws Plaza's `ApiError` (404 when the person has no profile). */
  export function fetchProfile(key: string): Promise<ProfileView>;
}
