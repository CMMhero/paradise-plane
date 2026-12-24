/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bentuk muatan kartu obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * Pembaca muatan kartu yang tidak percaya begitu saja pada server.
 *
 * `muatan` datang sebagai JSON bebas dan bentuknya bisa berubah antar versi
 * (kartu lama tetap tersimpan selamanya). Setiap medan dibaca lewat penjaga
 * tipe; yang hilang jadi nilai kosong, bukan galat render yang menjatuhkan
 * seluruh percakapan.
 */

import { teksDariHtml } from "./teks-html";
import type { TLabelSebutan } from "./teks-html";

type TObjek = Record<string, unknown>;

const objek = (v: unknown): TObjek => (v && typeof v === "object" && !Array.isArray(v) ? (v as TObjek) : {});
const teks = (v: unknown): string => (typeof v === "string" ? v : "");
const angka = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type TStatusPanggilan = "berlangsung" | "selesai" | "tak_terjawab";

export type TLogPanggilan = {
  status: TStatusPanggilan;
  video: boolean;
  konferensi: boolean;
  oleh: string;
  durasi: number | null;
};

export const bacaLogPanggilan = (muatan: unknown): TLogPanggilan => {
  const m = objek(muatan);
  const status = teks(m.status);
  return {
    status: status === "selesai" || status === "tak_terjawab" ? status : "berlangsung",
    video: m.video === true,
    konferensi: m.konferensi === true,
    oleh: teks(m.oleh),
    durasi: angka(m.durasi),
  };
};

/** `75` jadi `1:15`, `3725` jadi `1:02:05`. */
export const formatDurasi = (detik: number): string => {
  const j = Math.floor(detik / 3600);
  const m = Math.floor((detik % 3600) / 60);
  const d = Math.floor(detik % 60);
  const dd = String(d).padStart(2, "0");
  return j > 0 ? `${j}:${String(m).padStart(2, "0")}:${dd}` : `${m}:${dd}`;
};

export type TStatusPersetujuan = "menunggu" | "disetujui" | "ditolak";

/** Satu kolom yang berubah: "sebelum > sesudah", atau butir yang ditambah dan dilepas. */
export type TUbahan = { field: string; lama: string; baru: string; tambah: string[]; hapus: string[] };

export type TKartuTugas = {
  aksi: string;
  aktor: string;
  /** Siapa yang diberi kabar; kosong di kartu lama. */
  penerima: string;
  slug: string;
  project: { id: string; nama: string; identifier: string };
  tugas: {
    id: string;
    nomor: string;
    judul: string;
    state: string;
    stateGroup: string;
    prioritas: string;
    tenggat: string;
    assignees: string[];
  } | null;
  detail: {
    komentar: string;
    field: string;
    verb: string;
    deskripsi: string;
    /** Kabar lebur (plane/utils/gabung_kabar.py): komentar baru yang terkumpul. */
    jumlahKomentar: number;
    /** Kolom yang berubah: satu dari kabar biasa, beberapa dari kabar lebur. */
    perubahan: TUbahan[];
    /** Kabar lebur yang semua perubahannya dibatalkan (A -> B -> A). */
    batal: boolean;
  };
  persetujuan: { id: string; projectId: string; status: TStatusPersetujuan; pemohon: string; alasan: string } | null;
};

/** Nilai kolom ini alamat berkas atau tautan, tidak terbaca sebagai "sebelum > sesudah". */
const KOLOM_TANPA_NILAI = new Set(["attachment", "link"]);

const bacaUbahan = (v: unknown, label: TLabelSebutan): TUbahan | null => {
  const p = objek(v);
  const field = teks(p.field);
  // `comment` bukan kolom: isinya sudah jadi kutipan.
  if (!field || field === "comment" || field === "None") return null;
  // Server menulis nilai kosong sebagai teks "None" (str(None) di Python).
  const satuBaris = (x: unknown) =>
    KOLOM_TANPA_NILAI.has(field) || x === "None" ? "" : teksDariHtml(teks(x), label).replace(/\n/g, " ");
  const daftar = (x: unknown) => (Array.isArray(x) ? x.map(satuBaris).filter(Boolean) : []);
  return {
    field,
    lama: satuBaris(p.lama),
    baru: satuBaris(p.baru),
    tambah: daftar(p.tambah),
    hapus: daftar(p.hapus),
  };
};

/** `label` mengganti sebutan di HTML kartu lama (lihat teks-html.ts). */
export const bacaKartuTugas = (muatan: unknown, label: TLabelSebutan): TKartuTugas => {
  const m = objek(muatan);
  const project = objek(m.project);
  const tugas = objek(m.tugas);
  const detail = objek(m.detail);
  const persetujuan = objek(m.persetujuan);
  const status = teks(persetujuan.status);
  return {
    aksi: teks(m.aksi),
    aktor: teks(m.aktor),
    penerima: teks(m.penerima),
    slug: teks(m.workspace_slug),
    project: { id: teks(project.id), nama: teks(project.nama), identifier: teks(project.identifier) },
    tugas: teks(tugas.id)
      ? {
          id: teks(tugas.id),
          nomor: teks(tugas.nomor),
          judul: teks(tugas.judul),
          state: teks(tugas.state),
          stateGroup: teks(tugas.state_group),
          prioritas: teks(tugas.prioritas),
          tenggat: teks(tugas.tenggat),
          assignees: Array.isArray(tugas.assignees) ? tugas.assignees.map(teks).filter(Boolean) : [],
        }
      : null,
    detail: {
      komentar: teksDariHtml(teks(detail.komentar), label),
      field: teks(detail.field),
      verb: teks(detail.verb),
      deskripsi: teksDariHtml(teks(detail.deskripsi), label),
      jumlahKomentar: angka(detail.jumlah_komentar) ?? 0,
      perubahan: (Array.isArray(detail.perubahan) && detail.perubahan.length > 0 ? detail.perubahan : [detail])
        .map((p) => bacaUbahan(p, label))
        .filter((p): p is TUbahan => p !== null),
      batal: detail.batal === true,
    },
    persetujuan: teks(persetujuan.id)
      ? {
          id: teks(persetujuan.id),
          projectId: teks(persetujuan.project_id) || teks(project.id),
          status: status === "disetujui" || status === "ditolak" ? status : "menunggu",
          pemohon: teks(persetujuan.pemohon),
          alasan: teks(persetujuan.alasan),
        }
      : null,
  };
};

/** Keputusan yang diketahui dari tempat lain di percakapan: kartu hasil, atau tombol yang baru ditekan. */
export type TPemutus = { status: Exclude<TStatusPersetujuan, "menunggu">; oleh: string; pada: string };

/** Status persetujuan satu kartu; null = bukan kartu persetujuan. `diketahui` menang atas status di
 * kartunya: riwayat lama tidak ikut ditarik ulang. */
export const statusKartu = (
  jenis: string | undefined,
  kartu: TKartuTugas,
  diketahui?: TStatusPersetujuan | undefined
): TStatusPersetujuan | null => {
  if (jenis !== "persetujuan") return null;
  if (kartu.detail.verb === "approved") return "disetujui";
  if (kartu.detail.verb === "rejected") return "ditolak";
  return diketahui ?? kartu.persetujuan?.status ?? "menunggu";
};

export type TKartuRilis = { versi: string; tanggal: string; entri: { jenis: string; teks: string }[] };

export const bacaKartuRilis = (muatan: unknown): TKartuRilis => {
  const m = objek(muatan);
  return {
    versi: teks(m.versi),
    tanggal: teks(m.tanggal),
    entri: (Array.isArray(m.entri) ? m.entri.map(objek) : [])
      .map((e) => ({ jenis: teks(e.type), teks: teks(e.text) }))
      .filter((e) => e.teks),
  };
};
