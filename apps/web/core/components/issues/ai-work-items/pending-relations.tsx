/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Link2, X } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import type { TAIRelation } from "@/services/ai-work-items.service";
import { AIFilledMark } from "./ai-filled-mark";

type Props = {
  relations: TAIRelation[];
  /** id work item -> "REF Judul". */
  labels: Record<string, string>;
  onRemove: (issueId: string) => void;
};

/** Relasi usulan "Isi dengan AI" yang akan dipasang sesudah work item tersimpan. */
export function AIPendingRelations({ relations, labels, onRemove }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-1.5 pb-3">
      <AIFilledMark />
      <span className="text-caption-sm-regular text-tertiary">{t("ai_work_items.relations_label")}</span>
      <ul className="contents">
        {relations.map((relation) => {
          if (!relation.issue_id) return null;
          const issueId = relation.issue_id;
          const label = `${t(`ai_work_items.relation_types.${relation.relation_type}`)}: ${labels[issueId] ?? issueId}`;
          return (
            <li
              key={issueId}
              className="flex items-center gap-1 rounded-sm border-[0.5px] border-strong py-0.5 pr-0.5 pl-2 text-caption-sm-regular text-secondary"
            >
              <Link2 className="size-3 shrink-0" aria-hidden="true" />
              <span className="max-w-56 truncate">{label}</span>
              <button
                type="button"
                onClick={() => onRemove(issueId)}
                aria-label={t("ai_work_items.remove_relation", { relation: label })}
                className="grid size-5 place-items-center rounded-sm text-tertiary hover:bg-layer-1 hover:text-primary"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
