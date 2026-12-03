# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Laporan progres: pilih orang dan rentang, Claude mengelompokkan pekerjaannya.

Siapa yang boleh dilaporkan = siapa yang KPI pribadinya boleh dibuka pemanggil
(`lingkup_untuk` + `sasaran_dari`, sama dengan halaman KPI). Laporan milik
pembuatnya saja: id laporan orang lain = 404.
"""

# Python imports
import re
from datetime import date
from urllib.parse import quote
from uuid import UUID

# Django imports
from django.db import IntegrityError, transaction
from django.http import HttpResponse

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import WorkspaceEntityPermission
from plane.app.views.base import BaseAPIView
from plane.bgtasks.laporan_progres_task import buat_laporan_progres
from plane.db.models import LaporanProgres, STATUS_LAPORAN_ANTRE, STATUS_LAPORAN_SELESAI, User, Workspace
from plane.utils.claude import konfigurasi_claude
from plane.utils.email_merek import bahasa_penerima
from plane.utils.ekspor_tugas import TIPE_XLSX
from plane.utils.kinerja import LINGKUP_ORANG, LingkupDitolak, PermintaanSalah, lingkup_untuk, sasaran_dari
from plane.utils.laporan_progres import RENTANG_MAKS_HARI, laporan_json
from plane.utils.laporan_progres_xlsx import susun_xlsx

_KARAKTER_NAMA_BERKAS = re.compile(r"[^\w .,()&-]+")
_BUKAN_ASCII = re.compile(r"[^\x20-\x7e]+")


def _tanggal(teks, nama):
    if not teks:
        raise PermintaanSalah(f"{nama} is required (YYYY-MM-DD).")
    try:
        return date.fromisoformat(str(teks))
    except ValueError as galat:
        raise PermintaanSalah("Dates must be YYYY-MM-DD.") from galat


def _permintaan(user, workspace, data):
    """(member, mulai, sampai) yang sudah lolos validasi dan pemeriksaan wewenang."""
    mulai, sampai = _tanggal(data.get("start"), "start"), _tanggal(data.get("end"), "end")
    if sampai < mulai:
        raise PermintaanSalah("end must be on or after start.")
    if (sampai - mulai).days + 1 > RENTANG_MAKS_HARI:
        raise PermintaanSalah(f"The range may span at most {RENTANG_MAKS_HARI} days.")
    try:
        member_id = str(UUID(str(data.get("member") or "")))
    except ValueError as galat:
        raise PermintaanSalah("member must be a user id.") from galat
    sasaran = sasaran_dari(lingkup_untuk(user, workspace.id), user, LINGKUP_ORANG, member_id)
    member = user if sasaran.id == str(user.id) else User.objects.get(id=sasaran.id)
    return member, mulai, sampai


def _milik_pemanggil(request, slug):
    return LaporanProgres.objects.select_related("member", "member__avatar_asset").filter(
        workspace__slug=slug, dibuat_oleh=request.user
    )


def _salah(galat):
    if isinstance(galat, LingkupDitolak):
        return Response({"error": "This person is outside your reach."}, status=status.HTTP_403_FORBIDDEN)
    return Response({"error": str(galat)}, status=status.HTTP_400_BAD_REQUEST)


class LaporanProgresEndpoint(BaseAPIView):
    permission_classes = [WorkspaceEntityPermission]

    def get(self, request, slug):
        workspace = Workspace.objects.get(slug=slug)
        try:
            member, mulai, sampai = _permintaan(request.user, workspace, request.query_params)
        except (PermintaanSalah, LingkupDitolak) as galat:
            return _salah(galat)
        laporan = _milik_pemanggil(request, slug).filter(member=member, mulai=mulai, sampai=sampai).first()
        return Response(laporan_json(laporan) if laporan else None, status=status.HTTP_200_OK)

    def post(self, request, slug):
        if konfigurasi_claude() is None:
            return Response(
                {
                    "error": "Claude is not configured. Ask a Super Admin to add the API key in God Mode.",
                    "code": "llm_not_configured",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        workspace = Workspace.objects.get(slug=slug)
        try:
            member, mulai, sampai = _permintaan(request.user, workspace, request.data)
        except (PermintaanSalah, LingkupDitolak) as galat:
            return _salah(galat)

        kunci = {
            "workspace": workspace,
            "dibuat_oleh": request.user,
            "member": member,
            "mulai": mulai,
            "sampai": sampai,
        }
        with transaction.atomic():
            laporan = _milik_pemanggil(request, slug).select_for_update(of=("self",)).filter(**kunci).first()
            if laporan is None:
                try:
                    with transaction.atomic():
                        laporan = LaporanProgres.objects.create(**kunci, bahasa=bahasa_penerima(request.user))
                except IntegrityError:
                    # POST kembar: yang lain baru saja membuatnya dan masih antre.
                    laporan = _milik_pemanggil(request, slug).select_for_update(of=("self",)).get(**kunci)
                    return Response(laporan_json(laporan), status=status.HTTP_202_ACCEPTED)
            elif laporan.berjalan and not laporan.basi():
                return Response(laporan_json(laporan), status=status.HTTP_202_ACCEPTED)
            else:
                laporan.percobaan += 1
                laporan.status = STATUS_LAPORAN_ANTRE
                laporan.bahasa = bahasa_penerima(request.user)
                laporan.galat = None
                laporan.model = None
                laporan.hasil = {}
                laporan.jumlah_item = 0
                laporan.dimulai_pada = None
                laporan.selesai_pada = None
                laporan.save()
            laporan_id, percobaan = str(laporan.id), laporan.percobaan
            transaction.on_commit(lambda: buat_laporan_progres.delay(laporan_id, percobaan))
        return Response(laporan_json(laporan), status=status.HTTP_202_ACCEPTED)


class LaporanProgresDetailEndpoint(BaseAPIView):
    permission_classes = [WorkspaceEntityPermission]

    def get(self, request, slug, pk):
        laporan = _milik_pemanggil(request, slug).filter(pk=pk).first()
        if laporan is None:
            return Response({"error": "Report not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(laporan_json(laporan), status=status.HTTP_200_OK)


class LaporanProgresXlsxEndpoint(BaseAPIView):
    permission_classes = [WorkspaceEntityPermission]

    def get(self, request, slug, pk):
        laporan = _milik_pemanggil(request, slug).filter(pk=pk).first()
        if laporan is None:
            return Response({"error": "Report not found."}, status=status.HTTP_404_NOT_FOUND)
        if laporan.status != STATUS_LAPORAN_SELESAI:
            return Response({"error": "The report is not ready yet."}, status=status.HTTP_409_CONFLICT)
        nama = _KARAKTER_NAMA_BERKAS.sub("", laporan.member.display_name or laporan.member.email).strip()[:60]
        berkas = f"Progress Update {laporan.mulai.isoformat()} - {laporan.sampai.isoformat()} {nama}".strip()
        respons = HttpResponse(susun_xlsx(laporan.hasil.get("groups", []), laporan.bahasa), content_type=TIPE_XLSX)
        respons["Content-Disposition"] = (
            f"attachment; filename=\"{_BUKAN_ASCII.sub('', berkas)}.xlsx\"; filename*=UTF-8''{quote(berkas)}.xlsx"
        )
        respons["Cache-Control"] = "no-store"
        return respons
