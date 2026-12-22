/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: profil Plaza di popup orang Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Dialog profil lengkap seseorang: isi popup profil Plaza (sampul, avatar
 * berbingkai, nama bergaya, level, statistik, koleksi, showcase, dalam gaya
 * kartu dan latar orangnya), aksi Space di kaki dialog. Dibuka oleh
 * `MemberProfileTrigger` saat Plaza nyala (lihat profile-mode.ts).
 *
 * - Selama chunk Plaza dan profilnya dimuat: kerangka berbentuk kartu Plaza.
 * - Orangnya tanpa profil Plaza, profilnya gagal dimuat, atau chunk-nya gagal:
 *   dialog menyempit dan menampilkan kartu ringkas Space (`fallback`).
 * - HP: hampir selebar layar, tinggi paling banyak 90dvh, isinya bergulir dan
 *   kaki aksinya tetap terlihat.
 */

import { Component, lazy, Suspense, useCallback, useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { Link } from "react-router";
import { UserRound, X } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
import { Dialog, EDialogWidth } from "@plane/propel/dialog";
import { cn } from "@plane/utils";
// hooks
import { usePlazaAvailability } from "@/hooks/use-plaza";
import { usePlazaCard } from "@/hooks/use-plaza-card";
// lib
import { plazaProfilePath } from "@/lib/plaza-card";
// local
import { MemberProfileActionsRow } from "./member-profile-details";

let plazaProfileView: Promise<typeof import("@/components/plaza/plaza-profile-view")> | null = null;
/** Mulai memuat chunk lebih awal (kartu hover terbuka), supaya klik berikutnya langsung tampil. */
export const loadPlazaProfileView = () => (plazaProfileView ??= import("@/components/plaza/plaza-profile-view"));
const LazyPlazaProfileView = lazy(loadPlazaProfileView);

/** Chunk yang gagal dimuat (jaringan putus saat deploy) = kartu ringkas Space, bukan layar rusak. */
export class OnChunkError extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Bentuk kasar kartu profil Plaza: sampul, avatar, nama, baris statistik. */
export function PlazaProfileSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="flex animate-pulse flex-col gap-4 rounded-xl bg-layer-2 p-3" aria-busy>
      <span className="sr-only">{t("loading")}</span>
      <div className="h-28 rounded-lg bg-layer-1" />
      <div className="flex items-center gap-3 px-1">
        <div className="size-16 shrink-0 rounded-full bg-layer-1" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="h-5 w-40 max-w-full rounded-sm bg-layer-1" />
          <div className="h-3.5 w-28 max-w-full rounded-sm bg-layer-1" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded-lg bg-layer-1" />
        ))}
      </div>
    </div>
  );
}

/** "View profile" di kepala kartu Plaza: halaman profil Plaza di dalam Space. */
const FullPageLink = observer(function FullPageLink({
  workspaceSlug,
  userId,
  onNavigate,
}: {
  workspaceSlug: string;
  userId: string;
  onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const { card } = usePlazaCard(userId);
  return (
    <Link
      to={plazaProfilePath(workspaceSlug, card ?? { handle: null }, userId)}
      onClick={onNavigate}
      className={cn(getButtonStyling("secondary", "sm"), "inline-flex items-center gap-1.5")}
    >
      <UserRound className="size-3.5" aria-hidden />
      {t("plaza.card.view_profile")}
    </Link>
  );
});

type Props = {
  workspaceSlug: string;
  userId: string;
  /** Nama untuk judul dialog (pembaca layar). */
  name: string;
  onClose: () => void;
  /** Kartu ringkas Space, untuk orang tanpa profil Plaza atau bila Plaza gagal. */
  fallback: ReactNode;
};

export const MemberProfileSheet = observer(function MemberProfileSheet({
  workspaceSlug,
  userId,
  name,
  onClose,
  fallback,
}: Props) {
  const { t } = useTranslation();
  const { features } = usePlazaAvailability();
  const [plain, setPlain] = useState(false);
  const toPlain = useCallback(() => setPlain(true), []);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Panel
        width={plain ? EDialogWidth.SM : EDialogWidth.XXXL}
        className="flex flex-col p-0"
        data-testid="member-profile-sheet"
        // Portal ke <body>, tapi event React tetap naik ke induk pemicunya (kartu
        // kanban, baris tabel, tautan): klik di sini tidak boleh membuka mereka.
        // Penanda ini juga mencegah peek work item menganggapnya klik di luar.
        data-prevent-outside-click
        onClick={(e) => e.stopPropagation()}
      >
        <Dialog.Title className="sr-only">{name}</Dialog.Title>
        <div className="p-2 sm:p-3">
          {plain ? (
            fallback
          ) : (
            <OnChunkError onError={toPlain}>
              <Suspense fallback={<PlazaProfileSkeleton />}>
                <LazyPlazaProfileView
                  workspaceSlug={workspaceSlug}
                  features={features}
                  userId={userId}
                  loading={<PlazaProfileSkeleton />}
                  onUnavailable={toPlain}
                  headerActions={<FullPageLink workspaceSlug={workspaceSlug} userId={userId} onNavigate={onClose} />}
                />
              </Suspense>
            </OnChunkError>
          )}
        </div>
        <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-subtle bg-surface-1 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4">
          {/* Kartu ringkas sudah membawa aksinya sendiri. */}
          {plain ? null : (
            <MemberProfileActionsRow workspaceSlug={workspaceSlug} userId={userId} onNavigate={onClose} />
          )}
          <button
            type="button"
            onClick={onClose}
            className={cn(getButtonStyling("ghost", "sm"), "ml-auto inline-flex items-center gap-1.5")}
          >
            <X className="size-3.5" aria-hidden />
            {t("close")}
          </button>
        </div>
      </Dialog.Panel>
    </Dialog>
  );
});
