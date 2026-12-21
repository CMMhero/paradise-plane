/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: telepon meja di lobby Plaza (bagian murni)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Pemetaan murni untuk `phone` di `hostLobbyTools` (lihat lobby-phone.ts):
 * status panggilan Obrolan ke status lobby dan anggota workspace ke daftar
 * kontak. Diuji di
 * tests/plaza-lobby-phone.test.ts tanpa store.
 */

import type { HostCallState, HostCallStatus, HostPhoneContact } from "@plaza/ui";
import type { IWorkspaceMember } from "@plane/types";
import type { TStatusPanggilan } from "@/app/(all)/[workspaceSlug]/(projects)/chat/panggilan";

export const STATUS_LOBBY: Record<TStatusPanggilan, HostCallStatus> = {
  diam: "idle",
  memanggil: "calling",
  berdering: "ringing",
  menyambungkan: "connecting",
  tersambung: "connected",
};

type TSumberKeadaan = {
  status: TStatusPanggilan;
  lawan: string | null;
  konferensi: { nama: string } | null;
  pakaiVideo: boolean;
};

/**
 * Keadaan panggilan untuk lobby. Konferensi kanal tidak punya satu lawan:
 * `with` kosong dan namanya nama kanal.
 */
export function keadaanTeleponLobby(sumber: TSumberKeadaan, namaOrang: (id: string) => string | null): HostCallState {
  const status = STATUS_LOBBY[sumber.status];
  if (status === "idle") return { status, with: null, name: null, video: false };
  if (sumber.konferensi) return { status, with: null, name: sumber.konferensi.nama, video: sumber.pakaiVideo };
  return {
    status,
    with: sumber.lawan,
    name: sumber.lawan ? namaOrang(sumber.lawan) : null,
    video: sumber.pakaiVideo,
  };
}

/** Dua keadaan sama isinya: lobby membaca keadaan sebagai snapshot, jadi objek lama dipakai ulang. */
export const keadaanSama = (a: HostCallState, b: HostCallState): boolean =>
  a.status === b.status && a.with === b.with && a.name === b.name && a.video === b.video;

/**
 * Anggota workspace yang bisa ditelepon: aktif, bukan bot, bukan akun
 * terhapus, bukan diri sendiri. Nama tampilan sama dengan Obrolan; nama
 * lengkap jadi baris kedua (ikut dicari).
 */
export function kontakTeleponLobby(
  anggota: readonly (IWorkspaceMember | undefined)[],
  sayaId: string,
  urlAvatar: (url: string) => string | null
): HostPhoneContact[] {
  return anggota.flatMap((a) => {
    const orang = a?.member;
    if (!a || !orang || a.is_active === false || orang.is_bot || orang.is_deleted || orang.id === sayaId) return [];
    const lengkap = `${orang.first_name ?? ""} ${orang.last_name ?? ""}`.trim();
    const nama = orang.display_name || lengkap;
    if (!nama) return [];
    return [
      {
        id: orang.id,
        name: nama,
        avatar: orang.avatar_url ? urlAvatar(orang.avatar_url) : null,
        detail: lengkap && lengkap !== nama ? lengkap : null,
      },
    ];
  });
}
