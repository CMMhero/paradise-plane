/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Check, Link2, X } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { ParentPropertyIcon } from "@plane/propel/icons";
import type { ISearchIssueResponse } from "@plane/types";
import { Checkbox, CustomMenu } from "@plane/ui";
import { cn, getDate, renderFormattedPayloadDate } from "@plane/utils";
import { DateDropdown } from "@/components/dropdowns/date";
import { EstimateDropdown } from "@/components/dropdowns/estimate";
import { MemberDropdown } from "@/components/dropdowns/member/dropdown";
import { ModuleDropdown } from "@/components/dropdowns/module/dropdown";
import { PriorityDropdown } from "@/components/dropdowns/priority";
import { StateDropdown } from "@/components/dropdowns/state/dropdown";
import { ParentIssuesListModal } from "@/components/issues/parent-issues-list-modal";
import { IssueLabelSelect } from "@/components/issues/select";
import { useProjectEstimates } from "@/hooks/store/estimates";
import { useProject } from "@/hooks/store/use-project";
import type { TProposalValues, TRowRelation } from "./helpers";
import type { TProposalRow } from "./use-ai-work-items";

const FIELD = "h-7 sentuh:h-10";
const CHIP =
  "flex h-full cursor-pointer items-center gap-1 rounded-sm border-[0.5px] border-strong px-2 py-0.5 text-caption-sm-regular hover:bg-layer-1";

type Props = {
  row: TProposalRow;
  index: number;
  projectId: string;
  /** Isi `bisa-ditugaskan/`: yang boleh jadi penerima tugas bagi pengguna ini. */
  assignableIds: string[];
  /** Staf tanpa rekan hanya boleh menugaskan dirinya; dropdown dikunci ke id ini. */
  onlySelfId: string | null;
  parentLabel: string | null;
  /** Nama tampilan target relasi (ref + judul, atau "#n judul" untuk baris lain di modal). */
  relationLabel: (relation: TRowRelation) => string;
  disabled: boolean;
  onChange: (patch: Partial<TProposalValues>) => void;
  onToggle: () => void;
  onRemove: () => void;
  onParentPicked: (issue: ISearchIssueResponse) => void;
};

export const AIWorkItemCard = observer(function AIWorkItemCard(props: Props) {
  const {
    row,
    index,
    projectId,
    assignableIds,
    onlySelfId,
    parentLabel,
    relationLabel,
    disabled,
    onChange,
    onToggle,
    onRemove,
    onParentPicked,
  } = props;
  const { t } = useTranslation();
  const { getProjectById } = useProject();
  const { areEstimateEnabledByProjectId } = useProjectEstimates();
  const [isParentOpen, setIsParentOpen] = useState(false);

  const { values, status, error } = row;
  const isLocked = status === "created" || status === "drafted";
  const isFieldDisabled = disabled || isLocked || status === "saving";
  const project = getProjectById(projectId);
  const titleId = `ai-item-title-${row.key}`;
  const minDate = getDate(values.start_date) ?? undefined;
  const maxDate = getDate(values.target_date) ?? undefined;

  return (
    <li
      aria-labelledby={titleId}
      className={cn("space-y-2 rounded-lg border border-subtle bg-surface-1 p-3", {
        "border-danger-strong": status === "failed",
        "bg-layer-1": isLocked,
      })}
    >
      <div className="flex items-start gap-2">
        <div className="flex flex-col items-center gap-1 pt-2.5">
          <span className="text-caption-sm-regular text-tertiary" aria-hidden="true">
            #{index + 1}
          </span>
          <Checkbox
            aria-label={t("ai_work_items.select_item", { title: values.name || String(index + 1) })}
            checked={row.selected && !isLocked}
            disabled={isFieldDisabled}
            onChange={onToggle}
          />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input
            id={titleId}
            type="text"
            value={values.name}
            maxLength={255}
            disabled={isFieldDisabled}
            onChange={(event) => onChange({ name: event.target.value })}
            placeholder={t("ai_work_items.title_placeholder")}
            aria-label={t("ai_work_items.title_label")}
            aria-invalid={!values.name.trim() && row.selected}
            className="w-full rounded-sm border border-subtle bg-transparent px-2 py-1.5 text-body-sm-medium text-primary placeholder:text-placeholder focus:border-accent-strong focus:outline-none disabled:text-tertiary"
          />
          <textarea
            value={values.description}
            rows={values.description ? 3 : 2}
            disabled={isFieldDisabled}
            onChange={(event) => onChange({ description: event.target.value })}
            placeholder={t("ai_work_items.description_placeholder")}
            aria-label={t("ai_work_items.description_label")}
            className="w-full resize-y rounded-sm border border-subtle bg-transparent px-2 py-1.5 text-caption-md-regular text-secondary placeholder:text-placeholder focus:border-accent-strong focus:outline-none disabled:text-tertiary"
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className={FIELD}>
              <StateDropdown
                value={values.state_id ?? undefined}
                onChange={(stateId) => onChange({ state_id: stateId })}
                projectId={projectId}
                buttonVariant="border-with-text"
                disabled={isFieldDisabled}
                isForWorkItemCreation
              />
            </div>
            <div className={FIELD}>
              <PriorityDropdown
                value={values.priority}
                onChange={(priority) => onChange({ priority })}
                buttonVariant="border-with-text"
                disabled={isFieldDisabled}
              />
            </div>
            <div className={FIELD}>
              <MemberDropdown
                projectId={projectId}
                memberIds={assignableIds}
                value={values.assignee_ids}
                onChange={(assigneeIds) => onChange({ assignee_ids: assigneeIds })}
                buttonVariant={values.assignee_ids.length > 0 ? "transparent-without-text" : "border-with-text"}
                placeholder={t("assignees")}
                disabled={isFieldDisabled}
                multiple
                hanyaDiriSendiri={onlySelfId}
              />
            </div>
            <div className={FIELD}>
              <IssueLabelSelect
                value={values.label_ids}
                onChange={(labelIds) => onChange({ label_ids: labelIds })}
                projectId={projectId}
                createLabelEnabled={false}
                disabled={isFieldDisabled}
              />
            </div>
            <div className={FIELD}>
              <DateDropdown
                value={values.start_date}
                onChange={(date) => onChange({ start_date: date ? renderFormattedPayloadDate(date) : null })}
                buttonVariant="border-with-text"
                maxDate={maxDate}
                placeholder={t("start_date")}
                disabled={isFieldDisabled}
              />
            </div>
            <div className={FIELD}>
              <DateDropdown
                value={values.target_date}
                onChange={(date) => onChange({ target_date: date ? renderFormattedPayloadDate(date) : null })}
                buttonVariant="border-with-text"
                minDate={minDate}
                placeholder={t("due_date")}
                disabled={isFieldDisabled}
              />
            </div>
            {project?.module_view && (
              <div className={FIELD}>
                <ModuleDropdown
                  projectId={projectId}
                  value={values.module_ids}
                  onChange={(moduleIds) => onChange({ module_ids: moduleIds })}
                  placeholder={t("modules")}
                  buttonVariant="border-with-text"
                  disabled={isFieldDisabled}
                  multiple
                  showCount
                />
              </div>
            )}
            {areEstimateEnabledByProjectId(projectId) && (
              <div className={FIELD}>
                <EstimateDropdown
                  value={values.estimate_point ?? undefined}
                  onChange={(point) => onChange({ estimate_point: point ?? null })}
                  projectId={projectId}
                  buttonVariant="border-with-text"
                  placeholder={t("estimate")}
                  disabled={isFieldDisabled}
                />
              </div>
            )}
            <div className={FIELD}>
              {values.parent_id || values.parent_key ? (
                <CustomMenu
                  customButton={
                    <span className={CHIP}>
                      <ParentPropertyIcon className="size-3 shrink-0" />
                      <span className="max-w-40 truncate">{parentLabel ?? t("ai_work_items.parent_label")}</span>
                    </span>
                  }
                  disabled={isFieldDisabled}
                  placement="bottom-start"
                  className="h-full"
                  customButtonClassName="h-full"
                >
                  <CustomMenu.MenuItem onClick={() => setIsParentOpen(true)}>
                    {t("change_parent_issue")}
                  </CustomMenu.MenuItem>
                  <CustomMenu.MenuItem onClick={() => onChange({ parent_id: null, parent_key: null })}>
                    {t("remove_parent_issue")}
                  </CustomMenu.MenuItem>
                </CustomMenu>
              ) : (
                <button type="button" className={CHIP} disabled={isFieldDisabled} onClick={() => setIsParentOpen(true)}>
                  <ParentPropertyIcon className="size-3 shrink-0" />
                  <span className="whitespace-nowrap">{t("add_parent")}</span>
                </button>
              )}
            </div>
          </div>
          {values.relations.length > 0 && (
            <ul className="flex flex-wrap items-center gap-1.5" aria-label={t("ai_work_items.relations_label")}>
              {values.relations.map((relation) => {
                const target = relation.issue_id ?? relation.key ?? "";
                const label = `${t(`ai_work_items.relation_types.${relation.relation_type}`)}: ${relationLabel(relation)}`;
                return (
                  <li
                    key={`${relation.relation_type}-${target}`}
                    className="flex items-center gap-1 rounded-sm border-[0.5px] border-strong py-0.5 pr-0.5 pl-2 text-caption-sm-regular text-secondary"
                  >
                    <Link2 className="size-3 shrink-0" aria-hidden="true" />
                    <span className="max-w-56 truncate">{label}</span>
                    <button
                      type="button"
                      disabled={isFieldDisabled}
                      onClick={() =>
                        onChange({
                          relations: values.relations.filter(
                            (r) => !(r.relation_type === relation.relation_type && (r.issue_id ?? r.key) === target)
                          ),
                        })
                      }
                      aria-label={t("ai_work_items.remove_relation", { relation: label })}
                      className="grid size-5 place-items-center rounded-sm text-tertiary hover:bg-layer-1 hover:text-primary disabled:opacity-50"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {status === "failed" && error && (
            <p role="alert" className="text-caption-sm-regular text-danger-primary">
              {error}
            </p>
          )}
          {isLocked && (
            <p className="flex items-center gap-1 text-caption-sm-regular text-success-primary">
              <Check className="size-3.5" aria-hidden="true" />
              {t(status === "created" ? "ai_work_items.status_created" : "ai_work_items.status_drafted")}
            </p>
          )}
        </div>
        {!isLocked && (
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled || status === "saving"}
            aria-label={t("ai_work_items.remove_item", { title: values.name || String(index + 1) })}
            className="grid size-7 shrink-0 place-items-center rounded-sm text-tertiary hover:bg-layer-1 hover:text-primary disabled:opacity-50 sentuh:size-10"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <ParentIssuesListModal
        isOpen={isParentOpen}
        handleClose={() => setIsParentOpen(false)}
        onChange={(issue) => {
          onChange({ parent_id: issue.id, parent_key: null });
          onParentPicked(issue);
        }}
        projectId={projectId}
      />
    </li>
  );
});
