/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { GripVertical, X } from "lucide-react";
// plane imports
import { PARADISE_NAV_PREFERENCE_SWITCHES } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { RadioGroup } from "@plane/propel/radio-group";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { Checkbox, EModalPosition, EModalWidth, ModalCore, Sortable } from "@plane/ui";
// hooks
import { useUser } from "@/hooks/store/user";
import { useNavItemVisibility } from "@/hooks/use-nav-item-visibility";
import {
  usePersonalNavigationPreferences,
  useProjectNavigationPreferences,
  useWorkspaceNavigationPreferences,
} from "@/hooks/use-navigation-preferences";
import { navItemHref, resolveNavGroup } from "@/lib/nav-groups";
// helpers
import { getSidebarNavigationItemIcon } from "@/plane-web/components/workspace/sidebar/helper";
// types
import type { TPersonalNavigationItemKey, TProjectNavigationMode } from "@plane/types";

type TCustomizeNavigationDialogProps = {
  isOpen: boolean;
  onClose: () => void;
};

/** One row: a sidebar entry and every preference key of its menu group. */
type TNavigationRow<K extends string = string> = {
  /** Lead key, also the drag key. */
  key: string;
  /** The entry as this person sees it (first visible member). */
  shownKey: string;
  labelTranslationKey: string;
  keys: readonly K[];
  /** Members this person can see; the checkbox follows them, like the sidebar. */
  visibleKeys: readonly string[];
  sortOrder: number;
};

export const CustomizeNavigationDialog = observer(function CustomizeNavigationDialog(
  props: TCustomizeNavigationDialogProps
) {
  const { isOpen, onClose } = props;
  const { t } = useTranslation();

  // router
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";

  // store hooks
  const { data: user } = useUser();
  const isVisible = useNavItemVisibility(slug || undefined);
  const { preferences: personalPreferences, togglePersonalItem } = usePersonalNavigationPreferences();
  const { storedNavigationMode, updateNavigationMode } = useProjectNavigationPreferences();
  const {
    preferences: workspacePreferences,
    updateWorkspaceItemOrder,
    toggleWorkspaceItem,
  } = useWorkspaceNavigationPreferences();

  // Paradise: the same entries as the sidebar (docs/menu-audit.md). A row is offered only when
  // this person can open one of its members, so switched-off modules and hidden menus stay out.
  const rowsFor = <K extends string>(
    switches: readonly (readonly K[])[],
    sortOrderOf: (key: K) => number
  ): TNavigationRow<K>[] =>
    switches.flatMap((keys) => {
      const group = resolveNavGroup(keys[0], isVisible, (item) => navItemHref(item, slug, user?.id));
      if (!group) return [];
      return [
        {
          key: keys[0],
          shownKey: group.item.key,
          labelTranslationKey: group.item.labelTranslationKey,
          keys,
          visibleKeys: group.members.map((member) => member.key),
          sortOrder: sortOrderOf(keys[0]),
        },
      ];
    });

  const personalRows = rowsFor<TPersonalNavigationItemKey>(
    PARADISE_NAV_PREFERENCE_SWITCHES.personal.map((keys) =>
      keys.filter((key): key is TPersonalNavigationItemKey => key in personalPreferences.items)
    ),
    (key) => personalPreferences.items[key]?.sort_order ?? 0
  );
  const isPersonalShown = (row: TNavigationRow<TPersonalNavigationItemKey>) =>
    row.keys.some((key) => row.visibleKeys.includes(key) && (personalPreferences.items[key]?.enabled ?? true));

  const workspaceRows = rowsFor<string>(
    PARADISE_NAV_PREFERENCE_SWITCHES.workspace,
    (key) => workspacePreferences.items[key]?.sort_order ?? 0
  );
  // oxlint-disable-next-line unicorn/no-array-sort -- apps/web lib is ES2022 (no toSorted); rows is a fresh local array
  workspaceRows.sort((a, b) => a.sortOrder - b.sortOrder);
  const isWorkspaceShown = (row: TNavigationRow) =>
    row.visibleKeys.some((key) => workspacePreferences.items[key]?.is_pinned !== false);

  const handleReorder = (newData: TNavigationRow[]) => {
    void updateWorkspaceItemOrder(newData.map((row, index) => ({ keys: row.keys, sortOrder: index })));
  };

  // Paradise: the store rolls back on a failed save, which used to look like the
  // checkbox refusing to change. Say so instead of snapping back silently.
  const simpanPreferensiProject = (simpan: Promise<void>) => {
    simpan.catch(() => setToast({ type: TOAST_TYPE.ERROR, title: t("error"), message: t("something_went_wrong") }));
  };

  return (
    <ModalCore isOpen={isOpen} handleClose={onClose} position={EModalPosition.CENTER} width={EModalWidth.XXL}>
      <div className="flex max-h-[90vh] flex-col rounded-lg bg-surface-1">
        {/* Header */}
        <div className="flex justify-between px-6 pt-4">
          <div>
            <h2 className="text-18 font-semibold text-primary">{t("customize_navigation")}</h2>
            <p className="mt-1 text-13 text-tertiary">
              Choose which items show in your sidebar and drag items to reorder them. These changes are personal to you
              and won&apos;t affect anyone else on your workspace.
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex size-5 flex-shrink-0 items-center justify-center rounded-sm text-placeholder hover:bg-layer-1"
            aria-label={t("close")}
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {/* Personal Section */}
          <div className="flex flex-col gap-2">
            <h3 className="text-13 font-semibold text-placeholder">{t("personal")}</h3>
            <div className="rounded-md border border-subtle bg-surface-2 py-2">
              {personalRows.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center gap-2 rounded-item px-2 py-1.5 transition-colors hover:bg-layer-transparent-hover"
                >
                  <Checkbox
                    checked={isPersonalShown(item)}
                    aria-label={t(item.labelTranslationKey)}
                    onChange={(e) => simpanPreferensiProject(togglePersonalItem(item.keys, e.target.checked))}
                  />
                  <div className="flex flex-1 items-center gap-2">
                    {getSidebarNavigationItemIcon(item.shownKey)}
                    <span className="flex-1 text-13 text-primary">{t(item.labelTranslationKey)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Workspace Section */}
          <div className="flex flex-col gap-2">
            <h3 className="text-13 font-semibold text-placeholder">{t("common.workspace")}</h3>
            <div className="rounded-md border border-subtle bg-surface-2 py-2">
              {/* Items - Draggable */}
              <Sortable
                data={workspaceRows}
                onChange={handleReorder}
                keyExtractor={(item) => item.key}
                id="workspace-items"
                render={(item) => {
                  const icon = getSidebarNavigationItemIcon(item.shownKey);
                  return (
                    <div className="group flex items-center gap-2 rounded-item px-2 py-1.5 transition-colors hover:bg-layer-transparent-hover">
                      <GripVertical className="size-4 cursor-grab text-placeholder transition-colors active:cursor-grabbing" />
                      {/* Paradise: centang = tampil di sidebar (`is_pinned`). */}
                      <Checkbox
                        checked={isWorkspaceShown(item)}
                        aria-label={t(item.labelTranslationKey)}
                        onChange={(e) => simpanPreferensiProject(toggleWorkspaceItem(item.keys, e.target.checked))}
                      />
                      <div className="flex flex-1 items-center gap-2">
                        {icon}
                        <span className="text-13 text-primary">{t(item.labelTranslationKey)}</span>
                      </div>
                    </div>
                  );
                }}
              />
            </div>
          </div>

          {/* Projects Section */}
          <div className="flex flex-col gap-2">
            <h3 className="text-13 font-semibold text-placeholder">{t("projects")}</h3>

            <div className="rounded-md border border-subtle bg-surface-2 px-2 py-2">
              <div className="space-y-3">
                {/* Navigation Mode Radio Buttons */}
                <RadioGroup
                  name="navigation-mode"
                  aria-label={t("projects")}
                  value={storedNavigationMode}
                  onValueChange={(mode) =>
                    simpanPreferensiProject(updateNavigationMode(mode as TProjectNavigationMode))
                  }
                >
                  <RadioGroup.Item
                    value="ACCORDION"
                    label={t("accordion_navigation_control")}
                    description="Feature tabs will appear as nested items under department and acts as accordion."
                  />
                  <RadioGroup.Item
                    value="TABBED"
                    label={t("horizontal_navigation_bar")}
                    description="Feature tabs will appear as horizontal tabs inside a department."
                  />
                </RadioGroup>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ModalCore>
  );
});
