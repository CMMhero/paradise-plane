# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import time

# Django imports
from django.contrib.auth import login
from django.conf import settings

# Module imports
from plane.utils.host import base_host
from plane.utils.ip_address import get_client_ip
from plane.db.models import LoginActivity


_DETIK_SEHARI = 86400

# Paradise: kapan sesi ini terakhir membuktikan pemiliknya (masuk, atau konfirmasi
# ulang di pengaturan). Pengaturan cara masuk dan persetujuan QR hanya terbuka
# beberapa menit sesudahnya (plane/authentication/masuk/sesi.py). Masuk lewat QR
# tidak membuktikan apa-apa tentang komputer itu sendiri (`terverifikasi=False`).
KUNCI_TERVERIFIKASI = "masuk_terverifikasi_pada"
# Sesi yang dibuat tanpa bukti dari komputer itu sendiri (masuk lewat QR). Selama
# sesi itu tidak baru terverifikasi, ia tidak boleh memasang kata sandi pertama:
# sandi itu bisa dipakai masuk di tempat lain dan menjadi "baru terverifikasi".
KUNCI_TANPA_BUKTI = "masuk_tanpa_bukti"


def umur_sesi_detik():
    """Umur sesi login aplikasi dalam detik, dari SESSION_DAYS (KEP-83).

    Selama SESSION_DAYS sama dengan bawaannya (env lama SESSION_COOKIE_AGE
    dibulatkan ke hari lalu dijepit 1..90, lihat `SETELAN_ANGKA`), detik env itu
    yang dipakai apa adanya. Jadi deploy tidak mengubah umur sesi, termasuk env
    yang bukan kelipatan sehari, di bawah sehari (mis. 1800 detik), atau di atas
    90 hari. Baru kalau Super Admin memilih angka lain, angka hari itu yang berlaku.
    """
    from plane.utils.saklar_instance import SESSION_DAYS, setelan_angka  # noqa: PLC0415

    hari = setelan_angka(SESSION_DAYS)
    # Dihitung dari settings (sumber env yang sama dengan benih SETELAN_ANGKA),
    # supaya bawaan dan detik env selalu sepasang.
    bawaan = max(1, min(settings.SESSION_COOKIE_AGE // _DETIK_SEHARI, 90))
    if hari == bawaan:
        return settings.SESSION_COOKIE_AGE
    return hari * _DETIK_SEHARI


def user_login(request, user, is_app=False, is_admin=False, is_space=False, terverifikasi: bool | None = True):
    """`terverifikasi`: True = masuk ini membuktikan pemiliknya (cap waktu baru);
    False = tidak (QR); None = tidak membuktikan apa pun, pertahankan keadaan sesi
    sebelumnya (masuk ulang sesudah sandi diganti tanpa sandi lama). Django
    mengosongkan sesi saat hash sandi berubah, jadi keadaan lama dibaca dulu."""
    cap_lama = request.session.get(KUNCI_TERVERIFIKASI)
    tanpa_bukti_lama = request.session.get(KUNCI_TANPA_BUKTI, False)
    login(request=request, user=user)

    # If is admin cookie set the custom age
    if is_admin:
        # Paradise: God Mode GOD_MODE_SESSION_MINUTES (benih env ADMIN_SESSION_COOKIE_AGE).
        from plane.utils import aturan  # noqa: PLC0415
        from plane.utils.aturan.area_keamanan import GOD_MODE_SESSION_MINUTES  # noqa: PLC0415

        request.session.set_expiry(aturan.get_int(GOD_MODE_SESSION_MINUTES) * 60)
    else:
        # Paradise (KEP-83): umur sesi aplikasi & space dari God Mode (SESSION_DAYS).
        # Hanya dipasang saat login, jadi sesi yang sudah ada tetap pada umurnya.
        request.session.set_expiry(umur_sesi_detik())

    device_info = {
        "user_agent": request.META.get("HTTP_USER_AGENT", ""),
        "ip_address": get_client_ip(request=request),
        "domain": base_host(request=request, is_app=is_app, is_admin=is_admin, is_space=is_space),
    }
    request.session["device_info"] = device_info
    if terverifikasi is None:
        if cap_lama:
            request.session[KUNCI_TERVERIFIKASI] = cap_lama
        else:
            request.session.pop(KUNCI_TERVERIFIKASI, None)
        if tanpa_bukti_lama:
            request.session[KUNCI_TANPA_BUKTI] = True
        else:
            request.session.pop(KUNCI_TANPA_BUKTI, None)
    elif terverifikasi:
        request.session[KUNCI_TERVERIFIKASI] = int(time.time())
        request.session.pop(KUNCI_TANPA_BUKTI, None)
    else:
        request.session.pop(KUNCI_TERVERIFIKASI, None)
        request.session[KUNCI_TANPA_BUKTI] = True
    request.session.save()

    # Jejak login. Dicatat SESUDAH session.save() supaya session_key
    # sudah pasti final, Django membuat ulang kunci saat login (cycle_key),
    # jadi membaca sebelum save() memberi kunci lama dan pemasangan
    # login->logout untuk menghitung durasi jadi meleset.
    LoginActivity.catat(
        user=user,
        jenis=LoginActivity.Jenis.LOGIN,
        request=request,
        medium=getattr(user, "last_login_medium", "") or "",
        permukaan="admin" if is_admin else ("space" if is_space else "app"),
        session_key=request.session.session_key or "",
    )
    return
