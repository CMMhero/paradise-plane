/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "@plane/i18n";
import { EIssuesStoreType } from "@plane/types";
import { useIssues } from "@/hooks/store/use-issues";
import { useWorkspaceDraftIssues } from "@/hooks/store/workspace-draft";
import { AIWorkItemsError, aiWorkItemsService } from "@/services/ai-work-items.service";
import type { TAIWorkItemsCurrent, TAIWorkItemsResponse } from "@/services/ai-work-items.service";
import { IssueRelationService } from "@/services/issue/issue_relation.service";
import {
  errorText,
  orderForSave,
  resolveParentId,
  resolveRelations,
  toIssuePayload,
  toProposalValues,
} from "./helpers";
import type { TProposalValues } from "./helpers";

const issueRelationService = new IssueRelationService();

export type TRowStatus = "idle" | "saving" | "created" | "drafted" | "failed";
export type TSaveMode = "create" | "draft";

export type TProposalRow = {
  key: string;
  selected: boolean;
  status: TRowStatus;
  error: string | null;
  values: TProposalValues;
  /** Id work item yang lahir dari baris ini (mode create); target induk/relasi baris lain. */
  issueId?: string;
};

/** `linksFailed`: relasi atau modul yang tidak terpasang, sementara work item-nya sudah jadi. */
export type TSaveResult = { saved: number; failed: number; linksFailed: number };

/** Baris tanpa induk/relasi ke baris `key` (yang baru dihapus); baris lain tidak berubah. */
const detachRow = (row: TProposalRow, key: string): TProposalRow => {
  const { parent_key, relations } = row.values;
  if (parent_key !== key && !relations.some((r) => r.key === key)) return row;
  return {
    ...row,
    values: {
      ...row.values,
      parent_key: parent_key === key ? null : parent_key,
      relations: relations.filter((r) => r.key !== key),
    },
  };
};

const isSaved = (row: TProposalRow) => row.status === "created" || row.status === "drafted";

type TArgs = { workspaceSlug: string; projectId: string };

/**
 * Keadaan modal AI: prompt -> usulan -> simpan. Tidak pernah menulis ke server sendiri;
 * penyimpanan memakai store project (`createIssue`) atau draft yang sama dengan formulir biasa.
 */
export function useAIWorkItems({ workspaceSlug, projectId }: TArgs) {
  const { t } = useTranslation();
  const {
    issues: { createIssue, changeModulesInIssue },
  } = useIssues(EIssuesStoreType.PROJECT);
  const { createIssue: createDraft } = useWorkspaceDraftIssues();

  const [rows, setRows] = useState<TProposalRow[]>([]);
  const [parentLabels, setParentLabels] = useState<Record<string, string>>({});
  const [truncated, setTruncated] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const counter = useRef(0);

  const generate = useCallback(
    /** `fallbackAssignees`: penerima untuk item yang tidak menyebut siapa pun (penerima formulir, atau saya). */
    async (prompt: string, current?: TAIWorkItemsCurrent, fallbackAssignees: string[] = []): Promise<boolean> => {
      setIsGenerating(true);
      setGenerateError(null);
      try {
        const response: TAIWorkItemsResponse = await aiWorkItemsService.generate(workspaceSlug, projectId, {
          prompt,
          current,
        });
        const keys = response.items.map(() => `ai-${(counter.current += 1)}`);
        const values = toProposalValues(response.items, keys, fallbackAssignees);
        setRows(values.map((v, i) => ({ key: keys[i], selected: true, status: "idle", error: null, values: v })));
        setParentLabels(Object.fromEntries(response.parents.map((p) => [p.id, `${p.ref} ${p.name}`])));
        setTruncated(response.truncated);
        return true;
      } catch (error) {
        const code = error instanceof AIWorkItemsError ? error.code : null;
        setGenerateError(t(`ai_work_items.errors.${code ?? "generic"}`));
        return false;
      } finally {
        setIsGenerating(false);
      }
    },
    [workspaceSlug, projectId, t]
  );

  const patchRow = useCallback((key: string, patch: Partial<TProposalRow>) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }, []);

  const updateValues = useCallback((key: string, patch: Partial<TProposalValues>) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, values: { ...row.values, ...patch }, error: null } : row))
    );
  }, []);

  // Rujukan ke baris yang dihapus ikut lepas, supaya kartu tidak menunjuk sesuatu yang tidak ada.
  const removeRow = useCallback(
    (key: string) => setRows((prev) => prev.filter((row) => row.key !== key).map((row) => detachRow(row, key))),
    []
  );

  const toggleRow = useCallback((key: string) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key && !isSaved(row) ? { ...row, selected: !row.selected } : row))
    );
  }, []);

  const setAllSelected = useCallback((selected: boolean) => {
    setRows((prev) => prev.map((row) => (isSaved(row) ? row : { ...row, selected })));
  }, []);

  const registerParent = useCallback((id: string, label: string) => {
    setParentLabels((prev) => ({ ...prev, [id]: label }));
  }, []);

  const reset = useCallback(() => {
    setRows([]);
    setParentLabels({});
    setTruncated(false);
    setGenerateError(null);
    setProgress(null);
  }, []);

  /**
   * Simpan baris terpilih satu per satu, induk dalam batch lebih dulu; baris gagal tetap ada dengan
   * pesannya, yang berhasil terkunci. Mode create lalu memasang modul dan relasi (target lama atau
   * baris yang sudah tersimpan). Draft bukan work item: rujukan antarbaris dan relasi dilewati.
   */
  const save = useCallback(
    async (mode: TSaveMode): Promise<TSaveResult> => {
      const pending = orderForSave(rows.filter((row) => row.selected && !isSaved(row) && row.values.name.trim()));
      const savedIds: Record<string, string> = Object.fromEntries(
        rows.flatMap((row) => (row.status === "created" && row.issueId ? [[row.key, row.issueId]] : []))
      );
      const createdNow: { row: TProposalRow; issueId: string }[] = [];
      let saved = 0;
      let failed = 0;
      let linksFailed = 0;
      setProgress({ done: 0, total: pending.length });
      for (const row of pending) {
        patchRow(row.key, { status: "saving", error: null });
        try {
          const parentId = mode === "draft" ? row.values.parent_id : resolveParentId(row.values, savedIds);
          const payload = toIssuePayload(projectId, row.values, parentId);
          // Berurutan sengaja: urutan sequence id mengikuti daftar, induk lahir sebelum anaknya,
          // dan satu galat tidak menahan yang lain.
          if (mode === "draft") {
            // oxlint-disable-next-line no-await-in-loop
            await createDraft(workspaceSlug, payload);
            patchRow(row.key, { status: "drafted", selected: false });
          } else {
            // oxlint-disable-next-line no-await-in-loop
            const issue = await createIssue(workspaceSlug, projectId, payload);
            savedIds[row.key] = issue.id;
            createdNow.push({ row, issueId: issue.id });
            patchRow(row.key, { status: "created", selected: false, issueId: issue.id });
            // Endpoint buat-work-item mengabaikan `module_ids`; dialog biasa memasangnya sesudahnya juga.
            if (row.values.module_ids.length > 0) {
              try {
                // oxlint-disable-next-line no-await-in-loop
                await changeModulesInIssue(workspaceSlug, projectId, issue.id, row.values.module_ids, []);
              } catch {
                linksFailed += 1;
              }
            }
          }
          saved += 1;
        } catch (error) {
          patchRow(row.key, { status: "failed", error: errorText(error, t("ai_work_items.item_error")) });
          failed += 1;
        }
        setProgress({ done: saved + failed, total: pending.length });
      }
      // Relasi sesudah semua baris tersimpan: targetnya bisa baris yang lahir belakangan.
      for (const { row, issueId } of createdNow) {
        const grouped = resolveRelations(row.values, savedIds);
        for (const [relationType, issues] of Object.entries(grouped)) {
          try {
            // oxlint-disable-next-line no-await-in-loop
            await issueRelationService.createIssueRelations(workspaceSlug, projectId, issueId, {
              relation_type: relationType as keyof typeof grouped,
              issues: issues ?? [],
            });
          } catch {
            linksFailed += 1;
          }
        }
      }
      setProgress(null);
      return { saved, failed, linksFailed };
    },
    [rows, projectId, workspaceSlug, createDraft, createIssue, changeModulesInIssue, patchRow, t]
  );

  const selectedCount = useMemo(() => rows.filter((row) => row.selected && !isSaved(row)).length, [rows]);

  return {
    rows,
    parentLabels,
    truncated,
    isGenerating,
    generateError,
    progress,
    isSaving: progress !== null,
    selectedCount,
    generate,
    updateValues,
    removeRow,
    toggleRow,
    setAllSelected,
    registerParent,
    reset,
    save,
  };
}
