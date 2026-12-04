/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: internal apps that sign in with Space (OIDC)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * A role key of one app, as sent to the app in the `role` claim (for example
 * "superadmin", "pic"), or "none" = no access. Keys are per app: see `TInternalApp.roles`.
 */
export type TInternalAppRole = string;

/** One entry in an app's role catalogue. The key never changes once created; the label can. */
export type TInternalAppRoleDef = { key: string; label: string };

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
  /** Role of every active Space account that has no override, including people who join later. A key of `roles`, or "none". */
  default_role: TInternalAppRole;
  /** The app's own roles, in display order. "none" (no access) is built in and never listed. */
  roles: TInternalAppRoleDef[];
  client_id: string;
  /** Overrides per role key, "none" included. Keys without overrides are absent. */
  role_counts: Record<string, number>;
  /** People with any override. */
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
  default_role?: TInternalAppRole;
  /** Create only. Defaults to Admin + Member. Change later with `replaceRoles`. */
  roles?: TInternalAppRoleDef[];
};

export type TInternalAppUpdate = Partial<Omit<TInternalAppCreate, "roles">>;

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

/** Body of the CSV import. `apply: false` (default) only previews. */
export type TInternalAppRoleImport = { csv: string; apply?: boolean };

export type TInternalAppRoleImportChange = {
  user_id: string;
  email: string;
  name: string;
  /** The override before the import, or null = the person had the default role. */
  from: TInternalAppRole | null;
  from_label: string;
  to: TInternalAppRole;
  to_label: string;
};

/** Preview or result of a CSV import. Identical shape; `applied` tells which. */
export type TInternalAppRoleImportReport = {
  applied: boolean;
  /** Rows that change someone's role. */
  set: number;
  /** Rows whose role the person already has (override or default). */
  unchanged: number;
  changes: TInternalAppRoleImportChange[];
  /** Emails with no active Space account. */
  unknown_emails: string[];
  /** Rows whose role is not one of this app's keys or "none". */
  unknown_roles: { line: number; email: string; role: string }[];
  /** Emails listed more than once. The last row wins. */
  duplicates: string[];
  /** Line numbers that do not have exactly two values. */
  invalid_lines: number[];
};
