/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: lampiran yang menunggu dikirim
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { RotateCw, X } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { ukuranTerbaca } from "./lampiran";
import type { TLampiranGagal, TLampiranNaik, TLampiranSiap } from "./unggah-lampiran";

const kelasChip = "flex items-center gap-1.5 rounded-control border px-2 py-1 text-12";
const kelasTombol = "-m-1.5 rounded-button p-1.5 text-tertiary hover:text-primary pointer-coarse:p-2.5";

function Gambar({ src }: { src: string | null }) {
  return src ? <img src={src} alt="" className="size-8 shrink-0 rounded-item object-cover" /> : null;
}

type TProps = {
  siap: readonly TLampiranSiap[];
  naik: readonly TLampiranNaik[];
  gagal: readonly TLampiranGagal[];
  onBuang: (id: string) => void;
  onUlangi: (kunci: string) => void;
  onBuangGagal: (kunci: string) => void;
};

/** Berkas di atas kotak tulis: yang siap, yang masih naik, dan yang gagal (ulangi atau buang). */
export function DaftarUnggahan({ siap, naik, gagal, onBuang, onUlangi, onBuangGagal }: TProps) {
  const { t } = useTranslation();
  if (siap.length + naik.length + gagal.length === 0) return null;
  return (
    <div className="flex max-h-40 flex-wrap items-center gap-2 overflow-y-auto">
      {siap.map((l) => (
        <span key={l.id} className={`${kelasChip} border-subtle text-secondary`}>
          <Gambar src={l.pratinjau} />
          <span className="max-w-40 truncate">{l.nama}</span>
          <span className="text-tertiary">{ukuranTerbaca(l.ukuran)}</span>
          <button
            type="button"
            data-sentuh-lega
            onClick={() => onBuang(l.id)}
            aria-label={t("chat_ui.remove_named", { name: l.nama })}
            className={kelasTombol}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      {/* Berkas yang masih naik: nama + kemajuan. Tidak bisa dibatalkan
          di tengah jalan; sesudah selesai ia jadi chip biasa yang bisa dibuang. */}
      {naik.map((n) => (
        <span key={n.kunci} className={`${kelasChip} relative overflow-hidden border-subtle text-tertiary`}>
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 bg-accent-primary/10 transition-[width]"
            style={{ width: `${n.persen}%` }}
          />
          <Gambar src={n.pratinjau} />
          <span className="relative max-w-40 truncate">{n.nama}</span>
          <span className="relative tabular-nums">{n.persen}%</span>
          <progress
            className="sr-only"
            max={100}
            value={n.persen}
            aria-label={t("chatux_kelola_ui.uploading_named", { name: n.nama })}
          />
        </span>
      ))}
      {gagal.map((g) => (
        <span key={g.kunci} className={`${kelasChip} border-danger-strong text-danger-primary`}>
          <Gambar src={g.pratinjau} />
          <span className="max-w-40 truncate">{g.nama}</span>
          <button
            type="button"
            data-sentuh-lega
            onClick={() => onUlangi(g.kunci)}
            aria-label={t("chat_ui.retry_named", { name: g.nama })}
            title={t("chat_ui.retry_named", { name: g.nama })}
            className={kelasTombol}
          >
            <RotateCw className="size-3" />
          </button>
          <button
            type="button"
            data-sentuh-lega
            onClick={() => onBuangGagal(g.kunci)}
            aria-label={t("chat_ui.remove_named", { name: g.nama })}
            className={kelasTombol}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
    </div>
  );
}
