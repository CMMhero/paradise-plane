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
import { useTranslation } from "@plane/i18n";
// components
import { NavFavoriteToggle } from "@/components/navigation/nav-favorite-toggle";
import { SidebarNavItem } from "@/components/sidebar/sidebar-navigation";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";
import { useUser } from "@/hooks/store/user";
import { navItemHref } from "@/lib/nav-groups";
// plane web imports
import { getSidebarNavigationItemIcon } from "@/plane-web/components/workspace/sidebar/helper";
import { useOpenedFromFavorite } from "@/lib/favorite-origin";

type Props = {
  item: IWorkspaceSidebarNavigationItem;
  additionalRender?: (itemKey: string, workspaceSlug: string) => ReactNode;
};

export const SidebarItemBase = observer(function SidebarItemBase({ item, additionalRender }: Props) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const fromFavorite = useOpenedFromFavorite();
  const { workspaceSlug } = useParams();
  const { data } = useUser();

  const { toggleSidebar } = useAppTheme();

  const handleLinkClick = () => {
    if (window.innerWidth < 1024) toggleSidebar();
  };

  const slug = workspaceSlug?.toString() || "";

  // Siapa boleh melihat item ini diputuskan pemanggilnya (`useNavItemVisibility`).
  const itemHref = navItemHref(item, slug, data?.id);
  const icon = getSidebarNavigationItemIcon(item.key);
  const label = t(item.labelTranslationKey);

  // Paradise: bintang "menu favorit" di samping tautan, bukan di dalamnya (tombol di dalam <a>
  // tidak sah dan menelan klik). Muncul saat hover/fokus, selalu di layar sentuh.
  return (
    <div className="group/nav-row flex items-center gap-0.5">
      <Link href={itemHref} onClick={handleLinkClick} className="min-w-0 flex-1">
        <SidebarNavItem isActive={!fromFavorite && item.highlight(pathname, itemHref)}>
          <div className="flex min-w-0 items-center gap-1.5 py-[1px]">
            <span className="flex shrink-0 items-center">{icon}</span>
            <p className="truncate text-13 leading-5 font-medium" title={label}>
              {label}
            </p>
          </div>
          {additionalRender?.(item.key, slug)}
        </SidebarNavItem>
      </Link>
      <NavFavoriteToggle itemKey={item.key} label={label} variant="sidebar" />
    </div>
  );
});
