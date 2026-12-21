/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: telepon meja di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * `phone` untuk `hostLobbyTools`: telepon meja di ruang lobby Plaza menelepon
 * rekan kerja lewat panggilan Obrolan Space yang sudah ada (LiveKit, dering
 * lewat soket kehadiran), BUKAN jalur panggilan kedua.
 *
 * Panggilannya milik `PenyediaPanggilan` di lapisan workspace, yang juga
 * membungkus halaman Plaza: layar panggilan, kartu dering, nada dering, dan
 * log panggilan di DM tampil di atas lobby persis seperti di halaman lain.
 * Lobby hanya memutar nomor (`call`), mencerminkan keadaannya di telepon meja
 * (gagang terangkat, telepon berdering), dan menawarkan angkat/tutup.
 *
 * Objek `phone` stabil selama halaman hidup: keadaan panggilan diteruskan
 * lewat `subscribe`, jadi `hostLobbyTools` tidak dibuat ulang tiap status
 * panggilan berubah (papan lobby tidak ikut memuat ulang).
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "@plane/i18n";
import { getFileURL } from "@plane/utils";
import type { HostCallState, HostPhone } from "@plaza/ui";
import { usePanggilanWorkspace } from "@/app/(all)/[workspaceSlug]/(projects)/chat/penyedia-panggilan";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useUser } from "@/hooks/store/user";
import { useParadiseModules } from "@/hooks/use-paradise-module";
// services
import { ChatService } from "@/services/chat.service";
// local
import { keadaanSama, keadaanTeleponLobby, kontakTeleponLobby } from "./lobby-phone-map";
import { pesanGalatApi } from "./lobby-tools-map";

const chatService = new ChatService();

const DIAM: HostCallState = { status: "idle", with: null, name: null, video: false };

/**
 * `phone` untuk lobby, atau `undefined` bila modul Chat dimatikan di God Mode
 * (telepon meja lalu bilang panggilan tidak tersedia). Dipanggil dari komponen
 * `observer` di bawah `PenyediaPanggilan` (halaman Plaza).
 */
export function usePlazaLobbyPhone(slug: string): HostPhone | undefined {
  const { t } = useTranslation();
  const { isModuleEnabled } = useParadiseModules();
  const aktif = !!slug && isModuleEnabled("chat");
  const panggilan = usePanggilanWorkspace();
  const { data: currentUser } = useUser();
  const {
    workspace: { workspaceMemberIds, getWorkspaceMemberDetails },
  } = useMember();

  const namaOrang = useCallback(
    (id: string) => getWorkspaceMemberDetails(id)?.member?.display_name ?? null,
    [getWorkspaceMemberDetails]
  );

  // Yang dibaca fungsi-fungsi `phone` saat dipanggil, selalu yang terbaru.
  const terbaru = useRef({ panggilan, t, sayaId: currentUser?.id, workspaceMemberIds, getWorkspaceMemberDetails });
  useEffect(() => {
    terbaru.current = { panggilan, t, sayaId: currentUser?.id, workspaceMemberIds, getWorkspaceMemberDetails };
  });

  // Toko kecil untuk keadaan panggilan: snapshot yang sama sampai isinya berubah.
  const toko = useRef({ keadaan: DIAM, pendengar: new Set<() => void>() });
  const { status, lawan, konferensi, pakaiVideo } = panggilan;
  const namaLawan = lawan ? namaOrang(lawan) : null;
  const namaKonferensi = konferensi?.nama ?? null;
  useEffect(() => {
    const baru = keadaanTeleponLobby(
      { status, lawan, konferensi: namaKonferensi === null ? null : { nama: namaKonferensi }, pakaiVideo },
      () => namaLawan
    );
    if (keadaanSama(toko.current.keadaan, baru)) return;
    toko.current.keadaan = baru;
    toko.current.pendengar.forEach((dengar) => dengar());
  }, [status, lawan, namaLawan, namaKonferensi, pakaiVideo]);

  return useMemo<HostPhone | undefined>(() => {
    if (!aktif) return undefined;
    return {
      call: async (personId, kind) => {
        const { panggilan: p, t: tr } = terbaru.current;
        if (!p.siap) throw new Error(tr("chat_ui.call_error.connection_down"));
        if (p.status !== "diam") throw new Error(tr("chat_ui.call_error.cannot_start"));
        let ruang: string;
        try {
          // Satu permintaan, termasuk untuk DM yang belum pernah berisi pesan
          // (ruangnya dibuat di server); daftar percakapan tidak memuatnya.
          ruang = await chatService.getRuangDm(slug, personId);
        } catch (galat) {
          throw new Error(pesanGalatApi(galat) ?? tr("chat_ui.call_error.cannot_start"), { cause: galat });
        }
        // Kegagalan sesudah ini (izin God Mode, LiveKit, mikrofon) ditoast
        // PenyediaPanggilan, sama seperti dari halaman Obrolan.
        await p.panggil(personId, ruang, kind === "video");
      },
      contacts: async () => {
        const { sayaId, workspaceMemberIds: ids, getWorkspaceMemberDetails: detail } = terbaru.current;
        return kontakTeleponLobby(
          (ids ?? []).map((id) => detail(id) ?? undefined),
          sayaId ?? "",
          (url) => getFileURL(url) || null
        );
      },
      state: () => toko.current.keadaan,
      subscribe: (dengar) => {
        toko.current.pendengar.add(dengar);
        return () => {
          toko.current.pendengar.delete(dengar);
        };
      },
      answer: (video) => void terbaru.current.panggilan.angkat(video),
      hangUp: () => terbaru.current.panggilan.tutup(),
    };
  }, [aktif, slug]);
}
