/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: lampiran Obrolan (pilih, tempel, seret)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Satu pintu untuk ketiga cara menambah lampiran: tombol klip, tempel (Ctrl+V)
 * gambar/berkas di kotak tulis, dan seret berkas ke area percakapan. Ketiganya
 * lewat `tambah(files)`, jadi batas jumlah, batas ukuran, dan kemajuan unggah
 * cuma ditulis di sini.
 *
 * Batasnya cermin server: maksimal BATAS_LAMPIRAN berkas per pesan
 * (`BATAS_LAMPIRAN` di views/chat.py) dan ukuran `file_size_limit` instance.
 * Tipe berkas TIDAK dicek di sini: daftar tipe sah hidup di server
 * (`ATTACHMENT_MIME_TYPES`), dan pesan galatnya diteruskan apa adanya.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { EFileAssetType } from "@plane/types";
import { useFileSize } from "@/hooks/use-file-size";
import { DEFAULT_CHAT_ATTACHMENTS_MAX, useParadiseLimits } from "@/hooks/use-paradise-limits";
import { FileService } from "@/services/file.service";
import { pilahBerkas, type TPenolakan } from "./berkas-lampiran";

const fileService = new FileService();

export type { TPenolakan } from "./berkas-lampiran";

/** `pratinjau` = alamat gambar kecil dari berkasnya sendiri, null untuk selain gambar. */
type TBerkasTunggu = { nama: string; ukuran: number; pratinjau: string | null };
export type TLampiranSiap = TBerkasTunggu & { id: string };
export type TLampiranNaik = TBerkasTunggu & { kunci: string; persen: number };
/** Gagal naik: berkasnya disimpan supaya bisa diulangi tanpa memilih lagi. */
export type TLampiranGagal = TBerkasTunggu & { kunci: string; berkas: File };

type Opsi = {
  slug: string | undefined;
  onTolak: (penolakan: TPenolakan[], maksUkuran: number, maksJumlah: number) => void;
  /** `alasan` = galat mentah berkas pertama yang gagal (sudah dinormalkan layanan unggah). */
  onGagal: (gagal: number, total: number, alasan?: unknown) => void;
};

export function useUnggahLampiran({ slug, onTolak, onGagal }: Opsi) {
  const { maxFileSize } = useFileSize();
  const maksJumlah = useParadiseLimits().chat_attachments_max ?? DEFAULT_CHAT_ATTACHMENTS_MAX;
  const [siap, setSiap] = useState<TLampiranSiap[]>([]);
  const [naik, setNaik] = useState<TLampiranNaik[]>([]);
  const [gagal, setGagal] = useState<TLampiranGagal[]>([]);
  const urutRef = useRef(0);
  // Jumlah terkini dibaca lewat ref: tempel cepat dua kali terjadi sebelum render.
  const jumlahRef = useRef(0);
  // oxlint-disable-next-line react/refs -- latest-count ref read by async paste/drop handlers
  jumlahRef.current = siap.length + naik.length;
  const pratinjauRef = useRef(new Set<string>());

  const lepasPratinjau = useCallback((alamat: string | null) => {
    if (!alamat) return;
    URL.revokeObjectURL(alamat);
    pratinjauRef.current.delete(alamat);
  }, []);
  useEffect(() => {
    const semua = pratinjauRef.current;
    return () => semua.forEach((alamat) => URL.revokeObjectURL(alamat));
  }, []);

  const naikkan = useCallback(
    async (tugas: { berkas: File; kunci: string; pratinjau: string | null }[]) => {
      if (!slug || tugas.length === 0) return;
      setNaik((lama) => [
        ...lama,
        ...tugas.map(({ berkas, kunci, pratinjau }) => ({
          kunci,
          nama: berkas.name,
          ukuran: berkas.size,
          pratinjau,
          persen: 0,
        })),
      ]);

      const hasil = await Promise.allSettled(
        tugas.map(async ({ berkas, kunci, pratinjau }) => {
          const info = { nama: berkas.name, ukuran: berkas.size, pratinjau };
          try {
            // entity_identifier kosong: pesannya belum ada. Server menempelkannya
            // saat pesan terkirim, dan hanya menerima berkas milik pengunggahnya.
            const res = await fileService.uploadWorkspaceAsset(
              slug,
              { entity_identifier: "", entity_type: EFileAssetType.CHAT_ATTACHMENT },
              berkas,
              (ev) => {
                const persen = ev.total ? Math.round((ev.loaded / ev.total) * 100) : 0;
                setNaik((lama) => lama.map((n) => (n.kunci === kunci ? { ...n, persen } : n)));
              }
            );
            setSiap((lama) => [...lama, { ...info, id: res.asset_id }]);
          } catch (galat) {
            setGagal((lama) => [...lama, { ...info, kunci, berkas }]);
            throw galat;
          } finally {
            setNaik((lama) => lama.filter((n) => n.kunci !== kunci));
          }
        })
      );
      const ditolak = hasil.filter((h): h is PromiseRejectedResult => h.status === "rejected");
      if (ditolak.length > 0) onGagal(ditolak.length, hasil.length, ditolak[0].reason);
    },
    [slug, onGagal]
  );

  const tambah = useCallback(
    async (masuk: File[] | FileList | null) => {
      if (!slug || !masuk) return;
      const { terima, tolak } = pilahBerkas(Array.from(masuk), jumlahRef.current, maxFileSize, maksJumlah);
      if (tolak.length > 0) onTolak(tolak, maxFileSize, maksJumlah);
      jumlahRef.current += terima.length;
      await naikkan(
        terima.map((berkas) => {
          const pratinjau = berkas.type.startsWith("image/") ? URL.createObjectURL(berkas) : null;
          if (pratinjau) pratinjauRef.current.add(pratinjau);
          return { berkas, kunci: `naik-${(urutRef.current += 1)}`, pratinjau };
        })
      );
    },
    [slug, maxFileSize, maksJumlah, onTolak, naikkan]
  );

  const ulangi = (kunci: string) => {
    const ini = gagal.find((g) => g.kunci === kunci);
    if (!ini || jumlahRef.current >= maksJumlah) return;
    jumlahRef.current += 1;
    setGagal((lama) => lama.filter((g) => g.kunci !== kunci));
    void naikkan([ini]);
  };
  const buangGagal = (kunci: string) => {
    lepasPratinjau(gagal.find((g) => g.kunci === kunci)?.pratinjau ?? null);
    setGagal((lama) => lama.filter((g) => g.kunci !== kunci));
  };
  const buang = (id: string) => {
    lepasPratinjau(siap.find((l) => l.id === id)?.pratinjau ?? null);
    setSiap((lama) => lama.filter((l) => l.id !== id));
  };
  /** Sesudah terkirim. Yang gagal tetap di sana: ia tidak ikut pesan itu. */
  const kosongkan = () => {
    siap.forEach((l) => lepasPratinjau(l.pratinjau));
    setSiap([]);
  };

  return {
    siap,
    naik,
    gagal,
    mengunggah: naik.length > 0,
    tambah,
    ulangi,
    buang,
    buangGagal,
    kosongkan,
    maxFileSize,
    maksJumlah,
  };
}
