/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: alat kerja Space di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Bagian murni adaptor `hostLobbyTools` (lihat lobby-tools.tsx): mengubah
 * bentuk data Space menjadi bentuk kontrak lobby Plaza. Tanpa store, tanpa
 * jaringan, jadi bisa dites langsung (tests/plaza-lobby-tools.test.ts).
 */

import type { TActivityEntityData, TLink, TLogoProps, TPageEntityData, TSticky } from "@plane/types";
import type {
  HostAnnouncement,
  HostQuickLink,
  HostStateGroup,
  HostSticky,
  HostWikiFolder,
  HostWikiPage,
  HostWorkItem,
} from "@plaza/ui";
import type { TMemberPlacement } from "@/services/member-profile.service";
import type { TStrukturOrganisasi } from "@/services/organisasi.service";
import type { TWikiDepartmentPage, TWikiFolder, TWikiMaterial, TWikiSearchResult } from "@/services/wiki.service";

/**
 * Warna kertas sticky (kunci `background_color`) dalam hex terang, sama
 * dengan `--editor-colors-<kunci>-background` tema terang. Kanvas lobby tidak
 * bisa membaca variabel CSS, jadi nilainya ditulis di sini.
 */
export const WARNA_STICKY: Record<string, string> = {
  gray: "#d6d6d8",
  peach: "#ffd5d7",
  pink: "#fdd4e3",
  orange: "#ffe3cd",
  green: "#c3f0de",
  "light-blue": "#c5eff9",
  "dark-blue": "#c9dafb",
  purple: "#e3d8fd",
};

const ENTITAS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/**
 * Membuang tag sampai tidak ada yang tersisa. Satu kali `replace` bisa menyisakan tag baru
 * dari potongan yang bersambung ("<scr<b>ipt>"), jadi diulang sampai stabil. Sisa "<" yang
 * langsung diikuti huruf atau "/" (tag yang tidak ditutup) ikut dibuang. Hasilnya teks polos
 * untuk React (selalu di-escape), bukan HTML.
 */
const buangTag = (teks: string): string => {
  let sebelumnya: string;
  let hasil = teks;
  do {
    sebelumnya = hasil;
    hasil = hasil.replace(/<[^<>]*>/g, "");
  } while (hasil !== sebelumnya);
  return hasil.replace(/<(?=[a-z/!?])/gi, "");
};

/** Teks polos dari HTML editor: blok jadi baris baru, tag dibuang, entitas umum diurai. */
export function teksDariHtml(html: string | null | undefined): string {
  const tanpaTag = buangTag((html ?? "").replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, "\n"));
  return buangTag(tanpaTag.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, nama: string) => ENTITAS[nama] ?? ""))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function stickyLobby(sticky: TSticky): HostSticky {
  return {
    id: sticky.id,
    title: (sticky.name ?? "").trim(),
    text: teksDariHtml(sticky.description_html),
    color: (sticky.background_color && WARNA_STICKY[sticky.background_color]) || null,
  };
}

/** Judul tautan: judul buatan orangnya, lalu judul halaman yang diambil, lalu nama host. */
export function tautanLobby(link: Pick<TLink, "id" | "title" | "url" | "metadata">): HostQuickLink {
  let host = link.url;
  try {
    host = new URL(link.url).host.replace(/^www\./, "");
  } catch {
    // Alamat tanpa skema: tampilkan apa adanya.
  }
  return { id: link.id, url: link.url, title: link.title?.trim() || link.metadata?.title?.trim() || host };
}

type TPesanPengumuman = { id: string; pengirim: string | null; isi: string; created_at: string; dihapus?: boolean };

/**
 * Pengumuman terbaru dulu, paling banyak `batas`. Server mengirim urutan lama ke
 * baru; pesan yang dihapus dilewati. `teks` mengubah markdown jadi teks polos.
 */
export function pengumumanLobby(
  pesan: readonly TPesanPengumuman[],
  opsi: { href: string; batas?: number; nama: (id: string) => string | null; teks: (isi: string) => string }
): HostAnnouncement[] {
  const terakhir = pesan.filter((p) => !p.dihapus).slice(-(opsi.batas ?? 5));
  // Dibalik tanpa mengubah array masukan (lib ES2022 belum punya toReversed).
  return terakhir.reduceRight<HostAnnouncement[]>((hasil, p) => {
    hasil.push({
      id: p.id,
      text: opsi.teks(p.isi),
      from: p.pengirim ? opsi.nama(p.pengirim) : null,
      postedAt: p.created_at,
      href: opsi.href,
    });
    return hasil;
  }, []);
}

const GRUP: readonly HostStateGroup[] = ["backlog", "unstarted", "started", "completed", "cancelled"];
const PRIORITAS = ["urgent", "high", "medium", "low", "none"] as const;

type TIsuRingkas = {
  id: string;
  sequence_id: number;
  name: string;
  project_id: string | null;
  priority?: string | null;
  target_date?: string | null;
};

/** Satu work item Space sebagai baris lobby. `konteks` dari store (project, state). */
export function isuLobby(
  isu: TIsuRingkas,
  konteks: {
    slug: string;
    identifier: string | null;
    projectName: string | null;
    state: { name: string; group: string } | null | undefined;
  }
): HostWorkItem {
  const ref = konteks.identifier ? `${konteks.identifier}-${isu.sequence_id}` : `#${isu.sequence_id}`;
  const grup = konteks.state?.group;
  return {
    id: isu.id,
    ref,
    name: isu.name,
    projectName: konteks.projectName,
    stateName: konteks.state?.name ?? null,
    stateGroup: grup && (GRUP as readonly string[]).includes(grup) ? (grup as HostStateGroup) : null,
    priority: (PRIORITAS as readonly string[]).includes(isu.priority ?? "")
      ? (isu.priority as HostWorkItem["priority"])
      : null,
    targetDate: isu.target_date ? isu.target_date.slice(0, 10) : null,
    // Sama dengan generateWorkItemLink untuk item yang tidak diarsipkan.
    href: konteks.identifier
      ? `/${konteks.slug}/browse/${konteks.identifier}-${isu.sequence_id}/`
      : `/${konteks.slug}/projects/${isu.project_id ?? ""}/issues/${isu.id}`,
  };
}

const materiLobby = (m: TWikiMaterial, trail: string | null, slug: string): HostWikiPage => ({
  id: m.id,
  title: m.judul || m.name,
  trail,
  kind: "material",
  href: `/${slug}/wiki/materi/${m.id}`,
});

const halamanDepartemenLobby = (h: TWikiDepartmentPage, slug: string): HostWikiPage => ({
  id: h.id,
  title: h.name,
  trail: h.departemen_nama || null,
  kind: "page",
  // Halaman yang tak bisa dibuka di project-nya hanya bisa dibaca dari Wiki.
  href: h.can_open_in_project ? `/${slug}/projects/${h.project_id}/pages/${h.id}` : `/${slug}/wiki`,
});

/** Hasil pencarian wiki: materi dulu, lalu halaman departemen. */
export function wikiCariLobby(hasil: TWikiSearchResult, slug: string): HostWikiPage[] {
  return [
    ...hasil.materials.map((m) => materiLobby(m, m.jejak.map((j) => j.nama).join(" / ") || null, slug)),
    ...hasil.pages.map((h) => halamanDepartemenLobby(h, slug)),
  ];
}

/**
 * Emoji folder dari `logo_props`: nilai lama berupa kode desimal ("128193" atau "9757-65039")
 * diurai lewat `urai` (stringToEmoji propel), nilai yang sudah emoji dipakai apa adanya.
 */
export function emojiFolderWiki(logo: TLogoProps | null, urai: (kode: string) => string): string | null {
  const nilai = logo?.in_use === "emoji" ? logo.emoji?.value?.trim() : "";
  if (!nilai) return null;
  return (/^[\d-]+$/.test(nilai) ? urai(nilai) : nilai) || null;
}

/** Folder wiki yang tidak diarsipkan untuk perpustakaan lobby. */
export function folderWikiLobby(folder: readonly TWikiFolder[], urai: (kode: string) => string): HostWikiFolder[] {
  return folder
    .filter((f) => !f.archived_at)
    .map((f) => ({
      id: f.id,
      parentId: f.parent_id,
      name: f.nama,
      emoji: emojiFolderWiki(f.logo_props, urai),
      count: f.jumlah_materi + f.jumlah_halaman,
    }));
}

/** Nama folder dari puncak sampai `folderId`, "Gudang / SOP". Berhenti di induk yang hilang atau berputar. */
export function jejakFolderWiki(folder: readonly TWikiFolder[], folderId: string): string | null {
  const perId = new Map(folder.map((f) => [f.id, f]));
  const nama: string[] = [];
  const dilihat = new Set<string>();
  for (let f = perId.get(folderId); f && !dilihat.has(f.id); f = f.parent_id ? perId.get(f.parent_id) : undefined) {
    dilihat.add(f.id);
    nama.unshift(f.nama);
  }
  return nama.join(" / ") || null;
}

/** Isi satu folder: halaman departemen dulu (bila folder departemen), lalu materinya. */
export function isiFolderWikiLobby(
  isi: {
    folderId: string;
    pohon: readonly TWikiFolder[];
    materi: readonly TWikiMaterial[];
    halaman: readonly TWikiDepartmentPage[];
  },
  slug: string
): HostWikiPage[] {
  const jejak = jejakFolderWiki(isi.pohon, isi.folderId);
  return [
    ...isi.halaman.map((h) => halamanDepartemenLobby(h, slug)),
    ...isi.materi.map((m) => materiLobby(m, jejak, slug)),
  ];
}

/** Halaman yang baru dibuka (recent visits, entitas `page`), paling banyak `batas`. */
export function halamanTerakhirLobby(
  kunjungan: readonly TActivityEntityData[],
  slug: string,
  tanpaJudul: string,
  batas = 8
): HostWikiPage[] {
  return kunjungan
    .filter((k) => k.entity_name === "page" || k.entity_name === "workspace_page")
    .slice(0, batas)
    .map((k) => {
      const data = k.entity_data as TPageEntityData;
      return {
        id: data.id ?? k.entity_identifier,
        title: data.name || tanpaJudul,
        trail: data.project_identifier ?? null,
        kind: "page" as const,
        href: data.project_id ? `/${slug}/projects/${data.project_id}/pages/${data.id}` : `/${slug}/pages/${data.id}`,
      };
    });
}

/**
 * Departemen orangnya dan project-project-nya. Penempatan pertama yang punya
 * departemen menang; tanpa departemen, seluruh departemen divisinya. `label`
 * "Divisi / Departemen". null bila orangnya belum ditempatkan.
 */
export function lingkupDepartemen(
  penempatan: readonly TMemberPlacement[],
  struktur: TStrukturOrganisasi | null | undefined
): { label: string; projectIds: string[] } | null {
  const divisiList = struktur?.divisi ?? [];
  const dgnDept = penempatan.find((p) => p.departemen);
  if (dgnDept?.departemen) {
    const id = dgnDept.departemen.id;
    const divisi = divisiList.find((d) => d.departemen.some((x) => x.id === id));
    const dept = divisi?.departemen.find((x) => x.id === id);
    const namaDivisi = dgnDept.divisi?.nama ?? divisi?.nama;
    return {
      label: [namaDivisi, dgnDept.departemen.nama].filter(Boolean).join(" / "),
      projectIds: dept?.project_ids ?? [],
    };
  }
  const dgnDivisi = penempatan.find((p) => p.divisi);
  if (dgnDivisi?.divisi) {
    const divisi = divisiList.find((d) => d.id === dgnDivisi.divisi!.id);
    return {
      label: dgnDivisi.divisi.nama,
      projectIds: [...new Set((divisi?.departemen ?? []).flatMap((d) => d.project_ids))],
    };
  }
  return null;
}

/** Nama departemen per project, dari struktur organisasi, untuk mengelompokkan pemilih project. */
export function departemenPerProject(struktur: TStrukturOrganisasi | null | undefined): Map<string, string> {
  const peta = new Map<string, string>();
  for (const divisi of struktur?.divisi ?? [])
    for (const dept of divisi.departemen) for (const id of dept.project_ids) if (!peta.has(id)) peta.set(id, dept.nama);
  return peta;
}

/** Pesan galat dari respons API Space (`{error}`, `{detail}`, atau `{field: [pesan]}`), atau null. */
export function pesanGalatApi(galat: unknown): string | null {
  if (!galat || typeof galat !== "object") return typeof galat === "string" && galat ? galat : null;
  const data = galat as Record<string, unknown>;
  for (const kunci of ["error", "detail", "message"])
    if (typeof data[kunci] === "string" && data[kunci]) return data[kunci] as string;
  for (const nilai of Object.values(data)) {
    if (typeof nilai === "string" && nilai) return nilai;
    if (Array.isArray(nilai) && typeof nilai[0] === "string") return nilai[0];
  }
  return null;
}
