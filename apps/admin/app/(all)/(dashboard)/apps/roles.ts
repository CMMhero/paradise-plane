/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TInternalApp, TInternalAppRole, TInternalAppRoleDef } from "@plane/types";

/** Built-in "no access". Never part of an app's catalogue. */
export const NO_ACCESS = "none";

/** Same rule as the server (plane/authentication/oidc/peran.py). */
export const ROLE_KEY_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;

/** Catalogue of a newly registered app; matches the server default. */
export const STARTER_ROLES: TInternalAppRoleDef[] = [
  { key: "admin", label: "Admin" },
  { key: "member", label: "Member" },
];

/** Label of a role key in this app. Unknown keys show as the raw key so they stand out. */
export const roleLabel = (roles: TInternalAppRoleDef[], key: TInternalAppRole, noAccess: string): string =>
  key === NO_ACCESS ? noAccess : (roles.find((r) => r.key === key)?.label ?? key);

/** Every role a person can be given in this app, in catalogue order, then no access. */
export const roleChoices = (app: Pick<TInternalApp, "roles">, noAccess: string): TInternalAppRoleDef[] => [
  ...app.roles,
  { key: NO_ACCESS, label: noAccess },
];
