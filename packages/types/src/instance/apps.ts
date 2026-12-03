/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: internal apps that sign in with Space (OIDC)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/** What a person may do inside an app. "none" = no access. */
export type TInternalAppRole = "admin" | "member" | "none";

/** What every active Space account gets without an override. */
export type TInternalAppDefaultRole = "member" | "none";

/** An internal app registered in God Mode (`/api/instances/apps/`). */
export type TInternalApp = {
  id: string;
  slug: string;
  name: string;
  /** One sentence shown on the Space sign-in screen for this app. */
  description: string;
  /** Space path of the app's logo, fetched by Space from `<base_url>/favicon.svg`. Prefix the API base URL. */
  logo_url: string;
  base_url: string;
  redirect_uris: string[];
  post_logout_redirect_uris: string[];
  is_active: boolean;
  /** Role of every active Space account that has no override, including people who join later. */
  default_role: TInternalAppDefaultRole;
  client_id: string;
  /** People with an explicit admin override. */
  admin_count: number;
  /** People with any override (admin, member or none). */
  override_count: number;
  created_at: string;
  updated_at: string;
};

export type TInternalAppCreate = {
  slug: string;
  name: string;
  description?: string;
  base_url: string;
  redirect_uris: string[];
  post_logout_redirect_uris: string[];
  is_active: boolean;
  /** Defaults to "member" on create. */
  default_role?: TInternalAppDefaultRole;
};

export type TInternalAppUpdate = Partial<TInternalAppCreate>;

/** The create response is the only place besides "Regenerate secret" that carries the secret. */
export type TInternalAppCreated = TInternalApp & { client_secret: string };

export type TInternalAppSecret = { client_secret: string };

export type TInternalAppAccessUser = {
  id: string;
  email: string;
  display_name: string;
  full_name: string;
  avatar_url: string | null;
  department: string;
  is_active: boolean;
};

/** One per-person override of the app's default role. */
export type TInternalAppAccess = {
  id: string;
  role: TInternalAppRole;
  created_at: string;
  updated_at: string;
  user: TInternalAppAccessUser;
};

/** Upsert: creates the override or changes its role. */
export type TInternalAppAccessCreate = { user_id: string; role: TInternalAppRole };
