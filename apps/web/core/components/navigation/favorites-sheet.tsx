/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import Link from "next/link";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Dialog } from "@plane/propel/dialog";
import type { IFavorite } from "@plane/types";
// hooks
import { useFavorite } from "@/hooks/store/use-favorite";
import { useFavoriteItemDetails } from "@/hooks/use-favorite-item-details";
// components
import { useNavConfig } from "@/hooks/use-nav-config";
import { FavoriteMenuLinks } from "./favorite-menu-links";
import { getFlatFavorites } from "@/components/workspace/sidebar/favorites/favorites.helpers";

type RowProps = { workspaceSlug: string; favorite: IFavorite; onNavigate: () => void };

const FavoriteSheetRow = observer(function FavoriteSheetRow({ workspaceSlug, favorite, onNavigate }: RowProps) {
  const { itemIcon, itemTitle, itemLink } = useFavoriteItemDetails(workspaceSlug, favorite);
  return (
    <Link
      href={itemLink}
      onClick={onNavigate}
      className="flex min-h-11 items-center gap-2 rounded-md px-3 text-13 font-medium text-secondary hover:bg-layer-transparent-hover"
    >
      <span className="flex size-5 flex-shrink-0 items-center justify-center">{itemIcon}</span>
      <span className="flex-1 truncate">{itemTitle}</span>
    </Link>
  );
});

type Props = { workspaceSlug: string; isOpen: boolean; onClose: () => void };

/**
 * Mobile counterpart of the sidebar Favorites menu: same store (already fetched by the
 * workspace wrapper), same ordering, same icons and links. Rendered as a bottom sheet.
 */
export const FavoritesSheet = observer(function FavoritesSheet({ workspaceSlug, isOpen, onClose }: Props) {
  const { t } = useTranslation();
  const { groupedFavorites } = useFavorite();
  const favorites = getFlatFavorites(groupedFavorites);
  const hasFavoriteMenus = useNavConfig().config.favorites.length > 0;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Panel
        position="center"
        className="top-auto bottom-0 left-0 max-h-[70dvh] max-w-full translate-x-0 translate-y-0 rounded-b-none pb-[env(safe-area-inset-bottom)] sm:max-w-full"
      >
        <div className="flex flex-col gap-1 p-2">
          <Dialog.Title className="px-3 py-2 text-13 font-semibold text-placeholder">{t("favorites")}</Dialog.Title>
          <FavoriteMenuLinks workspaceSlug={workspaceSlug} onNavigate={onClose} variant="sheet" />
          {favorites.length === 0 && !hasFavoriteMenus ? (
            <p className="px-3 py-3 text-13 text-placeholder">{t("no_favorites_yet")}</p>
          ) : (
            favorites.map((fav) => (
              <FavoriteSheetRow key={fav.id} workspaceSlug={workspaceSlug} favorite={fav} onNavigate={onClose} />
            ))
          )}
        </div>
      </Dialog.Panel>
    </Dialog>
  );
});
