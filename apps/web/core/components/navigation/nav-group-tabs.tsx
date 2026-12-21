/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tab antar-halaman satu menu gabungan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams, usePathname } from "next/navigation";
import { useTranslation } from "@plane/i18n";
// hooks
import { useUser } from "@/hooks/store/user";
import { useNavItemVisibility } from "@/hooks/use-nav-item-visibility";
import { isNavItemActive, navItemHref, resolveNavGroup } from "@/lib/nav-groups";
// local imports
import { NavTabStrip } from "./nav-tab-strip";

/**
 * Tabs to the other pages of the menu group that holds `groupKey` (`PARADISE_NAV_GROUPS`), with
 * the same visibility as the sidebar. Nothing shows while fewer than two members are visible.
 */
export const NavGroupTabs = observer(function NavGroupTabs({ groupKey }: { groupKey: string }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { workspaceSlug } = useParams();
  const { data: user } = useUser();
  const slug = workspaceSlug?.toString() ?? "";
  const isVisible = useNavItemVisibility(slug || undefined);

  const hrefOf = (item: Parameters<typeof navItemHref>[0]) => navItemHref(item, slug, user?.id);
  const group = resolveNavGroup(groupKey, isVisible, hrefOf);
  if (!group || group.members.length < 2) return null;

  return (
    <NavTabStrip
      label={t(group.item.labelTranslationKey)}
      tabs={group.members.map((member) => {
        const href = hrefOf(member);
        return {
          key: member.key,
          label: t(member.labelTranslationKey),
          href,
          isActive: isNavItemActive(member, pathname, href),
        };
      })}
    />
  );
});
