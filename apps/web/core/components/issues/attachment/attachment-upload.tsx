/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useDropzone } from "react-dropzone";
// plane imports
import { useTranslation } from "@plane/i18n";
// types
import type { TAttachmentOperations } from "../issue-detail-widgets/attachments/helper";
import { useAttachmentIntake } from "./use-attachment-intake";

type TAttachmentOperationsModal = Pick<TAttachmentOperations, "create">;

type Props = {
  workspaceSlug: string;
  disabled?: boolean;
  attachmentOperations: TAttachmentOperationsModal;
};

export const IssueAttachmentUpload = observer(function IssueAttachmentUpload(props: Props) {
  const { workspaceSlug, disabled = false, attachmentOperations } = props;
  const { t } = useTranslation();
  const { add, isUploading } = useAttachmentIntake({ create: attachmentOperations.create });

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (acceptedFiles: File[]) => {
      if (workspaceSlug) add(acceptedFiles);
    },
    multiple: true,
    disabled: isUploading || disabled,
  });

  return (
    <div
      {...getRootProps()}
      // Kustomisasi Paradise: keadaan diam netral (aksen merah terbaca sebagai galat);
      // warna aksen hanya saat berkas sedang diseret ke atasnya.
      className={`flex h-[60px] items-center justify-center rounded-md border-2 border-dashed px-4 text-11 ${
        isDragActive
          ? "border-accent-strong bg-accent-primary/10 text-accent-primary"
          : "border-subtle bg-layer-1 text-secondary"
      } ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
    >
      <input {...getInputProps({ "aria-label": t("attachments") })} />
      <span className="flex items-center gap-2">
        {isDragActive ? (
          <p>Drop here...</p>
        ) : isUploading ? (
          <p className="text-center">{t("navigasi_lampiran_ui.uploading", { name: "" }).trim()}</p>
        ) : (
          <p className="text-center">Click or drag files here</p>
        )}
      </span>
    </div>
  );
});
