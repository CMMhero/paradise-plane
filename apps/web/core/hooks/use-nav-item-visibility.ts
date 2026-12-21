/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: satu aturan tampil untuk semua menu
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IWorkspaceSidebarNavigationItem } from "@plane/constants";
import { EUserPermissionsLevel } from "@plane/constants";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
import { useIsDirektur } from "@/hooks/use-is-direktur";
import { useParadiseModules } from "@/hooks/use-paradise-module";
// plane web imports
import { useNavPersetujuanTerlihat } from "@/plane-web/components/workspace/sidebar/sidebar-item";

/**
 * Whether this person may see a sidebar item: role access, the God Mode module switch, the menus
 * hidden from Directors (God Mode DIRECTOR_SIDEBAR_HIDES) and, for Approvals, the right to decide.
 * The sidebar, the menu-group tabs, Customize navigation and the mobile destinations all use it.
 * Pins are not part of it: they only decide whether an entry sits in the sidebar.
 */
export const useNavItemVisibility = (workspaceSlug: string | undefined) => {
  const { allowPermissions } = useUserPermissions();
  const { isNavKeyEnabled } = useParadiseModules();
  const { hiddenNavKeys } = useIsDirektur(workspaceSlug);
  const persetujuanTerlihat = useNavPersetujuanTerlihat(workspaceSlug);

  return (item: IWorkspaceSidebarNavigationItem): boolean =>
    !!workspaceSlug &&
    allowPermissions(item.access, EUserPermissionsLevel.WORKSPACE, workspaceSlug) &&
    isNavKeyEnabled(item.key) &&
    !hiddenNavKeys.includes(item.key) &&
    (item.key !== "persetujuan" || persetujuanTerlihat);
};
