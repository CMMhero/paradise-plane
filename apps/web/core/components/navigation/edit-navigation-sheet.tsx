/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: penyunting bilah navigasi bawah
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { ArrowDown, ArrowUp, Ellipsis, RotateCcw } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { Dialog } from "@plane/propel/dialog";
import { cn } from "@plane/utils";
import { useNavConfig } from "@/hooks/use-nav-config";
import { editorOrder, effectiveBar, moveInBar, NAV_BAR_MAX_SLOTS, resetBar, toggleInBar } from "@/lib/nav-config";
import { NavFavoriteToggle } from "./nav-favorite-toggle";
import { useNavDestinations } from "./use-nav-destinations";

const SMALL_BUTTON =
  "grid size-11 flex-shrink-0 place-items-center rounded-md text-tertiary hover:bg-layer-transparent-hover disabled:opacity-30 disabled:hover:bg-transparent focus-visible:ring-2 focus-visible:ring-accent-strong outline-none";

type Props = { workspaceSlug: string; isOpen: boolean; onClose: () => void };

/**
 * Picks and orders the bottom bar's destinations (up to NAV_BAR_MAX_SLOTS; More stays last).
 * Reordering uses up/down buttons rather than drag and drop: the repo's drag library rides on
 * native HTML5 drag events, which touch browsers do not fire from a finger, and the buttons work
 * the same with a keyboard or a screen reader. Saved per device (see lib/nav-config).
 */
export const EditNavigationSheet = observer(function EditNavigationSheet({ workspaceSlug, isOpen, onClose }: Props) {
  const { t } = useTranslation();
  const { config, update } = useNavConfig();
  const destinations = useNavDestinations(workspaceSlug);
  const available = destinations.map((d) => d.key);
  const bar = effectiveBar(config, available);
  const order = editorOrder(config, available);
  const isFull = bar.length >= NAV_BAR_MAX_SLOTS;
  const byKey = new Map(destinations.map((d) => [d.key, d]));

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Panel
        position="center"
        className="top-auto bottom-0 left-0 flex max-h-[90dvh] max-w-full translate-x-0 translate-y-0 flex-col rounded-b-none pb-[env(safe-area-inset-bottom)] sm:max-w-full"
      >
        <div className="flex flex-col gap-1 border-b border-subtle px-4 pt-3 pb-2">
          <Dialog.Title className="text-14 font-semibold text-primary">{t("nav_menu.edit_navigation")}</Dialog.Title>
          <p className="text-12 text-tertiary">{t("nav_menu.edit_description", { max: NAV_BAR_MAX_SLOTS })}</p>
          {/* Preview of the bar as it will look. */}
          <div
            aria-hidden
            className="mt-1 flex items-center justify-around rounded-md border border-subtle bg-surface-2 py-1.5"
          >
            {bar.map((key) => (
              <span key={key} className="flex flex-col items-center gap-0.5 text-tertiary">
                {byKey.get(key)?.icon("size-5")}
              </span>
            ))}
            <Ellipsis className="size-5 text-tertiary" />
          </div>
          <p className="text-11 text-placeholder" aria-live="polite">
            {t("nav_menu.slots_used", { used: bar.length, max: NAV_BAR_MAX_SLOTS })}
          </p>
        </div>
        <ul className="flex flex-col overflow-y-auto px-2 py-1">
          {order.map((key) => {
            const item = byKey.get(key);
            if (!item) return null;
            const position = bar.indexOf(key);
            const inBar = position >= 0;
            const disabled = !inBar && isFull;
            return (
              <li key={key} className="flex items-center gap-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={inBar}
                  aria-label={t("nav_menu.show_in_bar", { name: item.label })}
                  disabled={disabled}
                  title={disabled ? t("nav_menu.bar_full") : undefined}
                  onClick={() => update((previous) => toggleInBar(previous, key, available))}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md px-2 text-left text-13 font-medium text-secondary outline-none hover:bg-layer-transparent-hover focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-50"
                >
                  <span className="flex size-5 items-center justify-center">{item.icon("size-4")}</span>
                  <span className="flex-1 truncate">{item.label}</span>
                  <span
                    aria-hidden
                    className={cn(
                      "relative inline-flex h-5 w-8 flex-shrink-0 items-center rounded-full transition-colors",
                      inBar ? "bg-accent-primary" : "bg-layer-3"
                    )}
                  >
                    <span
                      className={cn(
                        "shadow-sm size-4 rounded-full bg-white transition-transform motion-reduce:transition-none",
                        inBar ? "translate-x-3.5" : "translate-x-0.5"
                      )}
                    />
                  </span>
                </button>
                <button
                  type="button"
                  className={SMALL_BUTTON}
                  aria-label={t("nav_menu.move_up", { name: item.label })}
                  disabled={!inBar || position === 0}
                  onClick={() => update((previous) => moveInBar(previous, key, "up", available))}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className={SMALL_BUTTON}
                  aria-label={t("nav_menu.move_down", { name: item.label })}
                  disabled={!inBar || position === bar.length - 1}
                  onClick={() => update((previous) => moveInBar(previous, key, "down", available))}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                {item.href ? (
                  <NavFavoriteToggle itemKey={key} label={item.label} />
                ) : (
                  <span className="size-11 flex-shrink-0" aria-hidden />
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t border-subtle px-4 py-2">
          <Button variant="secondary" size="lg" onClick={() => update(resetBar)} prependIcon={<RotateCcw />}>
            {t("nav_menu.reset")}
          </Button>
          <Button variant="primary" size="lg" onClick={onClose}>
            {t("nav_menu.done")}
          </Button>
        </div>
      </Dialog.Panel>
    </Dialog>
  );
});
