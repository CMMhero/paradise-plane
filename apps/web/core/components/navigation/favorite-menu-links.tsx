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
            "group/nav-row flex items-center hover:bg-layer-transparent-hover",
            variant === "sidebar" ? "gap-0.5 rounded-item px-2 sentuh:min-h-10 sentuh:pr-0" : "min-h-11 rounded-md pl-3"
          )}
        >
          <Link
            href={item.href!}
            onClick={onNavigate}
            aria-current={item.isActive(pathname) ? "page" : undefined}
            className={cn(
              "flex min-w-0 flex-1 items-center text-13 leading-5 font-medium",
              variant === "sidebar" ? "gap-1.5 py-menu-y" : "min-h-11 gap-2",
              item.isActive(pathname) ? "text-accent-primary" : "text-secondary"
            )}
          >
            <span className={cn("grid flex-shrink-0 place-items-center", variant === "sidebar" ? "size-4" : "size-5")}>
              {item.icon("size-4")}
            </span>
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
