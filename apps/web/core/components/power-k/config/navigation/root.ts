/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// components
import type { TPowerKCommandConfig } from "@/components/power-k/core/types";
// local imports
import type { TPowerKNavigationCommandKeys } from "./commands";
import { usePowerKNavigationCommandsRecord } from "./commands";
import { usePowerKParadiseNavigationCommandsRecord } from "./paradise-commands";
import { usePowerKPlazaCommands } from "./plaza-commands";

export const usePowerKNavigationCommands = (): TPowerKCommandConfig[] => {
  const optionsList: Record<TPowerKNavigationCommandKeys, TPowerKCommandConfig> = usePowerKNavigationCommandsRecord();
  const paradiseList = usePowerKParadiseNavigationCommandsRecord();
  const plazaList = usePowerKPlazaCommands();

  return [
    // Open actions from lowest to highest scope
    optionsList["open_project_module"],
    optionsList["open_project_view"],
    optionsList["open_project_setting"],
    optionsList["open_project"],
    optionsList["open_workspace_setting"],
    paradiseList["open_account_setting"],
    optionsList["open_workspace"],
    // User-Level Navigation
    optionsList["nav_home"],
    optionsList["nav_inbox"],
    optionsList["nav_your_work"],
    paradiseList["nav_your_work_calendar"],
    paradiseList["nav_chat"],
    paradiseList["nav_pengumuman"],
    paradiseList["nav_wiki"],
    paradiseList["nav_stickies"],
    paradiseList["nav_changelog"],
    paradiseList["nav_quick_links"],
    // Project-Level Navigation (Only visible in project context)
    optionsList["nav_project_work_items"],
    optionsList["nav_project_pages"],
    optionsList["nav_project_modules"],
    optionsList["nav_project_views"],
    optionsList["nav_project_intake"],
    paradiseList["nav_project_approvals"],
    optionsList["nav_project_settings"],
    optionsList["nav_project_archives"],
    // Navigate to workspace-level pages
    optionsList["nav_all_workspace_work_items"],
    optionsList["nav_assigned_workspace_work_items"],
    optionsList["nav_created_workspace_work_items"],
    optionsList["nav_subscribed_workspace_work_items"],
    optionsList["nav_workspace_analytics"],
    paradiseList["nav_dashboard_divisi"],
    paradiseList["nav_kinerja"],
    paradiseList["nav_laporan_progres"],
    paradiseList["nav_workspace_approvals"],
    paradiseList["nav_initiatives"],
    optionsList["nav_workspace_settings"],
    optionsList["nav_workspace_drafts"],
    optionsList["nav_workspace_archives"],
    optionsList["nav_projects_list"],
    // Account-Level Navigation
    optionsList["nav_account_settings"],
    // Plaza: every area, tab and page it knows, plus its actions (same gates as the sidebar).
    ...plazaList,
  ];
};
