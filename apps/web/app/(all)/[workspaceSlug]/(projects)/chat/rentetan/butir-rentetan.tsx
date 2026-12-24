/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: satu work item di dalam blok kartu beruntun
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Check, Copy, CornerUpLeft, Lock, MoreHorizontal, Pin, PinOff, X } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { IconButton } from "@plane/propel/icon-button";
import { Menu } from "@plane/propel/menu";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { cn, renderFormattedDate } from "@plane/utils";
import type { TPesan } from "@/services/chat.service";
import { BarisReaksi } from "../bagian-pesan";
import { JudulTugas, KutipanKartu, StatusKartu, UbahanKartu } from "../kartu/bagian";
import { FormTolak, TombolKeputusan, useKeputusan } from "../kartu/keputusan";
import { useLabelSebutan } from "../kartu/label-sebutan";
import { bacaKartuTugas } from "../kartu/muatan";
import type { TPemutus, TStatusPersetujuan } from "../kartu/muatan";
import { REAKSI_CEPAT } from "../gelembung";
import { alihkanReaksi, buatPenyaringGanda } from "../reaksi";
import { salinTeks } from "../salin";

export type TAksiPesan = {
  onBalas?: ((pesan: TPesan) => void) | undefined;
  onReaksi?: ((pesan: TPesan, emoji: string, reaksiBaru: TPesan["reaksi"]) => void) | undefined;
  onSematkan?: ((pesan: TPesan, sematkan: boolean) => void) | undefined;
};

type Props = TAksiPesan & {
  id: string;
  pesan: TPesan;
  dariSaya: boolean;
  sayaId: string | undefined;
  namaOrang: (id: string) => string;
  /** Status persetujuan terkini; null = kartu tanpa persetujuan. */
  status: TStatusPersetujuan | null;
  pemutus: TPemutus | undefined;
  /** False = work item sudah dihapus, diarsipkan, atau tidak boleh dilihat pembaca. */
  tersedia: boolean;
  disorot: boolean;
  onPutus: (persetujuanId: string, status: TPemutus["status"]) => void;
};

export const ButirRentetan = observer(function ButirRentetan(props: Props) {
  const { id, pesan, dariSaya, sayaId, namaOrang, status, pemutus, tersedia, disorot, onPutus } = props;
  const { t } = useTranslation();
  const kartu = bacaKartuTugas(pesan.muatan, useLabelSebutan());
  const { tugas, project, persetujuan, detail } = kartu;
  const keputusan = useKeputusan(kartu, (baru) => persetujuan && onPutus(persetujuan.id, baru));
  const [bolehJalan] = useState(() => buatPenyaringGanda());

  const judul = tugas?.judul || project.nama || pesan.isi;
  const tautan = tugas && tersedia ? `/${kartu.slug}/projects/${project.id}/issues/${tugas.id}` : "";
  // Syarat yang sama dengan kartu tunggal; server memeriksa ulang kewenangannya.
  const bolehPutuskan = !dariSaya && tersedia && detail.verb === "submitted" && !!persetujuan && status === "menunggu";
  const departemen = project.nama !== judul ? project.nama : "";
  const berstatus = status && tersedia ? status : null;
  const keterangan = [
    berstatus ? "" : departemen,
    status ? "" : tugas?.state,
    pesan.jenis === "tugas" && tugas?.tenggat
      ? t("chatkartu_ui.due", { date: renderFormattedDate(tugas.tenggat) })
      : "",
    detail.jumlahKomentar > 1 && !detail.batal
      ? t("chatkartu_ui.merged_comments", { count: detail.jumlahKomentar })
      : "",
    detail.batal ? t("chatkartu_ui.reverted") : "",
    tersedia ? "" : t("chatkartu_ui.unavailable"),
  ].filter(Boolean);
  const kutipan = detail.batal ? "" : detail.verb === "rejected" ? (persetujuan?.alasan ?? "") : detail.komentar;

  const jalankan = (kunci: string, aksi: () => void) => {
    if (bolehJalan(kunci)) aksi();
  };
  const beriReaksi = (emoji: string) =>
    jalankan(`reaksi:${emoji}`, () =>
      props.onReaksi?.(pesan, emoji, sayaId ? alihkanReaksi(pesan.reaksi, emoji, sayaId) : pesan.reaksi)
    );
  const salin = async () => {
    const berhasil = await salinTeks(`${tugas?.nomor ?? ""} ${judul}`.trim());
    setToast(
      berhasil
        ? { type: TOAST_TYPE.SUCCESS, title: t("chat_ui.copied") }
        : { type: TOAST_TYPE.ERROR, title: t("chat_ui.copy_failed") }
    );
  };

  return (
    <li
      id={id}
      className={cn(
        "flex scroll-my-16 flex-col gap-1.5 py-2 transition-colors duration-700",
        disorot && "rounded-item bg-accent-subtle"
      )}
    >
      <div className="flex items-start gap-2">
        {tersedia ? null : <Lock className="mt-0.5 size-3.5 shrink-0 text-tertiary" aria-hidden />}
        <div className="min-w-0 flex-1">
          <JudulTugas nomor={tugas?.nomor ?? ""} judul={judul} tautan={tautan} redup={!tersedia} />
          {pesan.baru || pesan.disematkan || keterangan.length > 0 ? (
            <p className="text-12 [overflow-wrap:anywhere] text-tertiary">
              {pesan.baru ? (
                <span className="font-medium text-accent-primary">
                  {t("chatkartu_ui.new_label")}
                  {keterangan.length > 0 ? " · " : ""}
                </span>
              ) : null}
              {keterangan.join(" · ")}
              {pesan.disematkan ? <Pin className="ml-1 inline size-3" aria-label={t("chat_ui.pinned")} /> : null}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {bolehPutuskan && !keputusan.menolak ? (
            <span className="hidden items-center gap-1 @xs:flex">
              <span className="kartu-chat__utama contents">
                <IconButton
                  variant="primary"
                  size="base"
                  icon={Check}
                  onClick={() => void keputusan.putuskan("setujui")}
                  disabled={keputusan.sibuk}
                  title={t("chatkartu_ui.approve")}
                  aria-label={`${t("chatkartu_ui.approve")}: ${judul}`}
                />
              </span>
              <span className="kartu-chat__tolak contents">
                <IconButton
                  variant="error-outline"
                  size="base"
                  icon={X}
                  onClick={() => keputusan.setMenolak(true)}
                  disabled={keputusan.sibuk}
                  title={t("chatkartu_ui.reject")}
                  aria-label={`${t("chatkartu_ui.reject")}: ${judul}`}
                />
              </span>
            </span>
          ) : null}
          <Menu
            ariaLabel={`${t("common.options")}: ${judul}`}
            optionsClassName="min-w-44"
            customButton={
              <span
                className="flex size-7 items-center justify-center rounded-button text-tertiary hover:bg-layer-transparent-hover hover:text-primary sentuh:size-9"
                title={t("common.options")}
              >
                <MoreHorizontal className="size-3.5" />
              </span>
            }
          >
            {props.onReaksi ? (
              <div className="flex items-center gap-0.5 pb-1">
                {REAKSI_CEPAT.map((e) => (
                  <Menu.MenuItem
                    key={e}
                    onClick={() => beriReaksi(e)}
                    className="size-8 justify-center rounded-button px-0 text-center text-16"
                  >
                    <span aria-label={t("chat_ui.react_with", { emoji: e })}>{e}</span>
                  </Menu.MenuItem>
                ))}
              </div>
            ) : null}
            {props.onBalas ? (
              <Menu.MenuItem
                onClick={() => jalankan("balas", () => props.onBalas?.(pesan))}
                className="flex items-center gap-2"
              >
                <CornerUpLeft className="size-3.5 shrink-0" />
                {t("chat_ui.reply")}
              </Menu.MenuItem>
            ) : null}
            <Menu.MenuItem onClick={() => jalankan("salin", () => void salin())} className="flex items-center gap-2">
              <Copy className="size-3.5 shrink-0" />
              {t("chat_ui.copy")}
            </Menu.MenuItem>
            {props.onSematkan ? (
              <Menu.MenuItem
                onClick={() => jalankan("sematkan", () => props.onSematkan?.(pesan, !pesan.disematkan))}
                className="flex items-center gap-2"
              >
                {pesan.disematkan ? <PinOff className="size-3.5 shrink-0" /> : <Pin className="size-3.5 shrink-0" />}
                {pesan.disematkan ? t("chat_ui.unpin") : t("chat_ui.pin")}
              </Menu.MenuItem>
            ) : null}
          </Menu>
        </div>
      </div>

      {detail.batal ? null : <UbahanKartu perubahan={detail.perubahan} />}
      {kutipan ? <KutipanKartu>{kutipan}</KutipanKartu> : null}
      {berstatus ? (
        <StatusKartu status={berstatus} pemutus={pemutus} namaOrang={namaOrang} awalan={departemen} />
      ) : null}
      {/* Daftar sempit (HP, panel lobby): tombol bernama di baris sendiri, supaya
          judulnya memakai seluruh lebar dan jari tidak salah pilih. */}
      {bolehPutuskan && !keputusan.menolak ? (
        <div className="flex flex-wrap gap-1.5 @xs:hidden">
          <TombolKeputusan keputusan={keputusan} judul={judul} />
        </div>
      ) : null}
      {keputusan.menolak ? <FormTolak keputusan={keputusan} /> : null}
      <BarisReaksi reaksi={pesan.reaksi} sayaId={sayaId} namaOrang={namaOrang} onReaksi={beriReaksi} />
    </li>
  );
});
