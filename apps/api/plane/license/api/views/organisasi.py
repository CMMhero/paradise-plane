# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: struktur organisasi di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Struktur divisi -> departemen -> project dari God Mode (KEP-29, KEP-32).

    GET    /api/instances/organisasi/                         pohon lengkap
    POST   /api/instances/organisasi/cabang/                  {kode, nama}
    PATCH  /api/instances/organisasi/cabang/<id>/             {kode?, nama?}
    DELETE /api/instances/organisasi/cabang/<id>/
    POST   /api/instances/organisasi/divisi/                  {kode, nama, cabang_id?}
    PATCH  /api/instances/organisasi/divisi/<id>/             {kode?, nama?, cabang_id?}
    DELETE /api/instances/organisasi/divisi/<id>/
    POST   /api/instances/organisasi/departemen/              {divisi_id, kode, nama}
    PATCH  /api/instances/organisasi/departemen/<id>/         {divisi_id?, kode?, nama?, project_ids?}
    DELETE /api/instances/organisasi/departemen/<id>/

Cabang (P29): divisi tanpa `cabang_id` = kantor pusat. `cabang_id: null` di PATCH
divisi memindahkannya ke kantor pusat. Hapus cabang DITOLAK selama masih ada
divisi atau Direktur Cabang di dalamnya: pindahkan dulu, dengan alasan yang sama
dengan hapus divisi di bawah.

Penempatan orang (departemen / divisi manager / cabang) ditulis lewat
`POST /api/instances/hierarki/`, di baris jenjangnya, bukan di sini.
Himpunan departemen seseorang (supervisor boleh banyak) juga lewat sana
(`departemen_ids` = pengganti penuh; `departemen_id` tunggal ditolak kalau
orangnya sudah multi-departemen).

KEP-32: satu departemen tepat satu project. Membuat departemen langsung membuat
atau mengadopsi project-nya (identifier = kode tanpa strip, mis. FIN-FIN ->
FINFIN); menaruh project kedua DITOLAK (400, plus constraint database 0146).
Hapus departemen yang projectnya masih punya tugas DITOLAK (409); project kosong
ikut diarsipkan.

Hapus DITOLAK selama masih ada orangnya (utama maupun tambahan). Kaskade diam-diam
akan mencabut akses puluhan orang dari satu klik.
"""

# Python imports
import re

# Django imports
from django.db import transaction
from django.db.models import Q

# Third Party imports
from rest_framework.response import Response

# Module imports
from plane.db.jangkauan import sinkronkan_workspace, tunda_sinkron
from plane.db.models import (
    DOMAIN_AKUN_TERHAPUS,
    Cabang,
    Departemen,
    DepartemenProject,
    Divisi,
    Issue,
    JabatanOrganisasi,
    Project,
    ProjectMember,
    TINGKAT_MANAGER,
    TINGKAT_MEMBER,
    TINGKAT_NAMA,
    menjangkau_seluruh_organisasi,
    User,
    Workspace,
)
from plane.db.penempatan import penempatan_sekarang, setel_penempatan
from plane.utils.emoji_organisasi import logo_props_emoji, pilih_emoji
from plane.utils.intake_bawaan import ensure_default_intake
from plane.utils.kanal_organisasi import sinkronkan_kanal_organisasi
from plane.license.api.views.base import BaseAPIView
from plane.utils.sinkron_departemen import nama_project_terpakai
from plane.utils.wiki_access import WIKI_IDENTIFIER

# Sama dengan batas Project.identifier (12): kode departemen jadi identifier project-nya.
BATAS_KODE = 12
# Project.network: 0 = Secret (privat), 2 = Public.
PROJECT_PRIVAT = 0
POLA_KODE = re.compile(r"^[A-Z0-9-]+$")


def _workspace_utama():
    return Workspace.objects.filter(deleted_at__isnull=True).order_by("created_at").first()


def _sinkron_wiki(workspace, actor):
    """Turunan departemen mengikuti Divisi dan Departemen.

    Nama project mengikuti nama departemennya (2026-11-12), lalu folder Wiki
    (nama, induk, dan ikon project; KEP-94). Urutannya penting: ikon dan nama
    folder dibaca dari keadaan yang sudah disamakan.

    Gagalnya sinkron tidak boleh menggagalkan tulis organisasi yang
    sudah committed: struktur orang lebih penting daripada folder. Galatnya
    dicatat lewat log, dan turunannya bisa dikejar manual/sync berikutnya.
    """
    try:
        from plane.utils.sinkron_departemen import samakan_project_departemen  # noqa: PLC0415
        from plane.utils.wiki_mandiri import pastikan_folder_unit  # noqa: PLC0415

        _, bentrok = samakan_project_departemen(workspace.id)
        if bentrok:
            import logging  # noqa: PLC0415

            logging.getLogger("plane.api").warning("Nama project tidak bisa disamakan dengan departemen: %s", bentrok)
        pastikan_folder_unit(workspace.id)
    except Exception as exc:  # noqa: BLE001 -- lihat docstring kenapa ditelan
        from plane.utils.exception_logger import log_exception  # noqa: PLC0415

        log_exception(exc)


def _kode_nama(data, wajib):
    """(kode, nama, galat). Kode dinormalkan ke huruf besar tanpa spasi tepi."""
    kode = (data.get("kode") or "").strip().upper() if "kode" in data or wajib else None
    nama = (data.get("nama") or "").strip() if "nama" in data or wajib else None
    if kode is not None and not kode:
        return None, None, "Code is required."
    if kode is not None and len(kode) > BATAS_KODE:
        return None, None, f"Code can be at most {BATAS_KODE} characters."
    if kode is not None and not POLA_KODE.match(kode):
        return None, None, "Code may only contain letters, numbers and the - character."
    if nama is not None and not nama:
        return None, None, "Name is required."
    return kode, nama, None


BATAS_EMOJI = 16


def _emoji_dari(data):
    """(emoji, galat). Kosong/tak dikirim = minta dipilihkan otomatis."""
    emoji = (data.get("emoji") or "").strip()
    if len(emoji) > BATAS_EMOJI:
        return None, f"Emoji can be at most {BATAS_EMOJI} characters."
    return emoji, None


def _identifier_dari_kode(kode):
    """Identifier project dari kode departemen (KEP-32).

    Identifier project melarang `-` (dan sederet karakter lain), jadi strip
    penghubung dibuang: `FIN-FIN` -> `FINFIN`. Maksimal 12 karakter mengikuti
    kolom `Project.identifier`; kode yang lebih panjang wajib dipadatkan manual.
    Kembalikan (identifier, galat).
    """
    ident = (kode or "").replace("-", "").replace(" ", "").upper()
    if not ident:
        return None, f"Department code {kode} must contain at least one letter or number."
    if len(ident) > BATAS_IDENTIFIER:
        return None, f"Department code {kode} is too long (max {BATAS_IDENTIFIER} characters without dashes)."
    if re.match(Project.FORBIDDEN_IDENTIFIER_CHARS_PATTERN, ident):
        return None, f"Department code {kode} contains characters that are not allowed."
    return ident, None


BATAS_IDENTIFIER = 12


def _identifier_bebas(workspace, dasar):
    """Identifier `dasar` + angka pertama yang belum dipakai project mana pun
    (termasuk yang diarsipkan/dihapus), dipotong agar muat 12 karakter."""
    from plane.db.models import ProjectIdentifier  # noqa: PLC0415

    terpakai = set(Project.all_objects.filter(workspace=workspace).values_list("identifier", flat=True))
    terpakai |= set(ProjectIdentifier.objects.filter(workspace=workspace).values_list("name", flat=True))
    for angka in range(2, 1000):
        akhiran = str(angka)
        calon = dasar[: BATAS_IDENTIFIER - len(akhiran)] + akhiran
        if calon not in terpakai:
            return calon
    raise ValueError(f"No free project identifier left for {dasar}. Use another department code.")


def lengkapi_project_departemen(workspace, actor):
    """KEP-32: tiap departemen tepat satu project. Departemen yang kehilangan
    project-nya (project dipindah ke departemen lain, atau data sebelum KEP-32)
    dibuatkan/diadopsikan satu. Kembalikan daftar project yang ditambahkan."""
    tanpa_project = Departemen.objects.filter(workspace=workspace).exclude(
        pk__in=DepartemenProject.objects.filter(workspace=workspace).values("departemen_id")
    )
    return [_adopsi_atau_buat_project(dep, actor, workspace) for dep in tanpa_project.order_by("kode")]


def _petakan(dep, project):
    """Jadikan `project` milik departemen `dep`. Setiap departemen punya wadah Intake."""
    DepartemenProject.objects.create(workspace_id=dep.workspace_id, departemen=dep, project=project)
    ensure_default_intake(project)


def _beri_logo_emoji(dep, project):
    """Project adopsi yang belum punya logo dapat emoji departemen; logo yang ada tidak disentuh."""
    if not project.logo_props:
        Project.objects.filter(pk=project.pk, logo_props={}).update(logo_props=logo_props_emoji(dep.nama, dep.kode))


def _adopsi_atau_buat_project(dep, actor, workspace):
    """Pastikan departemen baru punya tepat satu project (KEP-32: project ikut departemen).

    Kalau project ber-identifier sama sudah ada dan belum berdepartemen -> dipetakan
    (adopsi, bukan digandakan). Kalau belum ada -> dibuat lewat serializer yang sama
    dengan flow "project baru" di UI (validasi + state bawaan sama), pembuatnya jadi
    admin, lalu dipetakan. Melempar ValueError berisi pesan siap tampil kalau gagal;
    pemanggil membungkus semuanya dalam satu transaksi dengan pembuatan departemennya.
    """
    from plane.app.permissions import ROLE  # noqa: PLC0415
    from plane.app.serializers import ProjectSerializer  # noqa: PLC0415
    from plane.db.membership import jadikan_anggota_project  # noqa: PLC0415
    from plane.db.models import DEFAULT_STATES, State  # noqa: PLC0415

    ident, galat = _identifier_dari_kode(dep.kode)
    if galat:
        raise ValueError(galat)

    semua = list(Project.all_objects.filter(workspace=workspace, identifier=ident))
    aktif = next((p for p in semua if p.deleted_at is None and p.archived_at is None), None)
    if aktif is not None and not DepartemenProject.objects.filter(project=aktif).exists():
        _petakan(dep, aktif)
        _beri_logo_emoji(dep, aktif)
        jadikan_anggota_project(aktif.pk, actor.id, ROLE.ADMIN.value, workspace_id=workspace.id)
        return aktif

    # Identifier dipakai project lain (milik departemen lain, diarsipkan, atau
    # dihapus): departemen tetap dapat project baru dengan akhiran angka,
    # mis. SMQA -> SMQA2. Project arsip tidak diadopsi diam-diam -- pemetaannya
    # akan menempati slot 1:1 departemen padahal projectnya tidak hidup.
    if semua:
        ident = _identifier_bebas(workspace, ident)

    ser = ProjectSerializer(
        data={
            "name": dep.nama,
            "identifier": ident,
            "description": f"Ruang kerja {dep.kode} {dep.nama} (dibuat otomatis dari departemen).",
            "created_by": str(actor.id),
            # Departemen baru SELALU privat (keputusan user 2026-11-17). Dikirim
            # eksplisit, bukan lewat bawaan God Mode: bawaan yang dulu tersimpan
            # "Public" mengalahkan bawaan pabrik, dan itu yang membuat departemen
            # baru terbuka untuk semua anggota workspace tanpa ada yang memilihnya.
            "network": PROJECT_PRIVAT,
            "logo_props": logo_props_emoji(dep.nama, dep.kode),
        },
        context={"workspace_id": str(workspace.id)},
    )
    if not ser.is_valid():
        raise ValueError(f"Could not create the project for {dep.kode}: {dict(ser.errors)}.")
    project = ser.save()
    Project.objects.filter(pk=project.pk).update(created_by=actor)
    jadikan_anggota_project(project.pk, actor.id, ROLE.ADMIN.value, workspace_id=workspace.id)
    State.objects.bulk_create(
        [
            State(
                name=state["name"],
                color=state["color"],
                project=project,
                sequence=state["sequence"],
                workspace=workspace,
                group=state["group"],
                default=state.get("default", False),
                created_by=actor,
            )
            for state in DEFAULT_STATES
        ]
    )
    _petakan(dep, project)
    return project


def pohon_organisasi(workspace):
    """Pohon divisi -> departemen -> project + project yang belum punya departemen."""
    projects = {
        p.id: p for p in Project.objects.filter(workspace=workspace, deleted_at__isnull=True).only("id", "identifier", "name")  # noqa: E501
    }
    peta = {}
    for dep_id, pid in DepartemenProject.objects.filter(workspace=workspace).values_list("departemen_id", "project_id"):
        if pid in projects:
            peta.setdefault(dep_id, []).append(projects[pid])
    # Orang per departemen (staf/supervisor), manager per divisi, dan direktur per
    # cabang, satu query.
    orang_dep, manager_div, direktur_cab = {}, {}, {}
    # Akun terhapus tidak pernah ditampilkan (KEP-50): daftar member God Mode juga
    # menyembunyikannya, jadi barisnya tidak akan bisa dicabut dari sini.
    for j in JabatanOrganisasi.objects.filter(workspace=workspace).filter(
        Q(departemen__isnull=False) | Q(divisi__isnull=False) | Q(cabang__isnull=False)
    ).exclude(member__email__endswith=f"@{DOMAIN_AKUN_TERHAPUS}").select_related("member"):
        baris = {
            "id": str(j.member_id),
            "nama": j.member.display_name or j.member.email,
            "email": j.member.email,
            "tingkat": j.tingkat,
            "tingkat_nama": TINGKAT_NAMA.get(j.tingkat),
        }
        # Tempat yang BERLAKU menurut jenjang (lihat `project_penempatan`, KEP-76):
        # departemen berlaku untuk semua jenjang, divisi hanya untuk manager.
        # Direktur dan sekretaris menjangkau semuanya, jadi tidak didaftar di satu tempat.
        if menjangkau_seluruh_organisasi(j.tingkat):
            continue
        if j.cabang_id:
            direktur_cab.setdefault(j.cabang_id, []).append(baris)
        elif j.divisi_id and j.tingkat >= TINGKAT_MANAGER:
            manager_div.setdefault(j.divisi_id, []).append(baris)
        elif j.departemen_id:
            orang_dep.setdefault(j.departemen_id, []).append(baris)

    # Multi-departemen (2026-10-23): supervisor yang ditempatkan di dua departemen
    # punya satu baris jabatan per departemen, jadi loop `orang_dep` di atas sudah
    # menampilkannya di tiap departemennya -- tanpa konsep "tambahan" lagi.

    def _project(p):
        return {"id": str(p.id), "identifier": p.identifier, "name": p.name}

    departemen_per_divisi = {}
    for d in Departemen.objects.filter(workspace=workspace).order_by("nama"):
        departemen_per_divisi.setdefault(d.divisi_id, []).append(
            {
                "id": str(d.id),
                "kode": d.kode,
                "nama": d.nama,
                "jumlah_orang": len(orang_dep.get(d.id, [])),
                "anggota": sorted(orang_dep.get(d.id, []), key=lambda b: (-b["tingkat"], b["nama"].lower())),
                "projects": [_project(p) for p in sorted(peta.get(d.id, []), key=lambda p: p.name)],
            }
        )
    berdepartemen = {p.id for daftar in peta.values() for p in daftar}
    return {
        "cabang": [
            {
                "id": str(c.id),
                "kode": c.kode,
                "nama": c.nama,
                "direktur": sorted(direktur_cab.get(c.id, []), key=lambda b: b["nama"].lower()),
            }
            for c in Cabang.objects.filter(workspace=workspace).order_by("nama")
        ],
        "divisi": [
            {
                "id": str(v.id),
                "kode": v.kode,
                "nama": v.nama,
                "emoji": v.emoji,
                "cabang_id": str(v.cabang_id) if v.cabang_id else None,
                "manager": sorted(manager_div.get(v.id, []), key=lambda b: b["nama"].lower()),
                "departemen": departemen_per_divisi.get(v.id, []),
            }
            for v in Divisi.objects.filter(workspace=workspace).order_by("nama")
        ],
        "tanpa_departemen": [
            _project(p)
            for p in sorted(projects.values(), key=lambda p: p.name)
            # Wiki itu pustaka, bukan project kerja: tak perlu ditempatkan di departemen.
            if p.id not in berdepartemen and p.identifier != WIKI_IDENTIFIER
        ],
    }


class InstanceOrganisasiEndpoint(BaseAPIView):
    def get(self, request):
        workspace = _workspace_utama()
        if workspace is None:
            return Response({"error": "Workspace not found."}, status=404)
        return Response(pohon_organisasi(workspace))


class InstanceCabangEndpoint(BaseAPIView):
    def post(self, request):
        workspace = _workspace_utama()
        if workspace is None:
            return Response({"error": "Workspace not found."}, status=404)
        kode, nama, galat = _kode_nama(request.data, wajib=True)
        if galat:
            return Response({"error": galat}, status=400)
        if Cabang.objects.filter(workspace=workspace, kode=kode).exists():
            return Response({"error": f"Branch code {kode} is already in use."}, status=400)
        Cabang.objects.create(workspace=workspace, kode=kode, nama=nama)
        return Response(pohon_organisasi(workspace), status=201)

    def patch(self, request, pk):
        cabang = Cabang.objects.filter(pk=pk).first()
        if cabang is None:
            return Response({"error": "Branch not found."}, status=404)
        kode, nama, galat = _kode_nama(request.data, wajib=False)
        if galat:
            return Response({"error": galat}, status=400)
        if kode and Cabang.objects.filter(workspace_id=cabang.workspace_id, kode=kode).exclude(pk=pk).exists():
            return Response({"error": f"Branch code {kode} is already in use."}, status=400)
        cabang.kode = kode or cabang.kode
        cabang.nama = nama or cabang.nama
        cabang.save(update_fields=["kode", "nama", "updated_at"])
        sinkronkan_kanal_organisasi(cabang.workspace_id)
        return Response(pohon_organisasi(cabang.workspace))

    def delete(self, request, pk):
        cabang = Cabang.objects.filter(pk=pk).first()
        if cabang is None:
            return Response({"error": "Branch not found."}, status=404)
        if Divisi.objects.filter(cabang=cabang).exists():
            return Response({"error": "Move its divisions to head office or another branch first."}, status=409)
        if JabatanOrganisasi.objects.filter(cabang=cabang).exists():
            return Response({"error": "A Branch Manager is still placed in this branch."}, status=409)
        workspace = cabang.workspace
        cabang.delete()
        sinkronkan_kanal_organisasi(workspace.id)
        return Response(pohon_organisasi(workspace))


def _cabang_dari(workspace_id, data):
    """(cabang|None, galat|None) dari `cabang_id` badan permintaan. null/kosong = kantor pusat."""
    cabang_id = data.get("cabang_id")
    if not cabang_id:
        return None, None
    cabang = Cabang.objects.filter(workspace_id=workspace_id, pk=cabang_id).first()
    return cabang, None if cabang else "Branch not found."


class InstanceDivisiEndpoint(BaseAPIView):
    def post(self, request):
        workspace = _workspace_utama()
        if workspace is None:
            return Response({"error": "Workspace not found."}, status=404)
        kode, nama, galat = _kode_nama(request.data, wajib=True)
        if galat:
            return Response({"error": galat}, status=400)
        if Divisi.objects.filter(workspace=workspace, kode=kode).exists():
            return Response({"error": f"Division code {kode} is already in use."}, status=400)
        cabang, galat = _cabang_dari(workspace.id, request.data)
        if galat:
            return Response({"error": galat}, status=400)
        emoji, galat = _emoji_dari(request.data)
        if galat:
            return Response({"error": galat}, status=400)
        Divisi.objects.create(
            workspace=workspace, kode=kode, nama=nama, cabang=cabang, emoji=emoji or pilih_emoji(nama, kode)
        )
        _sinkron_wiki(workspace, request.user)
        return Response(pohon_organisasi(workspace), status=201)

    def patch(self, request, pk):
        divisi = Divisi.objects.filter(pk=pk).first()
        if divisi is None:
            return Response({"error": "Division not found."}, status=404)
        kode, nama, galat = _kode_nama(request.data, wajib=False)
        if galat:
            return Response({"error": galat}, status=400)
        if kode and Divisi.objects.filter(workspace_id=divisi.workspace_id, kode=kode).exclude(pk=pk).exists():
            return Response({"error": f"Division code {kode} is already in use."}, status=400)
        if "cabang_id" in request.data:
            cabang, galat = _cabang_dari(divisi.workspace_id, request.data)
            if galat:
                return Response({"error": galat}, status=400)
            divisi.cabang = cabang
        if "emoji" in request.data:
            emoji, galat = _emoji_dari(request.data)
            if galat:
                return Response({"error": galat}, status=400)
            divisi.emoji = emoji or pilih_emoji(nama or divisi.nama, kode or divisi.kode)
        divisi.kode = kode or divisi.kode
        divisi.nama = nama or divisi.nama
        # Signal `Divisi` menyinkronkan ulang workspace: direktur cabang lama
        # kehilangan, yang baru mendapat project divisi ini.
        divisi.save(update_fields=["kode", "nama", "emoji", "cabang", "updated_at"])
        _sinkron_wiki(divisi.workspace, request.user)
        return Response(pohon_organisasi(divisi.workspace))

    def delete(self, request, pk):
        divisi = Divisi.objects.filter(pk=pk).first()
        if divisi is None:
            return Response({"error": "Division not found."}, status=404)
        if Departemen.objects.filter(divisi=divisi).exists():
            return Response({"error": "Move or delete its departments first."}, status=409)
        if JabatanOrganisasi.objects.filter(divisi=divisi).exists():
            return Response({"error": "Managers are still placed in this division."}, status=409)
        workspace = divisi.workspace
        divisi.delete()
        return Response(pohon_organisasi(workspace))


class InstanceDepartemenEndpoint(BaseAPIView):
    def post(self, request):
        workspace = _workspace_utama()
        if workspace is None:
            return Response({"error": "Workspace not found."}, status=404)
        divisi = Divisi.objects.filter(workspace=workspace, pk=request.data.get("divisi_id")).first()
        if divisi is None:
            return Response({"error": "Division not found."}, status=400)
        kode, nama, galat = _kode_nama(request.data, wajib=True)
        if galat:
            return Response({"error": galat}, status=400)
        if Departemen.objects.filter(workspace=workspace, kode=kode).exists():
            return Response({"error": f"Department code {kode} is already in use."}, status=400)
        # KEP-32: project mengikuti departemen. Pembuatan + pemetaan project-nya satu
        # transaksi dengan departemennya: gagal di project = tidak ada yang tertulis.
        try:
            with transaction.atomic(), tunda_sinkron():
                dep = Departemen.objects.create(workspace=workspace, divisi=divisi, kode=kode, nama=nama)
                _adopsi_atau_buat_project(dep, request.user, workspace)
        except ValueError as e:
            return Response({"error": str(e)}, status=400)
        sinkronkan_workspace(workspace.id)
        _sinkron_wiki(workspace, request.user)
        return Response(pohon_organisasi(workspace), status=201)

    def patch(self, request, pk):
        dep = Departemen.objects.filter(pk=pk).first()
        if dep is None:
            return Response({"error": "Department not found."}, status=404)
        kode, nama, galat = _kode_nama(request.data, wajib=False)
        if galat:
            return Response({"error": galat}, status=400)
        if kode and Departemen.objects.filter(workspace_id=dep.workspace_id, kode=kode).exclude(pk=pk).exists():
            return Response({"error": f"Department code {kode} is already in use."}, status=400)

        divisi = None
        if "divisi_id" in request.data:
            divisi = Divisi.objects.filter(workspace_id=dep.workspace_id, pk=request.data.get("divisi_id")).first()
            if divisi is None:
                return Response({"error": "Division not found."}, status=400)

        # Nama project ikut nama departemen, dan nama project unik per workspace.
        if nama and nama != dep.nama:
            milik_sendiri = DepartemenProject.objects.filter(departemen=dep).values_list("project_id", flat=True)
            bentrok = nama_project_terpakai(dep.workspace_id, nama, kecuali_project_ids=milik_sendiri)
            if bentrok is not None:
                return Response(
                    {
                        "error": f"A project named {nama} already exists ({bentrok.identifier}). "
                        "Rename or archive it first, or pick another department name."
                    },
                    status=400,
                )

        project_ids = None
        if "project_ids" in request.data:
            diminta = request.data.get("project_ids")
            if not isinstance(diminta, list):
                return Response({"error": "project_ids must be a list of project ids."}, status=400)
            if len(diminta) != 1:
                # KEP-32: satu departemen tepat satu project. Project lama yang
                # digabung (payung) diarsipkan dulu lewat skrip D4/pengaturan
                # project, bukan ditumpuk di sini.
                return Response(
                    {"error": "Each department has exactly one project. Archive the unused project first."},
                    status=400,
                )
            sah = {
                str(pid)
                for pid in Project.objects.filter(workspace_id=dep.workspace_id, deleted_at__isnull=True).values_list(
                    "id", flat=True
                )
            }
            asing = [str(pid) for pid in diminta if str(pid) not in sah]
            if asing:
                return Response({"error": f"Unknown projects: {', '.join(asing)}."}, status=400)
            arsip = [
                str(p.identifier)
                for p in Project.objects.filter(workspace_id=dep.workspace_id, pk__in=diminta)
                if p.archived_at is not None
            ]
            if arsip:
                return Response(
                    {"error": f"Archived projects cannot be mapped ({', '.join(arsip)}). Unarchive them first."},
                    status=400,
                )
            project_ids = {str(pid) for pid in diminta}

        # Satu sinkron di akhir, bukan satu per baris pemetaan.
        with transaction.atomic(), tunda_sinkron():
            dep.kode = kode or dep.kode
            dep.nama = nama or dep.nama
            if divisi is not None:
                dep.divisi = divisi
            dep.save(update_fields=["kode", "nama", "divisi", "updated_at"])
            if project_ids is not None:
                _ganti_project(dep, project_ids)
                # Departemen asal project yang dipindah ke sini langsung dapat
                # project pengganti: tidak ada departemen tanpa project.
                try:
                    lengkapi_project_departemen(dep.workspace, request.user)
                except ValueError as e:
                    transaction.set_rollback(True)
                    return Response({"error": str(e)}, status=400)
        sinkronkan_workspace(dep.workspace_id)
        _sinkron_wiki(dep.workspace, request.user)
        return Response(pohon_organisasi(dep.workspace))

    def delete(self, request, pk):
        dep = Departemen.objects.filter(pk=pk).first()
        if dep is None:
            return Response({"error": "Department not found."}, status=404)
        if JabatanOrganisasi.objects.filter(departemen=dep).exists():
            return Response({"error": "People are still placed in this department."}, status=409)
        # KEP-32: hapus departemen ikut mengarsipkan project-nya yang kosong —
        # project tanpa tugas tidak ada yang kehilangan apa-apa. Project yang masih
        # punya tugas TETAP ditolak: isinya harus dipindahkan manual dulu.
        from django.utils import timezone  # noqa: PLC0415

        for baris in DepartemenProject.objects.filter(departemen=dep).select_related("project"):
            terbuka = Issue.objects.filter(
                project=baris.project, deleted_at__isnull=True, archived_at__isnull=True
            ).count()
            if terbuka:
                return Response(
                    {
                        "error": f"Project {baris.project.identifier} still has {terbuka} work items. "
                        "Move them before deleting this department."
                    },
                    status=409,
                )
        workspace = dep.workspace
        with transaction.atomic(), tunda_sinkron():
            for baris in DepartemenProject.objects.filter(departemen=dep):
                Project.objects.filter(pk=baris.project_id, archived_at__isnull=True).update(
                    archived_at=timezone.now()
                )
                baris.delete(soft=False)
            dep.delete()
        sinkronkan_workspace(workspace.id)
        _sinkron_wiki(workspace, request.user)
        return Response(pohon_organisasi(workspace))


def _ganti_project(dep, project_ids):
    """Jadikan `project_ids` tepat project milik departemen ini.

    Project yang sebelumnya milik departemen LAIN dipindah ke sini (satu project
    tepat satu departemen). Project yang dikeluarkan jadi tanpa departemen.
    """
    sekarang = {str(pid) for pid in DepartemenProject.objects.filter(departemen=dep).values_list("project_id", flat=True)}  # noqa: E501
    for baris in DepartemenProject.objects.filter(departemen=dep):
        if str(baris.project_id) not in project_ids:
            baris.delete(soft=False)
    for pid in project_ids - sekarang:
        # Hard delete baris lama project ini (di departemen lain): pemetaan tidak
        # butuh riwayat sendiri, jejaknya sudah ada di auditlog.
        DepartemenProject.all_objects.filter(project_id=pid).delete()  # manager biasa = hard delete
        _petakan(dep, Project.objects.get(pk=pid))


class InstanceDepartemenDariProjectEndpoint(BaseAPIView):
    """Jadikan project lama (bekas "divisi = project") sebuah departemen, sekaligus orangnya.

        GET  ?project_id=<uuid>   anggota aktif project itu + jenjang & penempatan sekarang
        POST {project_id, divisi_id, kode?, nama?, member_ids: [...]}

    Satu transaksi: buat departemen, petakan project, tempatkan orang yang dipilih,
    dan tandai keanggotaan lama mereka di project itu sebagai akses hierarki. Tanpa
    tanda itu keanggotaan lama tetap "eksplisit" dan TIDAK ikut dicabut saat orangnya
    pindah departemen nanti (KEP-29, catatan migrasi).

    Manager & direktur dilewati: jangkauan mereka bukan departemen. Orang yang
    jenjangnya belum diisi ditempatkan sebagai staf, sama dengan editor Member.
    """

    def get(self, request):
        workspace = _workspace_utama()
        project = Project.objects.filter(workspace=workspace, pk=request.query_params.get("project_id")).first()
        if project is None:
            return Response({"error": "Project not found."}, status=404)
        jabatan = {
            j.member_id: j
            for j in JabatanOrganisasi.objects.filter(workspace=workspace).select_related("departemen", "divisi")
        }
        hasil = []
        for pm in (
            ProjectMember.objects.filter(project=project, is_active=True, member__is_active=True)
            .select_related("member")
            .order_by("member__display_name")
        ):
            j = jabatan.get(pm.member_id)
            hasil.append(
                {
                    "id": str(pm.member_id),
                    "nama": pm.member.display_name or pm.member.email,
                    "email": pm.member.email,
                    "tingkat": j.tingkat if j else None,
                    "tingkat_nama": TINGKAT_NAMA.get(j.tingkat) if j else None,
                    "departemen": f"{j.departemen.kode} {j.departemen.nama}" if j and j.departemen else None,
                    # Manager/direktur tidak ditempatkan di departemen; UI menampilkannya tak tercentang.
                    "bisa_ditempatkan": j is None or j.tingkat < TINGKAT_MANAGER,
                }
            )
        return Response(
            {"project": {"id": str(project.id), "identifier": project.identifier, "name": project.name}, "anggota": hasil}  # noqa: E501
        )

    def post(self, request):
        workspace = _workspace_utama()
        if workspace is None:
            return Response({"error": "Workspace not found."}, status=404)
        project = Project.objects.filter(
            workspace=workspace, pk=request.data.get("project_id"), deleted_at__isnull=True
        ).first()
        if project is None:
            return Response({"error": "Project not found."}, status=400)
        if project.archived_at is not None:
            return Response({"error": "An archived project cannot become a department. Unarchive it first."}, status=400)  # noqa: E501
        if DepartemenProject.objects.filter(project=project).exists():
            return Response({"error": f"{project.identifier} already has a department."}, status=400)
        divisi = Divisi.objects.filter(workspace=workspace, pk=request.data.get("divisi_id")).first()
        if divisi is None:
            return Response({"error": "Division not found."}, status=400)

        data = {"kode": request.data.get("kode") or project.identifier, "nama": request.data.get("nama") or project.name}  # noqa: E501
        kode, nama, galat = _kode_nama(data, wajib=True)
        if galat:
            return Response({"error": galat}, status=400)
        if Departemen.objects.filter(workspace=workspace, kode=kode).exists():
            return Response({"error": f"Department code {kode} is already in use."}, status=400)
        if nama != project.name and nama_project_terpakai(workspace.id, nama, kecuali_project_ids=[project.id]):
            return Response({"error": f"A project named {nama} already exists. Pick another name."}, status=400)

        diminta = request.data.get("member_ids") or []
        if not isinstance(diminta, list):
            return Response({"error": "member_ids must be a list of ids."}, status=400)
        anggota_project = {
            str(uid)
            for uid in ProjectMember.objects.filter(project=project, is_active=True).values_list("member_id", flat=True)
        }
        asing = [str(u) for u in diminta if str(u) not in anggota_project]
        if asing:
            # Gagal-tertutup: impor ini hanya untuk orang yang MEMANG sudah di project itu.
            return Response({"error": f"Not active members of {project.identifier}: {', '.join(asing)}."}, status=400)

        from plane.db.jangkauan import tandai_otomatis  # noqa: PLC0415

        ditempatkan, dilewati = [], []
        with transaction.atomic(), tunda_sinkron():
            dep = Departemen.objects.create(workspace=workspace, divisi=divisi, kode=kode, nama=nama)
            _petakan(dep, project)
            pengguna = {str(u.id): u for u in User.objects.filter(id__in=list(diminta))}
            for uid in {str(u) for u in diminta}:
                tingkat, deps, divs = penempatan_sekarang(workspace.id, uid)
                if tingkat is not None and tingkat >= TINGKAT_MANAGER:
                    dilewati.append(uid)
                    continue
                # KEP-76: departemen baru DITAMBAHKAN, penempatan lama tetap.
                setel_penempatan(
                    workspace,
                    pengguna[uid],
                    tingkat if tingkat is not None else TINGKAT_MEMBER,
                    deps | {str(dep.id)},
                    divs,
                    sumber="impor-project",
                )
                tandai_otomatis(workspace.id, project.id, uid)
                ditempatkan.append(uid)
        sinkronkan_workspace(workspace.id)
        _sinkron_wiki(workspace, request.user)
        return Response(
            {"pohon": pohon_organisasi(workspace), "ditempatkan": len(ditempatkan), "dilewati": len(dilewati)},
            status=201,
        )
