# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: batas kode salah per akun
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Batas kode salah, di samping batas per alamat jaringan (rate_limit.py).

Kode 6 digit hanya aman kalau tebakannya sedikit. Dua lapis penghitung:

- per (email, alamat): 5 per 15 menit dan 20 per hari. Inilah yang biasanya
  mengunci, dan hanya mengunci alamat si penebak. Alamat IPv6 dihitung per /64
  (satu sambungan rumah atau ponsel biasanya mendapat satu /64 utuh), IPv4 per
  alamat.
- per email, dari alamat mana pun: 50 per hari. Plafon untuk penyerang yang
  berganti alamat. Cukup longgar sehingga satu alamat yang salah terus tidak
  mengunci pemilik akun di alamat lain.

Setiap percobaan memesan giliran SEBELUM kodenya diperiksa: INCR atomik lalu
bandingkan hasilnya. Lewat batas = giliran dikembalikan dan kode tidak diperiksa,
jadi permintaan serentak tidak bisa menyelip di antara "periksa" dan "catat", dan
alamat yang sudah terkunci tidak ikut mengisi plafon email. Kode benar juga
mengembalikan gilirannya. Penghitung dikunci dari email yang diketik, ada atau
tidak akunnya, supaya jawaban untuk email asing sama persis. Reset cara masuk
di God Mode mengganti generasi email itu, dan semua penghitungnya hilang. God
Mode juga bisa membuka kunci saja (`bersihkan`) tanpa menghapus cara masuk atau
mengakhiri sesi.
"""

import hashlib
import ipaddress
import secrets
from collections.abc import Iterator

from django.core.cache import cache

# (detik, percobaan maksimum)
PER_ALAMAT = ((15 * 60, 5), (24 * 60 * 60, 20))
PER_EMAIL = ((24 * 60 * 60, 50),)


def _sidik(teks: str) -> str:
    return hashlib.sha256(teks.encode()).hexdigest()[:32]


def jaringan(ip: str) -> str:
    """Satuan alamat untuk penghitung: IPv6 per /64, IPv4 (dan IPv4 dalam IPv6) per alamat."""
    try:
        alamat = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if isinstance(alamat, ipaddress.IPv6Address):
        if alamat.ipv4_mapped is not None:
            return str(alamat.ipv4_mapped)
        return str(ipaddress.IPv6Network((alamat, 64), strict=False))
    return str(alamat)


def _kunci_generasi(email: str) -> str:
    return f"masuk:gagal:generasi:{_sidik(email)}"


def _lapisan(lingkup: str, email: str, ip: str) -> Iterator[list[tuple[str, int, int]]]:
    generasi = cache.get(_kunci_generasi(email)) or "0"
    dasar = f"masuk:gagal:{lingkup}:{generasi}"
    ip = jaringan(ip)
    yield [(f"{dasar}:ip:{detik}:{_sidik(f'{email}|{ip}')}", detik, maks) for detik, maks in PER_ALAMAT]
    yield [(f"{dasar}:email:{detik}:{_sidik(email)}", detik, maks) for detik, maks in PER_EMAIL]


def _naikkan(kunci: str, detik: int) -> int:
    # add() hanya memasang TTL pada percobaan pertama; incr() tidak memperpanjangnya.
    for _ in range(2):
        cache.add(kunci, 0, detik)
        try:
            return cache.incr(kunci)
        except ValueError:
            continue  # kedaluwarsa tepat di antara add() dan incr()
    return cache.incr(kunci)


def _turunkan(kunci: str) -> None:
    try:
        cache.decr(kunci)
    except ValueError:
        pass


def ambil_giliran(lingkup: str, email: str, ip: str) -> bool:
    """Pesan satu percobaan sebelum memeriksa kode. False = terkunci, jangan periksa."""
    dipesan: list[str] = []
    for lapisan in _lapisan(lingkup, email, ip):
        for kunci, detik, maks in lapisan:
            dipesan.append(kunci)
            if _naikkan(kunci, detik) > maks:
                for k in dipesan:
                    _turunkan(k)
                return False
    return True


def berhasil(lingkup: str, email: str, ip: str) -> None:
    """Kode benar: giliran yang dipesan tidak dihitung sebagai salah."""
    for lapisan in _lapisan(lingkup, email, ip):
        for kunci, _, _ in lapisan:
            _turunkan(kunci)


def bersihkan(email: str) -> None:
    """Hapus semua hitungan untuk email ini, di semua alamat dan lingkup."""
    cache.set(_kunci_generasi(email), secrets.token_hex(8), None)
