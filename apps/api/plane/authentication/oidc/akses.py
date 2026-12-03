# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: aturan akses SSO aplikasi internal
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu-satunya tempat aturan "boleh masuk aplikasi X, dan sebagai apa".

Dipanggil di tiap titik token lahir atau dipakai: layar authorize, tukar kode,
refresh, dan /userinfo (views.py dan validator.py). Jangan salin syaratnya ke
tempat lain; panggil `peran_efektif`.
"""

from django.db import transaction
from oauth2_provider.models import get_access_token_model, get_id_token_model, get_refresh_token_model

from plane.db.models import AksesAplikasi, AplikasiInternal, PeranAplikasi


def peran_efektif(user, application) -> str | None:
    """Peran orang ini di aplikasi ini (`admin` / `member`), atau None = tidak boleh masuk.

    Urutannya: akun nonaktif atau aplikasi mati/tidak terdaftar -> None. Selain
    itu pengecualian per orang (`AksesAplikasi`) kalau ada, kalau tidak peran
    bawaan aplikasi. Peran `none` -> None. Akun baru otomatis ikut peran bawaan
    tanpa ada yang perlu menulis baris; menonaktifkan akun Space memutus semua
    aplikasi karena syarat pertama.
    """
    if user is None or application is None:
        return None
    if not getattr(user, "is_authenticated", False) or not user.is_active:
        return None
    aplikasi = AplikasiInternal.objects.filter(application=application, aktif=True).first()
    if aplikasi is None:
        return None
    peran = (
        AksesAplikasi.objects.filter(user=user, aplikasi=aplikasi).values_list("peran", flat=True).first()
        or aplikasi.peran_bawaan
    )
    return None if peran == PeranAplikasi.NONE else peran


def cabut_token(application, user=None, kecuali_user_ids=()) -> None:
    """Hapus token yang masih hidup supaya pencabutan berlaku seketika.

    Aturan di atas sudah menolak refresh dan /userinfo berikutnya; ini menutup
    sisa umur access token yang sudah beredar. `user=None` = semua orang,
    dikurangi `kecuali_user_ids` (orang yang tetap boleh masuk).
    """
    saring = {"application": application}
    if user is not None:
        saring["user"] = user
    with transaction.atomic():
        for model in (get_refresh_token_model(), get_access_token_model(), get_id_token_model()):
            model.objects.filter(**saring).exclude(user_id__in=kecuali_user_ids).delete()
