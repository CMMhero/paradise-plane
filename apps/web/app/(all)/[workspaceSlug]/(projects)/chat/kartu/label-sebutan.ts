/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: nama sebutan di kartu obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useTranslation } from "@plane/i18n";
import { getRujukanLabel } from "@/hooks/editor/rujukan-label-cache";
import { useMember } from "@/hooks/store/use-member";
import type { TLabelSebutan } from "./teks-html";

/** Nama untuk sebutan di HTML kartu lama. Panggil dari komponen `observer`. */
export const useLabelSebutan = (): TLabelSebutan => {
  const { t } = useTranslation();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();
  return (jenis, id) => {
    if (jenis === "everyone_mention") return "@all";
    if (jenis === "user_mention")
      return `@${getWorkspaceMemberDetails(id)?.member?.display_name ?? t("chatkartu_ui.someone")}`;
    return `#${getRujukanLabel(jenis, id) ?? (jenis === "channel_mention" ? "channel" : "work-item")}`;
  };
};
