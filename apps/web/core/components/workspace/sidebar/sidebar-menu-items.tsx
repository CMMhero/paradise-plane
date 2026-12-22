/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Disclosure, Transition } from "@headlessui/react";
// plane imports
import { navGroupOf, PARADISE_TOP_NAV_KEYS, WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { ChevronRightIcon } from "@plane/propel/icons";
import { cn } from "@plane/utils";
// store hooks
import { useUser } from "@/hooks/store/user";
import useLocalStorage from "@/hooks/use-local-storage";
import { useNavItemVisibility } from "@/hooks/use-nav-item-visibility";
import {
  usePersonalNavigationPreferences,
  useWorkspaceNavigationPreferences,
} from "@/hooks/use-navigation-preferences";
import { isNavGroupPinned, navItemHref, resolveNavGroup } from "@/lib/nav-groups";
import type { TNavGroup } from "@/lib/nav-groups";
// plane-web imports
import { SidebarItem } from "@/plane-web/components/workspace/sidebar/sidebar-item";

/** Leads of the Workspace group's entries, registry order. A group shows once, under its lead. */
const WORKSPACE_GROUP_KEYS = WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS.map((item) => item.key).filter(
  (key) => !PARADISE_TOP_NAV_KEYS.includes(key) && navGroupOf(key)[0] === key
);

/**
 * Top group: Home (with Stickies and Quick links), Your work (with Drafts, can be unpinned) and
 * Chat (with Announcements), each one entry (docs/menu-audit.md).
 */
const TOP_GROUP_KEYS = ["home", "your_work", "chat"] as const;

export const SidebarMenuItems = observer(function SidebarMenuItems() {
  // routers
  const { workspaceSlug } = useParams();
  const { setValue: toggleWorkspaceMenu, storedValue: isWorkspaceMenuOpen } = useLocalStorage<boolean>(
    "is_workspace_menu_open",
    true
  );

  // hooks
  const { data: user } = useUser();
  const { preferences: personalPreferences } = usePersonalNavigationPreferences();
  const { preferences: workspacePreferences } = useWorkspaceNavigationPreferences();
  const isVisible = useNavItemVisibility(workspaceSlug?.toString());
  // translation
  const { t } = useTranslation();

  const toggleListDisclosure = (isOpen: boolean) => {
    toggleWorkspaceMenu(isOpen);
  };

  const slug = workspaceSlug?.toString() ?? "";
  const resolve = (key: string) => resolveNavGroup(key, isVisible, (item) => navItemHref(item, slug, user?.id));

  // Your work is the only pinnable top entry: a group shows while any visible member is pinned.
  const personalItems: Record<string, { enabled: boolean } | undefined> = personalPreferences.items;
  const isPersonalPinned = (key: string) => personalItems[key]?.enabled ?? true;
  const topItems = TOP_GROUP_KEYS.map((key) => ({ key, group: resolve(key) })).filter(
    (entry): entry is { key: (typeof TOP_GROUP_KEYS)[number]; group: TNavGroup } =>
      !!entry.group && (entry.key !== "your_work" || isNavGroupPinned(entry.group, isPersonalPinned))
  );

  // Paradise: menu yang disembunyikan orangnya di Customize navigation (`is_pinned` false) tidak
  // tampil; baris yang belum ada = tampil. Urutan memakai baris pemimpin kelompoknya.
  const workspaceItems = WORKSPACE_GROUP_KEYS.map((key) => ({ key, group: resolve(key) }))
    .filter(
      (entry): entry is { key: string; group: TNavGroup } =>
        !!entry.group && isNavGroupPinned(entry.group, (k) => workspacePreferences.items[k]?.is_pinned !== false)
    )
    // oxlint-disable-next-line no-map-spread
    .map((entry) => ({ ...entry, sortOrder: workspacePreferences.items[entry.key]?.sort_order ?? 0 }))
    // oxlint-disable-next-line unicorn/no-array-sort -- apps/web lib is ES2022 (no toSorted); map result is a fresh array
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <>
      <div className="flex flex-col gap-0.5">
        {topItems.map((entry) => (
          <SidebarItem key={entry.key} item={entry.group.item} />
        ))}
      </div>
      <Disclosure as="div" className="flex flex-col" defaultOpen={!!isWorkspaceMenuOpen}>
        <div className="group flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-placeholder hover:bg-layer-transparent-hover">
          <Disclosure.Button
            as="button"
            type="button"
            className="flex min-w-0 flex-1 items-center gap-1 text-left text-13 font-semibold whitespace-nowrap text-placeholder"
            onClick={() => toggleListDisclosure(!isWorkspaceMenuOpen)}
          >
            {/* TANPA aria-label, dan itu disengaja. Tombol ini sudah punya teks
                terlihat "Workspace", sementara aria-label MENIMPA teks itu bagi
                pembaca layar. Label lamanya menunjuk kunci terjemahan yang tidak
                ada di locale mana pun, jadi yang dibacakan pembaca layar adalah
                nama kunci mentah, bukan nama tombolnya. Keadaan buka/tutup sudah
                disampaikan `aria-expanded` yang dipasang Headless UI sendiri. */}
            <span className="truncate text-13 font-semibold">{t("common.workspace")}</span>
          </Disclosure.Button>
          <div className="pointer-events-none flex items-center opacity-0 group-hover:pointer-events-auto group-hover:opacity-100">
            <Disclosure.Button
              as="button"
              type="button"
              className="flex-shrink-0 rounded-sm p-0.5 hover:bg-layer-1"
              onClick={() => toggleListDisclosure(!isWorkspaceMenuOpen)}
              /* Hanya berisi ikon, jadi ia memang butuh nama. Memakai kunci
                 yang SUDAH ADA di locale; buka/tutup disampaikan aria-expanded. */
              aria-label={t("common.workspace")}
            >
              <ChevronRightIcon
                className={cn("size-3 flex-shrink-0 transition-all", {
                  "rotate-90": isWorkspaceMenuOpen,
                })}
              />
            </Disclosure.Button>
          </div>
        </div>
        <Transition
          show={!!isWorkspaceMenuOpen}
          enter="transition duration-100 ease-out"
          enterFrom="transform scale-95 opacity-0"
          enterTo="transform scale-100 opacity-100"
          leave="transition duration-75 ease-out"
          leaveFrom="transform scale-100 opacity-100"
          leaveTo="transform scale-95 opacity-0"
        >
          {isWorkspaceMenuOpen && (
            <Disclosure.Panel as="div" className="flex flex-col gap-0.5" static>
              <>
                {/* Item "Departments" (projects) tidak lagi di grup ini: daftar departemen di bawahnya sudah memuatnya. */}
                {workspaceItems.map((entry) => (
                  <SidebarItem key={entry.key} item={entry.group.item} />
                ))}
              </>
            </Disclosure.Panel>
          )}
        </Transition>
      </Disclosure>
    </>
  );
});
