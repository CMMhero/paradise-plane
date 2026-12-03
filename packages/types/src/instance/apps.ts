/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: internal apps that sign in with Space (OIDC)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/** What a person may do inside an app. No row = no access. */
export type TInternalAppRole = "admin" | "member";

/** An internal app registered in God Mode (`/api/instances/apps/`). */
export type TInternalApp = {
  id: string;
  slug: string;
  name: string;
  base_url: string;
  redirect_uris: string[];
  post_logout_redirect_uris: string[];
  is_active: boolean;
  client_id: string;
  /** How many people have a role in this app. */
  access_count: number;
  created_at: string;
  updated_at: string;
};

export type TInternalAppCreate = {
  slug: string;
  name: string;
  base_url: string;
  redirect_uris: string[];
  post_logout_redirect_uris: string[];
  is_active: boolean;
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

export type TInternalAppAccess = {
  id: string;
  role: TInternalAppRole;
  created_at: string;
  updated_at: string;
  user: TInternalAppAccessUser;
};

export type TInternalAppAccessCreate = { user_id: string; role: TInternalAppRole };
