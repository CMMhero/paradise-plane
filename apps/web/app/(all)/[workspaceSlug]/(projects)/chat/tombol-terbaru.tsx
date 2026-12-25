/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tombol ke pesan terbaru
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { ArrowDown } from "lucide-react";
import { useTranslation } from "@plane/i18n";

/** Muncul saat pembaca naik ke riwayat: kembali ke bawah, dan berapa yang baru di sana. */
export function TombolTerbaru({ jauh, baru, onKlik }: { jauh: boolean; baru: number; onKlik: () => void }) {
  const { t } = useTranslation();
  if (!jauh) return null;
  const label = baru > 0 ? t("chat_ui.new_messages_count", { count: baru }) : t("chat_ui.jump_to_latest");
  return (
    <button
      type="button"
      onClick={onKlik}
      aria-label={label}
      title={label}
      className="absolute right-4 bottom-3 z-10 flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-button border border-subtle bg-layer-1 px-2 text-secondary shadow-raised-200 transition-colors hover:bg-layer-2 hover:text-primary pointer-coarse:h-11 pointer-coarse:min-w-11"
    >
      {baru > 0 ? <span className="pl-1 text-12 font-medium text-accent-primary">{label}</span> : null}
      <ArrowDown className="size-4 shrink-0" aria-hidden />
      <output className="sr-only">{baru > 0 ? label : ""}</output>
    </button>
  );
}
