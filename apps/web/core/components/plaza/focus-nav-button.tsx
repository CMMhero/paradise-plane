/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: timer fokus Plaza di navbar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// hooks
import { plazaTokens, usePlazaAvailability } from "@/hooks/use-plaza";
import { isPlazaFeatureOn } from "@/lib/plaza-features";

// Dimuat malas: Plaza tidak masuk bundel utama Space.
const FocusNavButton = lazy(() => import("@plaza/ui").then((m) => ({ default: m.FocusNavButton })));

/**
 * Tombol timer fokus di navbar, di sebelah radio. Menampilkan hitung mundur saat blok
 * fokus atau istirahat berjalan dan membuka popover untuk memulai, menjeda, atau memilih
 * preset. Navbar tidak dilepas antar rute, jadi hitungannya terus jalan. Hanya muncul bila
 * Plaza terpasang dan fitur `focus` nyala.
 */
export const PlazaFocusNavButton = observer(function PlazaFocusNavButton() {
  const { workspaceSlug } = useParams();
  const { availability, features } = usePlazaAvailability();
  const slug = workspaceSlug?.toString();

  if (!slug || availability !== "available" || !isPlazaFeatureOn(features, "focus")) return null;

  return (
    <Suspense fallback={<div className="size-8 shrink-0" aria-hidden />}>
      <FocusNavButton basePath={`/${slug}/plaza`} workspaceSlug={slug} getToken={plazaTokens.getToken} />
    </Suspense>
  );
});
