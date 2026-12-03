/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React, { useCallback } from "react";
import { observer } from "mobx-react";
import { useDropzone } from "react-dropzone";
import { useTranslation } from "@plane/i18n";
import { PlusIcon } from "@plane/propel/icons";
import type { TIssueServiceType } from "@plane/types";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// local imports
import { useAttachmentIntake } from "../../attachment/use-attachment-intake";
import { useAttachmentOperations } from "./helper";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  customButton?: React.ReactNode;
  disabled?: boolean;
  issueServiceType: TIssueServiceType;
};

export const IssueAttachmentActionButton = observer(function IssueAttachmentActionButton(props: Props) {
  const { workspaceSlug, projectId, issueId, customButton, disabled = false, issueServiceType } = props;
  // store hooks
  const { setLastWidgetAction, fetchActivities } = useIssueDetail(issueServiceType);
  const { t } = useTranslation();
  // operations
  const { operations: attachmentOperations } = useAttachmentOperations(
    workspaceSlug,
    projectId,
    issueId,
    issueServiceType
  );
  // handlers
  const handleFetchPropertyActivities = useCallback(() => {
    fetchActivities(workspaceSlug, projectId, issueId);
  }, [fetchActivities, workspaceSlug, projectId, issueId]);

  const { add, isUploading } = useAttachmentIntake({
    create: attachmentOperations.create,
    onSettled: () => {
      handleFetchPropertyActivities();
      setLastWidgetAction("attachments");
    },
  });

  const { getRootProps, getInputProps } = useDropzone({
    onDrop: (acceptedFiles: File[]) => {
      if (workspaceSlug) add(acceptedFiles);
    },
    multiple: true,
    disabled: isUploading || disabled,
  });

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- kept as is: restructuring it is out of scope for this release
    <div
      onClick={(e) => {
        // TODO: Remove extra div and move event propagation to button
        e.stopPropagation();
      }}
    >
      {/* Input berkas di LUAR tombol: input di dalam tombol = elemen fokus bersarang (axe nested-interactive). */}
      <input {...getInputProps({ "aria-label": t("attachments") })} />
      {/* react-dropzone memberi role="presentation" ke akar; di <button> itu menghapus perannya sebagai tombol */}
      <button
        {...getRootProps({ role: "button" })}
        type="button"
        disabled={disabled}
        aria-label={customButton ? undefined : t("attachments")}
      >
        {customButton ? (
          customButton
        ) : (
          // size-6: sasaran klik 24px (WCAG 2.5.8)
          <span className="grid size-6 place-items-center">
            <PlusIcon className="h-4 w-4" />
          </span>
        )}
      </button>
    </div>
  );
});
