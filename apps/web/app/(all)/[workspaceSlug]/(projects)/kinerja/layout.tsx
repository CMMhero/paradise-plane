/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: dashboard KPI
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Satu menu "KPI" untuk empat halaman yang dulu terpisah: KPI dan Laporan
 * progres (semua orang, modul dashboards), Analitik dan Dasbor Divisi (bawaan:
 * admin, bukan Direktur; God Mode KPI_EXTRA_TABS). Hanya tab: endpoint datanya
 * melayani anggota mana pun. Halaman lamanya dipakai apa adanya sebagai isi tab;
 * URL lama (/analytics, /dashboard-divisi, /dashboards, /laporan-progres)
 * dialihkan ke sini oleh routes/core.ts.
 */

import { observer } from "mobx-react";
import { Navigate, Outlet, useLocation, useParams } from "react-router";
// plane imports
import { EUserPermissions, EUserPermissionsLevel, kpiExtraTabsDitutup } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
// components
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { NavTabStrip } from "@/components/navigation/nav-tab-strip";
import type { TNavTab } from "@/components/navigation/nav-tab-strip";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
import { useAturan } from "@/hooks/use-aturan";
import { useIsDirektur } from "@/hooks/use-is-direktur";
import { useParadiseModules } from "@/hooks/use-paradise-module";
// local imports
import { KinerjaHeader } from "./header";

type TKinerjaTab = "kpi" | "laporan" | "analitik" | "dasbor";

/** Tab aktif menurut path; "kpi" untuk /kinerja dan segala yang bukan dua tab lainnya. */
const tabFromPath = (pathname: string): TKinerjaTab => {
  if (/\/kinerja\/analitik(\/|$)/.test(pathname)) return "analitik";
  if (/\/kinerja\/dasbor(\/|$)/.test(pathname)) return "dasbor";
  if (/\/kinerja\/laporan-progres(\/|$)/.test(pathname)) return "laporan";
  return "kpi";
};

function KinerjaLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { workspaceSlug } = useParams();
  const { allowPermissions } = useUserPermissions();
  const { isModuleEnabled } = useParadiseModules();
  const { isDirektur, isResolved } = useIsDirektur(workspaceSlug);
  const { get } = useAturan();

  const slug = workspaceSlug ?? "";
  const activeTab = tabFromPath(pathname);
  // Gerbang tab sama dengan gerbang menu lamanya: admin workspace, lalu aturan God
  // Mode KPI_EXTRA_TABS (bawaan: Direktur tidak). Analitik juga ikut sakelar modul.
  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE, slug);
  const isBlockedFromExtraTabs = kpiExtraTabsDitutup(get("KPI_EXTRA_TABS"), isDirektur);
  const canSeeExtraTabs = isAdmin && isResolved && !isBlockedFromExtraTabs;

  const tab = (key: TKinerjaTab, label: string, href: string): TNavTab => ({
    key,
    label,
    href,
    isActive: activeTab === key,
  });
  const tabs: TNavTab[] = [
    tab("kpi", t("kinerja.tab_kpi"), `/${slug}/kinerja`),
    tab("laporan", t("laporan_progres.nav"), `/${slug}/kinerja/laporan-progres`),
  ];
  if (canSeeExtraTabs && isModuleEnabled("analytics"))
    tabs.push(tab("analitik", t("kinerja.tab_analytics"), `/${slug}/kinerja/analitik/overview`));
  if (canSeeExtraTabs) tabs.push(tab("dasbor", t("kinerja.tab_dashboards"), `/${slug}/kinerja/dasbor`));

  // Yang ditutup aturan (bawaan: Direktur) dikembalikan ke KPI saat membuka tabnya lewat URL langsung.
  const isExtraTab = activeTab === "analitik" || activeTab === "dasbor";
  if (isBlockedFromExtraTabs && isExtraTab) return <Navigate to={`/${slug}/kinerja`} replace />;
  // Tunggu profil terbaca sebelum merender dua tab itu, supaya Direktur tidak sempat melihat isinya.
  const isWaitingForRole = isExtraTab && !isResolved;

  return (
    <>
      <AppHeader header={<KinerjaHeader />} />
      <div className="flex min-h-0 flex-1 flex-col">
        <NavTabStrip label={t("kinerja.tabs_label")} tabs={tabs} />
        <div className="min-h-0 flex-1">
          <ContentWrapper>{isWaitingForRole ? null : <Outlet />}</ContentWrapper>
        </div>
      </div>
    </>
  );
}

export default observer(KinerjaLayout);
