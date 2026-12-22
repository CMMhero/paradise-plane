/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: panel kerja Space di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Komponen Space yang dipasang Plaza di dalam panel kerja lobby lewat
 * `hostLobbyTools` (lihat lobby-tools.tsx):
 * - `LobbyCreateWorkItem`: formulir buat work item Space yang lengkap
 *   (CreateUpdateIssueModal dalam mode `inline`), bukan formulir ringkas Plaza.
 * - `LobbyWikiReader`: membaca materi atau halaman departemen Wiki di panel,
 *   dengan penampil Wiki sendiri.
 * - `LobbyWorkItemDetail`: detail work item Space yang lengkap (peek overview
 *   dalam mode tertanam) saat orangnya membuka kartu di panel Work board.
 * Plaza menjauhkan tombol ruang (jalan, emote) dari panel selama orangnya
 * mengetik atau mengklik di sini (`data-lobby-app`).
 */

import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { Download } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
import { EIssuesStoreType } from "@plane/types";
import type { HostCreateWorkItemProps, HostWikiReaderProps, HostWorkItemDetailProps } from "@plaza/ui";
// app
import { IsiHalaman } from "@/app/(all)/[workspaceSlug]/(projects)/wiki/halaman-departemen";
import { PenampilMateri } from "@/app/(all)/[workspaceSlug]/(projects)/wiki/penampil";
// components
import { CreateUpdateIssueModal } from "@/components/issues/issue-modal/modal";
import { IssuePeekOverview } from "@/components/issues/peek-overview";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
// services
import { WikiService } from "@/services/wiki.service";
// local
import { isuLobby } from "./lobby-tools-map";

const wikiService = new WikiService();

/**
 * Formulir buat work item Space di tempat. Selesai membuat (atau Discard),
 * formulirnya dipasang ulang kosong, jadi panelnya siap untuk item berikutnya.
 */
export const LobbyCreateWorkItem = observer(function LobbyCreateWorkItem({ onCreated }: HostCreateWorkItemProps) {
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const projectStore = useProject();
  const stateStore = useProjectState();
  const [putaran, setPutaran] = useState(0);

  return (
    <div className="overflow-hidden rounded-lg border border-subtle">
      <CreateUpdateIssueModal
        key={putaran}
        inline
        isOpen
        storeType={EIssuesStoreType.PROJECT}
        fetchIssueDetails={false}
        withDraftIssueWrapper={false}
        onClose={() => setPutaran((n) => n + 1)}
        onSubmit={async (isu) => {
          const project = projectStore.getProjectById(isu.project_id);
          onCreated(
            isuLobby(isu, {
              slug,
              identifier: projectStore.getProjectIdentifierById(isu.project_id) || null,
              projectName: project?.name ?? null,
              state: stateStore.getStateById(isu.state_id),
            })
          );
        }}
      />
    </div>
  );
});

function BacaMateri({ slug, materiId, judul }: { slug: string; materiId: string; judul: string }) {
  const { t } = useTranslation();
  // Kunci SWR yang sama dengan halaman materi Wiki, jadi pratinjaunya berbagi cache.
  const { data: pratinjau, error } = useSWR(
    `WIKI_MATERIAL_PREVIEW_${materiId}`,
    () => wikiService.fetchPreview(slug, materiId),
    { revalidateOnFocus: false }
  );

  if (error)
    return (
      <p className="text-13 [overflow-wrap:anywhere] text-tertiary">
        {(error as { error?: string })?.error || t("wiki_ui.material.cannot_open_message")}
      </p>
    );
  if (!pratinjau)
    return (
      <div className="flex flex-col gap-2">
        <div className="h-64 w-full animate-pulse rounded-card bg-layer-3" />
        <p className="text-center text-12 text-tertiary">{t("wiki_ui.material.preparing")}</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      {pratinjau.url ? (
        <PenampilMateri pratinjau={pratinjau} title={judul} />
      ) : (
        <div className="rounded-card border border-dashed border-subtle px-4 py-10 text-center">
          <p className="text-14 font-medium text-secondary">{t("wiki_ui.material.cannot_display_title")}</p>
          <p className="mx-auto mt-1 max-w-md text-12 [overflow-wrap:anywhere] text-tertiary">
            {pratinjau.reason
              ? t("wiki_ui.material.cannot_display_with_reason", { reason: pratinjau.reason })
              : t("wiki_ui.material.cannot_display_no_viewer")}
          </p>
        </div>
      )}
      {pratinjau.download_url && (
        <a href={pratinjau.download_url} className={getButtonStyling("secondary", "lg")}>
          <Download className="size-3.5" />
          {t("wiki_ui.material.download_original")}
        </a>
      )}
    </div>
  );
}

/** Pembaca Wiki di panel lobby: materi lewat penampil Wiki, halaman departemen sebagai teks kaya hanya baca. */
export function LobbyWikiReader({ page }: HostWikiReaderProps) {
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  if (!slug) return null;
  return page.kind === "material" ? (
    <BacaMateri key={page.id} slug={slug} materiId={page.id} judul={page.title} />
  ) : (
    <IsiHalaman key={page.id} workspaceSlug={slug} halamanId={page.id} />
  );
}

/**
 * Detail work item Space di panel Work board: peek overview Space dalam mode tertanam, jadi judul,
 * deskripsi, state, prioritas, assignee, label, tanggal, komentar, lampiran, dan aktivitas tampil
 * dan bisa disunting dengan aturan Space sendiri (KEP-25: hanya yang berhak yang bisa mengubah).
 *
 * Peek membaca `peekIssue` dari store, jadi komponen ini memasangnya selama terbuka dan
 * melepasnya saat ditutup. Setiap perubahan pada work item (updated_at di store) memberi tahu
 * papan lewat `onChanged`; peek yang menutup dirinya (tombol tutup, hapus) memanggil `onClose`.
 */
export const LobbyWorkItemDetail = observer(function LobbyWorkItemDetail({
  item,
  onChanged,
  onClose,
}: HostWorkItemDetailProps) {
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const {
    peekIssue,
    setPeekIssue,
    issue: { getIssueById },
  } = useIssueDetail();
  // Sudah pernah tampil: baru setelah itu `peekIssue` kosong berarti peek menutup dirinya.
  const tampil = useRef(false);

  useEffect(() => {
    if (!slug || !item.projectId) return;
    tampil.current = false;
    setPeekIssue({ workspaceSlug: slug, projectId: item.projectId, issueId: item.id });
    return () => setPeekIssue(undefined);
  }, [slug, item.projectId, item.id, setPeekIssue]);

  // Peek yang dilepas dari dalam (hapus, arsip) berarti tampilannya selesai.
  useEffect(() => {
    if (peekIssue?.issueId === item.id) tampil.current = true;
    else if (tampil.current && !peekIssue) onClose();
  }, [peekIssue, item.id, onClose]);

  // Papan ikut segar setelah setiap suntingan; nilai pertama hanya pemuatan awal.
  const diubah = getIssueById(item.id)?.updated_at;
  const terakhir = useRef(diubah);
  useEffect(() => {
    if (terakhir.current && diubah && diubah !== terakhir.current) onChanged();
    terakhir.current = diubah;
  }, [diubah, onChanged]);

  if (!slug || !item.projectId) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-subtle">
      <IssuePeekOverview
        embedIssue
        embedRemoveCurrentNotification={onClose}
        storeType={EIssuesStoreType.PROJECT}
        initialPeekMode="side-peek"
      />
    </div>
  );
});
