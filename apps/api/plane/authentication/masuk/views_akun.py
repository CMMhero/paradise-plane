# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: kelola cara masuk sendiri (Pengaturan > Keamanan)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""/api/users/me/sign-in-methods/: daftar, konfirmasi ulang, passkey, autentikator, kode pemulihan.

Berbeda dari endpoint /api/ lain, CSRF DIPERIKSA (SessionAuthentication bawaan
DRF): yang ditambah di sini adalah kunci untuk masuk ke akun.

Menambah, mengganti nama, dan menghapus hanya terbuka sampai 10 menit sesudah
masuk atau konfirmasi ulang (`baru_terverifikasi`). Kode pemulihan hanya ada
selama orangnya punya cara masuk kuat: dibuat bersama yang pertama, dibuang
bersama yang terakhir.
"""

from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from plane.authentication.adapter.error import AUTHENTICATION_ERROR_CODES, AuthenticationException
from plane.authentication.masuk import autentikator, batas, kunci_sandi, metode, pemulihan, tantangan
from plane.authentication.masuk.sesi import baru_terverifikasi, berlaku_sampai, tandai_terverifikasi
from plane.authentication.provider.credentials.magic_code import MagicCodeProvider
from plane.bgtasks.magic_link_code_task import magic_link
from plane.bgtasks.metode_masuk_email import beri_tahu
from plane.db.models import KodePemulihan, KunciSandi
from plane.utils.ip_address import get_client_ip

_PANJANG_NAMA = 64


def _galat(kode: str, http: int = status.HTTP_400_BAD_REQUEST, **tambahan) -> Response:
    return Response({"error_code": AUTHENTICATION_ERROR_CODES[kode], "error_message": kode, **tambahan}, status=http)


def _perlu_verifikasi() -> Response:
    return _galat("VERIFICATION_REQUIRED", status.HTTP_403_FORBIDDEN)


def _ringkasan(request) -> dict:
    user = request.user
    return {
        **metode.inventaris(user),
        "enabled": {k: v for k, v in metode.status()["aktif"].items()},
        "password_set": not user.is_password_autoset,
        "verified_until": berlaku_sampai(request),
    }


def _kode_pemulihan_pertama(user) -> list[str] | None:
    """Sepuluh kode baru kalau orang ini belum pernah punya; None kalau sudah."""
    if KodePemulihan.objects.filter(user=user).exists():
        return None
    return pemulihan.buat_set(user)


def _rapikan_pemulihan(user) -> bool:
    """Buang kode pemulihan kalau cara masuk kuat terakhir sudah pergi. True kalau ada yang dibuang."""
    if metode.punya_cara_kuat(user):
        return False
    return pemulihan.hapus(user) > 0


class _Dasar(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]


class MetodeMasukEndpoint(_Dasar):
    def get(self, request):
        return Response(_ringkasan(request))


class VerifikasiEndpoint(_Dasar):
    """Konfirmasi ulang: kata sandi, kode email, passkey, atau kode autentikator."""

    def post(self, request):
        user = request.user
        cara = str(request.data.get("method", ""))
        ip = get_client_ip(request) or ""
        if not batas.ambil_giliran("verifikasi", user.email, ip):
            return _galat("SIGN_IN_CODE_LOCKED", status.HTTP_429_TOO_MANY_REQUESTS)
        s = metode.status()
        if cara == "password":
            ok = not user.is_password_autoset and user.check_password(str(request.data.get("password", "")))
        elif cara == "email_code":
            try:
                MagicCodeProvider(
                    request=request, key=f"magic_{user.email}", code=str(request.data.get("code", "")).strip()
                ).set_user_data()
                ok = True
            except AuthenticationException:
                ok = False
        elif cara == "passkey" and s["aktif"][metode.KUNCI_SANDI.kunci]:
            try:
                ok = bool(
                    kunci_sandi.periksa(s["pihak"], request.data.get("credential"), tantangan.KONFIRMASI, user=user)
                )
            except kunci_sandi.GagalKunciSandi:
                ok = False
        elif cara == "totp" and s["aktif"][metode.AUTENTIKATOR.kunci]:
            ok = autentikator.periksa(user, autentikator.normalkan(request.data.get("code")))
        else:
            batas.berhasil("verifikasi", user.email, ip)
            return _galat("SIGN_IN_METHOD_DISABLED")
        if not ok:
            return _galat("VERIFICATION_FAILED")
        batas.berhasil("verifikasi", user.email, ip)
        return Response({"verified_until": tandai_terverifikasi(request)})


class VerifikasiKodeEmailEndpoint(_Dasar):
    def post(self, request):
        try:
            kunci, token = MagicCodeProvider(request=request, key=request.user.email).initiate()
        except AuthenticationException as e:
            return Response(e.get_error_dict(), status=status.HTTP_400_BAD_REQUEST)
        magic_link.delay(request.user.email, kunci, token)
        return Response({"sent": True})


class VerifikasiOpsiPasskeyEndpoint(_Dasar):
    def post(self, request):
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci] or not KunciSandi.objects.filter(user=request.user).exists():
            return _galat("PASSKEY_LOGIN_DISABLED")
        return Response({"options": kunci_sandi.opsi_masuk(s["pihak"], tantangan.KONFIRMASI, user=request.user)})


# ---------------------------------------------------------------- passkey


class PasskeyOpsiDaftarEndpoint(_Dasar):
    def post(self, request):
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci]:
            return _galat("PASSKEY_LOGIN_DISABLED")
        return Response({"options": kunci_sandi.opsi_daftar(request.user, s["pihak"])})


class PasskeyEndpoint(_Dasar):
    def post(self, request):
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci]:
            return _galat("PASSKEY_LOGIN_DISABLED")
        try:
            kunci, baru = kunci_sandi.daftar(
                request.user, s["pihak"], request.data.get("credential"), request.META.get("HTTP_USER_AGENT", "")
            )
        except kunci_sandi.GagalKunciSandi:
            return _galat("PASSKEY_FAILED")
        kode = _kode_pemulihan_pertama(request.user) if baru else None
        if baru:
            beri_tahu(request.user, "ditambah", [metode.KUNCI_SANDI.kunci], nama=kunci.nama)
        return Response(
            {"id": str(kunci.id), "name": kunci.nama, "new_recovery_codes": kode, **_ringkasan(request)},
            status=status.HTTP_201_CREATED if baru else status.HTTP_200_OK,
        )


class PasskeySatuEndpoint(_Dasar):
    def patch(self, request, pk):
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        nama = " ".join(str(request.data.get("name", "")).split())[:_PANJANG_NAMA]
        if not nama:
            return Response({"error": "Name is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not KunciSandi.objects.filter(pk=pk, user=request.user).update(nama=nama):
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(_ringkasan(request))

    def delete(self, request, pk):
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        kunci = KunciSandi.objects.filter(pk=pk, user=request.user).first()
        if kunci is None:
            # Sudah terhapus (mis. permintaan yang diulang): keadaan akhirnya sama.
            return Response(_ringkasan(request))
        kunci.delete()
        pemulihan_dibuang = _rapikan_pemulihan(request.user)
        beri_tahu(request.user, "dihapus", [metode.KUNCI_SANDI.kunci], nama=kunci.nama)
        return Response(
            {
                "removed_credential_id": kunci.credential_id,
                "recovery_codes_removed": pemulihan_dibuang,
                **_ringkasan(request),
            }
        )


# ---------------------------------------------------------------- autentikator


class AutentikatorSiapkanEndpoint(_Dasar):
    def post(self, request):
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        if not metode.aktif(metode.AUTENTIKATOR):
            return _galat("SIGN_IN_METHOD_DISABLED")
        try:
            rahasia, uri = autentikator.mulai(request.user)
        except autentikator.SudahAda:
            return _galat("SIGN_IN_METHOD_EXISTS", status.HTTP_409_CONFLICT)
        return Response({"secret": rahasia, "uri": uri, "issuer": autentikator.PENERBIT})


class AutentikatorEndpoint(_Dasar):
    def post(self, request):
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        if not metode.aktif(metode.AUTENTIKATOR):
            return _galat("SIGN_IN_METHOD_DISABLED")
        hasil = autentikator.konfirmasi(request.user, autentikator.normalkan(request.data.get("code")))
        if hasil is False:
            return _galat("INVALID_SIGN_IN_CODE")
        kode = _kode_pemulihan_pertama(request.user) if hasil else None
        if hasil:
            beri_tahu(request.user, "ditambah", [metode.AUTENTIKATOR.kunci])
        return Response(
            {"new_recovery_codes": kode, **_ringkasan(request)},
            status=status.HTTP_201_CREATED if hasil else status.HTTP_200_OK,
        )

    def delete(self, request):
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        ada = autentikator.aktif(request.user) is not None
        autentikator.hapus(request.user)
        pemulihan_dibuang = _rapikan_pemulihan(request.user)
        if ada:
            beri_tahu(request.user, "dihapus", [metode.AUTENTIKATOR.kunci])
        return Response({"recovery_codes_removed": pemulihan_dibuang, **_ringkasan(request)})


# ---------------------------------------------------------------- kode pemulihan


class KodePemulihanEndpoint(_Dasar):
    def post(self, request):
        """Ganti semua kode dengan sepuluh kode baru (kode lama langsung mati)."""
        if not baru_terverifikasi(request):
            return _perlu_verifikasi()
        if not metode.punya_cara_kuat(request.user):
            return _galat("SIGN_IN_METHOD_DISABLED")
        kode = pemulihan.buat_set(request.user)
        beri_tahu(request.user, "ditambah", [metode.PEMULIHAN.kunci])
        return Response({"new_recovery_codes": kode, **_ringkasan(request)}, status=status.HTTP_201_CREATED)
