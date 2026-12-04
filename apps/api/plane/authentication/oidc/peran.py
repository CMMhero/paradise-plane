# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: katalog peran per aplikasi internal SSO
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Katalog peran milik tiap aplikasi (mis. superadmin, admin, pic, user).

Kunci peran adalah nilai klaim `role` yang diterima aplikasi, jadi kunci tidak
pernah diganti nama sesudah dibuat; labelnya boleh. `none` (tanpa akses) selalu
ada dan bukan bagian katalog. Menghapus kunci ditolak selama kunci itu peran
bawaan atau dipakai pengecualian siapa pun, sehingga tidak ada orang yang
perannya diam-diam berubah karena katalog disunting.
"""

import re

from django.core.exceptions import ValidationError
from django.db import transaction

from plane.db.models import TANPA_AKSES, AksesAplikasi, AplikasiInternal

POLA_KUNCI = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")
MAKS_PERAN = 20
MAKS_LABEL = 60


def baca_katalog(nilai) -> list[dict]:
    """Validasi daftar [{key, label}] dari God Mode; ValidationError kalau salah."""
    if not isinstance(nilai, list):
        raise ValidationError("Roles must be a list of {key, label}.")
    if not nilai:
        raise ValidationError("An app needs at least one role.")
    if len(nilai) > MAKS_PERAN:
        raise ValidationError(f"An app can have at most {MAKS_PERAN} roles.")
    hasil, dilihat = [], set()
    for item in nilai:
        if not isinstance(item, dict):
            raise ValidationError("Roles must be a list of {key, label}.")
        kunci = str(item.get("key") or "").strip()
        label = str(item.get("label") or "").strip()
        if kunci == TANPA_AKSES:
            raise ValidationError('"none" is reserved for No access and cannot be a role key.')
        if not POLA_KUNCI.match(kunci):
            raise ValidationError(
                f'Role key "{kunci}" is invalid. Use 1 to 32 lowercase letters, digits, "_" or "-", '
                "starting with a letter."
            )
        if kunci in dilihat:
            raise ValidationError(f'Role key "{kunci}" appears twice.')
        if not label or len(label) > MAKS_LABEL:
            raise ValidationError(f'Role "{kunci}" needs a label of at most {MAKS_LABEL} characters.')
        dilihat.add(kunci)
        hasil.append({"key": kunci, "label": label})
    return hasil


def peran_sah(aplikasi: AplikasiInternal, kunci) -> bool:
    """Boleh dipakai sebagai peran bawaan atau pengecualian di aplikasi ini."""
    return kunci == TANPA_AKSES or kunci in aplikasi.kunci_peran


def pesan_peran_salah(aplikasi: AplikasiInternal) -> str:
    return f"Role must be one of this app's roles ({', '.join(aplikasi.kunci_peran)}) or none."


def label_peran(aplikasi: AplikasiInternal, kunci: str | None) -> str:
    if kunci == TANPA_AKSES:
        return "No access"
    return next((p["label"] for p in aplikasi.daftar_peran if p["key"] == kunci), kunci or "")


def ganti_katalog(aplikasi: AplikasiInternal, katalog: list[dict], oleh=None) -> tuple[list[dict], list[dict]]:
    """Simpan katalog baru (tambah, ganti label, urutkan, hapus). Balikkan (lama, baru).

    Baris aplikasi dikunci supaya pengecualian yang sedang ditulis bersamaan
    tidak bisa menunjuk kunci yang baru saja dihapus.
    """
    with transaction.atomic():
        a = AplikasiInternal.objects.select_for_update().get(pk=aplikasi.pk)
        lama = list(a.daftar_peran or [])
        hilang = [p for p in lama if p["key"] not in {b["key"] for b in katalog}]
        for p in hilang:
            if a.peran_bawaan == p["key"]:
                raise ValidationError(
                    f'"{p["label"]}" is the default role of this app. Choose another default before deleting it.'
                )
            n = AksesAplikasi.objects.filter(aplikasi=a, peran=p["key"]).count()
            if n:
                orang = "person has" if n == 1 else "people have"
                raise ValidationError(
                    f'"{p["label"]}" cannot be deleted: {n} {orang} it as an override. Move them to another role first.'
                )
        a.daftar_peran = katalog
        a.updated_by = oleh
        a.save(update_fields=["daftar_peran", "updated_by", "updated_at"])
    aplikasi.daftar_peran = katalog
    return lama, katalog


def ringkas_perubahan(lama: list[dict], baru: list[dict]) -> str:
    """Satu kalimat untuk audit: apa yang ditambah, dihapus, diganti label, diurutkan."""
    label_lama = {p["key"]: p["label"] for p in lama}
    kunci_baru = [p["key"] for p in baru]
    bagian = []
    tambah = [p["key"] for p in baru if p["key"] not in label_lama]
    hapus = [k for k in label_lama if k not in kunci_baru]
    ganti = [
        f"{p['key']} ({label_lama[p['key']]} -> {p['label']})"
        for p in baru
        if label_lama.get(p["key"], p["label"]) != p["label"]
    ]
    if tambah:
        bagian.append("added " + ", ".join(tambah))
    if hapus:
        bagian.append("deleted " + ", ".join(hapus))
    if ganti:
        bagian.append("relabelled " + ", ".join(ganti))
    tetap_lama = [k for k in label_lama if k in kunci_baru]
    tetap_baru = [k for k in kunci_baru if k in label_lama]
    if tetap_lama != tetap_baru:
        bagian.append("reordered to " + ", ".join(kunci_baru))
    return "; ".join(bagian) or "no change"
