/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: menu "More" (titik tiga) di top bar dan bilah bawah
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Ellipsis, Keyboard, LayoutList, PanelsTopLeft, RefreshCw } from "lucide-react";
import { usePlatformOS } from "@plane/hooks";
import { useTranslation } from "@plane/i18n";
import { Dialog } from "@plane/propel/dialog";
import { IconButton } from "@plane/propel/icon-button";
import { Popover } from "@plane/propel/popover";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";
import { usePowerK } from "@/hooks/store/use-power-k";
import { useNavConfig } from "@/hooks/use-nav-config";
import { segarkanSemua, useSedangMenyegarkan } from "@/lib/data-live";
import { visibleFavorites } from "@/lib/nav-config";
// local imports
import { EditNavigationSheet } from "./edit-navigation-sheet";
import { NavBadge } from "./nav-badge";
import type { TMoreAction } from "./more-menu-list";
import { MoreMenuList } from "./more-menu-list";
import type { TNavDestination } from "./use-nav-destinations";
import { useNavBadgeCounts, useNavDestinations } from "./use-nav-destinations";

type TUseMoreMenu = {
  workspaceSlug: string;
  /** Destinations already visible next to the menu (the bottom bar's slots). */
  excludeKeys?: readonly string[];
  isNarrow: boolean;
  onEditNavigation: () => void;
};

/** Rows and the "something unread inside" flag for one More menu. */
const useMoreMenu = ({ workspaceSlug, excludeKeys = [], isNarrow, onEditNavigation }: TUseMoreMenu) => {
  const { t } = useTranslation();
  const { config } = useNavConfig();
  const destinations = useNavDestinations(workspaceSlug);
  const counts = useNavBadgeCounts(workspaceSlug);
  const { toggleSidebar } = useAppTheme();
  const { toggleShortcutsListModal } = usePowerK();
  const refreshing = useSedangMenyegarkan();

  const available = destinations.map((d) => d.key);
  const favoriteKeys = visibleFavorites(config, available).filter((key) => !excludeKeys.includes(key));
  const favorites = favoriteKeys
    .map((key) => destinations.find((d) => d.key === key))
    // Only pages can be favorite menus; the work-item Favorites sheet is not one.
    .filter((d): d is TNavDestination => !!d?.href);
  const hasUnread = favoriteKeys.some((key) => (counts[key] ?? 0) > 0);

  const actions: TMoreAction[] = [
    {
      key: "refresh",
      label: t(refreshing ? "segar_ui.busy" : "segar_ui.tooltip"),
      icon: RefreshCw,
      busy: refreshing,
      onSelect: () => {
        if (!refreshing) void segarkanSemua();
      },
    },
    ...(isNarrow
      ? [
          {
            key: "all_menus",
            label: t("nav_menu.all_menus"),
            icon: PanelsTopLeft,
            onSelect: () => toggleSidebar(false),
          },
          {
            key: "edit_navigation",
            label: t("nav_menu.edit_navigation"),
            icon: LayoutList,
            onSelect: onEditNavigation,
          },
        ]
      : [
          {
            key: "shortcuts",
            label: t("keyboard_shortcuts"),
            icon: Keyboard,
            onSelect: () => toggleShortcutsListModal(true),
          },
        ]),
  ];

  return { favorites, actions, hasUnread };
};

function UnreadDot() {
  return (
    <span
      aria-hidden
      className="ring-canvas pointer-events-none absolute top-1 right-1 size-2 rounded-full bg-danger-primary ring-2"
    />
  );
}

type TMoreSheetProps = {
  workspaceSlug: string;
  isOpen: boolean;
  onClose: () => void;
  excludeKeys?: readonly string[];
};

/** More as a bottom sheet (narrow screens), with the Edit navigation sheet behind it. */
export const MoreMenuSheet = observer(function MoreMenuSheet({
  workspaceSlug,
  isOpen,
  onClose,
  excludeKeys,
}: TMoreSheetProps) {
  const { t } = useTranslation();
  const [isEditOpen, setEditOpen] = useState(false);
  const { favorites, actions } = useMoreMenu({
    workspaceSlug,
    excludeKeys,
    isNarrow: true,
    onEditNavigation: () => setEditOpen(true),
  });

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <Dialog.Panel
          position="center"
          className="top-auto bottom-0 left-0 max-h-[80dvh] max-w-full translate-x-0 translate-y-0 overflow-y-auto rounded-b-none pb-[env(safe-area-inset-bottom)] sm:max-w-full"
        >
          <Dialog.Title className="sr-only">{t("nav_menu.more_options")}</Dialog.Title>
          <MoreMenuList
            favorites={favorites}
            actions={actions}
            onClose={onClose}
            renderBadge={(key) => <NavBadge itemKey={key} workspaceSlug={workspaceSlug} />}
          />
        </Dialog.Panel>
      </Dialog>
      <EditNavigationSheet workspaceSlug={workspaceSlug} isOpen={isEditOpen} onClose={() => setEditOpen(false)} />
    </>
  );
});

/** Whether a More menu would show a dot: a favorite menu inside it has something unread. */
export const useMoreHasUnread = (workspaceSlug: string, excludeKeys?: readonly string[]) =>
  useMoreMenu({ workspaceSlug, excludeKeys, isNarrow: true, onEditNavigation: () => {} }).hasUnread;

/**
 * The top bar's three-dots button. A dropdown on desktop, the bottom sheet on narrow screens.
 * Holds what used to be separate top-bar icons (refresh, help) plus the favorite menus.
 */
export const TopNavMoreMenu = observer(function TopNavMoreMenu() {
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const { isLayarSempit } = usePlatformOS();
  const [isOpen, setIsOpen] = useState(false);
  const { favorites, actions, hasUnread } = useMoreMenu({
    workspaceSlug: slug,
    isNarrow: isLayarSempit,
    onEditNavigation: () => {},
  });

  if (!slug) return null;
  const label = hasUnread ? t("nav_menu.more_options_unread") : t("nav_menu.more_options");
  const trigger = (
    <IconButton variant="ghost" size="lg" icon={Ellipsis} iconClassName="size-5" aria-label={label} title={label} />
  );

  if (isLayarSempit) {
    return (
      <div className="relative flex shrink-0">
        <IconButton
          variant="ghost"
          size="lg"
          icon={Ellipsis}
          iconClassName="size-5"
          aria-label={label}
          title={label}
          aria-haspopup="dialog"
          className="sentuh:size-11"
          onClick={() => setIsOpen(true)}
        />
        {hasUnread && <UnreadDot />}
        <MoreMenuSheet workspaceSlug={slug} isOpen={isOpen} onClose={() => setIsOpen(false)} />
      </div>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <div className="relative flex shrink-0">
        <Popover.Button render={trigger} />
        {hasUnread && <UnreadDot />}
      </div>
      <Popover.Panel
        side="bottom"
        align="end"
        sideOffset={6}
        positionerClassName="z-30"
        className="w-64 rounded-popover border-[0.5px] border-strong bg-surface-1 shadow-raised-200"
      >
        <MoreMenuList
          favorites={favorites}
          actions={actions}
          onClose={() => setIsOpen(false)}
          renderBadge={(key) => <NavBadge itemKey={key} workspaceSlug={slug} />}
        />
      </Popover.Panel>
    </Popover>
  );
});
