/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: jenis kabar, satu nama untuk semua layar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * Satu kejadian ("Ani asks for your approval") tampil sebagai kartu obrolan, baris
 * inbox, kartu pop-up, dan baris Home. Di sini jenisnya diputuskan SEKALI; ikon
 * dan warnanya di `components/notifikasi/ikon-kabar.tsx`, katanya di kunci
 * `chatkartu_ui.kind_*`. Tanpa impor beralias supaya bisa dijalankan tsx.
 */

import type { TGolonganKartu } from "./rentetan-kartu";

export type TJenisKabar =
  | "persetujuan"
  | "tugas"
  | "mention"
  | "komentar"
  | "pembaruan"
  | "project"
  | "tenggat"
  | "lintas_divisi"
  | "pesan"
  | "suara"
  | "video"
  | "konferensi"
  | "changelog"
  | "plaza"
  | "sistem";

/** Keadaan yang mengubah ikon dan warnanya; tanpa keadaan = warna jenisnya. */
export type TKeadaanKabar = "menunggu" | "disetujui" | "ditolak" | "terlewat" | "terlambat";

export type TRupaKabar = { jenis: TJenisKabar; keadaan?: TKeadaanKabar | undefined };

const JENIS_KARTU: Record<string, TJenisKabar> = {
  persetujuan: "persetujuan",
  tugas: "tugas",
  mention: "mention",
  komentar: "komentar",
  pembaruan: "pembaruan",
  project: "project",
  changelog: "changelog",
};

/** Jenis kartu obrolan. Jenis yang belum dikenal peramban ini = "sistem". */
export const jenisKartu = (jenis: string | undefined): TJenisKabar => JENIS_KARTU[jenis ?? ""] ?? "sistem";

const JENIS_GOLONGAN: Record<TGolonganKartu, TJenisKabar> = {
  minta: "persetujuan",
  hasil: "persetujuan",
  tugas: "tugas",
  sebut: "mention",
  kabar: "pembaruan",
};
export const jenisGolongan = (golongan: TGolonganKartu): TJenisKabar => JENIS_GOLONGAN[golongan];

type TBarisInbox = {
  is_mentioned_notification?: boolean | null | undefined;
  data?:
    | {
        issue_activity?:
          | {
              field?: string | null | undefined;
              verb?: string | null | undefined;
              new_value?: string | null | undefined;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
};

/** Jenis dan keadaan satu baris inbox, sama dengan kartu obrolannya. */
export const rupaNotifikasi = (n: TBarisInbox): TRupaKabar => {
  const aktivitas = n.data?.issue_activity;
  const verb = aktivitas?.verb ?? "";
  switch (aktivitas?.field) {
    case "approval":
      return {
        jenis: "persetujuan",
        keadaan: verb === "approved" ? "disetujui" : verb === "rejected" ? "ditolak" : "menunggu",
      };
    case "deadline":
      return { jenis: "tenggat", keadaan: Number(aktivitas.new_value ?? 0) > 0 ? "terlambat" : undefined };
    case "cross_division":
      return { jenis: "lintas_divisi", keadaan: verb === "accepted" ? "disetujui" : "ditolak" };
    case "chat":
      return { jenis: "pesan" };
    case "plaza":
      return { jenis: "plaza" };
    default:
      break;
  }
  if (n.is_mentioned_notification) return { jenis: "mention" };
  if (aktivitas?.field === "comment") return { jenis: "komentar" };
  if (aktivitas?.field === "assignees" || aktivitas?.field === "None") return { jenis: "tugas" };
  return { jenis: "pembaruan" };
};
