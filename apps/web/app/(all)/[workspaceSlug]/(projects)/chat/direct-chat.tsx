/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: DM dari lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { observer } from "mobx-react";
import { Link } from "react-router";
import useSWR, { mutate } from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { EmptyStateCompact } from "@plane/propel/empty-state";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { Avatar } from "@plane/ui";
import { getFileURL } from "@plane/utils";
import { PlazaAvatarBorder } from "@/components/plaza/plaza-cosmetics";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useUser } from "@/hooks/store/user";
import { useParadiseLimits } from "@/hooks/use-paradise-limits";
// services
import { ChatService, KUNCI_BELUM_DIBACA } from "@/services/chat.service";
import type { TPesan, TRujukanKirim } from "@/services/chat.service";
import { teksTanpaMarkdown } from "@/lib/markdown/pesan";
// local imports
import { susunBaris } from "./baris";
import { Gelembung } from "./gelembung";
import { useIkutDasar } from "./ikut-dasar";
import { KotakTulis } from "./kotak-tulis";
import type { TKendaliKotakTulis } from "./kotak-tulis";
import { KutipanBalasan } from "./kutipan-balasan";
import { useObrolanLangsung } from "./langsung";
import type { TCalonSebut } from "./pemilih-sebut";
import { BlokRentetan } from "./rentetan/blok-rentetan";
import { useRentetan } from "./rentetan/use-rentetan";

const chatService = new ChatService();

/** Sama dengan halaman Obrolan: soket hidup = penarikan tinggal jaring pengaman. */
const SELANG_PESAN = 5000;
const SELANG_PESAN_CADANGAN = 30000;
const SELANG_DAFTAR = 15000;
/** Gema kiriman tab ini sendiri lewat soket diabaikan selama jendela ini. */
const JENDELA_GEMA_MS = 3000;

const tersembunyi = (): boolean => typeof document !== "undefined" && document.visibilityState === "hidden";

type TProps = {
  slug: string;
  /** Lawan bicara. */
  userId: string;
  /** Alasan kotak tulis dimatikan (mis. dibisukan di lobby), atau null. */
  blocked: string | null;
};

/**
 * Satu percakapan DM yang bisa dipasang di luar halaman Obrolan (lobby Plaza).
 *
 * Bukan salinan data: kunci SWR, endpoint, penanda baca dan soketnya sama
 * dengan halaman Obrolan, jadi pesan dari sini adalah pesan yang sama di
 * Obrolan, dan hitungan belum dibaca turun di semua tempat. Yang sengaja
 * tidak ada di sini (lampiran, sunting, hapus, sematan, panggilan) tetap di
 * Obrolan, satu klik lewat "Buka di Obrolan". Halaman Obrolan tidak memakai
 * komponen ini: ia mengurus kanal, cari, sematan, dan panggilan sekaligus,
 * dan memisahkannya berarti menulis ulang halaman itu.
 */
export const DirectChat = observer(function DirectChat({ slug, userId, blocked }: TProps) {
  const { t, currentLocale } = useTranslation();
  const { data: currentUser } = useUser();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();
  const batas = useParadiseLimits();
  const meId = currentUser?.id;

  const kendaliTulisRef = useRef<TKendaliKotakTulis>(null);
  const tulisRef = useRef<HTMLTextAreaElement>(null);
  const drafRef = useRef("");
  const akhirRef = useRef<HTMLDivElement>(null);
  const aksiLokalRef = useRef(0);
  const terakhirDibacaRef = useRef<string | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const [membalas, setMembalas] = useState<TPesan | null>(null);

  const kunciPercakapan = `CHAT_PERCAKAPAN_${slug}`;
  const kunciIsi = `CHAT_ISI_${slug}_${userId}`;
  const { data: percakapan } = useSWR(kunciPercakapan, () => chatService.getPercakapan(slug), {
    refreshInterval: SELANG_DAFTAR,
  });
  const ruangId = (percakapan ?? []).find((p) => p.lawan_bicara === userId)?.id ?? null;

  const segarkanLencana = useCallback(() => {
    void mutate(KUNCI_BELUM_DIBACA);
    void mutate(kunciPercakapan);
  }, [kunciPercakapan]);

  const { tersambung } = useObrolanLangsung({
    slug,
    ruangId,
    onPerubahan: (kejadian) => {
      if (kejadian.tipe === "baca" && kejadian.oleh === meId) return;
      const gema = !!kejadian.oleh && kejadian.oleh === meId && Date.now() - aksiLokalRef.current < JENDELA_GEMA_MS;
      if (gema) return;
      void mutate(kunciIsi);
      if (kejadian.tipe !== "baca") segarkanLencana();
    },
  });

  const { data: pesan, mutate: muatPesan } = useSWR(
    kunciIsi,
    () => chatService.getPesan(slug, userId, !tersembunyi()),
    {
      refreshInterval: tersambung ? SELANG_PESAN_CADANGAN : SELANG_PESAN,
      // Membuka = membaca (server menandainya). Lencana diturunkan sekali per pesan terakhir.
      onSuccess: (isi) => {
        if (tersembunyi()) return;
        const penanda = `${kunciIsi}|${isi[isi.length - 1]?.id ?? ""}`;
        if (terakhirDibacaRef.current === penanda) return;
        terakhirDibacaRef.current = penanda;
        segarkanLencana();
      },
    }
  );

  const barisMentah = useMemo(
    // oxlint-disable-next-line react/purity -- tanggal hari ini menentukan label "Hari ini"/"Kemarin"
    () => susunBaris(pesan ?? [], meId, new Date(), currentLocale),
    [pesan, meId, currentLocale]
  );
  const { barisTampil: baris, terbuka, alihBlok } = useRentetan(barisMentah);

  useEffect(() => {
    akhirRef.current?.scrollIntoView({ block: "end" });
  }, [pesan?.length, userId]);
  useIkutDasar(akhirRef, `${userId}|${baris.length > 0}`);

  const namaOrang = useCallback(
    (id: string) =>
      id === meId ? t("chat_ui.you") : (getWorkspaceMemberDetails(id)?.member?.display_name ?? t("chat_ui.member")),
    [meId, t, getWorkspaceMemberDetails]
  );
  const namaSebutan = useCallback(
    (id: string) =>
      id === meId ? (currentUser?.display_name ?? "") : (getWorkspaceMemberDetails(id)?.member?.display_name ?? ""),
    [meId, currentUser?.display_name, getWorkspaceMemberDetails]
  );
  const calonSebut: TCalonSebut[] = useMemo(
    () =>
      [userId, ...(meId && meId !== userId ? [meId] : [])].flatMap((id) => {
        const anggota = getWorkspaceMemberDetails(id)?.member;
        return anggota?.display_name
          ? [{ id, nama: anggota.display_name, avatar: anggota.avatar_url, saya: id === meId }]
          : [];
      }),
    [userId, meId, getWorkspaceMemberDetails]
  );

  const kirim = async (isi: string, rujukan: TRujukanKirim) => {
    if (!isi || mengirim || blocked) return;
    setMengirim(true);
    aksiLokalRef.current = Date.now();
    try {
      await chatService.kirimPesan(slug, userId, isi, [], membalas?.id, rujukan);
      kendaliTulisRef.current?.kosongkan();
      setMembalas(null);
      await muatPesan();
      segarkanLencana();
    } catch (galat) {
      setToast({
        type: TOAST_TYPE.ERROR,
        title: t("chat_ui.send_failed"),
        message: (galat as { error?: string })?.error ?? t("chat_ui.try_again_shortly"),
      });
    } finally {
      setMengirim(false);
    }
  };

  const reaksi = async (p: TPesan, emoji: string) => {
    aksiLokalRef.current = Date.now();
    try {
      await chatService.toggleReaksi(slug, p.id, emoji);
      await muatPesan();
    } catch {
      setToast({ type: TOAST_TYPE.ERROR, title: t("chat_ui.react_failed") });
    }
  };

  const tautanObrolan = `/${slug}/chat/?dengan=${userId}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2">
        {pesan === undefined ? (
          <p className="p-2 text-13 text-secondary">{t("chat_ui.loading")}</p>
        ) : baris.length === 0 ? (
          <EmptyStateCompact
            assetKey="inbox"
            title={t("chat_ui.no_messages")}
            description={t("chat_ui.empty_thread")}
            assetClassName="size-16"
          />
        ) : (
          <div className="flex flex-col">
            {baris.map((b) => {
              if (b.jenis === "tanggal")
                return (
                  <div key={b.kunci} className="my-3 flex items-center justify-center">
                    <span className="rounded-control bg-layer-3 px-2.5 py-1 text-12 font-medium text-secondary">
                      {b.relatif === "hari-ini"
                        ? t("chat_ui.today")
                        : b.relatif === "kemarin"
                          ? t("chat_ui.yesterday")
                          : b.label}
                    </span>
                  </div>
                );
              if (b.jenis === "belum-dibaca")
                return (
                  <div key={b.kunci} className="my-3 flex items-center gap-2">
                    <div className="h-px flex-1 bg-accent-primary/40" />
                    <span className="text-12 font-medium text-accent-primary">{t("chat_ui.unread_messages")}</span>
                    <div className="h-px flex-1 bg-accent-primary/40" />
                  </div>
                );
              if (b.jenis === "rentetan")
                return (
                  <BlokRentetan
                    key={b.kunci}
                    baris={b}
                    sayaId={meId}
                    namaOrang={namaOrang}
                    terbuka={terbuka.has(b.kunci)}
                    onAlih={alihBlok}
                    idElemen={(id) => `dm-pesan-${id}`}
                    onBalas={
                      blocked
                        ? undefined
                        : (p) => {
                            setMembalas(p);
                            tulisRef.current?.focus();
                          }
                    }
                    onReaksi={blocked ? undefined : (p, emoji) => void reaksi(p, emoji)}
                  />
                );
              const pengirim = b.pesan.pengirim ? getWorkspaceMemberDetails(b.pesan.pengirim)?.member : undefined;
              return (
                <div
                  key={b.kunci}
                  className={`flex items-end gap-2 ${b.awalKelompok ? "mt-3" : "mt-0.5"} ${b.dariSaya ? "justify-end" : "justify-start"}`}
                >
                  {!b.dariSaya ? (
                    <div className="w-7 shrink-0">
                      {b.awalKelompok ? (
                        <PlazaAvatarBorder userId={b.pesan.pengirim} size={28}>
                          <Avatar
                            name={pengirim?.display_name}
                            src={getFileURL(pengirim?.avatar_url ?? "")}
                            size={28}
                            shape="circle"
                          />
                        </PlazaAvatarBorder>
                      ) : null}
                    </div>
                  ) : null}
                  <Gelembung
                    pesan={b.pesan}
                    dariSaya={b.dariSaya}
                    awalKelompok={b.awalKelompok}
                    akhirKelompok={b.akhirKelompok}
                    sayaId={meId}
                    namaOrang={namaOrang}
                    namaSebutan={namaSebutan}
                    pemutus={b.pemutus}
                    onBalas={
                      blocked
                        ? undefined
                        : (p) => {
                            setMembalas(p);
                            tulisRef.current?.focus();
                          }
                    }
                    onReaksi={blocked ? undefined : (p, emoji) => void reaksi(p, emoji)}
                  />
                </div>
              );
            })}
          </div>
        )}
        <div ref={akhirRef} />
      </div>

      {blocked ? (
        <p className="border-t border-subtle p-3 text-center text-12 text-secondary">{blocked}</p>
      ) : (
        <div className="flex flex-col gap-2 border-t border-subtle p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {membalas ? (
            <KutipanBalasan
              idPengirim={membalas.pengirim}
              nama={membalas.pengirim === meId ? t("chat_ui.you") : namaOrang(membalas.pengirim ?? "")}
              isi={teksTanpaMarkdown(membalas.isi) || t("chat_ui.attachment")}
              labelBatal={t("cancel")}
              onBatal={() => setMembalas(null)}
            />
          ) : null}
          <KotakTulis
            kendaliRef={kendaliTulisRef}
            tulisRef={tulisRef}
            drafRef={drafRef}
            calonSebut={calonSebut}
            slug={slug}
            bolehSemua={false}
            maksPanjang={batas.chat_message_max_length}
            menyunting={false}
            membalas={Boolean(membalas)}
            adaLampiran={false}
            sibuk={mengirim}
            onKirim={(isi, rujukan) => void kirim(isi, rujukan)}
            onSimpanSuntingan={() => undefined}
            onBatal={() => setMembalas(null)}
            onTempelBerkas={() =>
              setToast({ type: TOAST_TYPE.INFO, title: t("chat_ui.files_in_chat"), message: t("chat_ui.open_in_chat") })
            }
            sebelumTulis={null}
          />
        </div>
      )}
      <Link
        to={tautanObrolan}
        className="border-t border-subtle px-3 py-2 text-center text-12 text-accent-primary hover:underline"
      >
        {t("chat_ui.open_in_chat")}
      </Link>
    </div>
  );
});
