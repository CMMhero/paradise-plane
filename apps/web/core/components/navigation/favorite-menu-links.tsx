/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: menu favorit di grup Favorites sidebar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@plane/utils";
import { useNavConfig } from "@/hooks/use-nav-config";
import { STARRED_SHEET_KEY, visibleFavorites } from "@/lib/nav-config";
import { NavFavoriteToggle } from "./nav-favorite-toggle";
import { useNavDestinations } from "./use-nav-destinations";

type Props = { workspaceSlug: string; onNavigate?: () => void; variant: "sidebar" | "sheet" };

/** The menus the person starred (Games, Stickies, ...), as links. Renders nothing when none. */
export function FavoriteMenuLinks({ workspaceSlug, onNavigate, variant }: Props) {
  const pathname = usePathname();
  const { config } = useNavConfig();
  const destinations = useNavDestinations(workspaceSlug);
  const linkable = destinations.filter((item) => item.href && item.key !== STARRED_SHEET_KEY);
  const keys = visibleFavorites(
    config,
    linkable.map((item) => item.key)
  );
  const items = keys.map((key) => linkable.find((item) => item.key === key)).filter((item) => item !== undefined);
  if (items.length === 0) return null;

  return (
    <>
      {items.map((item) => (
        <div
          key={item.key}
          className={cn(
            "group/nav-row flex items-center rounded-md hover:bg-layer-transparent-hover",
            variant === "sidebar" ? "gap-2 px-2 py-1" : "min-h-11 px-3"
          )}
        >
          <Link
            href={item.href!}
            onClick={onNavigate}
            aria-current={item.isActive(pathname) ? "page" : undefined}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2 text-13 font-medium",
              item.isActive(pathname) ? "text-accent-primary" : "text-secondary"
            )}
          >
            <span className="flex size-5 flex-shrink-0 items-center justify-center">{item.icon("size-4")}</span>
            <span className="truncate">{item.label}</span>
          </Link>
          <NavFavoriteToggle
            itemKey={item.key}
            label={item.label}
            variant={variant === "sidebar" ? "sidebar" : "row"}
          />
        </div>
      ))}
    </>
  );
}
