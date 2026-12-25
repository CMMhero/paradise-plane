/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { Outlet, useLocation } from "react-router";
import { cn } from "@plane/utils";
import { BottomNavBar } from "@/components/navigation/bottom-nav-bar";
import { ParadiseModuleGate } from "@/components/paradise/module-gate";
import { ProjectsAppPowerKProvider } from "@/components/power-k/projects-app-provider";
import { PilihDepartemen } from "@/components/workspace/pilih-departemen";
import { usePlazaAppBackground } from "@/hooks/use-plaza-app-background";
import { isPlazaPage } from "@/lib/plaza-styles";
// plane web components
import { ProjectAppSidebar } from "./_sidebar";
import { ExtendedProjectSidebar } from "./extended-project-sidebar";

function WorkspaceLayout() {
  const { pathname } = useLocation();
  // Paradise: halaman Plaza berdiri di panelnya sendiri, jadi latar orangnya terlihat di kiri kanannya.
  const seeThrough = usePlazaAppBackground() !== null && isPlazaPage(pathname);
  return (
    <>
      <ProjectsAppPowerKProvider />
      <PilihDepartemen />
      <div
        className={cn("relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-subtle", {
          "border-transparent": seeThrough,
        })}
      >
        <div id="full-screen-portal" className="absolute inset-0 w-full" />
        <div className="relative flex min-h-0 w-full flex-1 overflow-hidden">
          <ProjectAppSidebar />
          <ExtendedProjectSidebar />
          <main className={cn("relative flex h-full w-full flex-col overflow-hidden", { "bg-surface-1": !seeThrough })}>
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
