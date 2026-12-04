# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: impor peran aplikasi dari CSV
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Baca CSV `email,role` dan susun rencana pengecualian untuk satu aplikasi.

Murni membaca: tidak menulis apa pun. God Mode memanggil `rencanakan` dua kali,
sekali untuk pratinjau dan sekali lagi saat dikonfirmasi, lalu menulis setiap
perubahan lewat jalur yang sama dengan tombol per orang (diaudit, token dicabut
kalau perannya berubah). Rencana dihitung ulang saat konfirmasi, jadi yang
ditulis selalu sesuai data terkini.

Aturan berkas: kepala `email,role` boleh ada atau tidak; pemisah koma atau titik
koma (dipilih dari baris pertama); spasi di tepi diabaikan; email tidak peka
huruf besar; peran dicocokkan ke KUNCI peran aplikasi (tidak peka huruf besar),
atau `none` untuk tanpa akses. Hanya akun Space aktif yang dicocokkan. Email
yang muncul lebih dari sekali: baris terakhir yang berlaku, dan dilaporkan.
Baris yang menyatakan peran yang sudah berlaku (lewat pengecualian atau peran
bawaan) tidak menulis apa pun.
"""

import csv
from dataclasses import dataclass, field

from django.core.exceptions import ValidationError
from django.db.models.functions import Lower

from plane.authentication.oidc.peran import label_peran, peran_sah
from plane.db.models import AksesAplikasi, AplikasiInternal, User

MAKS_BYTE = 1_000_000
MAKS_BARIS = 5000


@dataclass
class Rencana:
    # (user, peran lama atau None = ikut bawaan, peran baru)
    ubah: list = field(default_factory=list)
    tetap: int = 0
    email_asing: list[str] = field(default_factory=list)
    peran_asing: list[dict] = field(default_factory=list)
    ganda: list[str] = field(default_factory=list)
    baris_rusak: list[int] = field(default_factory=list)


def _pemisah(baris: str) -> str:
    return ";" if baris.count(";") > baris.count(",") else ","


def urai(teks: str) -> tuple[list[tuple[int, str, str]], list[int]]:
    """Balikkan ([(nomor baris, email, peran)], [nomor baris rusak])."""
    if not isinstance(teks, str):
        raise ValidationError("Send the CSV as text.")
    if len(teks.encode("utf-8")) > MAKS_BYTE:
        raise ValidationError("The file is larger than 1 MB.")
    baris = teks.lstrip("﻿").splitlines()
    pertama = next((b for b in baris if b.strip()), "")
    if not pertama:
        raise ValidationError("The file is empty.")
    hasil, rusak = [], []
    data_pertama = True
    for nomor, sel in enumerate(csv.reader(baris, delimiter=_pemisah(pertama)), start=1):
        sel = [s.strip() for s in sel]
        while sel and not sel[-1]:
            sel.pop()
        if not sel:
            continue
        if data_pertama:
            data_pertama = False
            if "@" not in sel[0] and sel[0].lower().replace("-", "").replace(" ", "") in ("email", "emailaddress"):
                continue
        if len(sel) != 2 or not sel[0] or not sel[1]:
            rusak.append(nomor)
            continue
        hasil.append((nomor, sel[0].lower(), sel[1]))
        if len(hasil) > MAKS_BARIS:
            raise ValidationError(f"The file has more than {MAKS_BARIS} rows. Split it.")
    return hasil, rusak


def rencanakan(aplikasi: AplikasiInternal, teks: str) -> Rencana:
    baris, rusak = urai(teks)
    r = Rencana(baris_rusak=rusak)
    per_email: dict[str, tuple[int, str]] = {}
    for nomor, email, peran in baris:
        if email in per_email and email not in r.ganda:
            r.ganda.append(email)
        per_email[email] = (nomor, peran)

    akun = {
        u.email_kecil: u
        for u in User.objects.annotate(email_kecil=Lower("email")).filter(
            email_kecil__in=list(per_email), is_active=True, is_bot=False
        )
    }
    pengecualian = dict(
        AksesAplikasi.objects.filter(aplikasi=aplikasi, user__in=akun.values()).values_list("user_id", "peran")
    )
    for email, (nomor, nilai) in per_email.items():
        user = akun.get(email)
        if user is None:
            r.email_asing.append(email)
            continue
        peran = nilai.lower()
        if not peran_sah(aplikasi, peran):
            r.peran_asing.append({"line": nomor, "email": email, "role": nilai})
            continue
        lama = pengecualian.get(user.id)
        berlaku = lama if lama is not None else aplikasi.peran_bawaan
        if berlaku == peran:
            r.tetap += 1
        else:
            r.ubah.append((user, lama, peran))
    return r


def laporan(aplikasi: AplikasiInternal, r: Rencana, diterapkan: bool) -> dict:
    """Bentuk JSON God Mode. `from` = pengecualian lama, atau null = peran bawaan."""
    return {
        "applied": diterapkan,
        "set": len(r.ubah),
        "unchanged": r.tetap,
        "changes": [
            {
                "user_id": str(u.id),
                "email": u.email,
                "name": u.display_name or u.full_name or u.email,
                "from": lama,
                "from_label": label_peran(aplikasi, lama if lama is not None else aplikasi.peran_bawaan),
                "to": baru,
                "to_label": label_peran(aplikasi, baru),
            }
            for u, lama, baru in r.ubah
        ],
        "unknown_emails": r.email_asing,
        "unknown_roles": r.peran_asing,
        "duplicates": r.ganda,
        "invalid_lines": r.baris_rusak,
    }
