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
import { useUser } from "@/hooks/store/user";
// plane web imports
import { HomePeekOverviewsRoot } from "@/plane-web/components/home";
// components
import { PlazaHome } from "@/components/plaza/plaza-home-board";
import { usePlazaAvailability } from "@/hooks/use-plaza";
import { useProject } from "@/hooks/store/use-project";
// local imports
import { DashboardWidgets } from "./home-dashboard-widgets";
import { HomeLoader, NoProjectsEmptyState } from "./widgets";
import { UserGreetingsView } from "./user-greetings";
import { WrappedBanner } from "./wrapped-banner";

export const WorkspaceHomeView = observer(function WorkspaceHomeView() {
  // store hooks
  const { workspaceSlug } = useParams();
  const { data: currentUser } = useUser();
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

  const slug = workspaceSlug?.toString() ?? "";
  // Satu beranda: papan bento Plaza berisi widget Space dan Plaza. Tanpa Plaza
  // (belum diatur, tak ada akses, atau servernya mati) daftar widget lama tampil.
  const ready = !loading && loader === "loaded" && availability !== undefined;
  const board = ready && availability === "available";

  // TODO: refactor loader implementation
  return (
    <>
      {/* Paradise: tur Plane lama diganti wizard sambutan (components/onboarding/setup-wizard),
          dipasang di lapisan workspace lewat GlobalModals. */}
      <>
        <HomePeekOverviewsRoot />
        <ContentWrapper className="mx-auto scrollbar-hide gap-6 bg-surface-1 px-page-x">
          <div className={board || !ready ? "mx-auto w-full max-w-5xl pb-6" : "mx-auto w-full max-w-[800px]"}>
            {board && <WrappedBanner workspaceSlug={slug} userId={currentUser?.id} features={features} />}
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
