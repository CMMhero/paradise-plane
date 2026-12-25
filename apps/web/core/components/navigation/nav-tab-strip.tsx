/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bilah tab halaman (KPI, menu gabungan)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef } from "react";
import Link from "next/link";
import { TabNavigationItem, TabNavigationList } from "@plane/propel/tab-navigation";

export type TNavTab = { key: string; label: string; href: string; isActive: boolean };

/** Tabs that are links to sibling pages, drawn under the page header. */
export function NavTabStrip({ label, tabs }: { label: string; tabs: TNavTab[] }) {
  const strip = useRef<HTMLElement>(null);
  const active = tabs.find((tab) => tab.isActive)?.key;
  // More tabs than fit: the strip slides sideways, with the open page's tab in view.
  useEffect(() => {
    const el = strip.current;
    const tab = el?.querySelector<HTMLElement>("[aria-current=page]");
    if (el && tab && el.scrollWidth > el.clientWidth)
      el.scrollTo({ left: tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2 });
  }, [active]);
  return (
    <nav
      ref={strip}
      aria-label={label}
      className="relative scrollbar-hide shrink-0 overflow-x-auto border-b border-subtle bg-surface-1 px-6 py-2 max-md:px-page-x"
    >
      <TabNavigationList className="w-max">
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
