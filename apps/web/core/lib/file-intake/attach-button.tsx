/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tombol klip lampiran yang sama di semua tempat
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Paperclip } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { IconButton } from "@plane/propel/icon-button";
import type { IconButtonProps } from "@plane/propel/icon-button";
import { Tooltip } from "@plane/propel/tooltip";
import { useFileIntake } from "./use-file-intake";

type Props = {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  size?: IconButtonProps["size"];
  className?: string;
  /** Hanya untuk pemilihnya (kamera HP); tipe yang sah tetap urusan server. */
  accept?: string;
  icon?: IconButtonProps["icon"];
  label?: string;
};

export function AttachButton({
  onFiles,
  multiple = true,
  disabled = false,
  size = "base",
  className,
  accept,
  icon = Paperclip,
  label: namaTombol,
}: Props) {
  const { t } = useTranslation();
  const { open, inputProps } = useFileIntake({ onFiles, multiple, disabled });
  const label = namaTombol ?? t("chat_ui.attach_file");

  return (
    <>
      <input {...inputProps} accept={accept} aria-label={label} />
      <Tooltip tooltipContent={label}>
        <IconButton
          type="button"
          variant="ghost"
          size={size}
          icon={icon}
          onClick={open}
          disabled={disabled}
          aria-label={label}
          className={className}
        />
      </Tooltip>
    </>
  );
}
