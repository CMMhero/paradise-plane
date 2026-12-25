/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bagian kartu obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * SATU susunan untuk setiap kartu obrolan, dari atas ke bawah:
 *
 *   KartuObrolan   kepala: ikon + jenis, jam di kanan
 *   KalimatKartu   siapa melakukan apa
 *   JudulTugas     nomor + judul work item, bertaut
 *   RincianKartu   departemen, status, prioritas, tenggat, penerima
 *   UbahanKartu    sebelum > sesudah
 *   KutipanKartu   komentar, sebutan, alasan
 *   StatusKartu    chip keadaan, lalu siapa dan kapan
 *   AksiKartu      tombol
 *
 * Kartu tidak menggambar kotak sendiri: ia berada di dalam gelembung pengirimnya
 * (gaya-gelembung.ts) dan warnanya datang dari sana (kartu.css).
 */

import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { Link } from "react-router";
import { ArrowRight, CalendarDays } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { PriorityIcon, StateGroupIcon } from "@plane/propel/icons";
import type { TIssuePriorities, TStateGroups } from "@plane/types";
import { Avatar } from "@plane/ui";
import { cn, getFileURL, renderFormattedDate, renderFormattedTime } from "@plane/utils";
import { ApprovalStatusChip } from "@/components/issues/approval-status-chip";
import { IkonKabar, RUPA_KABAR } from "@/components/notifikasi/ikon-kabar";
import { PlazaAvatarBorder } from "@/components/plaza/plaza-cosmetics";
import { useMember } from "@/hooks/store/use-member";
import type { TJenisKabar, TKeadaanKabar } from "@/lib/jenis-kabar";
import type { TNadaGelembung } from "../gaya-gelembung";
import "./kartu.css";
import type { TKartuTugas, TPemutus, TStatusPersetujuan, TUbahan } from "./muatan";

/** Teks panjang tanpa spasi (tautan, kode) tidak boleh mendorong kartu melebar. */
const PATAH = "[overflow-wrap:anywhere]";

type TKartuProps = {
  nada: TNadaGelembung;
  jenis: TJenisKabar;
  /** Hanya `terlewat` yang mengganti ikon kepala; keadaan persetujuan ada di `StatusKartu`. */
  keadaan?: TKeadaanKabar | undefined;
  /** Kata jenisnya kalau berbeda dari bawaan ("Release 2.3.0"). */
  label?: string | undefined;
  /** Kalimat kartunya, untuk pembaca layar. */
  aria: string;
  jejak: ReactNode;
  children: ReactNode;
};

export function KartuObrolan({ nada, jenis, keadaan, label, aria, jejak, children }: TKartuProps) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={aria}
      data-nada={nada}
      data-jenis-kartu={jenis}
      className="kartu-chat @container flex w-96 max-w-full min-w-0 flex-col gap-2"
    >
      <header className="flex items-center gap-2">
        <IkonKabar jenis={jenis} keadaan={keadaan} bentuk="kotak" />
        <span className="min-w-0 flex-1 truncate text-12 font-semibold text-secondary">
          {label ?? t(RUPA_KABAR[jenis].label)}
        </span>
        <span className="text-tertiary">{jejak}</span>
      </header>
      {children}
    </section>
  );
}

export const KalimatKartu = ({ children }: { children: ReactNode }) => (
  <p className={cn("text-13 text-primary", PATAH)}>{children}</p>
);

type TJudulProps = { nomor: string; judul: string; tautan: string; redup?: boolean };

export const JudulTugas = ({ nomor, judul, tautan, redup = false }: TJudulProps) => (
  <p className={cn("line-clamp-2 text-13 font-medium", PATAH, redup ? "text-tertiary" : "text-primary")} title={judul}>
    {nomor ? <span className="font-normal mr-1.5 text-tertiary">{nomor}</span> : null}
    {tautan ? (
      <Link to={tautan} className="hover:underline">
        {judul}
      </Link>
    ) : (
      judul
    )}
  </p>
);

const PRIORITAS = new Set<string>(["urgent", "high", "medium", "low"]);

/** Satu baris yang melipat: departemen, status, prioritas, tenggat, lalu wajah penerimanya. */
export const RincianKartu = observer(function RincianKartu({ kartu }: { kartu: TKartuTugas }) {
  const { t } = useTranslation();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();
  const { tugas, project } = kartu;
  if (!tugas) return null;
  const butir = "inline-flex max-w-full min-w-0 items-center gap-1";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-12 text-tertiary">
      {project.nama ? <span className="max-w-full truncate">{project.nama}</span> : null}
      {tugas.state ? (
        <span className={butir}>
          {tugas.stateGroup ? (
            <StateGroupIcon
              stateGroup={tugas.stateGroup as TStateGroups}
              color="currentColor"
              className="size-3 shrink-0"
            />
          ) : null}
          <span className="truncate">{tugas.state}</span>
        </span>
      ) : null}
      {PRIORITAS.has(tugas.prioritas) ? (
        <span className={butir}>
          <PriorityIcon priority={tugas.prioritas as TIssuePriorities} size={12} className="text-current" />
          {t(`issue.priority.${tugas.prioritas}`)}
        </span>
      ) : null}
      {tugas.tenggat ? (
        <span className={butir}>
          <CalendarDays className="size-3 shrink-0" aria-hidden />
          {t("chatkartu_ui.due", { date: renderFormattedDate(tugas.tenggat) })}
        </span>
      ) : null}
      {tugas.assignees.length > 0 ? (
        <span className="ml-auto flex shrink-0 -space-x-1.5">
          {tugas.assignees.map((id) => {
            const anggota = getWorkspaceMemberDetails(id)?.member;
            return (
              <PlazaAvatarBorder key={id} userId={id} size={20}>
                <Avatar
                  name={anggota?.display_name}
                  src={getFileURL(anggota?.avatar_url ?? "")}
                  size={20}
                  shape="circle"
                />
              </PlazaAvatarBorder>
            );
          })}
        </span>
      ) : null}
    </div>
  );
});

/** Nama kolom yang sudah diterjemahkan; sisanya nama kolomnya sendiri. */
const NAMA_KOLOM: Record<string, string> = {
  state: "state",
  priority: "priority",
  assignees: "assignees",
  labels: "labels",
  start_date: "start_date",
  target_date: "due_date",
  description: "description",
};
const namaKolom = (field: string, t: (kunci: string) => string): string => {
  if (NAMA_KOLOM[field]) return t(NAMA_KOLOM[field]);
  const kata = field.replace(/_/g, " ");
  return kata.charAt(0).toUpperCase() + kata.slice(1);
};
const TANGGAL = /^\d{4}-\d{2}-\d{2}/;

/** "State  Todo > Done", satu baris per kolom yang berubah. */
export function UbahanKartu({ perubahan }: { perubahan: readonly TUbahan[] }) {
  const { t } = useTranslation();
  if (perubahan.length === 0) return null;
  const nilai = (field: string, v: string): string => {
    if (TANGGAL.test(v)) return renderFormattedDate(v.slice(0, 10)) ?? v;
    if (field !== "priority") return v;
    return PRIORITAS.has(v) ? t(`issue.priority.${v}`) : v === "none" ? "-" : v;
  };
  return (
    <ul className="flex flex-col gap-0.5 text-12 text-secondary">
      {perubahan.map(({ field, lama, baru, tambah, hapus }) => (
        <li key={field} className={cn("flex flex-wrap items-center gap-x-1.5", PATAH)}>
          <span className="text-tertiary">{namaKolom(field, t)}</span>
          {tambah.length + hapus.length > 0 ? (
            <span className="font-medium text-primary">
              {[...tambah.map((x) => `+${x}`), ...hapus.map((x) => `-${x}`)].join(" ")}
            </span>
          ) : lama || baru ? (
            <>
              {lama ? <span className="line-clamp-1">{nilai(field, lama)}</span> : null}
              <ArrowRight className="size-3 shrink-0" aria-label={t("chatkartu_ui.changed_to")} />
              <span className="line-clamp-2 font-medium text-primary">{baru ? nilai(field, baru) : "-"}</span>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export const KutipanKartu = ({ children }: { children: ReactNode }) => (
  <blockquote
    className={cn("line-clamp-3 border-l-2 border-strong pl-2.5 text-13 whitespace-pre-line text-secondary", PATAH)}
  >
    {children}
  </blockquote>
);

/** Baris keadaan: chip, lalu keterangannya. */
export const BarisStatus = ({ children, keterangan }: { children: ReactNode; keterangan?: string | undefined }) => (
  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-12 text-tertiary" aria-live="polite">
    {children}
    {keterangan ? <span className={PATAH}>{keterangan}</span> : null}
  </div>
);

type TStatusProps = {
  status: TStatusPersetujuan;
  /** Siapa dan kapan, kalau diketahui dari percakapan ini. */
  pemutus?: TPemutus | undefined;
  namaOrang: (id: string) => string;
  /** Keterangan lain di depannya: di daftar, departemennya. */
  awalan?: string;
};

export const StatusKartu = ({ status, pemutus, namaOrang, awalan }: TStatusProps) => (
  <BarisStatus
    keterangan={
      [
        awalan,
        ...(status !== "menunggu" && pemutus
          ? [namaOrang(pemutus.oleh), `${renderFormattedDate(pemutus.pada) ?? ""} ${renderFormattedTime(pemutus.pada)}`]
          : []),
      ]
        .filter(Boolean)
        .join(" · ") || undefined
    }
  >
    <ApprovalStatusChip status={status} />
  </BarisStatus>
);

/** Tombol selalu di dasar kartu, rata kiri: yang memutuskan dulu, lalu "Open". */
export const AksiKartu = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-1.5 empty:hidden">{children}</div>
);
