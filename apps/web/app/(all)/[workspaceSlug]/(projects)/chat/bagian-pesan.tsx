/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bagian yang dipakai semua pesan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { Check, CheckCheck, Pin } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { cn, renderFormattedTime } from "@plane/utils";
import type { TPesan } from "@/services/chat.service";

type TJejakProps = {
  /** Jam yang ditulis: pesan ini sendiri, atau kartu terakhir sebuah blok. */
  pesan: TPesan;
  /** Pesan keluar: tanda terkirim/dibaca. `undefined` = pesan masuk, tanpa tanda. */
  dibaca: boolean | undefined;
  className?: string;
};

/** Sematan, jam, "disunting", dan tanda baca. Di kaki pesan biasa, di kepala kartu. */
export function JejakPesan({ pesan, dibaca, className }: TJejakProps) {
  const { t } = useTranslation();
  return (
    <span className={cn("flex shrink-0 items-center justify-end gap-1 text-11", className)}>
      {pesan.disematkan ? <Pin className="size-3" aria-label={t("chat_ui.pinned")} /> : null}
      {renderFormattedTime(pesan.created_at)}
      {pesan.disunting ? <span>· {t("chat_ui.edited")}</span> : null}
      {/* Tanda dibaca hanya untuk pesan KELUAR: pesan masuk jelas sudah kita baca. */}
      {dibaca === undefined ? null : dibaca ? <CheckCheck className="size-3.5" /> : <Check className="size-3.5" />}
    </span>
  );
}

type TReaksiProps = {
  reaksi: TPesan["reaksi"];
  sayaId: string | undefined;
  namaOrang: (id: string) => string;
  onReaksi: (emoji: string) => void;
  className?: string;
};

/** Chip reaksi di bawah satu pesan atau satu butir blok. */
export function BarisReaksi({ reaksi, sayaId, namaOrang, onReaksi, className }: TReaksiProps): ReactNode {
  if (reaksi.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap gap-1 sentuh:gap-2", className)}>
      {reaksi.map((r) => {
        const punyaSaya = !!sayaId && r.orang.includes(sayaId);
        return (
          <button
            key={r.emoji}
            type="button"
            onClick={() => onReaksi(r.emoji)}
            title={r.orang.map(namaOrang).join(", ")}
            aria-pressed={punyaSaya}
            data-sentuh-lega
            className={cn(
              "flex items-center gap-1 rounded-control border bg-layer-1 px-1.5 py-px text-12 hover:bg-layer-2",
              punyaSaya ? "border-accent-strong text-accent-primary" : "border-subtle text-secondary"
            )}
          >
            <span>{r.emoji}</span>
            <span>{r.orang.length}</span>
          </button>
        );
      })}
    </div>
  );
}
