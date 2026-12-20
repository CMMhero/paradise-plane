/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Rute `/:workspaceSlug/plaza/*`. PlazaApp (packages/plaza-ui, disalin dengan
 * `pnpm plaza:sync`) merender rute anaknya sendiri di bawah splat ini dan
 * dimuat malas, jadi bundel utama Space tidak ikut membesar.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useTheme } from "next-themes";
// plane imports
import { useTranslation } from "@plane/i18n";
import { EmptyStateDetailed } from "@plane/propel/empty-state";
import { Loader } from "@plane/ui";
// components
import { PageHead } from "@/components/core/page-title";
// hooks
import { plazaTokens, usePlazaAvailability } from "@/hooks/use-plaza";
import useSWR from "swr";
import { useHomeHostWidgets } from "@/components/home/host-widgets";
import { usePlazaHostChat } from "@/components/plaza/host-chat";
import { usePlazaLobbyTools } from "@/components/plaza/lobby-tools";
import { useHome } from "@/hooks/store/use-home";

const PlazaApp = lazy(() => import("@plaza/ui").then((m) => ({ default: m.PlazaApp })));

/**
 * Plaza mengikuti `<html data-theme>` Space sendiri. `theme` hanya diisi untuk
 * tema terang/gelap yang jelas; tema kustom dibiarkan kosong, karena memaksa
 * "light" tak bisa mematikan `dark:` yang datang dari `<html>`.
 */
const plazaTheme = (resolvedTheme: string | undefined): "light" | "dark" | undefined => {
  if (resolvedTheme?.includes("dark")) return "dark";
  if (resolvedTheme?.includes("light")) return "light";
  return undefined;
};

function PlazaLoader() {
  return (
    <Loader className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 sm:px-6">
      <Loader.Item height="32px" width="240px" />
      <Loader.Item height="160px" />
      <Loader.Item height="160px" />
    </Loader>
  );
}

function PlazaPage() {
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const { availability, features, retry } = usePlazaAvailability();
  // Space's own features for Plaza: Focus shows Stickies as a tab, Pin to Home can pin them, and a
  // Display opened here can show any of them. Same list as the home board.
  const { fetchWidgets } = useHome();
  useSWR(slug ? `HOME_DASHBOARD_WIDGETS_${slug}` : null, () => fetchWidgets(slug), { revalidateOnFocus: false });
  const host = useHomeHostWidgets(slug);
  // Obrolan Space untuk panel Messages di lobby; tidak ada bila modul Chat mati.
  const hostChat = usePlazaHostChat(slug);
  // Papan widget dan panel Work di lobby: data Space milik orangnya sendiri.
  const hostLobbyTools = usePlazaLobbyTools(slug);

  let body;
  if (availability === undefined) body = <PlazaLoader />;
  else if (availability === "available")
    body = (
      <Suspense fallback={<PlazaLoader />}>
        <PlazaApp
          basePath={`/${slug}/plaza`}
          workspaceSlug={slug}
          getToken={plazaTokens.getToken}
          theme={plazaTheme(resolvedTheme)}
          features={features}
          hostWidgets={host.widgets}
          hostChat={hostChat}
          hostLobbyTools={hostLobbyTools}
        />
      </Suspense>
    );
  else
    body = (
      <EmptyStateDetailed
        assetKey="dashboard"
        title={t(`plaza.unavailable.${availability}.title`)}
        description={t(`plaza.unavailable.${availability}.description`)}
        actions={availability === "error" ? [{ label: t("plaza.retry"), onClick: retry, variant: "primary" }] : []}
      />
    );

  return (
    <>
      <PageHead title={t("plaza.title")} />
      {body}
    </>
  );
}

export default observer(PlazaPage);
