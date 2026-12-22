/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: blok sticky di meja lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * `StickyNotes` untuk `hostLobbyTools`: blok sticky note di meja ruang lobby
 * Plaza (meja kantor, meja resepsionis, meja rapat, meja perpustakaan) membuka
 * panel Stickies berisi widget stickies Space sendiri, BUKAN salinan kedua:
 * daftar, tambah, sunting, warna, hapus, cari, dan urut ulang semuanya lewat
 * store `useSticky` dan `StickyService` yang sama dengan Beranda dan halaman
 * /stickies. Jadi catatannya adalah sticky workspace orang itu yang asli, dan
 * perubahan di lobby langsung tampil di Beranda (dan sebaliknya).
 *
 * Slug diambil komponen stickies dari `useParams()`; halaman Plaza ada di
 * bawah rute workspace, jadi tidak perlu diteruskan. Plaza memasangnya di
 * dalam `data-lobby-app`, jadi mengetik di catatan tidak menggerakkan karakter.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import type { HostStickyNotesProps } from "@plaza/ui";
// components
import { StickiesInfinite } from "@/components/stickies/layout/stickies-infinite";
import { StickiesActions } from "@/components/stickies/widget";

/**
 * Judul, cari dan Tambah sticky (header widget Beranda), lalu semua sticky
 * dengan pemuatan bertahap. Lebar panel lobby memberi dua kolom.
 */
export const LobbyStickyNotes = observer(function LobbyStickyNotes(_props: HostStickyNotesProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-13 font-semibold text-tertiary">{t("stickies.title")}</p>
        <StickiesActions />
      </div>
      <div className="-mx-2">
        <StickiesInfinite />
      </div>
    </div>
  );
});
