/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
// plane imports
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { BookOpen, Stamp } from "lucide-react";
import { IntakeIcon, ModuleIcon, PageIcon, ViewsIcon, WorkItemsIcon } from "@plane/propel/icons";
import type { EUserProjectRoles, IInstanceConfig, IPartialProject } from "@plane/types";
import type { TNavigationItem } from "@/components/navigation/tab-navigation-root";
import { useInstance } from "@/hooks/store/use-instance";
import { useFolderWikiProject } from "@/hooks/use-pohon-wiki";
import { WIKI_MATERIALS_NAV_KEY, isNavKeyEnabled } from "@/lib/paradise-modules";

type UseNavigationItemsProps = {
  workspaceSlug: string;
  projectId: string;
  project?: Pick<IPartialProject, "id" | "module_view" | "issue_views_view" | "page_view" | "inbox_view">;
  allowPermissions: (
    access: EUserPermissions[] | EUserProjectRoles[],
    level: EUserPermissionsLevel,
    workspaceSlug: string,
    projectId: string
  ) => boolean;
};

type ProjectNavigationProps = UseNavigationItemsProps & {
  /** The department has a Wiki folder this person may open (its Materials tab). */
  hasMaterials: boolean;
  config: Partial<IInstanceConfig> | undefined;
};

/**
 * The tabs of one department this person may open, in order. Pure, so the lobby's "Go to" list
 * (`lobby-destinations.ts`) runs the same rules over every joined department.
 */
export const projectNavigationItems = (props: ProjectNavigationProps): TNavigationItem[] => {
  const { workspaceSlug, projectId, project, allowPermissions, hasMaterials, config } = props;
  // Modul yang dimatikan di God Mode > Features (Views) tidak muncul sebagai tab.
  const items: TNavigationItem[] = [
    {
      i18n_key: "sidebar.work_items",
      key: "work_items",
      name: "Work items",
      href: `/${workspaceSlug}/projects/${projectId}/issues`,
      icon: WorkItemsIcon,
      access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER, EUserPermissions.GUEST],
      shouldRender: true,
      sortOrder: 1,
    },
    {
      i18n_key: "sidebar.modules",
      key: "modules",
      name: "Modules",
      href: `/${workspaceSlug}/projects/${projectId}/modules`,
      icon: ModuleIcon,
      access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
      shouldRender: !!project?.module_view,
      sortOrder: 3,
    },
    {
      i18n_key: "sidebar.views",
      key: "views",
      name: "Views",
      href: `/${workspaceSlug}/projects/${projectId}/views`,
      icon: ViewsIcon,
      access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER, EUserPermissions.GUEST],
      shouldRender: !!project?.issue_views_view,
      sortOrder: 4,
    },
    {
      i18n_key: "sidebar.pages",
      key: "pages",
      name: "Pages",
      href: `/${workspaceSlug}/projects/${projectId}/pages`,
      icon: PageIcon,
      access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER, EUserPermissions.GUEST],
      shouldRender: !!project?.page_view,
      sortOrder: 5,
    },
    {
      i18n_key: "sidebar.intake",
      key: "intake",
      name: "Intake",
      href: `/${workspaceSlug}/projects/${projectId}/intake`,
      icon: IntakeIcon,
      access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER, EUserPermissions.GUEST],
      shouldRender: !!project?.inbox_view,
      sortOrder: 6,
    },
    // Paradise: antrean persetujuan (KEP-55), cermin item di sidebar
    // (`project-navigation.tsx`) supaya tab header dan sidebar sama.
    {
      i18n_key: "sidebar.persetujuan",
      key: "persetujuan",
      name: "Approval",
      href: `/${workspaceSlug}/projects/${projectId}/persetujuan`,
      icon: Stamp,
      access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
      shouldRender: true,
      sortOrder: 7,
    },
    // Paradise KEP-97: materi Wiki departemen ini. Ikut modul Wiki (God Mode)
    // dan hanya tampil kalau project ini milik departemen yang punya folder Wiki.
    {
      i18n_key: "wiki_ui.tab.title",
      key: WIKI_MATERIALS_NAV_KEY,
      name: "Materials",
      href: `/${workspaceSlug}/projects/${projectId}/materials`,
      icon: BookOpen,
      access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
      shouldRender: hasMaterials,
      sortOrder: 8,
    },
  ];
  const shown = items.filter(
    (item) =>
      item.shouldRender &&
      isNavKeyEnabled(config, item.key) &&
      allowPermissions(item.access, EUserPermissionsLevel.PROJECT, workspaceSlug, project?.id ?? "")
  );
  // oxlint-disable-next-line unicorn/no-array-sort -- a fresh array; lib is ES2022 so toSorted does not type-check
  return shown.sort((a, b) => a.sortOrder - b.sortOrder);
};

/**
 * The department tabs, in order: the header tab bar, the sidebar accordion
 * (`ProjectNavigation`) and the default-tab picker all read this one list.
 * Cycles are gone (KEP-53), so they have no entry.
 */
export const useNavigationItems = ({
  workspaceSlug,
  projectId,
  project,
  allowPermissions,
}: UseNavigationItemsProps): TNavigationItem[] => {
  const { config } = useInstance();
  const hasMaterials = !!useFolderWikiProject(
    workspaceSlug,
    projectId,
    isNavKeyEnabled(config, WIKI_MATERIALS_NAV_KEY)
  );
  return useMemo(
    () => projectNavigationItems({ workspaceSlug, projectId, project, allowPermissions, hasMaterials, config }),
    [workspaceSlug, projectId, project, allowPermissions, hasMaterials, config]
  );
};
