/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import type {
  TPersonalNavigationItemKey,
  TPersonalNavigationPreferences,
  TProjectNavigationPreferences,
  TProjectNavigationMode,
  TWorkspaceNavigationPreferences,
  TAppRailPreferences,
  TAppRailDisplayMode,
} from "@plane/types";
import {
  DEFAULT_PERSONAL_PREFERENCES,
  DEFAULT_PROJECT_PREFERENCES,
  DEFAULT_WORKSPACE_PREFERENCES,
  DEFAULT_APP_RAIL_PREFERENCES,
} from "@plane/types";
import { isParadiseModuleEnabled } from "@/lib/paradise-modules";
import { useInstance } from "./store/use-instance";
import { useWorkspace } from "./store/use-workspace";
import useLocalStorage from "./use-local-storage";

const APP_RAIL_PREFERENCES_KEY = "app_rail_preferences";

export const usePersonalNavigationPreferences = () => {
  const { workspaceSlug } = useParams();
  const { getNavigationPreferences, updateBulkSidebarPreferences } = useWorkspace();

  // Get preferences from the store
  const storePreferences = getNavigationPreferences(workspaceSlug?.toString() || "");

  // Convert store format to hook format for personal items
  const preferences: TPersonalNavigationPreferences = useMemo(() => {
    if (!storePreferences) {
      return DEFAULT_PERSONAL_PREFERENCES;
    }

    // Extract personal items from the store (stickies, your_work, drafts)
    const personalItems: Record<TPersonalNavigationItemKey, { enabled: boolean; sort_order: number }> = {
      stickies: {
        enabled: storePreferences.stickies?.is_pinned ?? DEFAULT_PERSONAL_PREFERENCES.items.stickies.enabled,
        sort_order: storePreferences.stickies?.sort_order ?? DEFAULT_PERSONAL_PREFERENCES.items.stickies.sort_order,
      },
      your_work: {
        enabled: storePreferences.your_work?.is_pinned ?? DEFAULT_PERSONAL_PREFERENCES.items.your_work.enabled,
        sort_order: storePreferences.your_work?.sort_order ?? DEFAULT_PERSONAL_PREFERENCES.items.your_work.sort_order,
      },
      drafts: {
        enabled: storePreferences.drafts?.is_pinned ?? DEFAULT_PERSONAL_PREFERENCES.items.drafts.enabled,
        sort_order: storePreferences.drafts?.sort_order ?? DEFAULT_PERSONAL_PREFERENCES.items.drafts.sort_order,
      },
      quick_links: {
        enabled: storePreferences.quick_links?.is_pinned ?? DEFAULT_PERSONAL_PREFERENCES.items.quick_links.enabled,
        sort_order:
          storePreferences.quick_links?.sort_order ?? DEFAULT_PERSONAL_PREFERENCES.items.quick_links.sort_order,
      },
    };

    return {
      items: personalItems,
    };
  }, [storePreferences]);

  /** Shows or hides one sidebar entry: every key of its menu group (`PARADISE_NAV_GROUPS`) at once. */
  const togglePersonalItem = useCallback(
    async (keys: readonly TPersonalNavigationItemKey[], enabled: boolean) => {
      if (!workspaceSlug || keys.length === 0) return;

      await updateBulkSidebarPreferences(
        workspaceSlug.toString(),
        keys.map((key) => ({
          key,
          is_pinned: enabled,
          sort_order: preferences.items[key]?.sort_order ?? 0,
        }))
      );
    },
    [workspaceSlug, preferences, updateBulkSidebarPreferences]
  );

  return {
    preferences,
    togglePersonalItem,
  };
};

/**
 * Whether the sidebar's department list (divisions > departments) shows. Only the
 * Super Admin's switch (God Mode > Visibility, module `departments`) decides: members
 * no longer have their own switch, so an old stored choice is ignored. Hiding is
 * presentation only, access is unchanged.
 */
export const useDepartmentsMenu = () => {
  const { config } = useInstance();
  return { isVisible: isParadiseModuleEnabled(config, "departments") };
};

export const useProjectNavigationPreferences = () => {
  const { workspaceSlug } = useParams();
  const { getProjectNavigationPreferences, updateProjectNavigationPreferences } = useWorkspace();
  const { isVisible: isDepartmentsMenuVisible } = useDepartmentsMenu();

  // Get preferences from the store
  const storePreferences = getProjectNavigationPreferences(workspaceSlug?.toString() || "");

  // The member's saved mode, falling back to the default.
  const storedPreferences: TProjectNavigationPreferences = useMemo(
    () => ({
      ...DEFAULT_PROJECT_PREFERENCES,
      navigationMode: storePreferences?.navigation_control_preference || DEFAULT_PROJECT_PREFERENCES.navigationMode,
      // Members can't cap the department list anymore: it always shows every department,
      // even when an old preference stored a limit.
      showLimitedProjects: false,
    }),
    [storePreferences?.navigation_control_preference]
  );

  // Accordion mode puts a department's tabs inside the sidebar list. With the list
  // hidden there is nowhere to show them, so the tabs fall back to the horizontal bar.
  const preferences: TProjectNavigationPreferences = useMemo(
    () => (isDepartmentsMenuVisible ? storedPreferences : { ...storedPreferences, navigationMode: "TABBED" }),
    [isDepartmentsMenuVisible, storedPreferences]
  );

  // Update navigation mode
  const updateNavigationMode = useCallback(
    async (mode: TProjectNavigationMode) => {
      if (!workspaceSlug) return;

      await updateProjectNavigationPreferences(workspaceSlug.toString(), {
        navigation_control_preference: mode,
      });
    },
    [workspaceSlug, updateProjectNavigationPreferences]
  );

  return {
    preferences,
    /** The member's saved mode, even while the department list is hidden. */
    storedNavigationMode: storedPreferences.navigationMode,
    updateNavigationMode,
  };
};

export const useWorkspaceNavigationPreferences = () => {
  const { workspaceSlug } = useParams();
  const { getNavigationPreferences, updateBulkSidebarPreferences } = useWorkspace();

  // Get preferences from the store
  const storePreferences = getNavigationPreferences(workspaceSlug?.toString() || "");

  // Convert store format to hook format
  const preferences: TWorkspaceNavigationPreferences = useMemo(() => {
    if (!storePreferences) {
      return DEFAULT_WORKSPACE_PREFERENCES;
    }

    return {
      items: storePreferences,
    };
  }, [storePreferences]);

  /** Reorders sidebar entries. Each entry lists every key of its menu group; they share one order. */
  const updateWorkspaceItemOrder = useCallback(
    async (items: Array<{ keys: readonly string[]; sortOrder: number }>) => {
      if (!workspaceSlug) return;

      const bulkData = items.flatMap((item) =>
        item.keys.map((key) => ({
          key,
          is_pinned: preferences.items[key]?.is_pinned ?? true,
          sort_order: item.sortOrder,
        }))
      );

      await updateBulkSidebarPreferences(workspaceSlug.toString(), bulkData);
    },
    [workspaceSlug, preferences, updateBulkSidebarPreferences]
  );

  /** Paradise: sembunyikan atau tampilkan satu entri grup Workspace (`is_pinned`), semua kunci kelompoknya. */
  const toggleWorkspaceItem = useCallback(
    async (keys: readonly string[], shown: boolean) => {
      if (!workspaceSlug || keys.length === 0) return;
      await updateBulkSidebarPreferences(
        workspaceSlug.toString(),
        keys.map((key) => ({ key, is_pinned: shown, sort_order: preferences.items[key]?.sort_order ?? 0 }))
      );
    },
    [workspaceSlug, preferences, updateBulkSidebarPreferences]
  );

  return {
    preferences,
    updateWorkspaceItemOrder,
    toggleWorkspaceItem,
  };
};

export const useAppRailPreferences = () => {
  const { storedValue, setValue } = useLocalStorage<TAppRailPreferences>(
    APP_RAIL_PREFERENCES_KEY,
    DEFAULT_APP_RAIL_PREFERENCES
  );

  const updateDisplayMode = useCallback(
    (mode: TAppRailDisplayMode) => {
      setValue({
        displayMode: mode,
      });
    },
    [setValue]
  );

  const toggleDisplayMode = useCallback(() => {
    const currentPreferences = storedValue || DEFAULT_APP_RAIL_PREFERENCES;
    const newMode = currentPreferences.displayMode === "icon_only" ? "icon_with_label" : "icon_only";
    updateDisplayMode(newMode);
  }, [storedValue, updateDisplayMode]);

  return {
    preferences: storedValue || DEFAULT_APP_RAIL_PREFERENCES,
    updateDisplayMode,
    toggleDisplayMode,
  };
};
