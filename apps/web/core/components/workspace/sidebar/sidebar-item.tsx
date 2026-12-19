/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
// plane imports
import type { IWorkspaceSidebarNavigationItem } from "@plane/constants";
import { EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { joinUrlPath } from "@plane/utils";
// components
import { NavFavoriteToggle } from "@/components/navigation/nav-favorite-toggle";
import { SidebarNavItem } from "@/components/sidebar/sidebar-navigation";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";
import { useUser, useUserPermissions } from "@/hooks/store/user";
import { useIsDirektur } from "@/hooks/use-is-direktur";
import { useParadiseModules } from "@/hooks/use-paradise-module";
// plane web imports
import { getSidebarNavigationItemIcon } from "@/plane-web/components/workspace/sidebar/helper";

type Props = {
  item: IWorkspaceSidebarNavigationItem;
  additionalRender?: (itemKey: string, workspaceSlug: string) => ReactNode;
};

export const SidebarItemBase = observer(function SidebarItemBase({ item, additionalRender }: Props) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { workspaceSlug } = useParams();
  const { allowPermissions } = useUserPermissions();
  const { data } = useUser();
  const { isNavKeyEnabled } = useParadiseModules();
  const { hiddenNavKeys } = useIsDirektur(workspaceSlug?.toString());

  const { toggleSidebar } = useAppTheme();

  const handleLinkClick = () => {
    if (window.innerWidth < 1024) toggleSidebar();
  };

  const slug = workspaceSlug?.toString() || "";

  if (!allowPermissions(item.access, EUserPermissionsLevel.WORKSPACE, slug)) return null;
  // Modul yang dimatikan Super Admin di God Mode > Features.
  if (!isNavKeyEnabled(item.key)) return null;
  // Menu yang disembunyikan dari Direktur (God Mode, DIRECTOR_SIDEBAR_HIDES).
  if (hiddenNavKeys.includes(item.key)) return null;

  const itemHref =
    item.key === "your_work" && data?.id ? joinUrlPath(slug, item.href, data?.id) : joinUrlPath(slug, item.href);
  const icon = getSidebarNavigationItemIcon(item.key);
  const label = t(item.labelTranslationKey);

  // Paradise: bintang "menu favorit" di samping tautan, bukan di dalamnya (tombol di dalam <a>
  // tidak sah dan menelan klik). Muncul saat hover/fokus, selalu di layar sentuh.
  return (
    <div className="group/nav-row flex items-center gap-0.5">
      <Link href={itemHref} onClick={handleLinkClick} className="min-w-0 flex-1">
        <SidebarNavItem isActive={item.highlight(pathname, itemHref)}>
          <div className="flex items-center gap-1.5 py-[1px]">
            {icon}
            <p className="text-13 leading-5 font-medium">{label}</p>
          </div>
          {additionalRender?.(item.key, slug)}
        </SidebarNavItem>
      </Link>
      <NavFavoriteToggle itemKey={item.key} label={label} variant="sidebar" />
    </div>
  );
});
