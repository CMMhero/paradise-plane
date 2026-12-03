# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: God Mode > Apps (SSO aplikasi internal)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""/api/instances/apps/: aplikasi internal yang login lewat akun Space.

- GET/POST apps/ : daftar dan daftarkan aplikasi. POST mengembalikan
  `client_secret` SEKALI; sesudah itu tidak pernah lagi.
- GET/PATCH apps/<id>/ : lihat dan ubah (nama, slug, base URL, URI, aktif).
- POST apps/<id>/secret/ : rahasia baru, juga hanya sekali tampil.
- GET/POST apps/<id>/access/ dan PATCH/DELETE apps/<id>/access/<akses_id>/ :
  pengecualian per orang (admin / member / none). Tanpa baris, orang itu ikut
  `default_role` aplikasi. POST = buat atau ubah; DELETE = kembali ke bawaan.

Setiap perubahan meninggalkan satu entri di Logs > Audit log (`catat_godmode`).
"""

from auditlog.models import LogEntry
from django.core.exceptions import ValidationError
from django.db.models import Case, IntegerField, Value, When
from django.urls import reverse
from rest_framework import status
from rest_framework.response import Response

from plane.authentication.oidc import registri
from plane.authentication.oidc.akses import cabut_token
from plane.db.models import AksesAplikasi, AplikasiInternal, Departemen, PeranAplikasi, User
from plane.license.api.views.base import BaseAPIView
from plane.license.api.views.member import _workspace_utama
from plane.license.audit_godmode import catat_godmode
from plane.utils.hierarki import semua_departemen_ids


def _galat(err: ValidationError) -> Response:
    return Response({"error": " ".join(err.messages)}, status=status.HTTP_400_BAD_REQUEST)


def _app_json(a: AplikasiInternal) -> dict:
    data = registri.data_dari(a)
    peran = list(a.akses.values_list("peran", flat=True))
    return {
        "id": str(a.id),
        "slug": a.slug,
        "name": a.nama,
        "description": a.deskripsi,
        "logo_url": reverse("oauth2_provider:logo", kwargs={"slug": a.slug}),
        "base_url": a.base_url,
        "redirect_uris": list(data.redirect_uris),
        "post_logout_redirect_uris": list(data.post_logout_redirect_uris),
        "is_active": a.aktif,
        "client_id": a.application.client_id,
        "default_role": a.peran_bawaan,
        "admin_count": peran.count(PeranAplikasi.ADMIN),
        "override_count": len(peran),
        "created_at": a.created_at,
        "updated_at": a.updated_at,
    }


def _ringkas(data: registri.DataAplikasi) -> dict:
    return {
        "slug": data.slug,
        "name": data.nama,
        "description": data.deskripsi,
        "base_url": data.base_url,
        "redirect_uris": list(data.redirect_uris),
        "post_logout_redirect_uris": list(data.post_logout_redirect_uris),
        "is_active": data.aktif,
        "default_role": data.peran_bawaan,
    }


def _departemen(user_ids) -> dict:
    """user_id -> nama departemen (gabungan), kosong kalau belum ditempatkan."""
    ws = _workspace_utama()
    if ws is None:
        return {}
    per_user = {uid: semua_departemen_ids(uid, ws.id) for uid in user_ids}
    nama = dict(
        Departemen.objects.filter(id__in={d for ids in per_user.values() for d in ids}).values_list("id", "nama")
    )
    return {uid: ", ".join(sorted(nama[d] for d in ids if d in nama)) for uid, ids in per_user.items()}


def _akses_json(row: AksesAplikasi, departemen: dict) -> dict:
    u = row.user
    return {
        "id": str(row.id),
        "role": row.peran,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        "user": {
            "id": str(u.id),
            "email": u.email,
            "display_name": u.display_name,
            "full_name": u.full_name,
            "avatar_url": u.avatar_url or None,
            "department": departemen.get(u.id, ""),
            "is_active": u.is_active,
        },
    }


def _ambil_app(pk):
    return AplikasiInternal.objects.select_related("application").filter(pk=pk).first()


def _tidak_ada() -> Response:
    return Response({"error": "App not found."}, status=status.HTTP_404_NOT_FOUND)


class InstanceAppsEndpoint(BaseAPIView):
    def get(self, request, pk=None):
        if pk is not None:
            a = _ambil_app(pk)
            return Response(_app_json(a)) if a else _tidak_ada()
        qs = AplikasiInternal.objects.select_related("application")
        return Response([_app_json(a) for a in qs])

    def post(self, request):
        try:
            data = registri.baca_data(request.data)
            a, rahasia = registri.daftarkan(data, oleh=request.user)
        except ValidationError as err:
            return _galat(err)
        catat_godmode(
            request,
            kind="internal_app",
            label=f"App: {a.nama}",
            action=LogEntry.Action.CREATE,
            changes={k: [None, v] for k, v in _ringkas(data).items()},
            object_pk=str(a.id),
            detail=f"Registered app {a.slug}",
            extra={"slug": a.slug},
        )
        return Response({**_app_json(a), "client_secret": rahasia}, status=status.HTTP_201_CREATED)

    def patch(self, request, pk):
        a = _ambil_app(pk)
        if a is None:
            return _tidak_ada()
        lama = registri.data_dari(a)
        try:
            baru = registri.baca_data(request.data, lama=lama)
            registri.ubah(a, baru, oleh=request.user)
        except ValidationError as err:
            return _galat(err)
        sebelum, sesudah = _ringkas(lama), _ringkas(baru)
        berubah = {k: [sebelum[k], sesudah[k]] for k in sesudah if sebelum[k] != sesudah[k]}
        if berubah:
            catat_godmode(
                request,
                kind="internal_app",
                label=f"App: {a.nama}",
                changes=berubah,
                object_pk=str(a.id),
                detail=f"Changed app {a.slug}: {', '.join(berubah)}",
                extra={"slug": a.slug},
            )
        return Response(_app_json(a))


class InstanceAppSecretEndpoint(BaseAPIView):
    def post(self, request, pk):
        a = _ambil_app(pk)
        if a is None:
            return _tidak_ada()
        rahasia = registri.ganti_rahasia(a)
        catat_godmode(
            request,
            kind="internal_app",
            label=f"App: {a.nama}",
            changes={"client_secret": ["(old)", "(regenerated)"]},
            object_pk=str(a.id),
            detail=f"Regenerated the client secret of {a.slug}",
            extra={"slug": a.slug},
        )
        return Response({"client_secret": rahasia})


URUTAN_PERAN = Case(
    When(peran=PeranAplikasi.ADMIN, then=Value(0)),
    When(peran=PeranAplikasi.NONE, then=Value(1)),
    default=Value(2),
    output_field=IntegerField(),
)


def _peran(nilai):
    return nilai if nilai in PeranAplikasi.values else None


def _salah_peran() -> Response:
    return Response({"error": "Role must be admin, member or none."}, status=status.HTTP_400_BAD_REQUEST)


def _bisa_masuk(peran: str | None, a: AplikasiInternal) -> bool:
    return (peran or a.peran_bawaan) != PeranAplikasi.NONE


def _catat(request, a, user, row_id, lama, baru, aksi):
    ket = {None: "default"}
    catat_godmode(
        request,
        kind="app_access",
        label=f"App access: {a.nama} / {user.email}",
        action=aksi,
        changes={"role": [lama, baru]},
        object_pk=str(row_id),
        detail=f"{user.email} on {a.slug}: {ket.get(lama, lama)} -> {ket.get(baru, baru)}",
        extra={"slug": a.slug, "user_id": str(user.id)},
    )


def _setel(request, a: AplikasiInternal, user, peran: str) -> tuple[AksesAplikasi, bool]:
    """Buat atau ubah pengecualian satu orang; diaudit; token dicabut kalau aksesnya hilang."""
    row = AksesAplikasi.objects.filter(user=user, aplikasi=a).first()
    lama = row.peran if row else None
    if row is None:
        row = AksesAplikasi.objects.create(user=user, aplikasi=a, peran=peran, created_by=request.user)
        _catat(request, a, user, row.id, None, peran, LogEntry.Action.CREATE)
    elif lama != peran:
        row.peran, row.updated_by = peran, request.user
        row.save()
        _catat(request, a, user, row.id, lama, peran, LogEntry.Action.UPDATE)
    if _bisa_masuk(lama, a) and not _bisa_masuk(peran, a):
        cabut_token(a.application, user=user)
    return row, lama is None


class InstanceAppAccessEndpoint(BaseAPIView):
    def get(self, request, pk):
        a = _ambil_app(pk)
        if a is None:
            return _tidak_ada()
        rows = list(
            a.akses.select_related("user", "user__avatar_asset").order_by(
                URUTAN_PERAN, "user__first_name", "user__email"
            )
        )
        dep = _departemen([r.user_id for r in rows])
        return Response([_akses_json(r, dep) for r in rows])

    def post(self, request, pk):
        a = _ambil_app(pk)
        if a is None:
            return _tidak_ada()
        peran = _peran(request.data.get("role"))
        if peran is None:
            return _salah_peran()
        user = User.objects.filter(pk=request.data.get("user_id"), is_bot=False).first()
        if user is None:
            return Response({"error": "Unknown person."}, status=status.HTTP_400_BAD_REQUEST)
        if not user.is_active:
            return Response(
                {"error": "This account is deactivated, so it has no access to any app."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        row, baru = _setel(request, a, user, peran)
        return Response(
            _akses_json(row, _departemen([user.id])),
            status=status.HTTP_201_CREATED if baru else status.HTTP_200_OK,
        )

    def patch(self, request, pk, akses_id):
        row = (
            AksesAplikasi.objects.select_related("user", "aplikasi__application")
            .filter(pk=akses_id, aplikasi_id=pk)
            .first()
        )
        if row is None:
            return Response({"error": "Override not found."}, status=status.HTTP_404_NOT_FOUND)
        peran = _peran(request.data.get("role"))
        if peran is None:
            return _salah_peran()
        row, _ = _setel(request, row.aplikasi, row.user, peran)
        return Response(_akses_json(row, _departemen([row.user_id])))

    def delete(self, request, pk, akses_id):
        """Kembali ke peran bawaan aplikasi."""
        row = (
            AksesAplikasi.objects.select_related("user", "aplikasi__application")
            .filter(pk=akses_id, aplikasi_id=pk)
            .first()
        )
        if row is None:
            return Response({"error": "Override not found."}, status=status.HTTP_404_NOT_FOUND)
        a, user, lama = row.aplikasi, row.user, row.peran
        _catat(request, a, user, row.id, lama, None, LogEntry.Action.DELETE)
        row.delete()
        if _bisa_masuk(lama, a) and not _bisa_masuk(None, a):
            cabut_token(a.application, user=user)
        return Response(status=status.HTTP_204_NO_CONTENT)
