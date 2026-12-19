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
import { usePlatformOS } from "@plane/hooks";
import { useTranslation } from "@plane/i18n";
import { Ellipsis } from "lucide-react";
import { cn } from "@plane/utils";
// components
import { FavoritesSheet } from "./favorites-sheet";
import { MoreMenuSheet, useMoreHasUnread } from "./more-menu";
import { NavBadge } from "./nav-badge";
import { useNavDestinations } from "./use-nav-destinations";
// hooks
import { useNavConfig } from "@/hooks/use-nav-config";
import { effectiveBar, STARRED_SHEET_KEY } from "@/lib/nav-config";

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
 * berubah jadi laci. Isinya dipilih orangnya sendiri (Edit navigation di More,
 * disimpan per perangkat, lihat lib/nav-config); tanpa pilihan, bawaannya sama
 * dengan bilah lama: Home, Chat, Persetujuan atau Notifikasi, Favorites.
 * Siapa-melihat-apa dibaca dari `useNavDestinations`, aturan yang sama dengan
 * sidebar. Slot terakhir selalu More.
 */
export const BottomNavBar = observer(function BottomNavBar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { workspaceSlug } = useParams();
  const [searchParams] = useSearchParams();
  const { isLayarSempit } = usePlatformOS();
  const [isFavoritesOpen, setFavoritesOpen] = useState(false);
  const [isMoreOpen, setMoreOpen] = useState(false);
  const slug = workspaceSlug?.toString() ?? "";
  const { config } = useNavConfig();
  const destinations = useNavDestinations(slug);
  const bar = effectiveBar(
    config,
    destinations.map((d) => d.key)
  );
  const moreHasUnread = useMoreHasUnread(slug, bar);

  if (!isLayarSempit || !slug) return null;

  // Percakapan Chat yang terbuka memakai seluruh layar dan punya kotak tulis
  // sendiri di bawah; bilah disembunyikan supaya tidak menumpuk di atasnya.
  const isChatThreadOpen =
    pathname.includes(`/${slug}/chat`) && Boolean(searchParams.get("dengan") || searchParams.get("ruang"));
  if (isChatThreadOpen) return null;

  const moreLabel = moreHasUnread ? t("nav_menu.more_options_unread") : t("bottom_nav.more");

  return (
    <nav
      aria-label={t("bottom_nav.label")}
      className="flex w-full flex-shrink-0 border-t border-subtle bg-surface-1 pb-[env(safe-area-inset-bottom)]"
    >
      {bar.map((key) => {
        const item = destinations.find((d) => d.key === key);
        if (!item) return null;
        if (key === STARRED_SHEET_KEY || !item.href) {
          return (
            <button key={key} type="button" className={TAB_CLASS} onClick={() => setFavoritesOpen(true)}>
              <TabContent label={item.label} icon={item.icon("size-5")} isActive={isFavoritesOpen} />
            </button>
          );
        }
        const isActive = item.isActive(pathname);
        return (
          <Link key={key} href={item.href} aria-current={isActive ? "page" : undefined} className={TAB_CLASS}>
            <TabContent
              label={item.label}
              icon={item.icon("size-5")}
              isActive={isActive}
              badge={<NavBadge itemKey={key} workspaceSlug={slug} />}
            />
          </Link>
        );
      })}
      <FavoritesSheet workspaceSlug={slug} isOpen={isFavoritesOpen} onClose={() => setFavoritesOpen(false)} />
      <button
        type="button"
        className={TAB_CLASS}
        aria-label={moreLabel}
        aria-haspopup="dialog"
        onClick={() => setMoreOpen(true)}
      >
        <TabContent
          label={t("bottom_nav.more")}
          icon={<Ellipsis className="size-5" />}
          isActive={isMoreOpen}
          badge={
            moreHasUnread ? <span aria-hidden className="block size-2 rounded-full bg-danger-primary" /> : undefined
          }
        />
      </button>
      <MoreMenuSheet workspaceSlug={slug} isOpen={isMoreOpen} onClose={() => setMoreOpen(false)} excludeKeys={bar} />
    </nav>
  );
});
