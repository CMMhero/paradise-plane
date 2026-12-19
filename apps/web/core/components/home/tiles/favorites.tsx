/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tile "Favorites" di papan Home
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Data sama dengan menu Favorites di sidebar: `useFavorite().groupedFavorites`
 * (diisi `workspace-wrapper`, tanpa permintaan baru), tautan dan ikon dari
 * `useFavoriteItemDetails`.
 */

import { orderBy } from "lodash-es";
import { observer } from "mobx-react";
import Link from "next/link";
// plane imports
import { useTranslation } from "@plane/i18n";
import type { IFavorite } from "@plane/types";
// hooks
import { useFavorite } from "@/hooks/store/use-favorite";
import { useFavoriteItemDetails } from "@/hooks/use-favorite-item-details";
// local
import type { TTileProps } from "./shared";
import { CompactTile, TileEmpty, TileList, isCompactTile, rowsForSize, tileRowClass } from "./shared";

const MAX_ROWS = 20;

const FavoriteRow = observer(function FavoriteRow({
  workspaceSlug,
  favorite,
}: {
  workspaceSlug: string;
  favorite: IFavorite;
}) {
  const { itemLink, itemIcon, itemTitle } = useFavoriteItemDetails(workspaceSlug, favorite);
  return (
    <Link href={itemLink} className={tileRowClass}>
      <span className="grid size-5 shrink-0 place-items-center">{itemIcon}</span>
      <span className="min-w-0 flex-1 truncate">{itemTitle}</span>
    </Link>
  );
});

export const FavoritesTile = observer(function FavoritesTile({ workspaceSlug, size }: TTileProps) {
  const { t } = useTranslation();
  const { groupedFavorites } = useFavorite();
  // Sama dengan sidebar: tanpa folder, urut sequence menurun.
  const favorites = orderBy(Object.values(groupedFavorites), "sequence", "desc").filter((fav) => !fav.is_folder);

  if (isCompactTile(size))
    return (
      <CompactTile label={t("home.tiles.favorites")} value={favorites.length} caption={t("home.tiles.favorites")} />
    );
  if (favorites.length === 0) return <TileEmpty text={t("home.tiles.favorites_empty")} />;

  return (
    <TileList>
      {favorites.slice(0, Math.min(MAX_ROWS, rowsForSize(size, 3))).map((favorite) => (
        <FavoriteRow key={favorite.id} workspaceSlug={workspaceSlug} favorite={favorite} />
      ))}
    </TileList>
  );
});
