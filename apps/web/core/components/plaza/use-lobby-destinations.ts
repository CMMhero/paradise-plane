/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: daftar "Go to" di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import useSWR from "swr";
import { GOD_MODE_URL } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { HostScreenApp } from "@plaza/ui";
// components
import { useNavDestinations } from "@/components/navigation/use-nav-destinations";
import { PROFILE_SETTINGS_ICONS } from "@/components/settings/profile/sidebar/item-icon";
import { WORKSPACE_SETTINGS_ICONS } from "@/components/settings/workspace/sidebar/item-icon";
// hooks
import { useInstance } from "@/hooks/store/use-instance";
import { useProject } from "@/hooks/store/use-project";
import { useUser, useUserPermissions } from "@/hooks/store/user";
import { folderWikiProject, usePohonWikiMenu } from "@/hooks/use-pohon-wiki";
// lib
import { isParadiseModuleEnabled, isNavKeyEnabled, WIKI_MATERIALS_NAV_KEY } from "@/lib/paradise-modules";
// services
import { UserService } from "@/services/user.service";
// local
import { lobbyDestinations, type TLobbyDestination } from "./lobby-destinations";

const userService = new UserService();

/**
 * Called from an `observer`. The list keeps its identity while nothing on it changes, so the lobby
 * is not handed new tools on every render.
 */
export function useLobbyDestinations(slug: string, apps: readonly HostScreenApp[]): TLobbyDestination[] {
  const { t } = useTranslation();
  const { data: user } = useUser();
  const { config } = useInstance();
  const { allowPermissions } = useUserPermissions();
  const { joinedProjectIds, getPartialProjectById } = useProject();
  const sidebar = useNavDestinations(slug);
  const wiki = usePohonWikiMenu(slug || undefined, isNavKeyEnabled(config, WIKI_MATERIALS_NAV_KEY));
  // Same key as the edit-rights checks (use-aturan-tugas), so this adds no request.
  const { data: admin } = useSWR(
    user?.id ? "STATUS_SUPER_ADMIN" : null,
    () => userService.currentUserInstanceAdminStatus(),
    { shouldRetryOnError: false, revalidateOnFocus: false }
  );

  const list = slug
    ? lobbyDestinations({
        slug,
        t,
        // Plaza lists its own pages; the Favorites sheet is not a page.
        sidebar: sidebar
          .filter((d) => !d.key.startsWith("plaza:"))
          .map(({ key, label, href, icon }) => ({
            key,
            label,
            href,
            icon: ({ className }: { className?: string }) => icon(className),
          })),
        projects: isParadiseModuleEnabled(config, "departments")
          ? joinedProjectIds.flatMap((id) => getPartialProjectById(id) ?? [])
          : [],
        hasMaterials: (id) => !!folderWikiProject(wiki, id),
        allowPermissions,
        config,
        settingsIcon: { workspace: WORKSPACE_SETTINGS_ICONS, profile: PROFILE_SETTINGS_ICONS },
        apps,
        godMode: admin?.is_instance_admin ? GOD_MODE_URL : null,
      })
    : [];
  const signature = JSON.stringify(list);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `signature` is the list's content
  return useMemo(() => list, [signature]);
}
