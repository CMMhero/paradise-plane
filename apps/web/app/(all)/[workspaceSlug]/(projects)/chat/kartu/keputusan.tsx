/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: keputusan persetujuan dari kartu obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { Check, X } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { TextArea } from "@plane/ui";
import { PersetujuanService } from "@/services/persetujuan.service";
import type { TKartuTugas, TPemutus } from "./muatan";

const persetujuanService = new PersetujuanService();

/** Setujui/tolak satu persetujuan. Dipakai kartu tunggal dan butir blok rentetan. */
export const useKeputusan = (kartu: TKartuTugas, onPutus: (status: TPemutus["status"]) => void) => {
  const { t } = useTranslation();
  const [menolak, setMenolak] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const putuskan = async (aksi: "setujui" | "tolak") => {
    const { persetujuan } = kartu;
    if (!persetujuan || sibuk) return;
    setSibuk(true);
    try {
      await persetujuanService.putuskan(kartu.slug, persetujuan.projectId, persetujuan.id, aksi, alasan.trim());
      onPutus(aksi === "setujui" ? "disetujui" : "ditolak");
      setMenolak(false);
    } catch (e) {
      setToast({
        type: TOAST_TYPE.ERROR,
        title: t("chatkartu_ui.action_failed"),
        message: (e as { error?: string })?.error,
      });
    } finally {
      setSibuk(false);
    }
  };

  return { menolak, setMenolak, alasan, setAlasan, sibuk, putuskan };
};

/** Setujui dan tolak: urutan, ukuran, dan ikon yang sama dengan halaman Approvals. */
export function TombolKeputusan({
  keputusan,
  judul,
}: {
  keputusan: ReturnType<typeof useKeputusan>;
  /** Work item-nya, untuk nama tombol yang dibaca pembaca layar di dalam daftar. */
  judul?: string;
}) {
  const { t } = useTranslation();
  const { setMenolak, sibuk, putuskan } = keputusan;
  const nama = (aksi: string) => (judul ? `${aksi}: ${judul}` : undefined);
  return (
    <>
      <span className="kartu-chat__utama contents">
        <Button
          variant="primary"
          size="base"
          prependIcon={<Check />}
          onClick={() => void putuskan("setujui")}
          disabled={sibuk}
          aria-label={nama(t("chatkartu_ui.approve"))}
        >
          {t("chatkartu_ui.approve")}
        </Button>
      </span>
      <span className="kartu-chat__tolak contents">
        <Button
          variant="error-outline"
          size="base"
          prependIcon={<X />}
          onClick={() => setMenolak(true)}
          disabled={sibuk}
          aria-label={nama(t("chatkartu_ui.reject"))}
        >
          {t("chatkartu_ui.reject")}
        </Button>
      </span>
    </>
  );
}

export function FormTolak({ keputusan }: { keputusan: ReturnType<typeof useKeputusan> }) {
  const { t } = useTranslation();
  const { alasan, setAlasan, setMenolak, sibuk, putuskan } = keputusan;
  return (
    <div className="flex flex-col gap-1.5">
      {/* TextArea mengabaikan `rows` (tingginya mengikuti isi), jadi tinggi
          awal dua baris dipatok lewat min-height (2 baris + py-1.5 + border). */}
      <TextArea
        value={alasan}
        onChange={(e) => setAlasan(e.target.value)}
        placeholder={t("chatkartu_ui.reject_reason")}
        aria-label={t("chatkartu_ui.reject_reason")}
        rows={2}
        className="min-h-[calc(2lh+0.75rem+2px)] resize-none border border-subtle px-2 py-1.5 text-13 text-primary focus:border-accent-strong"
      />
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="error-fill"
          size="base"
          onClick={() => void putuskan("tolak")}
          disabled={sibuk || !alasan.trim()}
        >
          {t("chatkartu_ui.reject")}
        </Button>
        <Button variant="ghost" size="base" onClick={() => setMenolak(false)} disabled={sibuk}>
          {t("chatkartu_ui.cancel")}
        </Button>
      </div>
    </div>
  );
}
