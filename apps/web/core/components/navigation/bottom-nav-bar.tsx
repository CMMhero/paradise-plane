/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState, type ReactNode } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useSearchParams } from "react-router";
// plane imports
import type { IWorkspaceSidebarNavigationItem } from "@plane/constants";
import {
  EUserPermissionsLevel,
  WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS,
  WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS,
} from "@plane/constants";
import { usePlatformOS } from "@plane/hooks";
import { useTranslation } from "@plane/i18n";
import { Menu, Star } from "lucide-react";
import { cn, joinUrlPath } from "@plane/utils";
// components
import { FavoritesSheet } from "./favorites-sheet";
import { NotificationAppSidebarOption } from "@/components/workspace-notifications/notification-app-sidebar-option";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";
import { useUserPermissions } from "@/hooks/store/user";
import { useIsDirektur } from "@/hooks/use-is-direktur";
import { useParadiseModules } from "@/hooks/use-paradise-module";
// plane web imports
import { ChatUnreadBadge } from "@/plane-web/components/workspace/sidebar/chat-unread-badge";
import { getSidebarNavigationItemIcon } from "@/plane-web/components/workspace/sidebar/helper";
import { PersetujuanBadge, useNavPersetujuanTerlihat } from "@/plane-web/components/workspace/sidebar/sidebar-item";

const HOME_ITEM = WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS["home"];
const INBOX_ITEM = WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS["inbox"];
const findDynamicItem = (key: string) => WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS.find((i) => i.key === key);
const CHAT_ITEM = findDynamicItem("chat");
const APPROVALS_ITEM = findDynamicItem("persetujuan");

type TabProps = {
  label: string;
  icon: ReactNode;
  isActive: boolean;
  badge?: ReactNode;
};

const TAB_CLASS = "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5";

function TabContent({ label, icon, isActive, badge }: TabProps) {
  return (
    <span className={cn("flex flex-col items-center gap-0.5", isActive ? "text-accent-primary" : "text-tertiary")}>
      <span className="relative flex h-6 items-center justify-center">
        {icon}
        {badge && <span className="pointer-events-none absolute -top-1 left-3 [&>div]:ml-0">{badge}</span>}
      </span>
      <span className={cn("max-w-full truncate text-11 leading-4", isActive ? "font-semibold" : "font-medium")}>
        {label}
      </span>
    </span>
  );
}

/**
 * Bilah tab bawah untuk layar sempit. Memakai isyarat yang sama dengan sidebar
 * (`isLayarSempit`, di bawah 1024px), jadi bilah ini tampil tepat saat sidebar
 * berubah jadi laci. Aturan siapa-melihat-apa tidak disalin: izin, modul yang
 * dimatikan, menu yang disembunyikan dari Direktur, dan wewenang Persetujuan
 * dibaca dari hook yang sama dengan `SidebarItemBase`.
 */
export const BottomNavBar = observer(function BottomNavBar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { workspaceSlug } = useParams();
  const [searchParams] = useSearchParams();
  const { isLayarSempit } = usePlatformOS();
  const { allowPermissions } = useUserPermissions();
  const { isNavKeyEnabled } = useParadiseModules();
  const { hiddenNavKeys } = useIsDirektur(workspaceSlug?.toString());
  const { toggleSidebar } = useAppTheme();
  const [isFavoritesOpen, setFavoritesOpen] = useState(false);
  const slug = workspaceSlug?.toString() ?? "";
  const persetujuanTerlihat = useNavPersetujuanTerlihat(slug || undefined);

  if (!isLayarSempit || !slug) return null;

  // Percakapan Chat yang terbuka memakai seluruh layar dan punya kotak tulis
  // sendiri di bawah; bilah disembunyikan supaya tidak menumpuk di atasnya.
  const isChatThreadOpen =
    pathname.includes(`/${slug}/chat`) && Boolean(searchParams.get("dengan") || searchParams.get("ruang"));
  if (isChatThreadOpen) return null;

  const isVisible = (item: IWorkspaceSidebarNavigationItem | undefined): item is IWorkspaceSidebarNavigationItem =>
    !!item &&
    allowPermissions(item.access, EUserPermissionsLevel.WORKSPACE, slug) &&
    isNavKeyEnabled(item.key) &&
    !hiddenNavKeys.includes(item.key);

  const getHref = (item: IWorkspaceSidebarNavigationItem) => joinUrlPath(slug, item.href);

  // Persetujuan hanya untuk yang berwenang memutuskan; selain itu tab ini jadi Notifikasi.
  const fourthItem = persetujuanTerlihat && isVisible(APPROVALS_ITEM) ? APPROVALS_ITEM : INBOX_ITEM;
  const getBadge = (key: string) => {
    if (key === "chat") return <ChatUnreadBadge workspaceSlug={slug} />;
    if (key === "inbox") return <NotificationAppSidebarOption workspaceSlug={slug} />;
    if (key === "persetujuan") return <PersetujuanBadge workspaceSlug={slug} />;
    return undefined;
  };

  const items = [HOME_ITEM, CHAT_ITEM, fourthItem].filter(isVisible);

  return (
    <nav
      aria-label={t("bottom_nav.label")}
      className="flex w-full flex-shrink-0 border-t border-subtle bg-surface-1 pb-[env(safe-area-inset-bottom)]"
    >
      {items.map((item) => {
        const href = getHref(item);
        const isActive = item.highlight(pathname, href);
        return (
          <Link key={item.key} href={href} aria-current={isActive ? "page" : undefined} className={TAB_CLASS}>
            <TabContent
              label={t(item.labelTranslationKey)}
              icon={getSidebarNavigationItemIcon(item.key, "size-5")}
              isActive={isActive}
              badge={getBadge(item.key)}
            />
          </Link>
        );
      })}
      <button type="button" className={TAB_CLASS} onClick={() => setFavoritesOpen(true)}>
        <TabContent label={t("favorites")} icon={<Star className="size-5" />} isActive={isFavoritesOpen} />
      </button>
      <FavoritesSheet workspaceSlug={slug} isOpen={isFavoritesOpen} onClose={() => setFavoritesOpen(false)} />
      <button type="button" className={TAB_CLASS} onClick={() => toggleSidebar(false)}>
        <TabContent label={t("bottom_nav.more")} icon={<Menu className="size-5" />} isActive={false} />
      </button>
    </nav>
  );
});
