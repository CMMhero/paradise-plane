# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: password bawaan akun di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Password bawaan akun, diatur Super Admin di God Mode.

Dua baris `InstanceConfiguration`:

- `PARADISE_DEFAULT_PASSWORD`: teksnya, terenkripsi. Dipakai mengisi form akun baru.
- `PARADISE_DEFAULT_PASSWORD_HASH`: hash-nya, SATU nilai untuk semua akun.

Kenapa satu hash bersama: hash Django bergaram, jadi "siapa yang masih memakai
password bawaan" tadinya hanya bisa dijawab dengan `check_password` per akun
(sekitar 0,3 detik tiap akun, puluhan detik untuk satu request). Dengan satu hash
yang ditempel ke semua akun bawaan, jawabannya satu query:
`User.objects.filter(password=<hash>)`. Akun yang ganti password mendapat hash
lain, jadi otomatis keluar dari himpunan. Garam yang sama antar akun tidak
membocorkan apa pun: teks aslinya memang sama dan diketahui admin.

Gagal aman: kalau hash sebuah akun berubah tanpa ganti password (peningkatan
algoritma Django), akun itu hanya terlewat dari penggantian massal, tidak pernah
tertimpa.
"""

from django.contrib.auth.hashers import check_password, make_password
from django.db import transaction
from django.utils import timezone

PABRIK = "P@ssw0rd"
PANJANG_MIN = 8
KUNCI_TEKS = "PARADISE_DEFAULT_PASSWORD"
KUNCI_HASH = "PARADISE_DEFAULT_PASSWORD_HASH"


def _simpan(teks: str, hash_baru: str) -> None:
    from plane.license.models import InstanceConfiguration
    from plane.license.utils.encryption import encrypt_data

    InstanceConfiguration.objects.update_or_create(
        key=KUNCI_TEKS,
        defaults={"value": encrypt_data(teks), "category": "PARADISE", "is_encrypted": True},
    )
    InstanceConfiguration.objects.update_or_create(
        key=KUNCI_HASH,
        defaults={"value": hash_baru, "category": "PARADISE", "is_encrypted": False},
    )


def baca() -> tuple[str, str]:
    """(teks, hash) yang berlaku. Belum pernah diatur = `PABRIK`, barisnya dibuat di sini."""
    from plane.license.models import InstanceConfiguration
    from plane.license.utils.encryption import decrypt_data

    baris = dict(
        InstanceConfiguration.objects.filter(key__in=(KUNCI_TEKS, KUNCI_HASH)).values_list("key", "value")
    )
    teks = decrypt_data(baris.get(KUNCI_TEKS) or "")
    hash_lama = baris.get(KUNCI_HASH) or ""
    # Teks tak terbaca (kunci rahasia berganti) atau hash tak cocok dengannya:
    # mulai lagi dari pabrik, daripada memberi akun baru password yang salah.
    if not teks or not hash_lama or not check_password(teks, hash_lama):
        teks, hash_lama = PABRIK, make_password(PABRIK)
        _simpan(teks, hash_lama)
    return teks, hash_lama


def hitung() -> dict:
    """{"password", "count", "total"}: berapa akun aktif masih memakainya."""
    from plane.db.models import User

    teks, hash_ini = baca()
    akun = User.objects.filter(is_bot=False, is_active=True)
    return {"password": teks, "count": akun.filter(password=hash_ini).count(), "total": akun.count()}


def kenakan(user, teks: str) -> bool:
    """Isi `user.password`. Teks sama dengan bawaan = ikut hash bersama (terlacak).

    Mengembalikan True kalau memakai hash bersama. Pemanggil yang menyimpan `user`.
    """
    teks_bawaan, hash_ini = baca()
    if teks == teks_bawaan:
        user.password = hash_ini
        return True
    user.set_password(teks)
    return False


def ganti(password_baru: str) -> tuple[int, list[str]]:
    """Ganti password bawaan, dan semua akun yang MASIH memakainya ikut berganti.

    Mengembalikan (jumlah akun, id akun yang berubah) supaya pemanggil mengakhiri
    sesi mereka. Akun yang sudah memilih password sendiri tidak tersentuh.
    """
    from plane.db.models import User

    _, hash_lama = baca()
    hash_baru = make_password(password_baru)
    with transaction.atomic():
        ids = [
            str(pk)
            for pk in User.objects.select_for_update().filter(password=hash_lama).values_list("pk", flat=True)
        ]
        if ids:
            User.objects.filter(pk__in=ids).update(password=hash_baru, updated_at=timezone.now())
        _simpan(password_baru, hash_baru)
    return len(ids), ids
