/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useFormContext, useWatch } from "react-hook-form";
import { Sparkles } from "lucide-react";
import type { EditorRefApi } from "@plane/editor";
import { useTranslation } from "@plane/i18n";
import { TOAST_TYPE, dismissToast, setToast } from "@plane/propel/toast";
import { Tooltip } from "@plane/propel/tooltip";
import type { TIssue } from "@plane/types";
import { Spinner } from "@plane/ui";
import { cn } from "@plane/utils";
import { useInstance } from "@/hooks/store/use-instance";
import { useAturanTugas, useBisaDitugaskan } from "@/hooks/use-aturan-tugas";
import { AIWorkItemsError, aiWorkItemsService } from "@/services/ai-work-items.service";
import type { TAIRelation, TAIWorkItemParentOption } from "@/services/ai-work-items.service";
import { applyFillSuggestion, pickFillValues } from "./fill";
import type { TAIFillField, TAIFillValues } from "./fill";
import { defaultAssigneeIds, getCurrentForAI } from "./helpers";

const UNDO_TOAST_MS = 12000;

type Props = {
  projectId: string;
  editorRef: MutableRefObject<EditorRefApi | null>;
  /** Dipanggil sesudah nilai formulir berubah (isi atau Undo), sama dengan perubahan dari dropdown. */
  onChange: () => void;
  /**
   * Sesudah usulan diterapkan: bidang yang terisi beserta nilainya (untuk tanda AI), relasi ke
   * work item lama, dan kandidat dari server (nama induk/relasi tanpa kueri tambahan).
   */
  onApplied?: (result: {
    fields: TAIFillField[];
    values: TAIFillValues;
    relations: TAIRelation[];
    parents: TAIWorkItemParentOption[];
  }) => void;
  /** Undo: bidang ini kembali ke nilai pengguna, relasi usulan terakhir dibuang. */
  onUndone?: (fields: TAIFillField[], relations: TAIRelation[]) => void;
  tabIndex?: number;
};

/**
 * "Isi dengan AI" di baris properti dialog work item. Judul dan deskripsi menjadi permintaan;
 * usulannya hanya mengisi bidang yang masih kosong, lalu toast menyebut yang terisi dengan Undo.
 * Harus berada di dalam `FormProvider` formulir work item.
 */
export const AIFillButton = observer(function AIFillButton(props: Props) {
  const { projectId, editorRef, onChange, onApplied, onUndone, tabIndex } = props;
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const { idSaya } = useAturanTugas();
  const assignable = useBisaDitugaskan(workspaceSlug?.toString() ?? "", projectId);
  const { config } = useInstance();
  const { control, getValues, setValue } = useFormContext<TIssue>();
  const name = useWatch({ control, name: "name" });
  const [isFilling, setIsFilling] = useState(false);
  const toastId = useRef<string | undefined>(undefined);

  // Undo hanya berarti selama formulir ini masih terbuka.
  useEffect(
    () => () => {
      if (toastId.current) dismissToast(toastId.current);
    },
    []
  );

  if (!config?.has_llm_configured) return null;

  const hasTitle = !!name?.trim();

  const writeValues = (values: TAIFillValues, fields: TAIFillField[]) => {
    for (const field of fields) {
      if (field === "description_html") editorRef.current?.setEditorValue(values.description_html ?? "<p></p>");
      setValue(field, values[field], { shouldDirty: true });
    }
    onChange();
  };

  const summarize = (values: TAIFillValues, fields: TAIFillField[]) =>
    fields
      .map((field) => {
        const count = Array.isArray(values[field]) ? (values[field] as string[]).length : 1;
        return t(`ai_work_items.fill.fields.${field}`, { count });
      })
      .join(", ");

  const handleFill = async () => {
    if (!hasTitle || isFilling || !workspaceSlug) return;
    setIsFilling(true);
    try {
      const { suggestion, parents = [] } = await aiWorkItemsService.fill(
        workspaceSlug.toString(),
        projectId,
        getCurrentForAI(getValues())
      );
      // Dibaca ulang: pengguna boleh terus mengetik selama AI berpikir.
      const before = pickFillValues(getValues());
      const { next, filledFields } = applyFillSuggestion(before, suggestion, {
        defaultAssigneeIds: defaultAssigneeIds(idSaya, assignable.userIds),
      });
      const relations = (suggestion.relations ?? []).filter((r) => r.issue_id);
      if (filledFields.length === 0 && relations.length === 0) {
        setToast({ type: TOAST_TYPE.INFO, title: t("ai_work_items.fill.nothing") });
        return;
      }
      writeValues(next, filledFields);
      onApplied?.({ fields: filledFields, values: next, relations, parents });
      const summary = [
        summarize(next, filledFields),
        relations.length > 0 ? t("ai_work_items.fill.fields.relations", { count: relations.length }) : "",
      ]
        .filter(Boolean)
        .join(", ");
      if (toastId.current) dismissToast(toastId.current);
      const id = setToast({
        type: TOAST_TYPE.SUCCESS,
        timeout: UNDO_TOAST_MS,
        title: t("ai_work_items.fill.toast_title"),
        message: t("ai_work_items.fill.toast_filled", { fields: summary }),
        actionItems: (
          <button
            type="button"
            className="-ml-2 rounded-sm px-2 py-1 text-11 font-medium text-accent-primary hover:bg-surface-2"
            onClick={() => {
              writeValues(before, filledFields);
              onUndone?.(filledFields, relations);
              if (toastId.current) dismissToast(toastId.current);
              toastId.current = undefined;
            }}
          >
            {t("ai_work_items.fill.undo")}
          </button>
        ),
      });
      toastId.current = id;
    } catch (error) {
      const code = error instanceof AIWorkItemsError ? error.code : null;
      setToast({ type: TOAST_TYPE.ERROR, title: t("error"), message: t(`ai_work_items.errors.${code ?? "generic"}`) });
    } finally {
      setIsFilling(false);
    }
  };

  return (
    <Tooltip tooltipContent={t(hasTitle ? "ai_work_items.fill.hint" : "ai_work_items.fill.needs_title")}>
      <button
        type="button"
        onClick={handleFill}
        disabled={!hasTitle || isFilling}
        aria-busy={isFilling}
        tabIndex={tabIndex}
        className={cn(
          "flex h-full items-center gap-1 rounded-sm border-[0.5px] border-strong px-2 py-0.5 text-caption-sm-regular whitespace-nowrap text-accent-primary hover:bg-layer-1",
          "disabled:cursor-not-allowed disabled:text-placeholder disabled:hover:bg-transparent",
          { "cursor-wait": isFilling }
        )}
      >
        {isFilling ? <Spinner className="size-3" /> : <Sparkles className="size-3 flex-shrink-0" aria-hidden="true" />}
        <span>{t(isFilling ? "ai_work_items.fill.filling" : "ai_work_items.fill.action")}</span>
      </button>
    </Tooltip>
  );
});
