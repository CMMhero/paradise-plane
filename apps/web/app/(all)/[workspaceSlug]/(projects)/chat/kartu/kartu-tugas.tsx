/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu aktivitas work item di obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Link } from "react-router";
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
import { jenisKartu } from "@/lib/jenis-kabar";
import type { TPesan } from "@/services/chat.service";
import {
  AksiKartu,
  JudulTugas,
  KalimatKartu,
  KartuObrolan,
  KutipanKartu,
  RincianKartu,
  StatusKartu,
  UbahanKartu,
} from "./bagian";
import { judulTugas } from "./judul-tugas";
import type { TKartuPesanProps } from "./kartu-pesan";
import { FormTolak, TombolKeputusan, useKeputusan } from "./keputusan";
import { useLabelSebutan } from "./label-sebutan";
import { bacaKartuTugas, statusKartu } from "./muatan";
import type { TKartuTugas, TPemutus } from "./muatan";

/** Kunci kalimat kartu per jenis. `{name}` = pelaku. */
const kunciKalimatKartu = (jenis: TPesan["jenis"], kartu: TKartuTugas): string => {
  if (jenis === "persetujuan") {
    if (kartu.detail.verb === "approved") return "chatkartu_ui.approval_approved";
    if (kartu.detail.verb === "rejected") return "chatkartu_ui.approval_rejected";
    return "chatkartu_ui.approval_submitted";
  }
  const peta: Record<string, string> = {
    mention: "chatkartu_ui.mentioned",
    komentar: "chatkartu_ui.commented",
    pembaruan: "chatkartu_ui.updated",
  };
  return peta[jenis ?? ""] ?? "chatkartu_ui.updated";
};

export const KartuTugas = observer(function KartuTugas(props: TKartuPesanProps) {
  const { pesan, namaOrang, nada, dariSaya, sayaId, jejak } = props;
  const { t } = useTranslation();
  const kartu = bacaKartuTugas(pesan.muatan, useLabelSebutan());
  // Keputusan lokal sesudah tombol ditekan; server juga memperbarui kartu ini
  // untuk semua penyetuju lain (tandai_persetujuan_diputuskan).
  const [lokal, setLokal] = useState<TPemutus | null>(null);
  const keputusan = useKeputusan(kartu, (status) =>
    setLokal({ status, oleh: sayaId ?? "", pada: new Date().toISOString() })
  );

  const { tugas, project, persetujuan, detail } = kartu;
  const tautan = tugas
    ? `/${kartu.slug}/projects/${project.id}/issues/${tugas.id}`
    : project.id
      ? `/${kartu.slug}/projects/${project.id}/issues`
      : "";
  const pemutus =
    lokal ??
    props.pemutus ??
    // Kartu hasil ADALAH keputusannya: pelakunya yang memutuskan, jamnya jam kartu ini.
    (detail.verb === "approved" || detail.verb === "rejected"
      ? ({
          status: detail.verb === "approved" ? "disetujui" : "ditolak",
          oleh: kartu.aktor,
          pada: pesan.created_at,
        } as const)
      : undefined);
  const status = statusKartu(pesan.jenis, kartu, pemutus?.status);
  // Tombol hanya di kartu permintaan yang masih menunggu. Kartu ini memang
  // hanya dikirim ke calon penyetuju, dan server memeriksa ulang kewenangannya
  // (403 kalau bukan atasan pembuat), jadi tombol di sini bukan gerbang izin.
  const bolehPutuskan = !dariSaya && detail.verb === "submitted" && !!persetujuan && status === "menunggu";

  const pelaku = kartu.aktor ? namaOrang(kartu.aktor) : t("chatkartu_ui.someone");
  // Penugasan dibaca pemberi dan penerima; kalimatnya mengikuti pembacanya.
  const kalimat = (() => {
    if (pesan.jenis === "project")
      return kartu.aktor && !dariSaya ? t("chatkartu_ui.added_to_project", { name: pelaku }) : pesan.isi;
    if (pesan.jenis !== "tugas") {
      const kunci = kunciKalimatKartu(pesan.jenis, kartu);
      // Kartu yang saya picu dibaca "Anda ...", bukan "{name} asks for your approval" dengan nama "You".
      return sayaId && kartu.aktor === sayaId ? t(`${kunci}_self`) : t(kunci, { name: pelaku });
    }
    const j = judulTugas({ aktor: kartu.aktor, penerima: kartu.penerima, assignees: tugas?.assignees ?? [], sayaId });
    if (j.kunci === "assigned_self") return t("chatkartu_ui.assigned_self");
    if (j.kunci === "assigned_other") {
      const assignee = j.idPenerima ? namaOrang(j.idPenerima) : t("chatkartu_ui.someone");
      return t("chatkartu_ui.assigned_other", { name: pelaku, assignee });
    }
    return t("chatkartu_ui.assigned", { name: pelaku });
  })();
  const kutipan = detail.verb === "rejected" ? (persetujuan?.alasan ?? "") : detail.komentar || detail.deskripsi;

  return (
    <KartuObrolan nada={nada} jenis={jenisKartu(pesan.jenis)} aria={kalimat} jejak={jejak}>
      <KalimatKartu>{kalimat}</KalimatKartu>
      <div className="flex flex-col gap-1">
        <JudulTugas nomor={tugas?.nomor ?? ""} judul={tugas?.judul || project.nama} tautan={tautan} />
        <RincianKartu kartu={kartu} />
      </div>
      {/* Kabar lebur (gabung_kabar.py): kartu ini disunting di tempat tiap kali
          pelaku yang sama mengubah work item yang sama di dalam satu jendela. */}
      {detail.batal ? (
        <p className="text-12 text-tertiary italic">{t("chatkartu_ui.reverted")}</p>
      ) : (
        <>
          <UbahanKartu perubahan={detail.perubahan} />
          {detail.jumlahKomentar > 1 ? (
            <p className="text-12 text-tertiary">
              {t("chatkartu_ui.merged_comments", { count: detail.jumlahKomentar })}
            </p>
          ) : null}
          {kutipan ? <KutipanKartu>{kutipan}</KutipanKartu> : null}
        </>
      )}
      {status ? <StatusKartu status={status} pemutus={pemutus} namaOrang={namaOrang} /> : null}
      {keputusan.menolak ? (
        <FormTolak keputusan={keputusan} />
      ) : (
        <AksiKartu>
          {bolehPutuskan ? <TombolKeputusan keputusan={keputusan} /> : null}
          {tautan ? (
            <Link to={tautan} className={getButtonStyling("secondary", "base")}>
              {t("chatkartu_ui.open")}
            </Link>
          ) : null}
        </AksiKartu>
      )}
    </KartuObrolan>
  );
});
