/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useRouter } from "next/navigation";
// plane package imports
import { useTranslation } from "@plane/i18n";
import { EmptyStateDetailed } from "@plane/propel/empty-state";
import { Tabs } from "@plane/propel/tabs";
// components
import { cn } from "@plane/utils";
import AnalyticsFilterActions from "@/components/analytics/analytics-filter-actions";
import { PageHead } from "@/components/core/page-title";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useWorkspace } from "@/hooks/store/use-workspace";
import { useAnalyticsTabs } from "@/plane-web/components/analytics/use-analytics-tabs";
import type { Route } from "./+types/page";

function AnalyticsPage({ params }: Route.ComponentProps) {
  const { tabId } = params;

  // hooks
  const router = useRouter();

  // plane imports
  const { t } = useTranslation();

  // store hooks
  const { workspaceProjectIds, loader } = useProject();
  const { currentWorkspace } = useWorkspace();

  const pageTitle = currentWorkspace?.name
    ? t(`workspace_analytics.page_label`, { workspace: currentWorkspace?.name })
    : undefined;

  const workspaceSlug = params.workspaceSlug;
  const ANALYTICS_TABS = useAnalyticsTabs(workspaceSlug.toString());

  const [selectedTab, setSelectedTab] = useState(tabId || ANALYTICS_TABS[0]?.key);

  // Sync the selected tab when the route param changes (adjusting state during render, no effect needed).
  const [prevTabId, setPrevTabId] = useState(tabId);
  if (tabId !== prevTabId) {
    setPrevTabId(tabId);
    if (tabId) setSelectedTab(tabId);
  }

  // Handle tab change
  const handleTabChange = (value: string) => {
    setSelectedTab(value);
    router.push(`/${currentWorkspace?.slug}/kinerja/analitik/${value}`);
  };

  return (
    <>
      <PageHead title={pageTitle} />
      {workspaceProjectIds && (
        <>
          {workspaceProjectIds.length > 0 || loader === "init-loader" ? (
            <div className="flex h-full overflow-hidden">
              <Tabs value={selectedTab} onValueChange={handleTabChange} className="h-full w-full">
                <div className={"flex h-full w-full flex-col"}>
                  <div
                    className={cn(
                      "flex w-full shrink-0 items-center justify-between gap-4 overflow-hidden border-b border-subtle bg-surface-1 px-6 py-2 max-md:flex-wrap max-md:gap-2 max-md:px-page-x"
                    )}
                  >
                    <Tabs.List
                      className={"scrollbar-hide flex h-7 w-fit max-w-full overflow-x-auto max-md:justify-start"}
                    >
                      {ANALYTICS_TABS.map((tab) => (
                        <Tabs.Trigger
                          key={tab.key}
                          value={tab.key}
                          disabled={tab.isDisabled}
                          size="md"
                          className="h-6 px-3"
                          onClick={() => {
                            if (!tab.isDisabled) {
                              handleTabChange(tab.key);
                            }
                          }}
                        >
                          {tab.label}
                        </Tabs.Trigger>
                      ))}
                    </Tabs.List>

                    <div className="flex-shrink-0">
                      <AnalyticsFilterActions />
                    </div>
                  </div>
                  {ANALYTICS_TABS.map((tab) => (
                    <Tabs.Content
                      key={tab.key}
                      value={tab.key}
                      className={"h-full overflow-hidden overflow-y-auto px-2"}
                    >
                      <tab.content />
                    </Tabs.Content>
                  ))}
                </div>
              </Tabs>
            </div>
          ) : (
            <EmptyStateDetailed
              assetKey="project"
              title={t("workspace_projects.empty_state.no_projects.title")}
              description={t("workspace_projects.empty_state.no_projects.description")}
            />
          )}
        </>
      )}
    </>
  );
}

export default observer(AnalyticsPage);
