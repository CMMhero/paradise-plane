/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { Outlet } from "react-router";
import { BottomNavBar } from "@/components/navigation/bottom-nav-bar";
import { ParadiseModuleGate } from "@/components/paradise/module-gate";
import { ProjectsAppPowerKProvider } from "@/components/power-k/projects-app-provider";
import { PilihDepartemen } from "@/components/workspace/pilih-departemen";
// plane web components
import { ProjectAppSidebar } from "./_sidebar";
import { ExtendedProjectSidebar } from "./extended-project-sidebar";

function WorkspaceLayout() {
  return (
    <>
      <ProjectsAppPowerKProvider />
      <PilihDepartemen />
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-subtle">
        <div id="full-screen-portal" className="absolute inset-0 w-full" />
        <div className="relative flex min-h-0 w-full flex-1 overflow-hidden">
          <ProjectAppSidebar />
          <ExtendedProjectSidebar />
          <main className="relative flex h-full w-full flex-col overflow-hidden bg-surface-1">
            <ParadiseModuleGate>
              <Outlet />
            </ParadiseModuleGate>
          </main>
        </div>
        {/* Di luar baris sidebar + isi, jadi tidak pernah menutupi baris terakhir. */}
        <BottomNavBar />
      </div>
    </>
  );
}

export default observer(WorkspaceLayout);
