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

from plane.db.models import TANPA_AKSES, AksesAplikasi, AplikasiInternal


def peran_dari(aplikasi: AplikasiInternal, pengecualian: str | None) -> str | None:
    """Kunci peran yang berlaku dari pengecualian (None = tidak ada baris) dan bawaan.

    Hanya kunci yang ADA di katalog aplikasi saat ini yang pernah keluar. Kunci
    yang sudah hilang dari katalog (data lama, suntingan langsung ke DB) gagal
    tertutup: None, bukan jatuh ke peran bawaan. Pengecualian yang menunjuk
    kunci hilang juga tidak jatuh ke bawaan, karena orang itu sengaja dibedakan
    dari bawaan. God Mode menolak menghapus kunci yang masih dipakai, jadi
    keadaan ini hanya muncul dari luar jalur resmi.
    """
    peran = pengecualian if pengecualian is not None else aplikasi.peran_bawaan
    if peran == TANPA_AKSES or peran not in aplikasi.kunci_peran:
        return None
    return peran


def peran_efektif(user, application) -> str | None:
    """Peran orang ini di aplikasi ini (salah satu kunci katalognya), atau None = tidak boleh masuk.

    Urutannya: akun nonaktif atau aplikasi mati/tidak terdaftar -> None. Selain
    itu pengecualian per orang (`AksesAplikasi`) kalau ada, kalau tidak peran
    bawaan aplikasi (`peran_dari`). Peran `none` atau kunci di luar katalog ->
    None. Akun baru otomatis ikut peran bawaan tanpa ada yang perlu menulis
    baris; menonaktifkan akun Space memutus semua aplikasi karena syarat pertama.
    """
    if user is None or application is None:
        return None
    if not getattr(user, "is_authenticated", False) or not user.is_active:
        return None
    aplikasi = AplikasiInternal.objects.filter(application=application, aktif=True).first()
    if aplikasi is None:
        return None
    pengecualian = AksesAplikasi.objects.filter(user=user, aplikasi=aplikasi).values_list("peran", flat=True).first()
    return peran_dari(aplikasi, pengecualian)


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
