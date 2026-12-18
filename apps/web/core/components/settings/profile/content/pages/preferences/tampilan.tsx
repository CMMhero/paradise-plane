/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: preferensi tampilan (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Satu baris per kunci registri `TAMPILAN` (@plane/types). Disimpan ke
 * `profile.theme` lewat `updateUserTheme`; store mengubah nilainya lebih dulu,
 * jadi store-wrapper langsung menulis atribut baru di <html> dan perubahan
 * terlihat seketika (pratinjau hidup). Bawaan akun baru di God Mode.
 */

import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { TAMPILAN } from "@plane/types";
import type { TKunciPilihan, TTampilan, TTampilanFont, TTampilanSkema } from "@plane/types";
import { CustomSelect } from "@plane/ui";
// components
import { CustomizeNavigationDialog } from "@/components/navigation/customize-navigation-dialog";
import { SettingsControlItem } from "@/components/settings/control-item";
// hooks
import { useUserProfile } from "@/hooks/store/user";
// lib
import { bacaTampilan, buatPenundaSimpan, CHROMA_RONA, terangRona, terapkanTampilan } from "@/lib/tampilan";

/**
 * Contoh warna tiap skema untuk pratinjau di daftar pilihan: latar terang,
 * latar gelap, aksen utama, aksen kedua. SENGAJA nilai tetap, bukan token: token selalu
 * mencerminkan skema yang SEDANG aktif, padahal di sini setiap baris harus
 * memperlihatkan skemanya sendiri. Cermin kenop di paradise-tampilan.css.
 */
const CONTOH_SKEMA: Record<Exclude<TTampilanSkema, "kustom">, [string, string, string, string]> = {
  bara: ["oklch(0.954 0.011 62)", "oklch(0.238 0.015 38)", "oklch(0.58 0.2335 27.24)", "oklch(0.74 0.15 65)"],
  senja: ["oklch(0.954 0.009 285)", "oklch(0.238 0.024 285)", "oklch(0.55 0.19 300)", "oklch(0.64 0.17 345)"],
  sumi: ["oklch(0.954 0.009 95)", "oklch(0.238 0.024 245)", "oklch(0.53 0.16 258)", "oklch(0.62 0.1 190)"],
  hutan: ["oklch(0.954 0.01 140)", "oklch(0.238 0.02 160)", "oklch(0.5 0.15 152)", "oklch(0.72 0.13 85)"],
  netral: ["oklch(0.954 0.001 230)", "oklch(0.238 0.003 230)", "oklch(0.53 0.17 250)", "oklch(0.74 0.15 65)"],
};

const contohKustom = (rona: number): [string, string, string, string] => [
  `oklch(0.954 0.01 ${rona})`,
  `oklch(0.238 0.017 ${rona})`,
  `oklch(${terangRona(rona)} ${CHROMA_RONA} ${rona})`,
  `oklch(0.72 0.13 ${rona + 120})`,
];

/** Keluarga font tiap pilihan, supaya labelnya ditulis dengan font itu sendiri. */
const KELUARGA_FONT: Record<TTampilanFont, string> = {
  jakarta: "'Plus Jakarta Sans Variable'",
  inter: "'Inter Variable'",
  geist: "'Geist Variable'",
  figtree: "'Figtree Variable'",
  bricolage: "'Bricolage Grotesque Variable'",
  archivo: "'Archivo Variable'",
  sora: "'Sora Variable'",
  shantell: "'Shantell Sans Variable'",
  jetbrains: "'JetBrains Mono Variable'",
  serif: "'Source Serif 4 Variable'",
  sistem: "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif",
};

const NAMA_FONT: Record<Exclude<TTampilanFont, "sistem">, string> = {
  jakarta: "Plus Jakarta Sans",
  inter: "Inter",
  geist: "Geist",
  figtree: "Figtree",
  bricolage: "Bricolage Grotesque",
  archivo: "Archivo",
  sora: "Sora",
  shantell: "Shantell Sans",
  jetbrains: "JetBrains Mono",
  serif: "Source Serif 4",
};

/** Pratinjau kecil tiap pilihan; angka sama dengan pengali di paradise-tampilan.css. */
const RADIUS_SUDUT: Record<TTampilan["sudut"], string> = { tajam: "1px", lembut: "4px", bulat: "8px" };
const UKURAN_TEKS: Record<TTampilan["ukuran_teks"], string> = { s: "11px", m: "12px", l: "13px", xl: "14px" };
const JARAK_KEPADATAN: Record<TTampilan["kepadatan"], number> = { lega: 4, bawaan: 3, rapat: 2 };
const LATAR_POLA: Record<TTampilan["pola"], CSSProperties> = {
  polos: {},
  titik: {
    backgroundImage: "radial-gradient(circle at 1px 1px, currentColor 0.75px, transparent 0)",
    backgroundSize: "4px 4px",
  },
  cetak_biru: {
    backgroundImage:
      "linear-gradient(currentColor 0.5px, transparent 0.5px), linear-gradient(90deg, currentColor 0.5px, transparent 0.5px)",
    backgroundSize: "5px 5px",
  },
};

function Swatch({ warna }: { warna: [string, string, string, string] }) {
  return (
    <span aria-hidden className="flex shrink-0 overflow-hidden rounded-control border border-subtle-1">
      {warna.map((w) => (
        <span key={w} className="size-3.5" style={{ background: w }} />
      ))}
    </span>
  );
}

function Kotak({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return (
    <span
      aria-hidden
      className="flex size-4 shrink-0 flex-col items-stretch justify-center border border-strong text-placeholder"
      style={style}
    >
      {children}
    </span>
  );
}

/** Judul i18n tiap kunci; nilai dibaca dari `appearance_ui.<awalan>_<nilai>`. */
const AWALAN: Record<TKunciPilihan, string> = {
  skema: "scheme",
  font: "font",
  gerak: "motion",
  kepadatan: "density",
  ukuran_teks: "text_size",
  sudut: "corners",
  pola: "pattern",
  halaman_awal: "start_page",
};

type TT = ReturnType<typeof useTranslation>["t"];

/** Label tiap nilai, dengan pratinjau kecil. `rona` untuk contoh warna skema kustom. */
const LABEL: { [K in TKunciPilihan]: (nilai: TTampilan[K], t: TT, rona: number) => ReactNode } = {
  skema: (nilai, t, rona) => (
    <span className="flex items-center gap-2">
      <Swatch warna={nilai === "kustom" ? contohKustom(rona) : CONTOH_SKEMA[nilai]} />
      {t(`appearance_ui.scheme_${nilai}`)}
    </span>
  ),
  font: (nilai, t) => (
    <span style={{ fontFamily: KELUARGA_FONT[nilai] }}>
      {nilai === "sistem" ? t("appearance_ui.font_system") : NAMA_FONT[nilai]}
    </span>
  ),
  gerak: (nilai, t) => t(nilai === "halus" ? "appearance_ui.motion_smooth" : "appearance_ui.motion_reduce"),
  kepadatan: (nilai, t) => (
    <span className="flex items-center gap-2">
      <Kotak style={{ gap: JARAK_KEPADATAN[nilai] - 1, padding: "0 2px" }}>
        <span className="h-px bg-current" />
        <span className="h-px bg-current" />
      </Kotak>
      {t(`appearance_ui.density_${nilai}`)}
    </span>
  ),
  ukuran_teks: (nilai, t) => (
    <span className="flex items-center gap-2">
      <span aria-hidden className="w-4 text-center leading-none font-semibold" style={{ fontSize: UKURAN_TEKS[nilai] }}>
        Aa
      </span>
      {t(`appearance_ui.text_size_${nilai}`)}
    </span>
  ),
  sudut: (nilai, t) => (
    <span className="flex items-center gap-2">
      <Kotak style={{ borderRadius: RADIUS_SUDUT[nilai] }} />
      {t(`appearance_ui.corners_${nilai}`)}
    </span>
  ),
  pola: (nilai, t) => (
    <span className="flex items-center gap-2">
      <Kotak style={{ ...LATAR_POLA[nilai], borderRadius: 2 }} />
      {t(`appearance_ui.pattern_${nilai}`)}
    </span>
  ),
  halaman_awal: (nilai, t) => t({ home: "home.title", your_work: "your_work", inbox: "notification.label" }[nilai]),
};

/**
 * Penggeser hue. Pratinjau langsung ke <html>, simpan sesudah berhenti menggeser.
 * Meninggalkan halaman sebelum simpan jalan = simpan sekarang, bukan buang.
 */
function PenggeserRona({ rona, onSimpan }: { rona: number; onSimpan: (rona: number) => void }) {
  const { t } = useTranslation();
  const { data: userProfile } = useUserProfile();
  const [draf, setDraf] = useState(rona);
  const [terakhir, setTerakhir] = useState(rona);
  const [penunda] = useState(() => buatPenundaSimpan<number>());
  // Nilai tersimpan berubah dari luar (perangkat lain, gagal simpan) -> ikuti.
  if (rona !== terakhir) {
    setTerakhir(rona);
    setDraf(rona);
  }
  useEffect(() => () => penunda.siram(), [penunda]);

  const geser = (nilai: number) => {
    setDraf(nilai);
    terapkanTampilan({ ...bacaTampilan(userProfile?.theme), rona: nilai });
    penunda.jadwalkan(nilai, onSimpan);
  };

  return (
    <div className="flex w-56 items-center gap-3">
      <input
        type="range"
        min={TAMPILAN.rona.min}
        max={TAMPILAN.rona.max}
        step={1}
        value={draf}
        onChange={(e) => geser(Number(e.target.value))}
        aria-label={t("appearance_ui.hue")}
        aria-valuetext={`${draf}°`}
        className="h-2 flex-1 cursor-pointer appearance-none rounded-full"
        style={{
          background: `linear-gradient(90deg, ${Array.from({ length: 13 }, (_, i) => `oklch(0.6 0.15 ${i * 30})`).join(", ")})`,
        }}
      />
      <span
        aria-hidden
        className="size-6 shrink-0 rounded-button border border-subtle-1"
        style={{ background: `oklch(${terangRona(draf)} ${CHROMA_RONA} ${draf})` }}
      />
    </div>
  );
}

export const PreferensiTampilan = observer(function PreferensiTampilan() {
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const { data: userProfile, updateUserTheme } = useUserProfile();
  const [navigasiTerbuka, setNavigasiTerbuka] = useState(false);

  if (!userProfile) return null;
  const sekarang = bacaTampilan(userProfile.theme);

  const ubah = async <K extends keyof TTampilan>(kunci: K, nilai: TTampilan[K]) => {
    if (sekarang[kunci] === nilai) return;
    try {
      await updateUserTheme({ [kunci]: nilai });
      setToast({ type: TOAST_TYPE.SUCCESS, title: t("appearance_ui.saved") });
    } catch {
      // Store sudah mengembalikan nilai lama; cukup beri tahu orangnya.
      setToast({ type: TOAST_TYPE.ERROR, title: t("appearance_ui.failed") });
    }
  };

  const barisPilihan = <K extends TKunciPilihan>(kunci: K) => {
    const label = (nilai: TTampilan[K]) =>
      (LABEL[kunci] as (n: TTampilan[K], t: TT, rona: number) => ReactNode)(nilai, t, sekarang.rona);
    const nilaiSah = TAMPILAN[kunci].nilai as readonly TTampilan[K][];
    return (
      <SettingsControlItem
        key={kunci}
        title={t(`appearance_ui.${AWALAN[kunci]}`)}
        description={t(`appearance_ui.${AWALAN[kunci]}_desc`)}
        control={
          <CustomSelect
            value={sekarang[kunci]}
            label={label(sekarang[kunci])}
            onChange={(v: TTampilan[K]) => void ubah(kunci, v)}
            buttonClassName="border border-subtle-1"
            placement="bottom-end"
            input
          >
            {nilaiSah.map((nilai) => (
              <CustomSelect.Option key={nilai} value={nilai}>
                {label(nilai)}
              </CustomSelect.Option>
            ))}
          </CustomSelect>
        }
      />
    );
  };

  return (
    <>
      {barisPilihan("skema")}
      {sekarang.skema === "kustom" && (
        <SettingsControlItem
          title={t("appearance_ui.hue")}
          description={t("appearance_ui.hue_desc")}
          control={<PenggeserRona rona={sekarang.rona} onSimpan={(rona) => void ubah("rona", rona)} />}
        />
      )}
      {barisPilihan("font")}
      {barisPilihan("ukuran_teks")}
      {barisPilihan("kepadatan")}
      {barisPilihan("sudut")}
      {barisPilihan("pola")}
      {barisPilihan("gerak")}
      {barisPilihan("halaman_awal")}
      <SettingsControlItem
        title={t("appearance_ui.sidebar")}
        description={t(workspaceSlug ? "appearance_ui.sidebar_desc" : "appearance_ui.sidebar_no_workspace")}
        control={
          <Button variant="secondary" disabled={!workspaceSlug} onClick={() => setNavigasiTerbuka(true)}>
            {t("customize_navigation")}
          </Button>
        }
      />
      {workspaceSlug && (
        <CustomizeNavigationDialog isOpen={navigasiTerbuka} onClose={() => setNavigasiTerbuka(false)} />
      )}
    </>
  );
});
