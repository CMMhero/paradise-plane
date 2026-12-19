/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: widget Space sebagai ubin papan beranda
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Widget beranda Space dan fitur Space lain (Pekerjaan saya, Kotak masuk,
 * Favorit, Siklus aktif) sebagai ubin `host:<kunci>` di papan Plaza. Papan
 * menggambar judul dan aksi di kepala ubin, jadi widget dirender `inTile`.
 */

import type { ReactNode } from "react";
import { useTranslation } from "@plane/i18n";
import type { THomeWidgetKeys } from "@plane/types";
import type { PlazaHomeBoardProps } from "@plaza/ui";
// hooks
import { useHome } from "@/hooks/store/use-home";
// local imports
import { StickiesActions } from "../stickies/widget";
import { HOME_WIDGETS_LIST } from "./home-dashboard-widgets";
import { CyclesTile, FavoritesTile, InboxTile, MyWorkTile } from "./tiles";
import { AnnouncementsViewAll } from "./widgets/announcements/root";
import { QuickLinksAddButton } from "./widgets/links/root";

type TTileSize = { w: number; h: number };
type HostWidgetKey = NonNullable<PlazaHomeBoardProps["hostEnabled"]>[number];

/** Bentuknya sama dengan `HostWidget` dari @plaza/ui; ditulis ulang agar modul ini tidak menarik bundel Plaza (impor tipe saja). */
export type THostWidget = { label: string; actions?: ReactNode; body: ReactNode | ((size: TTileSize) => ReactNode) };
export type THostWidgets = Partial<Record<HostWidgetKey, THostWidget>>;

const AKSI: Partial<Record<THomeWidgetKeys, (workspaceSlug: string) => ReactNode>> = {
  my_stickies: () => <StickiesActions />,
  quick_links: () => <QuickLinksAddButton />,
  announcements: (workspaceSlug) => <AnnouncementsViewAll workspaceSlug={workspaceSlug} />,
};

/**
 * Ubin Space untuk papan beranda: widget beranda yang modulnya nyala (urutan
 * `orderedWidgets`), lalu fitur Space lainnya. `enabled` = widget yang nyala
 * di pengaturan lama, dari atas ke bawah: bagian atas papan bawaan.
 */
export function useHomeHostWidgets(workspaceSlug: string): { widgets: THostWidgets; enabled: HostWidgetKey[] } {
  const { t } = useTranslation();
  const { orderedWidgets, widgetsMap } = useHome();

  const widgets: THostWidgets = {};
  for (const key of orderedWidgets) {
    const Widget = HOME_WIDGETS_LIST[key]?.component;
    if (!Widget) continue;
    widgets[`host:${key}` as HostWidgetKey] = {
      label: t(HOME_WIDGETS_LIST[key].title),
      actions: AKSI[key]?.(workspaceSlug),
      body: <Widget workspaceSlug={workspaceSlug} inTile />,
    };
  }
  widgets["host:my_work"] = {
    label: t("home.tiles.my_work"),
    body: (size) => <MyWorkTile workspaceSlug={workspaceSlug} size={size} />,
  };
  widgets["host:inbox"] = {
    label: t("home.tiles.inbox"),
    body: (size) => <InboxTile workspaceSlug={workspaceSlug} size={size} />,
  };
  widgets["host:favorites"] = {
    label: t("home.tiles.favorites"),
    body: (size) => <FavoritesTile workspaceSlug={workspaceSlug} size={size} />,
  };
  widgets["host:cycles"] = {
    label: t("home.tiles.cycles"),
    body: (size) => <CyclesTile workspaceSlug={workspaceSlug} size={size} />,
  };
  const enabled = orderedWidgets
    .filter((key) => widgetsMap[key]?.is_enabled && HOME_WIDGETS_LIST[key]?.component)
    .map((key) => `host:${key}` as HostWidgetKey);
  return { widgets, enabled };
}
