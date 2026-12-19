/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams, usePathname, useRouter } from "next/navigation";
// types
import { useTranslation } from "@plane/i18n";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import type { IProjectView } from "@plane/types";
// ui
import { AlertModalCore } from "@plane/ui";
// hooks
import { useProjectView } from "@/hooks/store/use-project-view";
// local imports
import { resolveViewDeleteTarget } from "./delete-view-target";

type Props = {
  data: IProjectView;
  isOpen: boolean;
  onClose: () => void;
};

export const DeleteProjectViewModal = observer(function DeleteProjectViewModal(props: Props) {
  const { data, isOpen, onClose } = props;
  // states
  const [isDeleteLoading, setIsDeleteLoading] = useState(false);
  // router
  const { workspaceSlug, projectId: routeProjectId } = useParams();
  const pathname = usePathname();
  const router = useRouter();
  // store hooks
  const { deleteView } = useProjectView();
  const { t } = useTranslation();
  const handleClose = () => {
    onClose();
    setIsDeleteLoading(false);
  };

  const handleDeleteView = async () => {
    // Paradise: the department comes from the view itself. The workspace Views list has no
    // projectId in the URL, so reading it from the route made Delete a silent no-op there.
    const target = resolveViewDeleteTarget({
      workspaceSlug: workspaceSlug?.toString(),
      routeProjectId: routeProjectId?.toString(),
      view: data,
      pathname,
    });
    if (!target) return;
    try {
      setIsDeleteLoading(true);
      await deleteView(target.workspaceSlug, target.projectId, data.id);
      handleClose();
      if (target.redirectTo) router.push(target.redirectTo);
      setToast({
        type: TOAST_TYPE.SUCCESS,
        title: "Success!",
        message: "View deleted successfully.",
      });
    } catch (_error) {
      setToast({
        type: TOAST_TYPE.ERROR,
        title: "Error!",
        message: "View could not be deleted. Please try again.",
      });
    }
    setIsDeleteLoading(false);
  };

  return (
    <AlertModalCore
      handleClose={handleClose}
      handleSubmit={handleDeleteView}
      isSubmitting={isDeleteLoading}
      isOpen={isOpen}
      title={t("project_views.delete_view.title")}
      content={<>{t("project_views.delete_view.content")}</>}
    />
  );
});
