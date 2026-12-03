/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: banyak berkas sekaligus ke lampiran work item
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useState } from "react";
import { useTranslation } from "@plane/i18n";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { useFileSize } from "@/hooks/use-file-size";

const BYTES_PER_MB = 1024 * 1024;

type TOptions = {
  /** Uploads one file and shows its own success or failure toast. */
  create: (file: File) => Promise<void>;
  onSettled?: () => void;
};

/**
 * One sink for the picker, drop and paste of the Attachments section. Each
 * file goes through `create` on its own, so one oversized or rejected file
 * never takes the others down with it.
 */
export const useAttachmentIntake = ({ create, onSettled }: TOptions) => {
  const { t } = useTranslation();
  const { maxFileSize } = useFileSize();
  const [inFlight, setInFlight] = useState(0);

  const add = useCallback(
    (files: File[]) => {
      const fits = files.filter((file) => {
        if (file.size <= maxFileSize) return true;
        setToast({
          type: TOAST_TYPE.ERROR,
          title: t("unggah_ui.failed_title", { name: file.name }),
          message: t("unggah_ui.file_too_large", { size: Math.floor(maxFileSize / BYTES_PER_MB) }),
        });
        return false;
      });
      if (fits.length === 0) return;
      setInFlight((count) => count + fits.length);
      void Promise.allSettled(fits.map((file) => create(file))).finally(() => {
        setInFlight((count) => count - fits.length);
        onSettled?.();
      });
    },
    [create, maxFileSize, onSettled, t]
  );

  return { add, isUploading: inFlight > 0 };
};
