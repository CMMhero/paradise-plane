/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Sparkles } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { cn } from "@plane/utils";

type Props = {
  onClick: () => void;
  disabled?: boolean;
  /** Di layar sempit hanya ikon; labelnya tetap terbaca pembaca layar. */
  iconOnlyOnMobile?: boolean;
  size?: "sm" | "lg";
  className?: string;
};

/** Pemicu modal AI. Keadaan buka/tutup dan modalnya milik pemanggil (komposisi, bukan prop boolean). */
export function AIWorkItemsButton({ onClick, disabled, iconOnlyOnMobile = false, size = "lg", className }: Props) {
  const { t } = useTranslation();
  return (
    <Button
      variant="secondary"
      size={size}
      onClick={onClick}
      disabled={disabled}
      className={className}
      prependIcon={<Sparkles />}
    >
      <span className={cn({ "max-sm:sr-only": iconOnlyOnMobile })}>{t("ai_work_items.trigger")}</span>
    </Button>
  );
}
