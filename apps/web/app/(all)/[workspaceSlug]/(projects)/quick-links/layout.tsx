/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Outlet } from "react-router";
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { NavGroupTabs } from "@/components/navigation/nav-group-tabs";
import { WorkspaceQuickLinksHeader } from "./header";

export default function WorkspaceQuickLinksLayout() {
  return (
    <>
      <AppHeader header={<WorkspaceQuickLinksHeader />} />
      <NavGroupTabs groupKey="home" />
      <ContentWrapper>
        <Outlet />
      </ContentWrapper>
    </>
  );
}
