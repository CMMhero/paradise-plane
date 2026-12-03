/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React from "react";
import { observer } from "mobx-react";
// plane imports
import type { TIssueServiceType } from "@plane/types";
import { Collapsible } from "@plane/ui";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// lib
import { useFileIntake } from "@/lib/file-intake/use-file-intake";
// local imports
import { useAttachmentIntake } from "../../attachment/use-attachment-intake";
import { IssueAttachmentsCollapsibleContent } from "./content";
import { useAttachmentOperations } from "./helper";
import { IssueAttachmentsCollapsibleTitle } from "./title";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  disabled?: boolean;
  issueServiceType: TIssueServiceType;
};

export const AttachmentsCollapsible = observer(function AttachmentsCollapsible(props: Props) {
  const { workspaceSlug, projectId, issueId, disabled = false, issueServiceType } = props;
  // store hooks
  const { openWidgets, toggleOpenWidget, fetchActivities, setLastWidgetAction } = useIssueDetail(issueServiceType);
  // paste anywhere in the section once it has focus (after a click on its header or a file)
  const { operations } = useAttachmentOperations(workspaceSlug, projectId, issueId, issueServiceType);
  const { add } = useAttachmentIntake({
    create: operations.create,
    onSettled: () => {
      fetchActivities(workspaceSlug, projectId, issueId);
      setLastWidgetAction("attachments");
    },
  });
  const { rootProps } = useFileIntake({ onFiles: add, disabled });

  // derived values
  const isCollapsibleOpen = openWidgets.includes("attachments");

  return (
    <div role="presentation" tabIndex={-1} className="outline-none" onPaste={rootProps.onPaste}>
      <Collapsible
        isOpen={isCollapsibleOpen}
        onToggle={() => toggleOpenWidget("attachments")}
        title={
          <IssueAttachmentsCollapsibleTitle
            isOpen={isCollapsibleOpen}
            workspaceSlug={workspaceSlug}
            projectId={projectId}
            issueId={issueId}
            disabled={disabled}
            issueServiceType={issueServiceType}
          />
        }
        buttonClassName="w-full"
      >
        <IssueAttachmentsCollapsibleContent
          workspaceSlug={workspaceSlug}
          projectId={projectId}
          issueId={issueId}
          disabled={disabled}
          issueServiceType={issueServiceType}
        />
      </Collapsible>
    </div>
  );
});
