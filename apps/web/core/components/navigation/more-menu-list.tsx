/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: isi menu "More"
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { KeyboardEvent, ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
import { NavFavoriteToggle } from "./nav-favorite-toggle";
import type { TNavDestination } from "./use-nav-destinations";

export type TMoreAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** Spins the icon (refresh in progress). */
  busy?: boolean;
};

const ROW_CLASS =
  "flex min-h-11 flex-1 items-center gap-3 rounded-md px-3 text-left text-13 font-medium text-secondary outline-none hover:bg-layer-transparent-hover focus-visible:bg-layer-transparent-hover focus-visible:ring-2 focus-visible:ring-accent-strong";

/** Arrow keys, Home and End move between the rows (and their stars), like a menu. */
const handleArrowKeys = (event: KeyboardEvent<HTMLDivElement>) => {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
  if (items.length === 0) return;
  event.preventDefault();
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? items.length - 1
        : event.key === "ArrowDown"
          ? (index + 1) % items.length
          : (index - 1 + items.length) % items.length;
  items[next]?.focus();
};

type TMoreMenuListProps = {
  favorites: TNavDestination[];
  actions: TMoreAction[];
  onClose: () => void;
  renderBadge?: (itemKey: string) => ReactNode;
};

/** The More menu's rows: favorite menus first (with their stars and counts), then the tools. */
export function MoreMenuList({ favorites, actions, onClose, renderBadge }: TMoreMenuListProps) {
  const { t } = useTranslation();
  return (
    <div
      role="toolbar"
      aria-orientation="vertical"
      tabIndex={-1}
      aria-label={t("nav_menu.more_options")}
      className="flex flex-col gap-1 p-1.5"
      onKeyDown={handleArrowKeys}
    >
      <section aria-labelledby="more-menu-favorites" className="flex flex-col">
        <h3 id="more-menu-favorites" className="px-3 pt-1.5 pb-1 text-11 font-semibold text-placeholder">
          {t("nav_menu.favorites_title")}
        </h3>
        {favorites.length === 0 ? (
          <p className="px-3 pb-2 text-12 text-placeholder">{t("nav_menu.favorites_empty")}</p>
        ) : (
          <ul className="flex flex-col">
            {favorites.map((item) => (
              <li key={item.key} className="flex items-center gap-1">
                <Link href={item.href ?? "#"} onClick={onClose} className={ROW_CLASS}>
                  <span className="flex size-5 items-center justify-center">{item.icon("size-4")}</span>
                  <span className="flex-1 truncate">{item.label}</span>
                  {renderBadge?.(item.key)}
                </Link>
                <NavFavoriteToggle itemKey={item.key} label={item.label} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {actions.length > 0 && (
        <ul className="flex flex-col border-t border-subtle pt-1">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <li key={action.key} className="flex">
                <button
                  type="button"
                  className={ROW_CLASS}
                  aria-busy={action.busy || undefined}
                  onClick={() => {
                    action.onSelect();
                    onClose();
                  }}
                >
                  <span className="flex size-5 items-center justify-center">
                    <Icon
                      className={cn("size-4 text-tertiary", action.busy && "animate-spin motion-reduce:animate-none")}
                      aria-hidden
                    />
                  </span>
                  <span className="flex-1 truncate">{action.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
