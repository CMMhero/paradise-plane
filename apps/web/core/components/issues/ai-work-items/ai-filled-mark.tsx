/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Sparkles } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Tooltip } from "@plane/propel/tooltip";
import { cn } from "@plane/utils";

/**
 * Tanda kecil di bidang yang diisi "Isi dengan AI", supaya pengguna tahu mana yang perlu dicek.
 * Hilang sendiri begitu nilainya diubah (formulir membandingkan dengan nilai isian AI).
 */
export function AIFilledMark({ className }: { className?: string }) {
  const { t } = useTranslation();
  const label = t("ai_work_items.fill.ai_filled");
  return (
    <Tooltip tooltipContent={label}>
      <span className={cn("inline-flex shrink-0 text-accent-primary", className)}>
        <Sparkles className="size-3" aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    </Tooltip>
  );
}
