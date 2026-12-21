# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: URL fitur kustom
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

# Permintaan lintas divisi sengaja diimpor LANGSUNG dari modulnya, bukan lewat
# barrel `plane.app.views`. Barrel itu berkas upstream; satu baris impor di
# sana adalah divergensi yang harus dibayar di setiap upstream sync, dan modul
# ini sudah terdaftar di `urls/__init__.py` lewat `paradise_urls`.
from plane.app.views.issue.cross_division import (
    DivisiTujuanEndpoint,
    PermintaanLintasDivisiEndpoint,
    RingkasanLintasDivisiEndpoint,
)
from plane.app.views.penempatan_saya import PenempatanSayaEndpoint
from plane.app.views.workspace.boleh_buat_project import BolehBuatProjectEndpoint
from plane.app.views.workspace.izin_saya import IzinSayaEndpoint
from plane.app.views.workspace.laporan_progres import (
    LaporanProgresDetailEndpoint,
    LaporanProgresEndpoint,
    LaporanProgresXlsxEndpoint,
)
from plane.app.views.workspace.perhatian import PerhatianEndpoint
from plane.app.views.workspace.persetujuan import AntreanPersetujuanWorkspaceEndpoint
from plane.app.views.chat_kelola import ChatKelolaRuangEndpoint, ChatKeluarkanAnggotaEndpoint
from plane.app.views.chat_kartu import ChatPanggilanLogEndpoint
from plane.app.views.chat_penulis import ChatPenulisKanalEndpoint
from plane.app.views.chat import (
    ChatRuangBacaEndpoint,
    ChatRuangDmEndpoint,
    ChatRuangSematanEndpoint,
    ChatSematanEndpoint,
)
from plane.app.views.changelog import ChangelogEndpoint
from plane.app.views.chat_rujukan import ChatRujukanEndpoint, ChatRujukanInfoEndpoint
from plane.app.views.issue.persetujuan import PenggunaBisaDitugaskanEndpoint, PersetujuanPenugasanEndpoint
from plane.app.views.wiki import (
    WikiAkarEndpoint,
    WikiFolderArsipEndpoint,
    WikiFolderEditorEndpoint,
    WikiFolderEditorListEndpoint,
    WikiFolderEndpoint,
    WikiFolderListEndpoint,
    WikiFolderPulihkanEndpoint,
)
from plane.app.views.wiki_berkas import (
    WikiBerkasEndpoint,
    WikiCariEndpoint,
    WikiMateriEndpoint,
    WikiMateriFolderEndpoint,
    WikiMateriPulihkanEndpoint,
    WikiMateriTerunggahEndpoint,
    WikiPratinjauEndpoint,
    WikiSampahEndpoint,
)
from plane.app.views.wiki_halaman import WikiHalamanEndpoint, WikiHalamanFolderEndpoint
from plane.app.views.workspace.organisasi import StrukturOrganisasiEndpoint
from plane.app.views.workspace.quick_link_bersama import QuickLinkBersamaEndpoint
from plane.app.views.workspace.profil_anggota import ProfilAnggotaEndpoint
from plane.app.views.workspace.pratinjau_tautan import PratinjauTautanEndpoint
from plane.app.views import (
    ProjectTrashEndpoint,
    ChatAnggotaEndpoint,
    ChatCariEndpoint,
    ChatConversationsEndpoint,
    ChatGabungEndpoint,
    ChatIceEndpoint,
    ChatPanggilanTokenEndpoint,
    ChatRuangEndpoint,
    ChatRuangThreadEndpoint,
    ChatLampiranEndpoint,
    ChatPesanEndpoint,
    ChatReaksiEndpoint,
    ChatThreadEndpoint,
    ChatUnreadEndpoint,
    CompletedReportEndpoint,
    DivisionDashboardEndpoint,
    KinerjaEndpoint,
    KinerjaLingkupEndpoint,
    WorkLogExportEndpoint,
    GoogleCalendarCallbackEndpoint,
    GoogleCalendarConnectEndpoint,
    GoogleCalendarStatusEndpoint,
    InitiativeViewSet,
    PageCanEditEndpoint,
)

urlpatterns = [
    # Google Calendar. Callback-nya SENGAJA di bawah /api/, bukan /auth/:
    # /auth/ dimiliki berkas URL upstream, dan menyisipkan satu baris di sana
    # menambah permukaan konflik tiap kali upstream sync dijalankan.
    #
    # ⚠️ Nilai persis di bawah ini harus didaftarkan sebagai Authorized redirect
    # URI di Google Cloud Console. Beda satu garis miring pun ditolak dengan
    # `redirect_uri_mismatch`, dan pesannya tidak menyebut bagian mana yang beda:
    #   https://<host>/api/google-calendar/callback/
    path(
        "google-calendar/connect/",
        GoogleCalendarConnectEndpoint.as_view(),
        name="google-calendar-connect",
    ),
    path(
        "google-calendar/callback/",
        GoogleCalendarCallbackEndpoint.as_view(),
        name="google-calendar-callback",
    ),
    path(
        "google-calendar/",
        GoogleCalendarStatusEndpoint.as_view(),
        name="google-calendar-status",
    ),
    path(
        "workspaces/<str:slug>/initiatives/",
        InitiativeViewSet.as_view({"get": "list", "post": "create"}),
        name="initiatives",
    ),
    path(
        "workspaces/<str:slug>/initiatives/<uuid:pk>/",
        InitiativeViewSet.as_view({"get": "retrieve", "patch": "partial_update", "delete": "destroy"}),
        name="initiatives",
    ),
    path(
        "workspaces/<str:slug>/initiatives/<uuid:pk>/projects/",
        InitiativeViewSet.as_view({"post": "link_project"}),
        name="initiative-projects",
    ),
    path(
        "workspaces/<str:slug>/initiatives/<uuid:pk>/projects/<uuid:project_id>/",
        InitiativeViewSet.as_view({"delete": "unlink_project"}),
        name="initiative-projects",
    ),
    path(
        "workspaces/<str:slug>/changelog/",
        ChangelogEndpoint.as_view(),
        name="changelog",
    ),
    path(
        "workspaces/<str:slug>/chat/",
        ChatConversationsEndpoint.as_view(),
        name="chat-conversations",
    ),
    # Sebelum pola <uuid:user_id> supaya niatnya terbaca. Tidak akan bentrok
    # walau dibalik: "belum-dibaca" bukan UUID yang sah.
    path(
        "workspaces/<str:slug>/chat/belum-dibaca/",
        ChatUnreadEndpoint.as_view(),
        name="chat-unread",
    ),
    path(
        "workspaces/<str:slug>/chat/lampiran/<uuid:asset_id>/",
        ChatLampiranEndpoint.as_view(),
        name="chat-lampiran",
    ),
    path(
        "workspaces/<str:slug>/chat/cari/",
        ChatCariEndpoint.as_view(),
        name="chat-cari",
    ),
    # Operasi pada satu pesan. Ditaruh sebelum pola <uuid:user_id> supaya
    # "pesan" tidak pernah ditafsirkan sebagai id lawan bicara.
    path(
        "workspaces/<str:slug>/chat/pesan/<uuid:pesan_id>/",
        ChatPesanEndpoint.as_view(),
        name="chat-pesan",
    ),
    path(
        "workspaces/<str:slug>/chat/pesan/<uuid:pesan_id>/reaksi/",
        ChatReaksiEndpoint.as_view(),
        name="chat-reaksi",
    ),
    path(
        "workspaces/<str:slug>/chat/pesan/<uuid:pesan_id>/sematkan/",
        ChatSematanEndpoint.as_view(),
        name="chat-sematkan",
    ),
    # Kanal. Ditaruh sebelum pola <uuid:user_id> mengikuti alasan yang sama
    # dengan "pesan" dan "belum-dibaca" di atas: "ruang" bukan UUID yang sah,
    # jadi tidak akan bentrok, tapi urutannya membuat niatnya terbaca.
    path(
        "workspaces/<str:slug>/chat/ice/",
        ChatIceEndpoint.as_view(),
        name="chat-ice",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/",
        ChatRuangEndpoint.as_view(),
        name="chat-ruang",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/",
        ChatRuangThreadEndpoint.as_view(),
        name="chat-ruang-isi",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/baca/",
        ChatRuangBacaEndpoint.as_view(),
        name="chat-ruang-baca",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/panggilan/",
        ChatPanggilanTokenEndpoint.as_view(),
        name="chat-panggilan-token",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/gabung/",
        ChatGabungEndpoint.as_view(),
        name="chat-ruang-gabung",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/anggota/",
        ChatAnggotaEndpoint.as_view(),
        name="chat-ruang-anggota",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/anggota/<uuid:user_id>/",
        ChatKeluarkanAnggotaEndpoint.as_view(),
        name="chat-ruang-keluarkan",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/panggilan-log/",
        ChatPanggilanLogEndpoint.as_view(),
        name="chat-ruang-panggilan-log",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/sematan/",
        ChatRuangSematanEndpoint.as_view(),
        name="chat-ruang-sematan",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/kelola/",
        ChatKelolaRuangEndpoint.as_view(),
        name="chat-ruang-kelola",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/penulis/",
        ChatPenulisKanalEndpoint.as_view(),
        name="chat-ruang-penulis",
    ),
    path(
        "workspaces/<str:slug>/chat/ruang/<uuid:ruang_id>/penulis/<uuid:penulis_id>/",
        ChatPenulisKanalEndpoint.as_view(),
        name="chat-ruang-penulis-cabut",
    ),
    # KEP-91: saran dan keterangan rujukan #kanal / #work item, dipakai juga
    # oleh editor deskripsi dan komentar.
    path(
        "workspaces/<str:slug>/chat/rujukan/",
        ChatRujukanEndpoint.as_view(),
        name="chat-rujukan",
    ),
    path(
        "workspaces/<str:slug>/chat/rujukan/info/",
        ChatRujukanInfoEndpoint.as_view(),
        name="chat-rujukan-info",
    ),
    path(
        "workspaces/<str:slug>/chat/<uuid:user_id>/",
        ChatThreadEndpoint.as_view(),
        name="chat-thread",
    ),
    # Telepon meja lobby Plaza: id ruang DM tanpa membuka (dan menandai) thread-nya.
    path(
        "workspaces/<str:slug>/chat/<uuid:user_id>/ruang/",
        ChatRuangDmEndpoint.as_view(),
        name="chat-ruang-dm",
    ),
    path(
        "workspaces/<str:slug>/paradise/attention/",
        PerhatianEndpoint.as_view(),
        name="perhatian",
    ),
    # Semua yang menunggu keputusan saya di seluruh departemen (keputusan user 2026-11-20).
    path(
        "workspaces/<str:slug>/persetujuan/",
        AntreanPersetujuanWorkspaceEndpoint.as_view(),
        name="persetujuan-workspace",
    ),
    path(
        "workspaces/<str:slug>/divisi-dashboard/",
        DivisionDashboardEndpoint.as_view(),
        name="divisi-dashboard",
    ),
    path(
        "workspaces/<str:slug>/divisi-dashboard/laporan/",
        CompletedReportEndpoint.as_view(),
        name="divisi-dashboard-laporan",
    ),
    path("workspaces/<str:slug>/kinerja/", KinerjaEndpoint.as_view(), name="kinerja"),
    path("workspaces/<str:slug>/kinerja/lingkup/", KinerjaLingkupEndpoint.as_view(), name="kinerja-lingkup"),
    path("workspaces/<str:slug>/laporan-progres/", LaporanProgresEndpoint.as_view(), name="laporan-progres"),
    path(
        "workspaces/<str:slug>/laporan-progres/<uuid:pk>/",
        LaporanProgresDetailEndpoint.as_view(),
        name="laporan-progres-detail",
    ),
    path(
        "workspaces/<str:slug>/laporan-progres/<uuid:pk>/xlsx/",
        LaporanProgresXlsxEndpoint.as_view(),
        name="laporan-progres-xlsx",
    ),
    # Permintaan tugas lintas divisi. "tujuan" dan "ringkasan" ditaruh sebelum
    # "permintaan" (yang tidak punya segmen variabel) supaya niatnya terbaca;
    # tidak akan bentrok karena ketiganya literal.
    # Pengelompokan sidebar divisi -> departemen (KEP-29).
    path(
        "workspaces/<str:slug>/struktur-organisasi/",
        StrukturOrganisasiEndpoint.as_view(),
        name="struktur-organisasi",
    ),
    # Quick link bersama dari admin, untuk semua orang atau divisi/departemen (KEP-82).
    path(
        "workspaces/<str:slug>/quick-links/shared/",
        QuickLinkBersamaEndpoint.as_view(),
        name="quick-link-bersama",
    ),
    path(
        "workspaces/<str:slug>/quick-links/shared/<uuid:pk>/",
        QuickLinkBersamaEndpoint.as_view(),
        name="quick-link-bersama-detail",
    ),
    # Kartu profil anggota (direktori karyawan workspace).
    path(
        "workspaces/<str:slug>/member-profile/<uuid:user_id>/",
        ProfilAnggotaEndpoint.as_view(),
        name="member-profile",
    ),
    path(
        "workspaces/<str:slug>/cross-division/tujuan/",
        DivisiTujuanEndpoint.as_view(),
        name="cross-division-tujuan",
    ),
    path(
        "workspaces/<str:slug>/cross-division/ringkasan/",
        RingkasanLintasDivisiEndpoint.as_view(),
        name="cross-division-ringkasan",
    ),
    path(
        "workspaces/<str:slug>/cross-division/permintaan/",
        PermintaanLintasDivisiEndpoint.as_view(),
        name="cross-division-permintaan",
    ),
    path(
        "workspaces/<str:slug>/penempatan-saya/",
        PenempatanSayaEndpoint.as_view(),
        name="penempatan-saya",
    ),
    # KEP-85: izin ubah/arsip/hapus per sumber, untuk menyembunyikan aksi di tampilan.
    path(
        "workspaces/<str:slug>/izin-saya/",
        IzinSayaEndpoint.as_view(),
        name="izin-saya",
    ),
    path(
        "workspaces/<str:slug>/boleh-buat-project/",
        BolehBuatProjectEndpoint.as_view(),
        name="boleh-buat-project",
    ),
    # Antrean persetujuan penugasan. Baris menunggu tugasnya TETAP muncul (keputusan user
    # 2026-10-15), jadi endpoint ini yang menjadi indikatornya. Literal
    # "bisa-ditugaskan" didaftarkan SEBELUM pola <uuid:pk> supaya tidak
    # ditafsirkan sebagai id permintaan.
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/persetujuan-penugasan/bisa-ditugaskan/",
        PenggunaBisaDitugaskanEndpoint.as_view(),
        name="bisa-ditugaskan",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/persetujuan-penugasan/",
        PersetujuanPenugasanEndpoint.as_view(),
        name="persetujuan-penugasan",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/persetujuan-penugasan/<uuid:pk>/",
        PersetujuanPenugasanEndpoint.as_view(),
        name="persetujuan-penugasan-item",
    ),
    path(
        "workspaces/<str:slug>/worklogs/export/",
        WorkLogExportEndpoint.as_view(),
        name="worklogs-export",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/pages/<uuid:page_id>/can-edit/",
        PageCanEditEndpoint.as_view(),
        name="page-can-edit",
    ),
    path(
        "workspaces/<str:slug>/wiki/",
        WikiAkarEndpoint.as_view(),
        name="wiki-akar",
    ),
    path(
        "workspaces/<str:slug>/wiki/folders/",
        WikiFolderListEndpoint.as_view(),
        name="wiki-folders",
    ),
    path(
        "workspaces/<str:slug>/wiki/folders/<uuid:folder_id>/",
        WikiFolderEndpoint.as_view(),
        name="wiki-folder",
    ),
    path(
        "workspaces/<str:slug>/wiki/folders/<uuid:folder_id>/editors/",
        WikiFolderEditorListEndpoint.as_view(),
        name="wiki-folder-editors",
    ),
    path(
        "workspaces/<str:slug>/wiki/folders/<uuid:folder_id>/editors/<uuid:user_id>/",
        WikiFolderEditorEndpoint.as_view(),
        name="wiki-folder-editor",
    ),
    path(
        "workspaces/<str:slug>/wiki/folders/<uuid:folder_id>/archive/",
        WikiFolderArsipEndpoint.as_view(),
        name="wiki-folder-archive",
    ),
    path(
        "workspaces/<str:slug>/wiki/folders/<uuid:folder_id>/materials/",
        WikiMateriFolderEndpoint.as_view(),
        name="wiki-folder-materials",
    ),
    path(
        "workspaces/<str:slug>/wiki/materials/<uuid:materi_id>/",
        WikiMateriEndpoint.as_view(),
        name="wiki-material",
    ),
    path(
        "workspaces/<str:slug>/wiki/materials/<uuid:materi_id>/uploaded/",
        WikiMateriTerunggahEndpoint.as_view(),
        name="wiki-material-uploaded",
    ),
    path(
        "workspaces/<str:slug>/wiki/materials/<uuid:materi_id>/preview/",
        WikiPratinjauEndpoint.as_view(),
        name="wiki-material-preview",
    ),
    path(
        "workspaces/<str:slug>/wiki/files/<uuid:asset_id>/",
        WikiBerkasEndpoint.as_view(),
        name="wiki-file",
    ),
    path(
        "workspaces/<str:slug>/wiki/search/",
        WikiCariEndpoint.as_view(),
        name="wiki-search",
    ),
    path(
        "workspaces/<str:slug>/wiki/trash/",
        WikiSampahEndpoint.as_view(),
        name="wiki-trash",
    ),
    path(
        "workspaces/<str:slug>/wiki/trash/folders/<uuid:folder_id>/restore/",
        WikiFolderPulihkanEndpoint.as_view(),
        name="wiki-trash-folder-restore",
    ),
    path(
        "workspaces/<str:slug>/wiki/trash/materials/<uuid:materi_id>/restore/",
        WikiMateriPulihkanEndpoint.as_view(),
        name="wiki-trash-material-restore",
    ),
    path(
        "workspaces/<str:slug>/wiki/folders/<uuid:folder_id>/pages/",
        WikiHalamanFolderEndpoint.as_view(),
        name="wiki-folder-pages",
    ),
    path(
        "workspaces/<str:slug>/wiki/pages/<uuid:page_id>/",
        WikiHalamanEndpoint.as_view(),
        name="wiki-page",
    ),
    path(
        "workspaces/<str:slug>/link-preview/",
        PratinjauTautanEndpoint.as_view(),
        name="link-preview",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/trash/",
        ProjectTrashEndpoint.as_view(),
        name="project-trash",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/trash/<str:trash_type>/<uuid:pk>/",
        ProjectTrashEndpoint.as_view(),
        name="project-trash-item",
    ),
]
