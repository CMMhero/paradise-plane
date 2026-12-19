/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";

// plane imports
import { useTranslation } from "@plane/i18n";
import { PlusIcon } from "@plane/propel/icons";
// hooks
import { useSticky } from "@/hooks/use-stickies";
// local imports
import { StickiesTruncated } from "./layout/stickies-truncated";
import { StickySearch } from "./modal/search";
import { useStickyOperations } from "./sticky/use-operations";

/** Search and Add sticky: the widget's header actions, also drawn in a home board tile's header. */
export const StickiesActions = observer(function StickiesActions() {
  // params
  const { workspaceSlug } = useParams();
  // store hooks
  const { creatingSticky, toggleShowNewSticky } = useSticky();
  const { t } = useTranslation();
  // sticky operations
  const { stickyOperations } = useStickyOperations({
    workspaceSlug: workspaceSlug?.toString() ?? "",
  });

  return (
    <div className="flex gap-2">
      <StickySearch />
      <button
        onClick={() => {
          toggleShowNewSticky(true);
          stickyOperations.create();
        }}
        className="sasaran-sentuh my-auto flex gap-1 text-13 font-medium text-accent-primary"
        disabled={creatingSticky}
      >
        <PlusIcon className="my-auto size-4" />
        <span>{t("stickies.add")}</span>
        {creatingSticky && (
          <output
            className="size-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent"
            aria-label="loading"
          />
        )}
      </button>
    </div>
  );
});

export const StickiesWidget = observer(function StickiesWidget({ inTile = false }: { inTile?: boolean }) {
  const { t } = useTranslation();
  if (inTile) return <StickiesTruncated />;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="text-14 font-semibold text-tertiary">{t("stickies.title")}</div>
        <StickiesActions />
      </div>
      <div className="-mx-2">
        <StickiesTruncated />
      </div>
    </div>
  );
});
