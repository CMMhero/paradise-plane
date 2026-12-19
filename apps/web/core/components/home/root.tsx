/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { ContentWrapper } from "@plane/ui";
// hooks
import { useHome } from "@/hooks/store/use-home";
import { useUserProfile, useUser } from "@/hooks/store/user";
// plane web imports
import { HomePeekOverviewsRoot } from "@/plane-web/components/home";
import { TourRoot } from "@/plane-web/components/onboarding/tour/root";
// components
import { PlazaHome } from "@/components/plaza/plaza-home-board";
import { usePlazaAvailability } from "@/hooks/use-plaza";
import { useProject } from "@/hooks/store/use-project";
// local imports
import { DashboardWidgets } from "./home-dashboard-widgets";
import { HomeLoader, NoProjectsEmptyState } from "./widgets";
import { UserGreetingsView } from "./user-greetings";

export const WorkspaceHomeView = observer(function WorkspaceHomeView() {
  // store hooks
  const { workspaceSlug } = useParams();
  const { data: currentUser } = useUser();
  const { data: currentUserProfile, updateTourCompleted } = useUserProfile();
  const { fetchWidgets, loading } = useHome();
  const { loader } = useProject();
  const { availability, features } = usePlazaAvailability();

  useSWR(
    workspaceSlug ? `HOME_DASHBOARD_WIDGETS_${workspaceSlug}` : null,
    workspaceSlug ? () => fetchWidgets(workspaceSlug?.toString()) : null,
    {
      revalidateIfStale: true,
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
    }
  );

  const handleTourCompleted = async () => {
    try {
      await updateTourCompleted();
    } catch (error) {
      console.error("Error updating tour completed", error);
    }
  };

  const slug = workspaceSlug?.toString() ?? "";
  // Satu beranda: papan bento Plaza berisi widget Space dan Plaza. Tanpa Plaza
  // (belum diatur, tak ada akses, atau servernya mati) daftar widget lama tampil.
  const ready = !loading && loader === "loaded" && availability !== undefined;
  const board = ready && availability === "available";

  // TODO: refactor loader implementation
  return (
    <>
      {currentUserProfile && !currentUserProfile.is_tour_completed && (
        <div className="fixed top-0 left-0 z-20 grid h-full w-full place-items-center overflow-y-auto bg-backdrop transition-opacity">
          <TourRoot onComplete={handleTourCompleted} />
        </div>
      )}
      <>
        <HomePeekOverviewsRoot />
        <ContentWrapper className="mx-auto scrollbar-hide gap-6 bg-surface-1 px-page-x">
          <div className={board || !ready ? "mx-auto w-full max-w-5xl pb-6" : "mx-auto w-full max-w-[800px]"}>
            {currentUser && <UserGreetingsView user={currentUser} />}
            {!ready && <HomeLoader />}
            {ready && !board && <DashboardWidgets />}
            {board && (
              <>
                <NoProjectsEmptyState />
                <PlazaHome
                  workspaceSlug={slug}
                  features={features}
                  fallback={<DashboardWidgets />}
                  loading={<HomeLoader />}
                />
              </>
            )}
          </div>
        </ContentWrapper>
      </>
    </>
  );
});
