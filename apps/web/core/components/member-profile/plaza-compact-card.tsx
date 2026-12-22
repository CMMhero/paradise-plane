/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: profil Plaza di popup orang Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Isi popup kecil (hover dan klik pada nama/avatar) saat Plaza nyala: hanya
 * kepala profil Plaza orangnya (sampul, avatar berbingkai, nama bergaya, level),
 * seperti popup profil lama. "View profile" membuka profil lengkap
 * (`MemberProfileSheet`). Chunk Plaza gagal atau orangnya tanpa profil Plaza:
 * `onUnavailable`, dan pemanggil menampilkan kartu ringkas Space.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
import { UserRound } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
import { cn } from "@plane/utils";
// hooks
import { usePlazaAvailability } from "@/hooks/use-plaza";
// local
import { loadPlazaProfileView, OnChunkError } from "./member-profile-sheet";

const LazyPlazaProfileView = lazy(loadPlazaProfileView);

/** Bentuk kasar kepala kartu: sampul, avatar, nama. */
function CompactSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="flex animate-pulse flex-col gap-3 rounded-xl bg-layer-2 p-2" aria-busy>
      <span className="sr-only">{t("loading")}</span>
      <div className="h-20 rounded-lg bg-layer-1" />
      <div className="flex items-center gap-3 px-1">
        <div className="size-12 shrink-0 rounded-full bg-layer-1" />
        <div className="h-4 w-32 max-w-full rounded-sm bg-layer-1" />
      </div>
    </div>
  );
}

type Props = {
  workspaceSlug: string;
  userId: string;
  onOpenProfile: () => void;
  onUnavailable: () => void;
};

export const PlazaCompactCard = observer(function PlazaCompactCard({
  workspaceSlug,
  userId,
  onOpenProfile,
  onUnavailable,
}: Props) {
  const { t } = useTranslation();
  const { features } = usePlazaAvailability();
  return (
    <OnChunkError onError={onUnavailable}>
      <Suspense fallback={<CompactSkeleton />}>
        <LazyPlazaProfileView
          workspaceSlug={workspaceSlug}
          features={features}
          userId={userId}
          headerOnly
          loading={<CompactSkeleton />}
          onUnavailable={onUnavailable}
          headerActions={
            <button
              type="button"
              onClick={onOpenProfile}
              className={cn(getButtonStyling("secondary", "sm"), "inline-flex items-center gap-1.5")}
            >
              <UserRound className="size-3.5" aria-hidden />
              {t("plaza.card.view_profile")}
            </button>
          }
        />
      </Suspense>
    </OnChunkError>
  );
});
