/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Rute `/:workspaceSlug/plaza/standby`. Rute statis ini mengalahkan splat
 * `/:workspaceSlug/plaza/*`, jadi Standby tidak lagi dirender di dalam layout
 * Plaza. `standby/pair` dan `standby/devices` tetap lewat splat.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";
// hooks
import { plazaTokens, usePlazaAvailability } from "@/hooks/use-plaza";

type PlazaUiModule = typeof import("@plaza/ui");

// `PlazaStandby` datang dengan `pnpm plaza:sync` berikutnya. Sampai berkas
// yang disalin memilikinya, PlazaApp dipakai agar build tetap jalan.
const PlazaStandby = lazy(() =>
  import("@plaza/ui").then((m: PlazaUiModule & { PlazaStandby?: PlazaUiModule["PlazaApp"] }) => ({
    default: m.PlazaStandby ?? m.PlazaApp,
  }))
);

function StandbyBlank({ message }: { message?: string }) {
  return (
    <div className="fixed inset-0 grid h-dvh place-items-center bg-black p-6 text-center text-14 text-white/70">
      {message}
    </div>
  );
}

function PlazaStandbyPage() {
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const { t } = useTranslation();
  const { availability, retry } = usePlazaAvailability();

  let body;
  if (availability === undefined) body = <StandbyBlank />;
  else if (availability === "available")
    body = (
      <Suspense fallback={<StandbyBlank />}>
        <PlazaStandby basePath={`/${slug}/plaza`} workspaceSlug={slug} getToken={plazaTokens.getToken} />
      </Suspense>
    );
  else
    body = (
      <div className="fixed inset-0 grid h-dvh place-items-center bg-black p-6 text-center text-white/70">
        <div className="flex max-w-md flex-col items-center gap-3">
          <h1 className="text-18 font-semibold text-white">{t(`plaza.unavailable.${availability}.title`)}</h1>
          <p className="text-14">{t(`plaza.unavailable.${availability}.description`)}</p>
          {availability === "error" && (
            <button type="button" className="rounded-full border border-white/30 px-4 py-1.5 text-14" onClick={retry}>
              {t("plaza.retry")}
            </button>
          )}
        </div>
      </div>
    );

  return (
    <>
      <PageHead title={t("plaza.title")} />
      {body}
    </>
  );
}

export default observer(PlazaStandbyPage);
