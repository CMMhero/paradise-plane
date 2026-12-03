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
  siapa yang boleh masuk dan perannya. Tidak ada baris = tidak ada akses.

Setiap perubahan meninggalkan satu entri di Logs > Audit log (`catat_godmode`).
"""

from auditlog.models import LogEntry
from django.core.exceptions import ValidationError
from django.db.models import Count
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


def _app_json(a: AplikasiInternal, jumlah_akses: int | None = None) -> dict:
    data = registri.data_dari(a)
    return {
        "id": str(a.id),
        "slug": a.slug,
        "name": a.nama,
        "base_url": a.base_url,
        "redirect_uris": list(data.redirect_uris),
        "post_logout_redirect_uris": list(data.post_logout_redirect_uris),
        "is_active": a.aktif,
        "client_id": a.application.client_id,
        "access_count": jumlah_akses if jumlah_akses is not None else a.akses.count(),
        "created_at": a.created_at,
        "updated_at": a.updated_at,
    }


def _ringkas(data: registri.DataAplikasi) -> dict:
    return {
        "slug": data.slug,
        "name": data.nama,
        "base_url": data.base_url,
        "redirect_uris": list(data.redirect_uris),
        "post_logout_redirect_uris": list(data.post_logout_redirect_uris),
        "is_active": data.aktif,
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
        qs = AplikasiInternal.objects.select_related("application").annotate(jumlah=Count("akses"))
        return Response([_app_json(a, a.jumlah) for a in qs])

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
        return Response({**_app_json(a, 0), "client_secret": rahasia}, status=status.HTTP_201_CREATED)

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


def _peran(nilai):
    return nilai if nilai in PeranAplikasi.values else None


class InstanceAppAccessEndpoint(BaseAPIView):
    def get(self, request, pk):
        a = _ambil_app(pk)
        if a is None:
            return _tidak_ada()
        rows = list(a.akses.select_related("user", "user__avatar_asset").order_by("user__first_name", "user__email"))
        dep = _departemen([r.user_id for r in rows])
        return Response([_akses_json(r, dep) for r in rows])

    def post(self, request, pk):
        a = _ambil_app(pk)
        if a is None:
            return _tidak_ada()
        peran = _peran(request.data.get("role"))
        if peran is None:
            return Response({"error": "Role must be admin or member."}, status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.filter(pk=request.data.get("user_id"), is_bot=False).first()
        if user is None:
            return Response({"error": "Unknown person."}, status=status.HTTP_400_BAD_REQUEST)
        if not user.is_active:
            return Response({"error": "This account is deactivated."}, status=status.HTTP_400_BAD_REQUEST)
        if AksesAplikasi.objects.filter(user=user, aplikasi=a).exists():
            return Response({"error": "This person already has access."}, status=status.HTTP_400_BAD_REQUEST)
        row = AksesAplikasi.objects.create(user=user, aplikasi=a, peran=peran, created_by=request.user)
        catat_godmode(
            request,
            kind="app_access",
            label=f"App access: {a.nama} / {user.email}",
            action=LogEntry.Action.CREATE,
            changes={"role": [None, peran]},
            object_pk=str(row.id),
            detail=f"Gave {user.email} {peran} access to {a.slug}",
            extra={"slug": a.slug, "user_id": str(user.id)},
        )
        return Response(_akses_json(row, _departemen([user.id])), status=status.HTTP_201_CREATED)

    def patch(self, request, pk, akses_id):
        row = AksesAplikasi.objects.select_related("user", "aplikasi").filter(pk=akses_id, aplikasi_id=pk).first()
        if row is None:
            return Response({"error": "Access not found."}, status=status.HTTP_404_NOT_FOUND)
        peran = _peran(request.data.get("role"))
        if peran is None:
            return Response({"error": "Role must be admin or member."}, status=status.HTTP_400_BAD_REQUEST)
        lama = row.peran
        if lama != peran:
            row.peran, row.updated_by = peran, request.user
            row.save()
            catat_godmode(
                request,
                kind="app_access",
                label=f"App access: {row.aplikasi.nama} / {row.user.email}",
                changes={"role": [lama, peran]},
                object_pk=str(row.id),
                detail=f"Changed {row.user.email} on {row.aplikasi.slug}: {lama} -> {peran}",
                extra={"slug": row.aplikasi.slug, "user_id": str(row.user_id)},
            )
        return Response(_akses_json(row, _departemen([row.user_id])))

    def delete(self, request, pk, akses_id):
        row = (
            AksesAplikasi.objects.select_related("user", "aplikasi__application")
            .filter(pk=akses_id, aplikasi_id=pk)
            .first()
        )
        if row is None:
            return Response({"error": "Access not found."}, status=status.HTTP_404_NOT_FOUND)
        catat_godmode(
            request,
            kind="app_access",
            label=f"App access: {row.aplikasi.nama} / {row.user.email}",
            action=LogEntry.Action.DELETE,
            changes={"role": [row.peran, None]},
            object_pk=str(row.id),
            detail=f"Removed {row.user.email} from {row.aplikasi.slug}",
            extra={"slug": row.aplikasi.slug, "user_id": str(row.user_id)},
        )
        row.delete()
        cabut_token(row.aplikasi.application, user=row.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
