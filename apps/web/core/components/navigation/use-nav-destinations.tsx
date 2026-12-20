/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: daftar tujuan navigasi (bilah bawah, More, favorit)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { Star } from "lucide-react";
import useSWR from "swr";
import { plazaNavFor } from "@plaza/ui/nav";
import type { IWorkspaceSidebarNavigationItem } from "@plane/constants";
import {
  EUserPermissionsLevel,
  WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS,
  WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS,
} from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { cn, joinUrlPath } from "@plane/utils";
// components
import { isPlazaItemActive } from "@/components/workspace/sidebar/plaza-menu";
import { plazaLabel } from "@/components/plaza/plaza-label";
import { PlazaNavIcon } from "@/components/plaza/plaza-nav-icon";
// hooks
import { useWorkspaceNotifications } from "@/hooks/store/notifications";
import { useUser, useUserPermissions } from "@/hooks/store/user";
import { useIsDirektur } from "@/hooks/use-is-direktur";
import { useParadiseModules } from "@/hooks/use-paradise-module";
import { usePlazaAvailability } from "@/hooks/use-plaza";
import { plazaNavKey, STARRED_SHEET_KEY } from "@/lib/nav-config";
import { ChatService, KUNCI_BELUM_DIBACA } from "@/services/chat.service";
// plane web imports
import { getSidebarNavigationItemIcon } from "@/plane-web/components/workspace/sidebar/helper";
import { useNavPersetujuanTerlihat } from "@/plane-web/components/workspace/sidebar/sidebar-item";
import { useAntreanWorkspace } from "@/components/issues/workspace-approvals/use-antrean-workspace";

const chatService = new ChatService();

export type TNavDestination = {
  key: string;
  label: string;
  icon: (className?: string) => ReactNode;
  /** Absent for the work-item Favorites sheet, which opens in place. */
  href?: string;
  isActive: (pathname: string) => boolean;
};

const S = WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS;
/** Registry order: the sidebar's own order, Plaza areas after, the Favorites sheet last. */
const SIDEBAR_ITEMS: IWorkspaceSidebarNavigationItem[] = [
  S["home"],
  S["inbox"],
  S["your-work"],
  S["stickies"],
  S["drafts"],
  S["quick_links"],
  S["projects"],
  ...WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS,
].filter(Boolean);

/**
 * Every destination this person can open, with the same visibility rules as the sidebar:
 * role access, modules switched off in God Mode, menus hidden from Direktur, approval rights,
 * and Plaza availability/features. Nothing here is offered that the sidebar would hide.
 */
export const useNavDestinations = (workspaceSlug: string): TNavDestination[] => {
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  const { data: user } = useUser();
  const { isNavKeyEnabled } = useParadiseModules();
  const { hiddenNavKeys } = useIsDirektur(workspaceSlug || undefined);
  const persetujuanTerlihat = useNavPersetujuanTerlihat(workspaceSlug || undefined);
  const { availability, features } = usePlazaAvailability();

  if (!workspaceSlug) return [];

  const sidebar = SIDEBAR_ITEMS.filter(
    (item) =>
      allowPermissions(item.access, EUserPermissionsLevel.WORKSPACE, workspaceSlug) &&
      isNavKeyEnabled(item.key) &&
      !hiddenNavKeys.includes(item.key) &&
      (item.key !== "persetujuan" || persetujuanTerlihat)
  ).map((item): TNavDestination => {
    const href =
      item.key === "your_work" && user?.id
        ? joinUrlPath(workspaceSlug, item.href, user.id)
        : joinUrlPath(workspaceSlug, item.href);
    return {
      key: item.key,
      label: t(item.labelTranslationKey),
      icon: (className) => getSidebarNavigationItemIcon(item.key, className),
      href,
      isActive: (pathname) => item.highlight(pathname, href),
    };
  });

  const base = `/${workspaceSlug}/plaza`;
  const plaza =
    availability === "available"
      ? plazaNavFor(features).map((item): TNavDestination => ({
          key: plazaNavKey(item.path),
          label: plazaLabel(t, item),
          icon: (className) => <PlazaNavIcon name={item.icon} className={className} />,
          href: `${base}${item.path}`,
          isActive: (pathname) => isPlazaItemActive(pathname, base, item.path),
        }))
      : [];

  const starred: TNavDestination = {
    key: STARRED_SHEET_KEY,
    label: t("favorites"),
    icon: (className) => <Star className={cn("size-4 flex-shrink-0", className)} aria-hidden />,
    isActive: () => false,
  };

  return [...sidebar, ...plaza, starred];
};

/**
 * Unread counts behind the destinations that carry one. Same SWR keys as the sidebar badges,
 * so this adds no requests; used for the dot on the More button.
 */
export const useNavBadgeCounts = (workspaceSlug: string): Record<string, number> => {
  const { data: chat } = useSWR(
    workspaceSlug ? KUNCI_BELUM_DIBACA : null,
    workspaceSlug ? () => chatService.getStatus(workspaceSlug) : null
  );
  const { unreadNotificationsCount, getUnreadNotificationsCount } = useWorkspaceNotifications();
  useSWR(
    workspaceSlug ? "WORKSPACE_UNREAD_NOTIFICATION_COUNT" : null,
    workspaceSlug ? () => getUnreadNotificationsCount(workspaceSlug) : null
  );
  const persetujuan = useAntreanWorkspace(workspaceSlug || undefined).data?.jumlah ?? 0;
  return {
    chat: chat?.jumlah ?? 0,
    inbox: unreadNotificationsCount.total_unread_notifications_count,
    persetujuan,
  };
};
