/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bintang "menu favorit"
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Star } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
import { useNavConfig } from "@/hooks/use-nav-config";
import { isFavoriteMenu, toggleFavoriteMenu } from "@/lib/nav-config";

type Props = {
  itemKey: string;
  /** The menu's visible name, for the button's accessible name. */
  label: string;
  /** "sidebar": shows on hover/focus (always on touch screens) so the sidebar stays quiet. */
  variant?: "sidebar" | "row";
  className?: string;
};

/**
 * Stars a menu as a "favorite menu" (shown at the top of More and offered first for the bottom
 * bar). Not the work-item Favorites, which stars projects, pages and views on the server.
 */
export function NavFavoriteToggle({ itemKey, label, variant = "row", className }: Props) {
  const { t } = useTranslation();
  const { config, update } = useNavConfig();
  const isOn = isFavoriteMenu(config, itemKey);
  const name = t(isOn ? "nav_menu.remove_favorite" : "nav_menu.add_favorite", { name: label });

  return (
    <button
      type="button"
      aria-pressed={isOn}
      aria-label={name}
      title={name}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        update((previous) => toggleFavoriteMenu(previous, itemKey));
      }}
      className={cn(
        "grid flex-shrink-0 place-items-center rounded-md text-placeholder hover:bg-layer-transparent-hover hover:text-secondary focus-visible:outline-2 focus-visible:outline-accent-strong",
        variant === "row" ? "size-11" : "size-6 sentuh:size-10",
        variant === "sidebar" &&
          !isOn &&
          "opacity-0 group-focus-within/nav-row:opacity-100 group-hover/nav-row:opacity-100 focus-visible:opacity-100 sentuh:opacity-100",
        className
      )}
    >
      <Star className={cn("size-3.5", isOn && "fill-current text-warning-primary")} aria-hidden />
    </button>
  );
}
