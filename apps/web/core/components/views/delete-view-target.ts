/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IProjectView } from "@plane/types";

type TInput = {
  workspaceSlug: string | undefined;
  routeProjectId: string | undefined;
  view: Pick<IProjectView, "id" | "project">;
  pathname: string | null | undefined;
};

export type TViewDeleteTarget = {
  workspaceSlug: string;
  projectId: string;
  /** Set only when the person is standing on the deleted view's own page. */
  redirectTo: string | null;
};

/**
 * Where to delete a project view and where to go afterwards. The department comes from the
 * view (the workspace Views list has no projectId in the URL). Navigate away only when the
 * current page is the deleted view itself; from a list the row simply disappears.
 */
export const resolveViewDeleteTarget = ({
  workspaceSlug,
  routeProjectId,
  view,
  pathname,
}: TInput): TViewDeleteTarget | null => {
  const projectId = view.project ?? routeProjectId;
  if (!workspaceSlug || !projectId) return null;
  const onViewPage = !!pathname && pathname.split("/").includes(view.id);
  return {
    workspaceSlug,
    projectId,
    redirectTo: onViewPage ? `/${workspaceSlug}/projects/${projectId}/views` : null,
  };
};
