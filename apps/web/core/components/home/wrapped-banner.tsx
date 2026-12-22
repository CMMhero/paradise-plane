/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: spanduk "Wrapped-mu sudah siap" di beranda Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Spanduk itu sendiri adalah notifikasinya (tanpa lonceng). Tampil di puncak beranda
 * selama jendela Wrapped terbuka, hanya bila Plaza dan fiturnya (arena) menyala, dan
 * hilang setelah ditutup untuk tahun itu.
 */

import { useState } from "react";
import Link from "next/link";
// plane imports
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
import { CloseIcon } from "@plane/propel/icons";
// lib
import { isPlazaFeatureOn } from "@/lib/plaza-features";
import { dismissWrappedBanner, isWrappedBannerDismissed, openWrappedYear } from "@/lib/wrapped-banner";

type Props = { workspaceSlug: string; userId: string | undefined; features: readonly string[] | undefined };

export function WrappedBanner({ workspaceSlug, userId, features }: Props) {
  const { t } = useTranslation();
  // Dihitung sekali per pemasangan, serempak: tidak ada geser tata letak.
  const [year] = useState(() => openWrappedYear(new Date()));
  const [dismissed, setDismissed] = useState(() => (year && userId ? isWrappedBannerDismissed(userId, year) : false));

  if (!year || !userId || dismissed || !isPlazaFeatureOn(features, "arena")) return null;

  return (
    <section
      
      aria-label={t("home.wrapped.region", { year })}
      className="mb-4 flex items-center gap-3 rounded-lg border border-accent-strong bg-accent-subtle py-2 pr-1 pl-4"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-14 font-semibold text-primary">{t("home.wrapped.title", { year })}</p>
        <p className="text-13 text-secondary">{t("home.wrapped.description")}</p>
      </div>
      <Link href={`/${workspaceSlug}/plaza/wrapped`} className={getButtonStyling("primary", "lg")}>
        {t("home.wrapped.cta")}
      </Link>
      <button
        type="button"
        aria-label={t("home.wrapped.dismiss")}
        className="grid size-11 shrink-0 place-items-center rounded-md text-secondary hover:bg-layer-transparent-hover focus-visible:outline-2 focus-visible:outline-accent-strong"
        onClick={() => {
          dismissWrappedBanner(userId, year);
          setDismissed(true);
        }}
      >
        <CloseIcon className="size-4" aria-hidden />
      </button>
    </section>
  );
}
