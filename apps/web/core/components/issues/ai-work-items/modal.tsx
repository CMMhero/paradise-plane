/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { observer } from "mobx-react";
import { Sparkles } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { Checkbox, EModalPosition, EModalWidth, ModalCore } from "@plane/ui";
import { useParams } from "next/navigation";
import { modeStaf, useAturanTugas, useBisaDitugaskan } from "@/hooks/use-aturan-tugas";
import type { TAIWorkItemsCurrent } from "@/services/ai-work-items.service";
import { defaultAssigneeIds } from "./helpers";
import { AIWorkItemCard } from "./item-card";
import type { TSaveMode } from "./use-ai-work-items";
import { useAIWorkItems } from "./use-ai-work-items";

export type TAIWorkItemsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  /** Nilai formulir yang sudah terisi (dari dialog buat work item); AI hanya melengkapi yang kosong. */
  current?: TAIWorkItemsCurrent;
  /** Dipanggil sesudah SEMUA baris terpilih tersimpan, sebelum modal ditutup. */
  onFinished?: (mode: TSaveMode) => void;
};

export const AIWorkItemsModal = observer(function AIWorkItemsModal(props: TAIWorkItemsModalProps) {
  const { isOpen, onClose, projectId, current, onFinished } = props;
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const [prompt, setPrompt] = useState("");
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const ai = useAIWorkItems({ workspaceSlug: slug, projectId });

  // Dropdown penerima tugas = isi `bisa-ditugaskan/`, sama dengan dialog buat work item.
  const { idSaya } = useAturanTugas();
  const assignable = useBisaDitugaskan(slug, projectId);
  const onlySelfId = modeStaf(assignable.mode) && assignable.mode !== "rekan" ? idSaya : null;

  const hasRows = ai.rows.length > 0;
  const isBusy = ai.isGenerating || ai.isSaving;
  const hasEmptyTitle = ai.rows.some((row) => row.selected && !row.values.name.trim());
  const canSave = ai.selectedCount > 0 && !hasEmptyTitle && !isBusy;

  const handleClose = () => {
    if (isBusy) return;
    onClose();
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || isBusy) return;
    // Item tanpa penerima diberikan ke penerima di formulir, atau ke saya (kalau saya boleh ditugaskan).
    const fallback = current?.assignee_ids?.length
      ? current.assignee_ids
      : defaultAssigneeIds(idSaya, onlySelfId ? [onlySelfId] : assignable.userIds);
    const ok = await ai.generate(prompt, current, fallback);
    // Fokus ke judul hasil supaya pembaca layar mengumumkan jumlahnya dan Tab langsung ke baris pertama.
    if (ok) requestAnimationFrame(() => resultsRef.current?.focus());
  };

  const handlePromptKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void handleGenerate();
    }
  };

  const handleSave = async (mode: TSaveMode) => {
    if (!canSave) return;
    const { saved, failed, linksFailed } = await ai.save(mode);
    const key = mode === "draft" ? "ai_work_items.toast_drafted" : "ai_work_items.toast_created";
    if (saved > 0) setToast({ type: TOAST_TYPE.SUCCESS, title: t("success"), message: t(key, { count: saved }) });
    if (linksFailed > 0)
      setToast({
        type: TOAST_TYPE.WARNING,
        title: t("ai_work_items.toast_links_failed_title"),
        message: t("ai_work_items.toast_links_failed", { count: linksFailed }),
      });
    if (failed > 0) {
      setToast({
        type: TOAST_TYPE.ERROR,
        title: t("error"),
        message: t("ai_work_items.toast_failed", { count: failed }),
      });
      return;
    }
    onFinished?.(mode);
    ai.reset();
    setPrompt("");
    onClose();
  };

  // Rujukan ke baris lain di modal: "#2 Judul".
  const batchLabel = (key: string) => {
    const index = ai.rows.findIndex((row) => row.key === key);
    return index < 0 ? "" : `#${index + 1} ${ai.rows[index].values.name}`;
  };

  const allSelected =
    hasRows && ai.rows.every((row) => row.selected || row.status === "created" || row.status === "drafted");

  return (
    <ModalCore isOpen={isOpen} handleClose={handleClose} position={EModalPosition.TOP} width={EModalWidth.XXXXL}>
      <div className="flex max-h-[85vh] flex-col">
        <div className="space-y-1 border-b border-subtle p-5 pb-4">
          <h2 className="flex items-center gap-2 text-h4-medium text-primary">
            <Sparkles className="size-4 text-accent-primary" aria-hidden="true" />
            {t("ai_work_items.title")}
          </h2>
          <p className="text-caption-md-regular text-tertiary">{t("ai_work_items.subtitle")}</p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="space-y-1.5">
            <label htmlFor="ai-work-items-prompt" className="text-caption-md-medium text-secondary">
              {t("ai_work_items.prompt_label")}
            </label>
            <textarea
              id="ai-work-items-prompt"
              value={prompt}
              rows={5}
              disabled={isBusy}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={handlePromptKeyDown}
              maxLength={8000}
              placeholder={t("ai_work_items.prompt_placeholder")}
              aria-describedby="ai-work-items-prompt-hint"
              className="w-full resize-y rounded-md border border-subtle bg-surface-1 px-3 py-2 text-body-sm-regular text-primary placeholder:text-placeholder focus:border-accent-strong focus:outline-none disabled:text-tertiary"
            />
            <div className="flex items-center justify-between gap-3">
              <p id="ai-work-items-prompt-hint" className="text-caption-sm-regular text-tertiary">
                {t("ai_work_items.prompt_hint")}
              </p>
              <Button
                variant={hasRows ? "secondary" : "primary"}
                size="lg"
                loading={ai.isGenerating}
                disabled={!prompt.trim() || ai.isSaving}
                onClick={() => void handleGenerate()}
              >
                {ai.isGenerating
                  ? t("ai_work_items.generating")
                  : hasRows
                    ? t("ai_work_items.regenerate")
                    : t("ai_work_items.generate")}
              </Button>
            </div>
            {ai.generateError && (
              <p
                role="alert"
                className="rounded-md bg-danger-subtle px-3 py-2 text-caption-md-regular text-danger-primary"
              >
                {ai.generateError}
              </p>
            )}
          </div>

          {hasRows && (
            <section aria-labelledby="ai-work-items-results" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="ai-work-items-results"
                  ref={resultsRef}
                  tabIndex={-1}
                  aria-live="polite"
                  className="text-body-sm-medium text-primary focus:outline-none"
                >
                  {t("ai_work_items.results_heading", { count: ai.rows.length })}
                </h3>
                <label className="flex cursor-pointer items-center gap-2 text-caption-md-regular text-secondary">
                  <Checkbox checked={allSelected} disabled={isBusy} onChange={() => ai.setAllSelected(!allSelected)} />
                  {t("ai_work_items.selected_count", { selected: ai.selectedCount, total: ai.rows.length })}
                </label>
              </div>
              {ai.truncated && (
                <p className="rounded-md bg-layer-1 px-3 py-2 text-caption-md-regular text-secondary">
                  {t("ai_work_items.truncated_notice")}
                </p>
              )}
              <ul className="space-y-3">
                {ai.rows.map((row, index) => (
                  <AIWorkItemCard
                    key={row.key}
                    row={row}
                    index={index}
                    projectId={projectId}
                    assignableIds={assignable.userIds}
                    onlySelfId={onlySelfId}
                    parentLabel={
                      row.values.parent_id
                        ? (ai.parentLabels[row.values.parent_id] ?? null)
                        : row.values.parent_key
                          ? batchLabel(row.values.parent_key)
                          : null
                    }
                    relationLabel={(relation) =>
                      relation.issue_id
                        ? (ai.parentLabels[relation.issue_id] ?? relation.issue_id)
                        : batchLabel(relation.key ?? "")
                    }
                    disabled={isBusy}
                    onChange={(patch) => ai.updateValues(row.key, patch)}
                    onToggle={() => ai.toggleRow(row.key)}
                    onRemove={() => ai.removeRow(row.key)}
                    onParentPicked={(issue) =>
                      ai.registerParent(issue.id, `${issue.project__identifier}-${issue.sequence_id} ${issue.name}`)
                    }
                  />
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle px-5 py-3">
          <output aria-live="polite" className="text-caption-md-regular text-tertiary">
            {ai.progress
              ? t("ai_work_items.progress", { done: ai.progress.done, total: ai.progress.total })
              : hasEmptyTitle
                ? t("ai_work_items.title_required")
                : ""}
          </output>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="lg" onClick={handleClose} disabled={isBusy}>
              {t("close")}
            </Button>
            {hasRows && (
              <>
                <Button variant="secondary" size="lg" disabled={!canSave} onClick={() => void handleSave("draft")}>
                  {t("ai_work_items.save_drafts")}
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  loading={ai.isSaving}
                  disabled={!canSave}
                  onClick={() => void handleSave("create")}
                >
                  {t("ai_work_items.create_selected", { count: ai.selectedCount })}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </ModalCore>
  );
});
