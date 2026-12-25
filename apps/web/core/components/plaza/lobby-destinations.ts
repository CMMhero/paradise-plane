/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: daftar "Go to" di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Every page of Space this person may open, for the "Go to" list on the lobby's computers and
 * lift screens. Built from the same lists and rules as Space's own menus, never a second list:
 * the sidebar (`useNavDestinations`), each joined department's tabs (`projectNavigationItems`) and
 * settings (`getGroupedProjectSettings`), workspace settings, profile settings, and the internal
 * apps this person has a role in. A new menu entry shows up here by itself, and a page someone
 * cannot open in Space is never in their list.
 */

import type { ComponentType } from "react";
import {
  EUserPermissions,
  EUserPermissionsLevel,
  getGroupedProjectSettings,
  GROUPED_PROFILE_SETTINGS,
  GROUPED_WORKSPACE_SETTINGS,
  PROFILE_SETTINGS_CATEGORIES,
  PROJECT_SETTINGS_CATEGORIES,
  WORKSPACE_SETTINGS_CATEGORIES,
} from "@plane/constants";
import type { EUserWorkspaceRoles, IInstanceConfig, IPartialProject } from "@plane/types";
import { joinUrlPath } from "@plane/utils";
import type { HostScreenApp } from "@plaza/ui";
// lib
import { isNavKeyEnabled } from "@/lib/paradise-modules";
import { isProfileTabAvailable } from "@/lib/profile-tabs";
// plane web imports
import { projectNavigationItems } from "@/plane-web/components/navigations/use-navigation-items";

type TIcon = ComponentType<{ className?: string }>;

/** `HostDestination` of @plaza/ui, whose vendored copy gets the type with the next Plaza sync. */
export type TLobbyDestination = {
  id: string;
  label: string;
  group: string;
  href: string;
  detail?: string | null;
  keywords?: readonly string[];
  icon?: TIcon;
  /** Plaza's lobby panel that shows the same thing. */
  panel?: "inbox" | "wiki" | "links" | "stickies" | "announcements" | "screen";
  /** Its group starts folded: a long list of departments would push the rest out of sight. */
  folded?: boolean;
  /** Another app at Space's address: it cannot open in the page window. */
  newTab?: boolean;
};

/**
 * Sidebar entries the lobby has its own panel for, with a link to the full page in it. The rest open
 * Space's page in the lobby's page window (lobby-page.tsx).
 */
export const LOBBY_PANELS: Readonly<Record<string, TLobbyDestination["panel"]>> = {
  inbox: "inbox",
  stickies: "stickies",
  quick_links: "links",
  pengumuman: "announcements",
  wiki: "wiki",
};

type TAllow = Parameters<typeof projectNavigationItems>[0]["allowPermissions"];

export type TLobbyDestinationInput = {
  slug: string;
  t: (key: string) => string;
  /** The sidebar's pages, already filtered by its own rules (`useNavDestinations`). */
  sidebar: readonly { key: string; label: string; href?: string; icon?: TIcon }[];
  /** Joined departments, in sidebar order. Empty when the Departments module is off. */
  projects: readonly IPartialProject[];
  /** The department has a Wiki folder this person may open. */
  hasMaterials: (projectId: string) => boolean;
  allowPermissions: (
    access: Parameters<TAllow>[0] | EUserWorkspaceRoles[],
    level: EUserPermissionsLevel,
    workspaceSlug: string,
    projectId?: string
  ) => boolean;
  config: IInstanceConfig | undefined;
  settingsIcon?: { workspace?: Partial<Record<string, TIcon>>; profile?: Partial<Record<string, TIcon>> };
  apps: readonly HostScreenApp[];
  /** God Mode's address for a Super Admin, else null. */
  godMode: string | null;
};

export function lobbyDestinations(input: TLobbyDestinationInput): TLobbyDestination[] {
  const { slug, t, allowPermissions, config } = input;
  const out: TLobbyDestination[] = [];

  const workspace = t("sidebar.workspace");
  for (const { key, label, href, icon } of input.sidebar)
    if (href) out.push({ id: `nav:${key}`, label, group: workspace, href, icon, panel: LOBBY_PANELS[key] });

  for (const app of input.apps)
    out.push({
      id: app.id,
      label: app.title,
      group: t("workspace_settings.settings.applications.internal_apps"),
      href: app.url,
      detail: app.description ?? null,
      panel: "screen",
    });

  const account = t("profile_settings");
  for (const { key, i18n_label } of PROFILE_SETTINGS_CATEGORIES.flatMap((c) => GROUPED_PROFILE_SETTINGS[c]))
    if (isProfileTabAvailable(config, key))
      out.push({
        id: `account:${key}`,
        label: t(i18n_label),
        group: account,
        href: `/settings/profile/${key}/`,
        icon: input.settingsIcon?.profile?.[key],
        folded: true,
      });

  const settings = t("workspace_settings.label");
  for (const item of WORKSPACE_SETTINGS_CATEGORIES.flatMap((c) => GROUPED_WORKSPACE_SETTINGS[c]))
    if (allowPermissions(item.access, EUserPermissionsLevel.WORKSPACE, slug))
      out.push({
        id: `settings:${item.key}`,
        label: t(item.i18n_label),
        group: settings,
        href: joinUrlPath(slug, item.href),
        icon: input.settingsIcon?.workspace?.[item.key],
        folded: true,
      });
  if (input.godMode)
    out.push({
      id: "god-mode",
      label: "God Mode",
      group: settings,
      href: input.godMode,
      keywords: ["admin", "instance"],
      folded: true,
      newTab: true,
    });

  const projectSettings = getGroupedProjectSettings();
  for (const project of input.projects) {
    const common = { group: project.name, folded: true, keywords: [project.identifier] };
    for (const tab of projectNavigationItems({
      workspaceSlug: slug,
      projectId: project.id,
      project,
      allowPermissions,
      hasMaterials: input.hasMaterials(project.id),
      config,
    }))
      out.push({
        ...common,
        id: `project:${project.id}:${tab.key}`,
        label: t(tab.i18n_key),
        href: tab.href,
        icon: tab.icon as TIcon,
      });
    // Same rule as "Archives" in the department's own menu.
    if (
      isNavKeyEnabled(config, "archives") &&
      allowPermissions(
        [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
        EUserPermissionsLevel.PROJECT,
        slug,
        project.id
      )
    )
      out.push({
        ...common,
        id: `project:${project.id}:archives`,
        label: t("archives"),
        href: `/${slug}/projects/${project.id}/archives/issues`,
      });
    for (const item of PROJECT_SETTINGS_CATEGORIES.flatMap((c) => projectSettings[c]))
      if (allowPermissions(item.access, EUserPermissionsLevel.PROJECT, slug, project.id))
        out.push({
          ...common,
          id: `project:${project.id}:settings:${item.key}`,
          label: t(item.i18n_label),
          detail: t("settings"),
          href: `/${slug}/settings/projects/${project.id}${item.href}/`,
        });
  }
  return out;
}
