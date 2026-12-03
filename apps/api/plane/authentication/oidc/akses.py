# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: aturan akses SSO aplikasi internal
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu-satunya tempat aturan "boleh masuk aplikasi X".

Dipanggil di tiap titik token lahir atau dipakai: layar authorize, tukar kode,
refresh, dan /userinfo (views.py dan validator.py). Jangan salin syaratnya ke
tempat lain; panggil `akses_aktif`.
"""

from django.db import transaction
from oauth2_provider.models import get_access_token_model, get_id_token_model, get_refresh_token_model

from plane.db.models import AksesAplikasi


def akses_aktif(user, application) -> AksesAplikasi | None:
    """Baris akses yang berlaku, atau None kalau orang ini tidak boleh masuk.

    Boleh masuk hanya kalau: akunnya aktif, aplikasinya terdaftar sebagai
    aplikasi internal dan aktif, dan ada baris `AksesAplikasi` untuknya.
    Klien OAuth yang tidak terdaftar sebagai `AplikasiInternal` tidak pernah lolos.
    """
    if user is None or application is None:
        return None
    if not getattr(user, "is_authenticated", False) or not user.is_active:
        return None
    return (
        AksesAplikasi.objects.select_related("aplikasi")
        .filter(user=user, aplikasi__application=application, aplikasi__aktif=True)
        .first()
    )


def cabut_token(application, user=None) -> None:
    """Hapus token yang masih hidup supaya pencabutan berlaku seketika.

    Aturan di atas sudah menolak refresh dan /userinfo berikutnya; ini menutup
    sisa umur access token yang sudah beredar. `user=None` = semua orang.
    """
    saring = {"application": application}
    if user is not None:
        saring["user"] = user
    with transaction.atomic():
        get_refresh_token_model().objects.filter(**saring).delete()
        get_access_token_model().objects.filter(**saring).delete()
        get_id_token_model().objects.filter(**saring).delete()
