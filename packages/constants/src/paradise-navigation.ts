/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: satu sumber untuk modul dan menu Paradise
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Dari sini diturunkan: bawaan modul di web (`PARADISE_MODULE_DEFAULTS`), baris
 * God Mode > Modules > Visibility, item sidebar workspace milik Paradise,
 * peta kunci menu -> modul di web, perintah "Go to" Power K beserta gerbang
 * modulnya, dan daftar menu yang bisa disematkan di God Mode > People.
 *
 * Sisi API ditulis Python, jadi tidak bisa membaca berkas ini. Cerminnya
 * (`_MODUL_BAWAAN` di plane/utils/saklar_instance.py, `NAV_PRIBADI`/`NAV_WORKSPACE`
 * di plane/utils/bawaan_member.py, `UserPreferenceKeys` di db/models/workspace.py)
 * dicocokkan oleh tests/paradise-navigation.test.ts.
 *
 * Menu bawaan Plane (Home, Inbox, Views, Archives, ...) TIDAK dipindah ke sini.
 */

import { EUserWorkspaceRoles } from "@plane/types";
import type { TParadiseModule } from "@plane/types";

export type TParadiseModuleGroup = "sidebar" | "workspace" | "project" | "work_item";

/**
 * Semua modul God Mode, urutan tampil di Visibility. `defaultEnabled` dipakai
 * sebelum server menjawab atau bila server lama tak mengirim modulnya.
 * Time tracking dan estimates mati (keputusan user 30 Okt 2026); initiatives
 * memang tersembunyi sejak awal.
 */
export const PARADISE_MODULES: Record<TParadiseModule, { group: TParadiseModuleGroup; defaultEnabled: boolean }> = {
  inbox: { group: "sidebar", defaultEnabled: true },
  your_work: { group: "sidebar", defaultEnabled: true },
  stickies: { group: "sidebar", defaultEnabled: true },
  drafts: { group: "sidebar", defaultEnabled: true },
  quick_links: { group: "sidebar", defaultEnabled: true },
  // Bagian "Projects" di sidebar (daftar departemen per divisi), bukan menu berupa tautan.
  departments: { group: "sidebar", defaultEnabled: true },
  dashboards: { group: "workspace", defaultEnabled: true },
  initiatives: { group: "workspace", defaultEnabled: false },
  views: { group: "workspace", defaultEnabled: true },
  analytics: { group: "workspace", defaultEnabled: true },
  chat: { group: "workspace", defaultEnabled: true },
  wiki: { group: "workspace", defaultEnabled: true },
  archives: { group: "workspace", defaultEnabled: true },
  work_items: { group: "project", defaultEnabled: true },
  modules: { group: "project", defaultEnabled: true },
  pages: { group: "project", defaultEnabled: true },
  intake: { group: "project", defaultEnabled: true },
  approvals: { group: "project", defaultEnabled: true },
  time_tracking: { group: "work_item", defaultEnabled: false },
  estimates: { group: "work_item", defaultEnabled: false },
};

/** Modul satu kelompok, urutan registri. */
export const paradiseModulesInGroup = (group: TParadiseModuleGroup): TParadiseModule[] =>
  (Object.keys(PARADISE_MODULES) as TParadiseModule[]).filter((m) => PARADISE_MODULES[m].group === group);

const ANGGOTA = [EUserWorkspaceRoles.ADMIN, EUserWorkspaceRoles.MEMBER];

/**
 * Menu workspace milik Paradise, urutan sidebar. Semuanya selalu tampil bagi
 * yang lolos `access` dan modulnya menyala, tersemat atau tidak: orang tak akan
 * menyematkan fitur yang belum ia tahu ada.
 *
 * - `module`: saklar God Mode yang menyembunyikan menu, halaman, dan perintahnya.
 * - `palette`: perintah "Go to" di Power K. `titleKey` default
 *   `power_k.navigation_actions.<id>`.
 */
export const PARADISE_NAV_ITEMS = [
  // KPI (Paradise 2.9): isinya dibatasi server menurut jenjang. Analitik dan
  // Dasbor Divisi adalah tab di halaman ini.
  {
    key: "kinerja",
    module: "dashboards",
    labelTranslationKey: "kinerja.nav",
    href: "/kinerja/",
    access: ANGGOTA,
    palette: { id: "nav_kinerja", titleKey: "kinerja.go_to" },
  },
  // Laporan progres mingguan yang dirangkum Claude; mengikuti sakelar modul KPI.
  // Tab di halaman KPI sejak 2.39; /laporan-progres dialihkan ke sini.
  {
    key: "laporan_progres",
    module: "dashboards",
    labelTranslationKey: "laporan_progres.nav",
    href: "/kinerja/laporan-progres/",
    access: ANGGOTA,
    palette: { id: "nav_laporan_progres", titleKey: "laporan_progres.go_to" },
  },
  {
    key: "initiatives",
    module: "initiatives",
    // `common.initiatives`: kunci ini hanya ada di bawah `common.` di locale.
    labelTranslationKey: "common.initiatives",
    href: "/initiatives/",
    access: ANGGOTA,
    palette: { id: "nav_initiatives" },
  },
  // Hanya tampil bagi yang punya wewenang memutuskan (aturan tambahan di web).
  {
    key: "persetujuan",
    module: "approvals",
    labelTranslationKey: "persetujuan_p29.nav",
    href: "/persetujuan/",
    access: ANGGOTA,
    palette: { id: "nav_workspace_approvals", titleKey: "persetujuan_p29.power_k_title" },
  },
  // Permintaan masuk Intake departemen tujuan.
  {
    key: "tugas_lintas_divisi",
    module: "intake",
    labelTranslationKey: "persetujuan_p29.nav_requests",
    href: "/tugas-lintas-divisi/",
    access: ANGGOTA,
  },
  // "chat_nav"/"wiki_nav", bukan "chat"/"wiki": kunci daun itu bentrok dengan
  // namespace `chat.*`/`wiki.*` di sync:check.
  {
    key: "chat",
    module: "chat",
    labelTranslationKey: "chat_nav",
    href: "/chat/",
    access: ANGGOTA,
    palette: { id: "nav_chat", keySequence: "gc" },
  },
  // Pengumuman = kanal sistem Obrolan, jadi ikut modul Chat.
  {
    key: "pengumuman",
    module: "chat",
    labelTranslationKey: "pengumuman_ui.nav",
    href: "/pengumuman/",
    access: ANGGOTA,
    palette: { id: "nav_pengumuman" },
  },
  // href statis: halaman itu meresolusi project ber-identifier WIKI.
  {
    key: "wiki",
    module: "wiki",
    labelTranslationKey: "wiki_nav",
    href: "/wiki/",
    access: ANGGOTA,
    palette: { id: "nav_wiki", keySequence: "gw" },
  },
] as const satisfies readonly {
  key: string;
  module: TParadiseModule;
  labelTranslationKey: string;
  href: string;
  access: readonly EUserWorkspaceRoles[];
  palette?: { id: string; titleKey?: string; keySequence?: string };
}[];

/**
 * Menu yang tampil di grup atas sidebar (bersama Home dan Drafts), di atas
 * grup "Workspace". Selalu tampil, jadi tidak muncul lagi di grup Workspace,
 * di panel "Lainnya", maupun di daftar sematan Customize navigation.
 */
export const PARADISE_TOP_NAV_KEYS: readonly string[] = ["chat", "pengumuman"];

/**
 * Menu yang digabung jadi satu entri sidebar (docs/menu-audit.md). Kunci pertama
 * adalah pemimpinnya. Entri sidebar memakai label, ikon, tautan, dan lencana
 * anggota PERTAMA yang boleh dibuka orangnya, jadi staf yang tak melihat
 * Persetujuan tetap melihat "Permintaan" seperti dulu. Halaman tiap anggota
 * menampilkan tab ke anggota lain begitu dua atau lebih terlihat. URL tiap
 * halaman tidak berubah; hanya Laporan progres yang pindah ke bawah /kinerja.
 */
export const PARADISE_NAV_GROUPS = [
  ["home", "stickies", "quick_links"],
  ["your_work", "drafts"],
  ["chat", "pengumuman"],
  ["kinerja", "laporan_progres"],
  ["persetujuan", "tugas_lintas_divisi"],
] as const satisfies readonly (readonly string[])[];

/** Anggota kelompok menu `key`, pemimpin dulu. Menu yang tak digabung: dirinya sendiri. */
export const navGroupOf = (key: string): readonly string[] =>
  PARADISE_NAV_GROUPS.find((group) => (group as readonly string[]).includes(key)) ?? [key];

export type TParadiseNavItem = (typeof PARADISE_NAV_ITEMS)[number];
export type TParadiseNavKey = TParadiseNavItem["key"];
export type TParadiseNavPaletteId = NonNullable<Extract<TParadiseNavItem, { palette: unknown }>["palette"]>["id"];

/**
 * Menu yang bisa disematkan per orang (baris `WorkspaceUserPreference`), dan
 * yang diatur Super Admin di God Mode > People > New member defaults.
 * `dashboard_divisi` dan `analytics` tidak lagi punya menu sendiri (tab KPI),
 * tapi barisnya tetap ada supaya pilihan lama tidak hilang.
 */
export const PARADISE_NAV_PREFERENCE_KEYS = {
  // `departments` bukan menu: barisnya menyimpan tampil/sembunyi bagian daftar departemen.
  personal: ["your_work", "stickies", "drafts", "quick_links", "departments"],
  workspace: [
    "views",
    "analytics",
    "dashboard_divisi",
    "kinerja",
    "laporan_progres",
    "initiatives",
    "persetujuan",
    "tugas_lintas_divisi",
    "chat",
    "pengumuman",
    "wiki",
    "archives",
  ],
} as const;

export type TParadiseNavPreferenceKey =
  | (typeof PARADISE_NAV_PREFERENCE_KEYS.personal)[number]
  | (typeof PARADISE_NAV_PREFERENCE_KEYS.workspace)[number];

/**
 * Kunci yang barisnya tetap ada tapi tak lagi mengubah sidebar, jadi tidak punya
 * sakelar di Customize navigation maupun God Mode. Nilai lamanya disimpan dan
 * diabaikan: `departments` hanya diatur modul God Mode; `stickies`/`quick_links`
 * kini tab Home; `analytics`/`dashboard_divisi` tab KPI; `chat`/`pengumuman`
 * selalu tampil di grup atas.
 */
export const PARADISE_NAV_INERT_PREFERENCE_KEYS: readonly TParadiseNavPreferenceKey[] = [
  "departments",
  "stickies",
  "quick_links",
  "analytics",
  "dashboard_divisi",
  "chat",
  "pengumuman",
];

const sakelarDari = <K extends TParadiseNavPreferenceKey>(keys: readonly K[]): K[][] => {
  const out: K[][] = [];
  for (const key of keys) {
    if (PARADISE_NAV_INERT_PREFERENCE_KEYS.includes(key) || out.some((s) => s.includes(key))) continue;
    out.push(keys.filter((k) => navGroupOf(key).includes(k)));
  }
  return out;
};

/**
 * Sakelar sematan, satu per entri sidebar: kunci-kunci satu kelompok menu
 * disetel bersama (pemimpin dulu). Dipakai Customize navigation dan God Mode >
 * People supaya keduanya menawarkan hal yang sama dengan yang tampil di sidebar.
 */
export const PARADISE_NAV_PREFERENCE_SWITCHES = {
  personal: sakelarDari(PARADISE_NAV_PREFERENCE_KEYS.personal),
  workspace: sakelarDari(PARADISE_NAV_PREFERENCE_KEYS.workspace),
} as const;
