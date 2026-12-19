/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: radio Plaza di navbar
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
const RadioNavButton = lazy(() => import("@plaza/ui").then((m) => ({ default: m.RadioNavButton })));

/**
 * Tombol radio di navbar, sejajar lonceng dan pencarian. Navbar tidak pernah
 * dilepas antar rute, jadi pemutarnya terus bunyi saat orang berpindah halaman.
 * Hanya muncul bila Plaza terpasang untuk akun ini dan fitur `radio` nyala.
 */
export const PlazaRadioNavButton = observer(function PlazaRadioNavButton() {
  const { workspaceSlug } = useParams();
  const { availability, features } = usePlazaAvailability();
  const slug = workspaceSlug?.toString();

  if (!slug || availability !== "available" || !isPlazaFeatureOn(features, "radio")) return null;

  return (
    <Suspense fallback={<div className="size-8 shrink-0" aria-hidden />}>
      <RadioNavButton basePath={`/${slug}/plaza`} workspaceSlug={slug} getToken={plazaTokens.getToken} />
    </Suspense>
  );
});
