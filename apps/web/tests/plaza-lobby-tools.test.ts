/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: alat kerja Space di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Pemetaan data Space ke kontrak `HostLobbyTools` Plaza (lobby-tools-map.ts).
 */

import { describe, expect, it } from "vite-plus/test";
import type { TActivityEntityData, TNotification, TSticky } from "@plane/types";
import {
  departemenPerProject,
  emojiFolderWiki,
  folderWikiLobby,
  halamanTerakhirLobby,
  hitunganInboxLobby,
  hrefKabarLobby,
  isiFolderWikiLobby,
  isuLobby,
  isuPapanLobby,
  jejakFolderWiki,
  kabarLobby,
  lingkupDepartemen,
  paramInboxLobby,
  pengumumanLobby,
  pesanGalatApi,
  rilisLobby,
  stateLobby,
  stickyLobby,
  tautanLobby,
  teksKabarLobby,
  teksDariHtml,
  wikiCariLobby,
} from "@/components/plaza/lobby-tools-map";
import type { TMemberPlacement } from "@/services/member-profile.service";
import type { TStrukturOrganisasi } from "@/services/organisasi.service";
import type { TWikiDepartmentPage, TWikiFolder, TWikiMaterial, TWikiSearchResult } from "@/services/wiki.service";

const struktur: TStrukturOrganisasi = {
  aktif: true,
  divisi: [
    {
      id: "dv-log",
      kode: "LOG",
      nama: "Logistik",
      departemen: [
        { id: "dp-wh", kode: "WH", nama: "Gudang", project_ids: ["p-wh", "p-wh2"] },
        { id: "dp-tr", kode: "TR", nama: "Transport", project_ids: ["p-tr", "p-wh"] },
      ],
    },
  ],
};

describe("teksDariHtml", () => {
  it("membuang tag, memecah blok jadi baris, dan mengurai entitas", () => {
    expect(teksDariHtml("<p>Beli <b>flange</b> &amp; gasket</p><p></p><p>Besok&nbsp;pagi</p>")).toBe(
      "Beli flange & gasket\nBesok pagi"
    );
    expect(teksDariHtml(undefined)).toBe("");
  });
});

const sticky = (background_color: string | null) =>
  ({
    id: "s1",
    name: " Rapat ",
    description_html: "<p>Jam 9</p>",
    background_color,
    logo_props: undefined,
    sort_order: 1,
    workspace: "w",
  }) as TSticky;

describe("stickyLobby", () => {
  it("memetakan warna kunci ke hex dan mengosongkan warna tak dikenal", () => {
    expect(stickyLobby(sticky("orange"))).toEqual({ id: "s1", title: "Rapat", text: "Jam 9", color: "#ffe3cd" });
    expect(stickyLobby(sticky("neon")).color).toBeNull();
    expect(stickyLobby(sticky(null)).color).toBeNull();
  });
});

describe("tautanLobby", () => {
  it("judul buatan orang, lalu judul halaman, lalu nama host", () => {
    const base = { id: "l", url: "https://www.contoh.test/a", metadata: {} };
    expect(tautanLobby({ ...base, title: "Rota" }).title).toBe("Rota");
    expect(tautanLobby({ ...base, title: "", metadata: { title: "Halaman" } }).title).toBe("Halaman");
    expect(tautanLobby({ ...base, title: "" }).title).toBe("contoh.test");
    expect(tautanLobby({ ...base, url: "bukan url", title: "" }).title).toBe("bukan url");
  });
});

describe("pengumumanLobby", () => {
  it("terbaru dulu, melewati yang dihapus, pengirim sistem tanpa nama", () => {
    const pesan = [
      { id: "1", pengirim: "u1", isi: "**Lama**", created_at: "2026-12-01T00:00:00Z" },
      { id: "2", pengirim: "u2", isi: "Dihapus", created_at: "2026-12-02T00:00:00Z", dihapus: true },
      { id: "3", pengirim: null, isi: "Rilis 2.31", created_at: "2026-12-03T00:00:00Z" },
    ];
    const hasil = pengumumanLobby(pesan, {
      href: "/acme/pengumuman",
      nama: (id) => (id === "u1" ? "Ana" : null),
      teks: (isi) => isi.replace(/\*/g, ""),
    });
    expect(hasil.map((p) => [p.id, p.text, p.from])).toEqual([
      ["3", "Rilis 2.31", null],
      ["1", "Lama", "Ana"],
    ]);
    expect(hasil[0]!.href).toBe("/acme/pengumuman");
    expect(pengumumanLobby(pesan, { href: "", batas: 1, nama: () => null, teks: (x) => x })).toHaveLength(1);
  });
});

describe("isuLobby", () => {
  const isu = {
    id: "i1",
    sequence_id: 12,
    name: "Hitung ulang",
    project_id: "p-wh",
    priority: "high",
    target_date: "2026-12-24",
  };

  it("kunci, tautan browse, dan state dari store", () => {
    expect(
      isuLobby(isu, {
        slug: "acme",
        identifier: "WH",
        projectName: "Gudang",
        state: { name: "Dikerjakan", group: "started" },
      })
    ).toEqual({
      id: "i1",
      ref: "WH-12",
      name: "Hitung ulang",
      projectName: "Gudang",
      stateName: "Dikerjakan",
      stateGroup: "started",
      priority: "high",
      targetDate: "2026-12-24",
      href: "/acme/browse/WH-12/",
    });
  });

  it("tanpa identifier atau state yang dikenal tetap aman", () => {
    const hasil = isuLobby(
      { ...isu, priority: "aneh", target_date: null },
      {
        slug: "acme",
        identifier: null,
        projectName: null,
        state: { name: "X", group: "triage" },
      }
    );
    expect(hasil.ref).toBe("#12");
    expect(hasil.href).toBe("/acme/projects/p-wh/issues/i1");
    expect(hasil.stateGroup).toBeNull();
    expect(hasil.priority).toBeNull();
    expect(hasil.targetDate).toBeNull();
  });
});

describe("papan Work", () => {
  const isu = {
    id: "i1",
    sequence_id: 12,
    name: "Hitung ulang",
    project_id: "p-wh",
    priority: "medium",
    target_date: null,
    state_id: "s-doing",
    assignee_ids: ["u-ana", "u-hilang", "u-budi"],
  };
  const konteks = {
    slug: "acme",
    identifier: "WH",
    projectName: "Gudang",
    state: { name: "Dikerjakan", group: "started" },
    nama: (id: string) => ({ "u-ana": "Ana", "u-budi": "Budi" })[id] ?? null,
    bolehUbah: true,
  };

  it("kartu membawa project, state, assignee yang dikenal, dan hak ubah", () => {
    expect(isuPapanLobby(isu, konteks)).toMatchObject({
      ref: "WH-12",
      projectId: "p-wh",
      stateId: "s-doing",
      stateGroup: "started",
      assignees: [
        { id: "u-ana", name: "Ana" },
        { id: "u-budi", name: "Budi" },
      ],
      editable: true,
    });
  });

  it("tanpa project, state, atau assignee tetap aman, dan hak ubah diteruskan apa adanya", () => {
    const hasil = isuPapanLobby(
      { ...isu, project_id: null, state_id: undefined, assignee_ids: null },
      { ...konteks, bolehUbah: false }
    );
    expect(hasil.projectId).toBe("");
    expect(hasil.stateId).toBeNull();
    expect(hasil.assignees).toEqual([]);
    expect(hasil.editable).toBe(false);
  });

  it("state project jadi kolom: urutan dipertahankan, triage dilewati, warna kosong jadi null", () => {
    expect(
      stateLobby([
        { id: "s1", name: "Backlog", group: "backlog", color: "#a3a3a3" },
        { id: "s0", name: "Triage", group: "triage", color: "#000" },
        { id: "s2", name: "Dikerjakan", group: "started", color: "" },
        { id: "s3", name: "Selesai", group: "completed" },
      ])
    ).toEqual([
      { id: "s1", name: "Backlog", group: "backlog", color: "#a3a3a3" },
      { id: "s2", name: "Dikerjakan", group: "started", color: null },
      { id: "s3", name: "Selesai", group: "completed", color: null },
    ]);
  });
});

describe("wiki", () => {
  it("materi dulu dengan jejak foldernya; halaman yang tak bisa dibuka menuju Wiki", () => {
    const hasil = {
      materials: [
        {
          id: "m1",
          judul: "SOP Forklift",
          name: "sop.pdf",
          jejak: [
            { id: "f", nama: "Gudang" },
            { id: "g", nama: "SOP" },
          ],
        },
      ],
      pages: [
        { id: "h1", name: "Serah terima", project_id: "p-wh", departemen_nama: "Gudang", can_open_in_project: true },
        { id: "h2", name: "Privat", project_id: "p-wh", departemen_nama: "Gudang", can_open_in_project: false },
      ],
    } as unknown as TWikiSearchResult;
    expect(wikiCariLobby(hasil, "acme")).toEqual([
      { id: "m1", title: "SOP Forklift", trail: "Gudang / SOP", kind: "material", href: "/acme/wiki/materi/m1" },
      { id: "h1", title: "Serah terima", trail: "Gudang", kind: "page", href: "/acme/projects/p-wh/pages/h1" },
      { id: "h2", title: "Privat", trail: "Gudang", kind: "page", href: "/acme/wiki" },
    ]);
  });

  it("halaman terakhir hanya entitas halaman, dengan judul cadangan", () => {
    const kunjungan = [
      { id: "v1", entity_name: "issue", entity_identifier: "x", visited_at: "", entity_data: {} },
      {
        id: "v2",
        entity_name: "page",
        entity_identifier: "pg",
        visited_at: "",
        entity_data: { id: "pg", name: "", project_id: "p-wh", project_identifier: "WH" },
      },
    ] as unknown as TActivityEntityData[];
    expect(halamanTerakhirLobby(kunjungan, "acme", "Tanpa judul")).toEqual([
      { id: "pg", title: "Tanpa judul", trail: "WH", kind: "page", href: "/acme/projects/p-wh/pages/pg" },
    ]);
  });
});

const folder = (id: string, parent_id: string | null, nama: string, extra: Partial<TWikiFolder> = {}) =>
  ({
    id,
    parent_id,
    nama,
    logo_props: null,
    archived_at: null,
    jumlah_materi: 0,
    jumlah_halaman: 0,
    ...extra,
  }) as TWikiFolder;

const urai = (kode: string) => String.fromCodePoint(...kode.split("-").map(Number));

describe("perpustakaan wiki", () => {
  const pohon = [
    folder("f-gd", null, "Gudang", {
      departemen_id: "dp-wh",
      jumlah_materi: 2,
      jumlah_halaman: 1,
      logo_props: { in_use: "emoji", emoji: { value: "128230" } },
    }),
    folder("f-sop", "f-gd", "SOP", { logo_props: { in_use: "emoji", emoji: { value: "📘" } } }),
    folder("f-lama", null, "Arsip", { archived_at: "2026-01-01T00:00:00Z" }),
    folder("f-a", "f-b", "Putar A"),
    folder("f-b", "f-a", "Putar B"),
  ];

  it("emoji folder: kode desimal diurai, emoji dipakai apa adanya, ikon jadi null", () => {
    expect(emojiFolderWiki({ in_use: "emoji", emoji: { value: "128230" } }, urai)).toBe("📦");
    expect(emojiFolderWiki({ in_use: "emoji", emoji: { value: "📘" } }, urai)).toBe("📘");
    expect(emojiFolderWiki({ in_use: "icon", icon: { name: "book" } }, urai)).toBeNull();
    expect(emojiFolderWiki(null, urai)).toBeNull();
  });

  it("folder yang diarsipkan tidak ikut; jumlah = materi + halaman", () => {
    const hasil = folderWikiLobby(pohon, urai);
    expect(hasil.map((f) => f.id)).toEqual(["f-gd", "f-sop", "f-a", "f-b"]);
    expect(hasil[0]).toEqual({ id: "f-gd", parentId: null, name: "Gudang", emoji: "📦", count: 3 });
    expect(hasil[1]).toMatchObject({ parentId: "f-gd", emoji: "📘", count: 0 });
  });

  it("jejak folder dari puncak, aman dari induk yang berputar", () => {
    expect(jejakFolderWiki(pohon, "f-sop")).toBe("Gudang / SOP");
    expect(jejakFolderWiki(pohon, "f-a")).toBe("Putar B / Putar A");
    expect(jejakFolderWiki(pohon, "hilang")).toBeNull();
  });

  it("isi folder: halaman departemen dulu, lalu materi dengan jejak foldernya", () => {
    const materi = [{ id: "m1", judul: "", name: "rak.pdf" }] as TWikiMaterial[];
    const halaman = [
      { id: "h1", name: "Serah terima", project_id: "p-wh", departemen_nama: "Gudang", can_open_in_project: true },
    ] as TWikiDepartmentPage[];
    expect(isiFolderWikiLobby({ folderId: "f-sop", pohon, materi, halaman }, "acme")).toEqual([
      { id: "h1", title: "Serah terima", trail: "Gudang", kind: "page", href: "/acme/projects/p-wh/pages/h1" },
      { id: "m1", title: "rak.pdf", trail: "Gudang / SOP", kind: "material", href: "/acme/wiki/materi/m1" },
    ]);
  });
});

const tempat = (departemen: string | null, divisi: string | null): TMemberPlacement => ({
  tingkat: 10,
  departemen: departemen ? { id: departemen, kode: "", nama: departemen === "dp-wh" ? "Gudang" : "Transport" } : null,
  divisi: divisi ? { id: divisi, kode: "LOG", nama: "Logistik" } : null,
});

describe("lingkupDepartemen", () => {
  it("departemen orangnya menang, dengan label divisi / departemen", () => {
    expect(lingkupDepartemen([tempat(null, "dv-log"), tempat("dp-wh", "dv-log")], struktur)).toEqual({
      label: "Logistik / Gudang",
      projectIds: ["p-wh", "p-wh2"],
    });
  });

  it("tanpa departemen: seluruh project divisinya, tanpa duplikat", () => {
    expect(lingkupDepartemen([tempat(null, "dv-log")], struktur)).toEqual({
      label: "Logistik",
      projectIds: ["p-wh", "p-wh2", "p-tr"],
    });
  });

  it("belum ditempatkan: null", () => {
    expect(lingkupDepartemen([], struktur)).toBeNull();
  });

  it("nama departemen per project, yang pertama menang", () => {
    expect(Object.fromEntries(departemenPerProject(struktur))).toEqual({
      "p-wh": "Gudang",
      "p-wh2": "Gudang",
      "p-tr": "Transport",
    });
    expect(departemenPerProject(null).size).toBe(0);
  });
});

describe("pesanGalatApi", () => {
  it("membaca bentuk galat API Space", () => {
    expect(pesanGalatApi({ error: "Tidak boleh" })).toBe("Tidak boleh");
    expect(pesanGalatApi({ detail: "Forbidden" })).toBe("Forbidden");
    expect(pesanGalatApi({ name: ["Wajib diisi"] })).toBe("Wajib diisi");
    expect(pesanGalatApi(undefined)).toBeNull();
    expect(pesanGalatApi({})).toBeNull();
  });
});

const kabar = (ubah: Partial<TNotification> = {}, aktivitas: Record<string, unknown> = {}): TNotification =>
  ({
    id: "n-1",
    title: undefined,
    data: {
      issue: {
        id: "i-1",
        sequence_id: 12,
        identifier: "WH",
        name: "Ganti katup",
        state_name: "Todo",
        state_group: "unstarted",
      },
      issue_activity: {
        id: "a-1",
        actor: "u-2",
        field: "state",
        verb: "updated",
        new_value: "Done",
        old_value: "Todo",
        ...aktivitas,
      },
    },
    entity_name: "issue",
    triggered_by_details: { id: "u-2", display_name: "Ana", avatar_url: "/a.png" },
    read_at: undefined,
    snoozed_till: undefined,
    is_inbox_issue: false,
    is_mentioned_notification: false,
    project: "p-wh",
    created_at: "2026-01-02T03:04:05Z",
    ...ubah,
  }) as unknown as TNotification;

describe("paramInboxLobby", () => {
  it("selalu tanpa arsip dan tanpa yang ditunda, per filter", () => {
    expect(paramInboxLobby("all")).toMatchObject({ archived: false, snoozed: false, per_page: 50, cursor: "50:0:0" });
    expect(paramInboxLobby("all").read).toBeUndefined();
    expect(paramInboxLobby("unread").read).toBe(false);
    expect(paramInboxLobby("mentions").mentioned).toBe(true);
    expect(paramInboxLobby("assigned").type).toBe("assigned");
  });

  it("hitungan belum dibaca", () => {
    expect(hitunganInboxLobby({ total_unread_notifications_count: 5, mention_unread_notifications_count: 2 })).toEqual({
      unread: 5,
      mentions: 2,
    });
    expect(hitunganInboxLobby(undefined)).toEqual({ unread: 0, mentions: 0 });
  });
});

describe("kabarLobby", () => {
  const opsi = {
    slug: "acme",
    namaProject: (id: string) => (id === "p-wh" ? "Gudang" : null),
    avatar: (p: string) => `https://cdn.test${p}`,
  };

  it("satu notifikasi jadi baris inbox", () => {
    expect(kabarLobby(kabar(), opsi)).toEqual({
      id: "n-1",
      actor: { name: "Ana", avatar: "https://cdn.test/a.png" },
      text: "changed the state to Done",
      subject: "WH-12 Ganti katup",
      projectName: "Gudang",
      at: "2026-01-02T03:04:05Z",
      read: false,
      mention: false,
      snoozedUntil: null,
      href: "/acme/browse/WH-12/",
    });
  });

  it("dibaca, mention, ditunda, tanpa pemicu", () => {
    const baris = kabarLobby(
      kabar({
        read_at: "2026-01-03T00:00:00Z",
        is_mentioned_notification: true,
        snoozed_till: "2026-01-09T00:00:00Z",
        triggered_by_details: undefined,
      }),
      opsi
    )!;
    expect(baris).toMatchObject({ read: true, mention: true, snoozedUntil: "2026-01-09T00:00:00Z", actor: null });
  });

  it("baris tanpa id atau waktu dilewati", () => {
    expect(kabarLobby(kabar({ id: "" }), opsi)).toBeNull();
    expect(kabarLobby(kabar({ created_at: undefined }), opsi)).toBeNull();
  });
});

describe("teksKabarLobby", () => {
  it("komentar jadi teks polos tanpa tag", () => {
    expect(teksKabarLobby(kabar({}, { field: "comment", new_value: "<p>Sudah <b>dicek</b></p>" }))).toBe(
      "commented: Sudah dicek"
    );
    expect(teksKabarLobby(kabar({}, { field: "comment", new_value: "" }))).toBe("commented");
  });

  it("DM, tenggat, persetujuan, lintas divisi", () => {
    const dm = kabar({}, { field: "chat" });
    dm.data!.chat = { ruang_id: "r", pengirim_id: "u-2", jumlah: 3 };
    expect(teksKabarLobby(dm)).toBe("sent you 3 messages");
    expect(teksKabarLobby(kabar({}, { field: "deadline", new_value: "0" }))).toBe("Due today");
    expect(teksKabarLobby(kabar({}, { field: "deadline", new_value: "-2" }))).toBe("Due in 2 days");
    expect(teksKabarLobby(kabar({}, { field: "deadline", new_value: "1" }))).toBe("Overdue by 1 day");
    expect(teksKabarLobby(kabar({}, { field: "approval", verb: "approved" }))).toBe("approved your request");
    expect(teksKabarLobby(kabar({}, { field: "approval", verb: "submitted" }))).toBe("asked for your approval");
    expect(teksKabarLobby(kabar({}, { field: "cross_division" }))).toBe("sent a cross-division request");
  });

  it("tanpa data tidak melempar", () => {
    expect(teksKabarLobby({ data: undefined, title: undefined })).toBe("updated this");
    expect(teksKabarLobby({ data: undefined, title: "Judul" })).toBe("Judul");
  });
});

describe("hrefKabarLobby", () => {
  it("work item, DM, lintas divisi, dan intake", () => {
    expect(hrefKabarLobby(kabar(), "acme")).toBe("/acme/browse/WH-12/");
    const dm = kabar({}, { field: "chat" });
    dm.data!.chat = { ruang_id: "r", pengirim_id: "u-2", jumlah: 1 };
    expect(hrefKabarLobby(dm, "acme")).toBe("/acme/chat/?dengan=u-2");
    expect(hrefKabarLobby(kabar({}, { field: "cross_division" }), "acme")).toBe("/acme/tugas-lintas-divisi/");
    expect(hrefKabarLobby(kabar({ is_inbox_issue: true }), "acme")).toBe("/acme/notifications/");
  });
});

describe("rilisLobby", () => {
  it("maps release notes to lobby releases and keeps the newest-first order", () => {
    const hasil = rilisLobby([
      { id: "b", versi: "2.46.0", tanggal: "2026-12-24", entri: [{ type: "Added", text: "Satu" }] },
      { id: "a", versi: "2.45.0", tanggal: "", entri: [{ type: "Fixed", text: "Dua" }] },
    ]);
    expect(hasil).toEqual([
      { id: "b", version: "2.46.0", date: "2026-12-24", entries: [{ type: "Added", text: "Satu" }] },
      { id: "a", version: "2.45.0", date: "", entries: [{ type: "Fixed", text: "Dua" }] },
    ]);
    expect(rilisLobby([])).toEqual([]);
  });
});
