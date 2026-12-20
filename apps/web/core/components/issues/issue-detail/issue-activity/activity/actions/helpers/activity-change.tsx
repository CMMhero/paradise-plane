/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { useTranslation } from "@plane/i18n";
import type { TIssueActivity, TIssueActivityRincianTugas } from "@plane/types";
import { generateWorkItemLink } from "@plane/utils";

/** Nilai baru / yang disebut: tebal. */
export function ActivityValue({ children }: { children: ReactNode }) {
  return <span className="font-medium break-words text-primary">{children}</span>;
}

/** Nilai lama: dicoret dan redup, supaya "dari -> menjadi" terbaca sekilas. */
export function ActivityOldValue({ children }: { children: ReactNode }) {
  return <span className="break-words text-tertiary line-through">{children}</span>;
}

type TActivityChange = { oldValue?: ReactNode; newValue?: ReactNode };

/**
 * " dari <lama> menjadi <baru>". Sisi yang kosong dilewati, jadi baris yang hanya
 * tahu nilai baru (baris lama, atau isian pertama) tetap terbaca: " menjadi <baru>".
 */
export function ActivityChange({ oldValue, newValue }: TActivityChange) {
  const { t } = useTranslation();
  return (
    <>
      {oldValue ? (
        <>
          {` ${t("riwayat_rinci.from")} `}
          <ActivityOldValue>{oldValue}</ActivityOldValue>
        </>
      ) : null}
      {newValue ? (
        <>
          {` ${t("riwayat_rinci.to")} `}
          <ActivityValue>{newValue}</ActivityValue>
        </>
      ) : null}
    </>
  );
}

type TActivityWorkItemRef = {
  activity: TIssueActivity;
  /** Rincian dari server; hanya ada kalau pembaca boleh melihat work item itu. */
  tugas?: TIssueActivityRincianTugas;
  /** Kode yang tersimpan di baris (`PRJ-12`), dipakai kalau rinciannya tidak ada. */
  fallbackKey?: string;
  struck?: boolean;
};

/** Kode + judul work item yang dirujuk, sebagai tautan; hanya kode kalau judulnya tak boleh tampil. */
export function ActivityWorkItemRef({ activity, tugas, fallbackKey, struck = false }: TActivityWorkItemRef) {
  if (!tugas) {
    if (!fallbackKey) return null;
    return struck ? <ActivityOldValue>{fallbackKey}</ActivityOldValue> : <ActivityValue>{fallbackKey}</ActivityValue>;
  }
  const kode = `${tugas.project_identifier}-${tugas.sequence_id}`;
  const href = generateWorkItemLink({
    workspaceSlug: activity.workspace_detail?.slug,
    projectId: tugas.project_id,
    issueId: tugas.id,
    projectIdentifier: tugas.project_identifier,
    sequenceId: tugas.sequence_id,
  });
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`font-medium break-words hover:underline ${struck ? "text-tertiary line-through" : "text-primary"}`}
    >
      {kode} <span className="font-regular">{tugas.nama}</span>
    </a>
  );
}
