/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tombol lampiran Obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useSyncExternalStore } from "react";
import { Camera } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { AttachButton } from "@/lib/file-intake/attach-button";

const SENTUH = "(pointer: coarse)";
const langganan = (saatBerubah: () => void) => {
  const kueri = window.matchMedia(SENTUH);
  kueri.addEventListener("change", saatBerubah);
  return () => kueri.removeEventListener("change", saatBerubah);
};

/**
 * Klip untuk berkas apa pun. Di layar sentuh juga tombol foto: pemilih berkas
 * Android tanpa `accept` tidak menawarkan kamera, yang `image/*` menawarkan
 * kamera dan galeri sekaligus.
 */
export function TombolLampiran({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled: boolean }) {
  const { t } = useTranslation();
  const sentuh = useSyncExternalStore(
    langganan,
    () => window.matchMedia(SENTUH).matches,
    () => false
  );
  return (
    <>
      <AttachButton onFiles={onFiles} disabled={disabled} size="xl" />
      {sentuh ? (
        <AttachButton
          onFiles={onFiles}
          disabled={disabled}
          size="xl"
          accept="image/*,video/*"
          icon={Camera}
          label={t("chat_ui.attach_photo")}
        />
      ) : null}
    </>
  );
}
