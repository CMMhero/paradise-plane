/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: papan widget Plaza di beranda Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Papan yang sama dengan beranda Plaza: tombol "Pin to Home" di halaman Plaza
 * menaruh widget di sini. Dimuat malas, dan hanya tampil bila Plaza terbuka
 * bagi orang ini.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// hooks
import { plazaTokens, usePlazaAvailability } from "@/hooks/use-plaza";

const PlazaHomeBoard = lazy(() => import("@plaza/ui").then((m) => ({ default: m.PlazaHomeBoard })));

export const PlazaHomeBoardSection = observer(function PlazaHomeBoardSection() {
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const { availability, features } = usePlazaAvailability();
  if (!slug || availability !== "available") return null;
  return (
    <div className="mt-6">
      <Suspense fallback={null}>
        <PlazaHomeBoard
          basePath={`/${slug}/plaza`}
          workspaceSlug={slug}
          getToken={plazaTokens.getToken}
          features={features}
        />
      </Suspense>
    </div>
  );
});
