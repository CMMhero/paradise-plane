# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: satu pintu keluar untuk semua cara masuk baru
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Semua cara masuk baru berakhir di `selesaikan_masuk`: sesi Django biasa plus
`next_path` yang diperiksa `get_safe_redirect_url`, persis seperti masuk dengan
kata sandi. Karena itu setiap aplikasi OIDC (`next_path=/auth/oidc/lanjut/...`)
ikut jalan tanpa kode khusus.

"Baru saja masuk" (`baru_terverifikasi`) membuka pengaturan cara masuk (menambah,
mengganti nama, atau menghapus passkey dan autentikator) dan persetujuan QR.
Waktunya dicap `user_login` di setiap masuk yang membuktikan pemiliknya sendiri
(bukan QR, lihat `Metode.membuktikan`), dan oleh konfirmasi ulang di pengaturan.

Akun nonaktif atau terhapus tidak pernah masuk, apa pun caranya: passkey
menemukan pemiliknya dari kredensial, tanpa email, jadi pemeriksaannya ada di
sini dan di adapter, bukan di pencarian email.
"""

import time

from plane.authentication.adapter.credential import CredentialAdapter
from plane.authentication.adapter.error import AUTHENTICATION_ERROR_CODES, AuthenticationException
from plane.authentication.masuk.metode import Metode
from plane.authentication.utils.akun import akun_boleh_masuk
from plane.authentication.utils.host import base_host
from plane.authentication.utils.login import KUNCI_TANPA_BUKTI, KUNCI_TERVERIFIKASI, user_login
from plane.authentication.utils.redirection_path import get_redirection_path
from plane.authentication.utils.user_auth_workflow import post_user_auth_workflow
from plane.utils.path_validator import get_safe_redirect_url

UMUR_VERIFIKASI_DETIK = 10 * 60


class _AdapterTanpaSandi(CredentialAdapter):
    """Lewat jalur adapter yang sama dengan masuk lain: akun nonaktif dan bot ditolak,
    jejak login terakhir dicatat, undangan workspace diproses."""

    def __init__(self, request, medium: str, user):
        super().__init__(request=request, provider=medium, callback=post_user_auth_workflow)
        self._user = user

    def set_user_data(self):
        super().set_user_data(
            {
                "email": self._user.email,
                "user": {
                    "avatar": "",
                    "first_name": "",
                    "last_name": "",
                    "provider_id": "",
                    "is_password_autoset": self._user.is_password_autoset,
                },
            }
        )


def tandai_terverifikasi(request) -> int:
    sekarang = int(time.time())
    request.session[KUNCI_TERVERIFIKASI] = sekarang
    return sekarang + UMUR_VERIFIKASI_DETIK


def berlaku_sampai(request) -> int:
    """Detik epoch saat verifikasi terakhir habis (0 = tidak pernah)."""
    cap = request.session.get(KUNCI_TERVERIFIKASI) or 0
    return int(cap) + UMUR_VERIFIKASI_DETIK if cap else 0


def baru_terverifikasi(request) -> bool:
    return berlaku_sampai(request) >= time.time()


def respons_perlu_verifikasi():
    """403 VERIFICATION_REQUIRED, bentuk yang sama dengan Pengaturan > Keamanan, supaya
    web membuka "Pastikan ini Anda" lalu mengulang aksinya."""
    from rest_framework.response import Response  # noqa: PLC0415

    return Response(
        {"error_code": AUTHENTICATION_ERROR_CODES["VERIFICATION_REQUIRED"], "error_message": "VERIFICATION_REQUIRED"},
        status=403,
    )


def boleh_pasang_sandi_pertama(request) -> bool:
    """Kata sandi pertama (tanpa sandi lama) adalah cara masuk baru. Sesi yang masuk
    lewat QR harus konfirmasi ulang dulu, kalau tidak satu persetujuan QR bisa
    dirantai menjadi sandi, lalu sesi "baru terverifikasi" di peramban lain.
    Sesi yang masuk dengan bukti sendiri (kode email, OAuth) tetap boleh, supaya
    orang baru bisa memasang sandi kapan pun."""
    return not request.session.get(KUNCI_TANPA_BUKTI) or baru_terverifikasi(request)


def boleh_setujui_qr(request) -> bool:
    """Ponsel yang masuk dengan bukti sendiri (kata sandi, kode, passkey, OAuth) menyetujui
    QR cukup dengan mencocokkan angka, berapa pun umur sesinya: itu inti "masuk tanpa
    mengetik ulang". Sesi yang sendiri lahir dari QR tetap harus konfirmasi dulu, kalau
    tidak satu persetujuan bisa dirantai ke komputer demi komputer."""
    return not request.session.get(KUNCI_TANPA_BUKTI) or baru_terverifikasi(request)


def tujuan(request, user, next_path: str | None) -> str:
    """URL sesudah masuk: `next_path` yang lolos pemeriksaan, atau halaman bawaan orang itu."""
    jalur = next_path or str(get_redirection_path(user=user))
    return get_safe_redirect_url(base_url=base_host(request=request, is_app=True), next_path=jalur, params={})


def _ditolak(user) -> AuthenticationException:
    return AuthenticationException(
        error_code=AUTHENTICATION_ERROR_CODES["USER_ACCOUNT_DEACTIVATED"],
        error_message="USER_ACCOUNT_DEACTIVATED",
        payload={"email": getattr(user, "email", "")},
    )


def selesaikan_masuk(request, user, m: Metode, next_path: str | None) -> str:
    """Masukkan `user` ke sesi ini dan kembalikan URL tujuan. Melempar AuthenticationException."""
    if user is None or not akun_boleh_masuk(user):
        raise _ditolak(user)
    # Adapter menyimpan User-Agent ke kolom NOT NULL; klien tanpa header itu tidak boleh membuatnya 500.
    request.META.setdefault("HTTP_USER_AGENT", "")
    masuk = _AdapterTanpaSandi(request, m.medium, user).authenticate()
    if masuk.id != user.id:
        raise _ditolak(user)
    user_login(request=request, user=masuk, is_app=True, terverifikasi=m.membuktikan)
    return tujuan(request, masuk, next_path)
