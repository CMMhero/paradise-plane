/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams, useRouter } from "next/navigation";
// components
import { useTranslation } from "@plane/i18n";
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { NavGroupTabs } from "@/components/navigation/nav-group-tabs";
import { PageHead } from "@/components/core/page-title";
import { WorkspaceHomeView } from "@/components/home";
// hooks
import { useWorkspace } from "@/hooks/store/use-workspace";
import { useUser, useUserProfile } from "@/hooks/store/user";
import { baruMendarat, jalurHalamanAwal } from "@/lib/halaman-awal";
import { bacaTampilan } from "@/lib/tampilan";
// local components
import { WorkspaceDashboardHeader } from "./header";

function WorkspaceDashboardPage() {
  const { currentWorkspace } = useWorkspace();
  const { t } = useTranslation();
  const router = useRouter();
  const { workspaceSlug } = useParams();
  const { data: user } = useUser();
  const { data: profile } = useUserProfile();
  // Paradise: halaman awal pilihan orangnya, diputuskan SEKALI begitu profil termuat.
  const [mendarat] = useState(() => typeof window !== "undefined" && baruMendarat(window.history.state));
  const tujuan =
    mendarat && profile?.id && workspaceSlug
      ? jalurHalamanAwal(bacaTampilan(profile.theme).halaman_awal, workspaceSlug.toString(), user?.id)
      : null;
  useEffect(() => {
    if (tujuan) router.replace(tujuan);
  }, [tujuan, router]);
  // derived values
  const pageTitle = currentWorkspace?.name ? `${currentWorkspace?.name} - ${t("home.title")}` : undefined;

  if (tujuan) return null;

  return (
    <>
      <AppHeader header={<WorkspaceDashboardHeader />} />
      <NavGroupTabs groupKey="home" />
      <ContentWrapper>
        <PageHead title={pageTitle} />
        <WorkspaceHomeView />
      </ContentWrapper>
    </>
  );
}

export default observer(WorkspaceDashboardPage);
