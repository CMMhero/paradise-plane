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
import { errorText, toIssuePayload } from "./helpers";
import type { TProposalValues } from "./helpers";

export type TRowStatus = "idle" | "saving" | "created" | "drafted" | "failed";
export type TSaveMode = "create" | "draft";

export type TProposalRow = {
  key: string;
  selected: boolean;
  status: TRowStatus;
  error: string | null;
  values: TProposalValues;
};

export type TSaveResult = { saved: number; failed: number };

const isSaved = (row: TProposalRow) => row.status === "created" || row.status === "drafted";

type TArgs = { workspaceSlug: string; projectId: string };

/**
 * Keadaan modal AI: prompt -> usulan -> simpan. Tidak pernah menulis ke server sendiri;
 * penyimpanan memakai store project (`createIssue`) atau draft yang sama dengan formulir biasa.
 */
export function useAIWorkItems({ workspaceSlug, projectId }: TArgs) {
  const { t } = useTranslation();
  const {
    issues: { createIssue },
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
    async (prompt: string, current?: TAIWorkItemsCurrent): Promise<boolean> => {
      setIsGenerating(true);
      setGenerateError(null);
      try {
        const response: TAIWorkItemsResponse = await aiWorkItemsService.generate(workspaceSlug, projectId, {
          prompt,
          current,
        });
        setRows(
          response.items.map(({ description_html: _html, ...values }) => ({
            key: `ai-${(counter.current += 1)}`,
            selected: true,
            status: "idle",
            error: null,
            values,
          }))
        );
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

  const removeRow = useCallback((key: string) => setRows((prev) => prev.filter((row) => row.key !== key)), []);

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

  /** Simpan baris terpilih satu per satu; baris gagal tetap ada dengan pesannya, yang berhasil terkunci. */
  const save = useCallback(
    async (mode: TSaveMode): Promise<TSaveResult> => {
      const pending = rows.filter((row) => row.selected && !isSaved(row) && row.values.name.trim());
      let saved = 0;
      let failed = 0;
      setProgress({ done: 0, total: pending.length });
      for (const row of pending) {
        patchRow(row.key, { status: "saving", error: null });
        try {
          const payload = toIssuePayload(projectId, row.values);
          // Berurutan sengaja: urutan sequence id mengikuti daftar, dan satu galat tidak menahan yang lain.
          // oxlint-disable-next-line no-await-in-loop
          if (mode === "draft") await createDraft(workspaceSlug, payload);
          // oxlint-disable-next-line no-await-in-loop
          else await createIssue(workspaceSlug, projectId, payload);
          patchRow(row.key, { status: mode === "draft" ? "drafted" : "created", selected: false });
          saved += 1;
        } catch (error) {
          patchRow(row.key, { status: "failed", error: errorText(error, t("ai_work_items.item_error")) });
          failed += 1;
        }
        setProgress({ done: saved + failed, total: pending.length });
      }
      setProgress(null);
      return { saved, failed };
    },
    [rows, projectId, workspaceSlug, createDraft, createIssue, patchRow, t]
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
