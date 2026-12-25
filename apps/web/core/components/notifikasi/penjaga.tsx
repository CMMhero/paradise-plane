/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: penjaga pemberitahuan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router";
import useSWR from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { DismissButton, useSwipeAway } from "@plane/propel/swipe-away";
import type { TNotification } from "@plane/types";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useWorkspaceNotifications } from "@/hooks/store/notifications";
import useLocalStorage from "@/hooks/use-local-storage";
import { useParadiseModules } from "@/hooks/use-paradise-module";
import { useKehadiranTersambung } from "@/hooks/use-kehadiran";
import { useSuaraNotifikasi } from "@/hooks/use-suara-notifikasi";
// services
import { ChatService, KUNCI_BELUM_DIBACA } from "@/services/chat.service";
import { jenisGolongan, rupaNotifikasi } from "@/lib/jenis-kabar";
import { JEDA_RENTETAN_MS, penjagaBunyi } from "@/lib/rentetan-kartu";
import { adaPendengarDm } from "@/components/chat/dm-masuk";
import { WorkspaceNotificationService } from "@/services/workspace-notification.service";
// local imports
import { KUNCI_SPANDUK, izinPeramban, tampilkanNotifPeramban } from "./peramban";
import { TumpukanPopup, type TPopup } from "./popup";
import { golonganNotifikasi, ringkasPercakapan, ringkasRentetanNotifikasi } from "./teks";

const chatService = new ChatService();
const notifService = new WorkspaceNotificationService();

/** SATU-SATUNYA jam di aplikasi untuk kedua hitungan ini. Lencana di sidebar
 * memakai kunci SWR yang persis sama dan sengaja TIDAK punya `refreshInterval`
 * sendiri, jadi putaran ini yang menyegarkan keduanya. Dua jam untuk satu kunci
 * cuma menggandakan permintaan tanpa menambah kabar apa pun.
 *
 * 15 detik, bukan 30: kartu pemberitahuan yang datang setengah menit sesudah
 * pesannya tidak terasa sebagai pemberitahuan, terasa sebagai laporan. Yang
 * ditarik cuma dua angka. */
const SELANG = 15000;

/** Soket live tersambung: sinyal server yang menyegarkan hitungan seketika, jadi
 * jam ini tinggal jaring pengaman untuk sinyal yang terlewat. */
const SELANG_CADANGAN_TERSAMBUNG = 90000;

const KUNCI_JUMLAH_NOTIF = "WORKSPACE_UNREAD_NOTIFICATION_COUNT";

/** Polling lain berhenti saat jendela kehilangan fokus. Yang ini tidak: kartu
 * peramban dari penjaga ini justru untuk orang yang sedang di aplikasi lain
 * (permintaan 3 Nov 2026). Yang ditarik cuma dua angka, dan tab tersembunyi tetap berhenti. */
const TETAP_TARIK_SAAT_TIDAK_FOKUS = () => document.visibilityState !== "hidden";

/** Sebanyak ini kartu boleh menumpuk sekaligus. Lebih dari itu bukan lagi
 * pemberitahuan melainkan dinding. Yang tergeser tidak hilang: angkanya tetap di
 * lencana dan isinya tetap di panel Pemberitahuan. */
const MAKS_KARTU = 3;

type TCalon = Omit<TPopup, "id" | "penanda">;

/** Baris inbox yang cocok dan masih satu rentetan dengan yang terbaru (urut terbaru dulu). */
const ambilRentetan = (baris: TNotification[], cocok: (n: TNotification) => boolean): TNotification[] => {
  const hasil: TNotification[] = [];
  for (const n of baris.filter(cocok)) {
    const sebelumnya = hasil[hasil.length - 1];
    const jeda = sebelumnya
      ? new Date(sebelumnya.created_at ?? 0).getTime() - new Date(n.created_at ?? 0).getTime()
      : 0;
    if (jeda > JEDA_RENTETAN_MS) break;
    hasil.push(n);
  }
  return hasil;
};

/**
 * Mengintai dua hitungan murah, lalu mengambil isinya hanya saat naik.
 *
 * Kenapa mengintai dan bukan WebSocket: sambungan langsung yang sudah ada hanya
 * hidup di halaman Obrolan dan hanya untuk satu ruang, sementara pemberitahuan
 * pekerjaan lahir di Celery dan tidak pernah lewat sana sama sekali. Membuat
 * satu saluran langsung untuk seluruh aplikasi adalah pekerjaan yang jauh lebih
 * besar daripada yang diminta, dan hitungan ini memang sudah ditarik lencana:
 * kuncinya sama, jadi SWR menggabungkannya jadi satu permintaan.
 *
 * Yang mahal (isi percakapan, daftar pemberitahuan) baru diambil saat angkanya
 * NAIK. Dalam keadaan tenang, penjaga ini tidak menambah satu pun permintaan.
 */
export function PenjagaNotifikasi({ workspaceSlug }: { workspaceSlug: string }) {
  // Lewat ref: efek polling tidak perlu dijalankan ulang tiap bahasa berganti.
  const { t } = useTranslation();
  const tRef = useRef(t);
  // oxlint-disable-next-line react-hooks/refs -- latest-value ref so the polling effect need not restart on language change
  tRef.current = t;
  const navigate = useNavigate();
  const { bunyikan } = useSuaraNotifikasi();
  const { getUnreadNotificationsCount } = useWorkspaceNotifications();
  // Kustomisasi Paradise: modul Chat/Inbox yang dimatikan di God Mode tidak dipantau,
  // jadi tak ada pop-up atau bunyi yang menautkan ke halaman yang tersembunyi.
  const { isModuleEnabled } = useParadiseModules();
  const pantauObrolan = !!workspaceSlug && isModuleEnabled("chat");
  const pantauNotif = !!workspaceSlug && isModuleEnabled("inbox");
  const tersambung = useKehadiranTersambung();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();

  const [antrean, setAntrean] = useState<TPopup[]>([]);
  // Penomoran sendiri, bukan cap waktu atau acak: dua pemberitahuan yang tiba di
  // milidetik yang sama akan bertabrakan kuncinya, dan React membuang salah satu
  // kartunya tanpa bilang apa-apa.
  const nomor = useRef(0);

  const tutup = useCallback((id: string) => setAntrean((lama) => lama.filter((p) => p.id !== id)), []);

  /**
   * Memberi tahu lewat DUA jalur: kartu peramban (sistem operasi) dan kartu di
   * dalam aplikasi.
   *
   * Permintaan user 3 Nov 2026: pemberitahuan obrolan & inbox JUGA lewat
   * peramban. Dulu kartu peramban hanya untuk tab tersembunyi, sehingga orang
   * yang membuka Paradise di belakang aplikasi lain (tab "visible", jendela
   * tidak fokus) tidak mendapat apa-apa di luar bunyi. Sekarang kartu peramban
   * selalu dikirim kalau diizinkan dan saklarnya menyala (Chat atau panel
   * Pemberitahuan > tombol suara > Browser notifications).
   *
   * Kartu dalam aplikasi tetap muncul saat tab terlihat. Saat tab tersembunyi
   * ia dilewati kalau kartu peramban berhasil (tujuh detiknya habis sebelum
   * orangnya kembali), tapi TETAP dipakai sebagai cadangan kalau peramban
   * menolak, mis. Chrome Android yang melempar untuk `new Notification()`.
   */
  const tampilkan = useCallback(
    (calon: TCalon, penanda: string) => {
      bunyikan("pesan");

      const lewatPeramban = tampilkanNotifPeramban({
        judul: calon.judul,
        isi: calon.isi,
        tag: penanda,
        onKlik: () => navigate(calon.tautan),
      });
      if (lewatPeramban && document.visibilityState !== "visible") return;

      nomor.current += 1;
      const baru: TPopup = { ...calon, penanda, id: `popup-${nomor.current}` };
      setAntrean((lama) => [...lama, baru].slice(-MAKS_KARTU));
    },
    [bunyikan, navigate]
  );

  /** Kartu berikutnya dalam rentetan yang sama ("asked for 3 approvals" jadi 4):
   * tanpa bunyi dan tanpa kartu baru. Kartu peramban bertag sama diganti isinya,
   * kartu dalam aplikasi hanya kalau masih tampil. */
  const perbarui = useCallback(
    (calon: TCalon, penanda: string) => {
      tampilkanNotifPeramban({
        judul: calon.judul,
        isi: calon.isi,
        tag: penanda,
        onKlik: () => navigate(calon.tautan),
        senyap: true,
      });
      setAntrean((lama) => lama.map((p) => (p.penanda === penanda ? { ...p, ...calon } : p)));
    },
    [navigate]
  );

  const { data: statusObrolan } = useSWR(
    pantauObrolan ? KUNCI_BELUM_DIBACA : null,
    pantauObrolan ? () => chatService.getStatus(workspaceSlug) : null,
    { refreshInterval: tersambung ? SELANG_CADANGAN_TERSAMBUNG : SELANG, isVisible: TETAP_TARIK_SAAT_TIDAK_FOKUS }
  );

  const { data: statusNotif } = useSWR(
    pantauNotif ? KUNCI_JUMLAH_NOTIF : null,
    pantauNotif ? () => getUnreadNotificationsCount(workspaceSlug) : null,
    { refreshInterval: tersambung ? SELANG_CADANGAN_TERSAMBUNG : SELANG, isVisible: TETAP_TARIK_SAAT_TIDAK_FOKUS }
  );

  const jumlahObrolan = statusObrolan?.jumlah ?? null;
  // Diambil dari jawaban SWR, BUKAN dari store MobX. Store berangkat dari nol,
  // dan nol yang berarti "belum pernah diambil" terlihat persis sama dengan nol
  // yang berarti "memang tidak ada". Bedanya baru terasa saat orang membuka
  // aplikasi dengan 12 pemberitahuan lama: dari store, angka 0 -> 12 terbaca
  // sebagai dua belas hal baru dan langsung berbunyi.
  const jumlahNotif = statusNotif?.total_unread_notifications_count ?? null;

  // Muatan PERTAMA tidak pernah berbunyi. Tanpa penjaga ini, membuka aplikasi
  // dengan tumpukan lama yang belum dibaca langsung disambut bunyi dan kartu,
  // padahal tidak ada yang baru saja terjadi.
  const obrolanSebelumnya = useRef<number | null>(null);
  const notifSebelumnya = useRef<number | null>(null);

  useEffect(() => {
    if (jumlahObrolan === null) return;
    const sebelumnya = obrolanSebelumnya.current;
    obrolanSebelumnya.current = jumlahObrolan;
    if (sebelumnya === null || jumlahObrolan <= sebelumnya) return;

    // Objek, bukan `let`: membalik isinya dari cleanup tidak dianggap mengubah variabel render.
    const batal = { ya: false };
    void (async () => {
      try {
        const baris = await chatService.getPercakapan(workspaceSlug);
        if (batal.ya) return;
        const ringkas = ringkasPercakapan(
          baris,
          (id) => getWorkspaceMemberDetails(id)?.member?.display_name,
          tRef.current
        );
        if (!ringkas) return;

        // Kartu kerja beruntun: yang pertama berbunyi, sisanya memperbarui kartu itu.
        const kabar = ringkas.golongan
          ? penjagaBunyi(ringkas.lawanBicara ?? ringkas.ruangId, ringkas.golongan, "obrolan")
          : "bunyi";
        if (kabar === "abaikan") return;

        // Lobby Plaza sedang terbuka dan menampilkan DM ini sebagai gelembung dari
        // pengirimnya (components/chat/dm-masuk.ts): cukup bunyinya, tanpa kartu kedua.
        if (ringkas.lawanBicara && adaPendengarDm() && document.visibilityState === "visible") {
          if (kabar === "bunyi") bunyikan("pesan");
          return;
        }
        const pengirim = ringkas.lawanBicara ? getWorkspaceMemberDetails(ringkas.lawanBicara)?.member : undefined;
        (kabar === "bunyi" ? tampilkan : perbarui)(
          {
            rupa: ringkas.golongan
              ? { jenis: jenisGolongan(ringkas.golongan) }
              : ringkas.lawanBicara
                ? { jenis: "pesan" }
                : "kanal",
            judul: ringkas.judul,
            isi: ringkas.isi,
            idOrang: pengirim?.id,
            namaOrang: pengirim?.display_name,
            avatarUrl: pengirim?.avatar_url,
            tautan: ringkas.lawanBicara
              ? `/${workspaceSlug}/chat/?dengan=${ringkas.lawanBicara}`
              : `/${workspaceSlug}/chat/?ruang=${ringkas.ruangId}`,
          },
          `obrolan-${ringkas.ruangId}`
        );
      } catch {
        // Ditelan dengan sengaja. Angkanya sudah naik dan lencana sudah
        // memberitahukannya; gagal mengambil ISI pesan bukan alasan untuk
        // melemparkan galat ke muka orang yang cuma sedang membuka halaman lain.
      }
    })();
    return () => {
      batal.ya = true;
    };
  }, [jumlahObrolan, workspaceSlug, getWorkspaceMemberDetails, tampilkan, perbarui, bunyikan]);

  useEffect(() => {
    if (jumlahNotif === null) return;
    const sebelumnya = notifSebelumnya.current;
    notifSebelumnya.current = jumlahNotif;
    if (sebelumnya === null || jumlahNotif <= sebelumnya) return;

    const batal = { ya: false };
    void (async () => {
      try {
        const halaman = await notifService.fetchNotifications(workspaceSlug, {
          read: false,
          archived: false,
          snoozed: false,
          // Beberapa, bukan satu: baris DM (entity "chat") tidak menaikkan hitungan ini
          // dan sudah diberitahukan pengintai obrolan, jadi dilewati di sini.
          // Cukup banyak untuk menghitung satu rentetan ("asked for 12 approvals").
          per_page: 30,
        });
        if (batal.ya) return;
        const baris = (halaman?.results ?? []).filter((n) => n.entity_name !== "chat");
        const terbaru = baris[0];
        if (!terbaru) return;

        const golongan = golonganNotifikasi(terbaru);
        const pelaku = terbaru.triggered_by_details?.id;
        const kabar = golongan && pelaku ? penjagaBunyi(pelaku, golongan, "inbox") : "bunyi";
        // Kartu obrolan untuk kejadian yang sama sudah memberi tahu.
        if (kabar === "abaikan") return;
        const rentetan =
          kabar === "perbarui"
            ? ambilRentetan(baris, (n) => n.triggered_by_details?.id === pelaku && golonganNotifikasi(n) === golongan)
            : [terbaru];

        const ringkas = ringkasRentetanNotifikasi(rentetan, tRef.current);
        const pemicu = terbaru.triggered_by_details;
        (kabar === "bunyi" ? tampilkan : perbarui)(
          {
            rupa: rupaNotifikasi(terbaru),
            judul: ringkas.judul,
            isi: ringkas.isi,
            idOrang: pemicu?.id,
            namaOrang: pemicu?.is_bot ? pemicu?.first_name : pemicu?.display_name,
            avatarUrl: pemicu?.avatar_url,
            tautan: `/${workspaceSlug}/notifications`,
          },
          golongan && pelaku
            ? `notifikasi-${pelaku}-${golongan}`
            : `notifikasi-${terbaru.entity_identifier ?? terbaru.id}`
        );
      } catch {
        // Lihat alasan yang sama di pengintai obrolan di atas.
      }
    })();
    return () => {
      batal.ya = true;
    };
  }, [jumlahNotif, workspaceSlug, tampilkan, perbarui]);

  return (
    <>
      <TumpukanPopup daftar={antrean} onTutup={tutup} onBuka={navigate} />
      <SpandukIzin />
    </>
  );
}

/**
 * Menawarkan izin pemberitahuan sistem, sekali, dengan cara yang bisa ditolak.
 *
 * `Notification.requestPermission()` HARUS dipanggil dari sentuhan pengguna,
 * bukan dari useEffect: Safari menolaknya diam-diam, dan Chrome memberi hukuman
 * pada situs yang meminta izin begitu halaman terbuka. Karena itu ada tombol,
 * dan bukan permintaan otomatis.
 *
 * Duduk di kiri bawah, menjauh dari dua sudut yang sudah terpakai: kartu
 * pemberitahuan di kanan atas, toast bawaan aplikasi di kanan bawah.
 */
function SpandukIzin() {
  const { storedValue: ditutup, setValue: setDitutup } = useLocalStorage<boolean>(KUNCI_SPANDUK, false);
  const [izin, setIzin] = useState<ReturnType<typeof izinPeramban>>("tidak-didukung");

  useEffect(() => {
    // oxlint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only Notification API after mount (SSR-safe)
    setIzin(izinPeramban());
  }, []);

  if (ditutup || izin !== "default") return null;
  return <KartuIzin onIzin={setIzin} onTutup={() => setDitutup(true)} />;
}

const ARAH_BUANG_IZIN = ["left", "down", "right"] as const;

function KartuIzin({ onIzin, onTutup }: { onIzin: (izin: NotificationPermission) => void; onTutup: () => void }) {
  const { t } = useTranslation();
  const { ref, away } = useSwipeAway<HTMLDivElement>({ ways: ARAH_BUANG_IZIN, onAway: onTutup });

  return (
    <div
      ref={ref}
      className="fixed bottom-4 left-4 z-[60] w-80 max-w-[calc(100vw-2rem)] rounded-popover border border-subtle bg-surface-1 p-4 shadow-overlay-200 select-none"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-control bg-accent-primary/10">
          <Bell className="size-4 text-accent-primary" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-13 font-medium text-primary">{t("notification_ui.enable_title")}</p>
          <p className="mt-1 text-12 text-tertiary">{t("notification_ui.enable_message")}</p>
          <div className="mt-3 flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                void Notification.requestPermission().then(onIzin);
              }}
            >
              {t("notification_ui.enable")}
            </Button>
            <Button variant="secondary" size="sm" onClick={onTutup}>
              {t("notification_ui.later")}
            </Button>
          </div>
        </div>
        <DismissButton aria-label={t("close")} onClick={away} className="-mt-3 -mr-3" />
      </div>
    </div>
  );
}
