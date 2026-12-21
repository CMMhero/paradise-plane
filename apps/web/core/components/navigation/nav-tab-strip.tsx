/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bilah tab halaman (KPI, menu gabungan)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import Link from "next/link";
import { TabNavigationItem, TabNavigationList } from "@plane/propel/tab-navigation";

export type TNavTab = { key: string; label: string; href: string; isActive: boolean };

/** Tabs that are links to sibling pages, drawn under the page header. */
export function NavTabStrip({ label, tabs }: { label: string; tabs: TNavTab[] }) {
  return (
    <nav aria-label={label} className="shrink-0 border-b border-subtle bg-surface-1 px-6 py-2">
      <TabNavigationList>
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={tab.isActive ? "page" : undefined}
            className="rounded-item outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          >
            <TabNavigationItem isActive={tab.isActive}>
              <span>{tab.label}</span>
            </TabNavigationItem>
          </Link>
        ))}
      </TabNavigationList>
    </nav>
  );
}
